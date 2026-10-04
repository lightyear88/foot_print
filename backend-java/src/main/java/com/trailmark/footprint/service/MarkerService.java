package com.trailmark.footprint.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.trailmark.footprint.common.ApiException;
import com.trailmark.footprint.config.AppProperties;
import com.trailmark.footprint.dto.CommonDtos.ItemsResponse;
import com.trailmark.footprint.dto.CommonDtos.PagedResponse;
import com.trailmark.footprint.dto.MarkerDtos.MarkerCreateRequest;
import com.trailmark.footprint.dto.MarkerDtos.MarkerResponse;
import com.trailmark.footprint.dto.MarkerDtos.MarkerSearchRequest;
import com.trailmark.footprint.dto.MarkerDtos.MarkerUpdateRequest;
import com.trailmark.footprint.dto.PhotoDtos.PhotoResponse;
import com.trailmark.footprint.entity.Marker;
import com.trailmark.footprint.entity.Photo;
import com.trailmark.footprint.mapper.MarkerMapper;
import com.trailmark.footprint.mapper.PhotoMapper;
import com.trailmark.footprint.util.CoordTransform;
import com.trailmark.footprint.util.Times;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * 标记点 CRUD 与搜索。
 *
 * <p>坐标约定：数据库存 WGS-84，出入接口一律 GCJ-02。
 * 写入时 {@code gcj02ToWgs84}，读取时 {@code wgs84ToGcj02}。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MarkerService {

    private static final String PHOTO_URL_PREFIX = "/api/photos/file/";
    private static final int MAX_PAGE_SIZE = 100;

    private final MarkerMapper markerMapper;
    private final PhotoMapper photoMapper;
    private final ObjectMapper objectMapper;
    private final AppProperties props;

    /** GET /api/markers —— 当前用户全部标记点，按更新时间倒序 */
    public ItemsResponse<MarkerResponse> listMarkers(Long userId) {
        List<Marker> markers = markerMapper.selectList(
                Wrappers.<Marker>lambdaQuery()
                        .eq(Marker::getUserId, userId)
                        .orderByDesc(Marker::getUpdatedAt));
        return new ItemsResponse<>(toResponses(markers), markers.size());
    }

    /** POST /api/markers */
    @Transactional
    public MarkerResponse createMarker(Long userId, MarkerCreateRequest request) {
        CoordTransform.LngLat wgs = CoordTransform.gcj02ToWgs84(
                request.longitude(), request.latitude());

        Marker marker = new Marker();
        marker.setUserId(userId);
        marker.setName(request.name());
        marker.setLatitude(wgs.lat());
        marker.setLongitude(wgs.lng());
        marker.setProvince(orEmpty(request.province()));
        marker.setCity(orEmpty(request.city()));
        marker.setDescription(orEmpty(request.description()));
        marker.setTags(writeTags(request.tags()));
        marker.setIconType(StringUtils.hasText(request.iconType()) ? request.iconType() : "default");
        marker.setVisitDate(orEmpty(request.visitDate()));
        marker.setCreatedAt(Times.nowUtc());
        marker.setUpdatedAt(Times.nowUtc());

        markerMapper.insert(marker);
        return toResponse(marker, List.of());
    }

    /** GET /api/markers/{id} */
    public MarkerResponse getMarker(Long userId, Long markerId) {
        Marker marker = requireOwned(userId, markerId);
        return toResponse(marker, loadPhotos(List.of(markerId)).getOrDefault(markerId, List.of()));
    }

    /** PUT /api/markers/{id} —— 部分更新语义 */
    @Transactional
    public MarkerResponse updateMarker(Long userId, Long markerId, MarkerUpdateRequest request) {
        Marker marker = requireOwned(userId, markerId);

        if (request.name() != null) {
            marker.setName(request.name());
        }
        if (request.province() != null) {
            marker.setProvince(request.province());
        }
        if (request.city() != null) {
            marker.setCity(request.city());
        }
        if (request.description() != null) {
            marker.setDescription(request.description());
        }
        if (request.tags() != null) {
            marker.setTags(writeTags(request.tags()));
        }
        if (request.iconType() != null) {
            marker.setIconType(request.iconType());
        }
        if (request.visitDate() != null) {
            marker.setVisitDate(request.visitDate());
        }
        if (request.latitude() != null || request.longitude() != null) {
            // 与 Python 版 update_marker 保持完全一致：缺失的一方回落到库中的 WGS-84 值再参与转换。
            // 前端 MarkerForm 始终同时提交 lat/lng，所以这条分支实际不会产生偏差；
            // 但若将来出现「只传一个坐标」的调用方，这里会把另一个坐标重复偏移一次，属于潜在缺陷。
            double newLat = request.latitude() != null ? request.latitude() : marker.getLatitude();
            double newLng = request.longitude() != null ? request.longitude() : marker.getLongitude();
            CoordTransform.LngLat wgs = CoordTransform.gcj02ToWgs84(newLng, newLat);
            marker.setLatitude(wgs.lat());
            marker.setLongitude(wgs.lng());
        }

        marker.setUpdatedAt(Times.nowUtc());
        markerMapper.updateById(marker);
        return toResponse(marker, loadPhotos(List.of(markerId)).getOrDefault(markerId, List.of()));
    }

    /** DELETE /api/markers/{id} —— 同时清理磁盘上的照片文件，照片记录由外键级联删除 */
    @Transactional
    public void deleteMarker(Long userId, Long markerId) {
        requireOwned(userId, markerId);

        List<Photo> photos = photoMapper.selectList(
                Wrappers.<Photo>lambdaQuery().eq(Photo::getMarkerId, markerId));
        Path uploadDir = Paths.get(props.getUpload().getDir()).toAbsolutePath().normalize();
        for (Photo photo : photos) {
            try {
                Files.deleteIfExists(uploadDir.resolve(photo.getFilename()));
            } catch (IOException ex) {
                log.warn("删除照片文件失败: {} ({})", photo.getFilename(), ex.getMessage());
            }
        }

        markerMapper.deleteById(markerId);
    }

    /** POST /api/markers/search —— 关键词 / 标签 / 年份 + 分页 */
    public PagedResponse<MarkerResponse> searchMarkers(Long userId, MarkerSearchRequest request) {
        int pageNo = (request.page() == null || request.page() < 1) ? 1 : request.page();
        int pageSize = (request.pageSize() == null || request.pageSize() < 1)
                ? props.getPageSize()
                : Math.min(request.pageSize(), MAX_PAGE_SIZE);

        LambdaQueryWrapper<Marker> wrapper = Wrappers.<Marker>lambdaQuery()
                .eq(Marker::getUserId, userId);

        if (StringUtils.hasText(request.keyword())) {
            String keyword = request.keyword();
            // 名称 / 描述模糊匹配，外加把 JSON 列当字符串整体匹配（对齐 Python 的 cast(tags, String)）
            wrapper.and(w -> w.like(Marker::getName, keyword)
                    .or().like(Marker::getDescription, keyword)
                    .or().apply("CAST(tags AS CHAR) LIKE {0}", "%" + keyword + "%"));
        }

        if (request.tags() != null) {
            for (String tag : request.tags()) {
                // JSON_QUOTE 把标签转成合法的 JSON 字符串字面量，避免手工拼引号的注入风险
                wrapper.apply("JSON_CONTAINS(tags, JSON_QUOTE({0}))", tag);
            }
        }

        if (request.visitYear() != null) {
            wrapper.likeRight(Marker::getVisitDate, String.valueOf(request.visitYear()));
        }

        wrapper.orderByDesc(Marker::getUpdatedAt);

        IPage<Marker> result = markerMapper.selectPage(new Page<>(pageNo, pageSize), wrapper);
        List<Marker> records = result.getRecords();
        return PagedResponse.of(toResponses(records), result.getTotal(), pageNo, pageSize);
    }

    /** 供照片等模块复用的归属校验 */
    public Marker requireOwned(Long userId, Long markerId) {
        Marker marker = markerMapper.selectOne(
                Wrappers.<Marker>lambdaQuery()
                        .eq(Marker::getId, markerId)
                        .eq(Marker::getUserId, userId));
        if (marker == null) {
            throw ApiException.notFound("标记点不存在");
        }
        return marker;
    }

    // ==================== 内部工具 ====================

    private List<MarkerResponse> toResponses(List<Marker> markers) {
        if (markers.isEmpty()) {
            return List.of();
        }
        List<Long> ids = markers.stream().map(Marker::getId).toList();
        Map<Long, List<Photo>> photosByMarker = loadPhotos(ids);
        List<MarkerResponse> responses = new ArrayList<>(markers.size());
        for (Marker marker : markers) {
            responses.add(toResponse(marker, photosByMarker.getOrDefault(marker.getId(), List.of())));
        }
        return responses;
    }

    /** 一次性按 marker_id 批量取照片，避免逐条查询造成 N+1 */
    private Map<Long, List<Photo>> loadPhotos(Collection<Long> markerIds) {
        if (markerIds == null || markerIds.isEmpty()) {
            return Map.of();
        }
        List<Photo> photos = photoMapper.selectList(
                Wrappers.<Photo>lambdaQuery()
                        .in(Photo::getMarkerId, markerIds)
                        // 对齐 Python 版 relationship 的 order_by：封面优先，其次按上传时间倒序
                        .orderByDesc(Photo::getIsCover)
                        .orderByDesc(Photo::getUploadedAt)
                        .orderByDesc(Photo::getId));
        return photos.stream().collect(Collectors.groupingBy(
                Photo::getMarkerId, LinkedHashMap::new, Collectors.toList()));
    }

    public MarkerResponse toResponse(Marker marker, List<Photo> photos) {
        CoordTransform.LngLat gcj = CoordTransform.wgs84ToGcj02(
                marker.getLongitude(), marker.getLatitude());

        List<PhotoResponse> photoResponses = photos.stream()
                .map(this::toPhotoResponse)
                .toList();

        return new MarkerResponse(
                marker.getId(),
                marker.getUserId(),
                marker.getName(),
                gcj.lat(),
                gcj.lng(),
                orEmpty(marker.getProvince()),
                orEmpty(marker.getCity()),
                orEmpty(marker.getDescription()),
                readTags(marker.getTags()),
                orEmpty(marker.getIconType()),
                orEmpty(marker.getVisitDate()),
                marker.getCreatedAt(),
                marker.getUpdatedAt(),
                photoResponses,
                photoResponses.size()
        );
    }

    public PhotoResponse toPhotoResponse(Photo photo) {
        return new PhotoResponse(
                photo.getId(),
                photo.getMarkerId(),
                photo.getFilename(),
                orEmpty(photo.getOriginalName()),
                photo.getFileSize() == null ? 0L : photo.getFileSize(),
                Boolean.TRUE.equals(photo.getIsCover()),
                photo.getUploadedAt(),
                PHOTO_URL_PREFIX + photo.getFilename()
        );
    }

    /** List&lt;String&gt; → JSON 文本；null / 空 统一写成 []，与 Python 的 default=[] 语义一致 */
    public String writeTags(List<String> tags) {
        if (tags == null || tags.isEmpty()) {
            return "[]";
        }
        try {
            return objectMapper.writeValueAsString(tags);
        } catch (JsonProcessingException ex) {
            log.warn("tags 序列化失败，按空数组处理: {}", ex.getMessage());
            return "[]";
        }
    }

    /** JSON 文本 → List&lt;String&gt;；非法或空值返回空列表 */
    public List<String> readTags(String raw) {
        if (!StringUtils.hasText(raw)) {
            return List.of();
        }
        try {
            return objectMapper.readValue(raw, new TypeReference<List<String>>() {
            });
        } catch (JsonProcessingException ex) {
            log.warn("tags 解析失败，按空数组处理: raw={}", raw);
            return List.of();
        }
    }

    private String orEmpty(String value) {
        return value == null ? "" : value;
    }
}
