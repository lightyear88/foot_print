package com.trailmark.footprint.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.trailmark.footprint.dto.CommonDtos.NameValue;
import com.trailmark.footprint.dto.StatsDtos.AdminStatsResponse;
import com.trailmark.footprint.dto.StatsDtos.StatsResponse;
import com.trailmark.footprint.entity.Marker;
import com.trailmark.footprint.entity.Photo;
import com.trailmark.footprint.entity.Region;
import com.trailmark.footprint.entity.User;
import com.trailmark.footprint.mapper.MarkerMapper;
import com.trailmark.footprint.mapper.PhotoMapper;
import com.trailmark.footprint.mapper.RegionMapper;
import com.trailmark.footprint.mapper.UserMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/** 足迹统计 */
@Service
@RequiredArgsConstructor
public class StatsService {

    /** 省级行政区 → 地理大区 */
    private static final Map<String, String> CHINA_REGION_MAP = Map.ofEntries(
            Map.entry("北京市", "华北"), Map.entry("天津市", "华北"), Map.entry("河北省", "华北"),
            Map.entry("山西省", "华北"), Map.entry("内蒙古自治区", "华北"),
            Map.entry("辽宁省", "东北"), Map.entry("吉林省", "东北"), Map.entry("黑龙江省", "东北"),
            Map.entry("上海市", "华东"), Map.entry("江苏省", "华东"), Map.entry("浙江省", "华东"),
            Map.entry("安徽省", "华东"), Map.entry("福建省", "华东"), Map.entry("江西省", "华东"),
            Map.entry("山东省", "华东"), Map.entry("台湾省", "华东"),
            Map.entry("河南省", "华中"), Map.entry("湖北省", "华中"), Map.entry("湖南省", "华中"),
            Map.entry("广东省", "华南"), Map.entry("广西壮族自治区", "华南"), Map.entry("海南省", "华南"),
            Map.entry("香港特别行政区", "华南"), Map.entry("澳门特别行政区", "华南"),
            Map.entry("重庆市", "西南"), Map.entry("四川省", "西南"), Map.entry("贵州省", "西南"),
            Map.entry("云南省", "西南"), Map.entry("西藏自治区", "西南"),
            Map.entry("陕西省", "西北"), Map.entry("甘肃省", "西北"), Map.entry("青海省", "西北"),
            Map.entry("宁夏回族自治区", "西北"), Map.entry("新疆维吾尔自治区", "西北")
    );

    private final MarkerMapper markerMapper;
    private final PhotoMapper photoMapper;
    private final RegionMapper regionMapper;
    private final UserMapper userMapper;
    private final ObjectMapper objectMapper;

    /** GET /api/stats —— 个人足迹统计 */
    public StatsResponse personalStats(Long userId) {
        List<Marker> markers = markerMapper.selectList(
                Wrappers.<Marker>lambdaQuery().eq(Marker::getUserId, userId));

        Set<String> provinces = new HashSet<>();
        Set<String> cities = new HashSet<>();
        Map<String, Integer> byRegionMap = new HashMap<>();
        Map<String, Integer> byYearMap = new TreeMap<>();
        Map<String, Integer> byTagMap = new HashMap<>();

        for (Marker marker : markers) {
            if (marker.getProvince() != null && !marker.getProvince().isEmpty()) {
                provinces.add(marker.getProvince());
            }
            if (marker.getCity() != null && !marker.getCity().isEmpty()) {
                cities.add(marker.getCity());
            }

            String visitDate = marker.getVisitDate();
            if (visitDate != null && visitDate.length() >= 4) {
                byYearMap.merge(visitDate.substring(0, 4), 1, Integer::sum);
            }

            for (String tag : readTagsSafely(marker)) {
                byTagMap.merge(tag, 1, Integer::sum);
            }
        }

        // 大区分布基于「去重后的省份」计算，与 Python 版一致
        for (String province : provinces) {
            byRegionMap.merge(CHINA_REGION_MAP.getOrDefault(province, "其他"), 1, Integer::sum);
        }

        long photoCount = countPhotos(userId, markers);

        List<NameValue> byRegion = byRegionMap.entrySet().stream()
                .sorted(Comparator.comparing(Map.Entry::getKey))
                .map(e -> new NameValue(e.getKey(), e.getValue()))
                .toList();

        List<NameValue> byYear = byYearMap.entrySet().stream()
                .map(e -> new NameValue(e.getKey(), e.getValue()))
                .toList();

        List<NameValue> byTag = byTagMap.entrySet().stream()
                .sorted(Comparator.comparingInt((Map.Entry<String, Integer> e) -> e.getValue()).reversed()
                        .thenComparing(Map.Entry::getKey))
                .map(e -> new NameValue(e.getKey(), e.getValue()))
                .toList();

        return new StatsResponse(
                provinces.size(),
                cities.size(),
                // 区县级足迹来自 regions 表，当前统计口径下不单独计算（与 Python 版一致）
                0,
                markers.size(),
                photoCount,
                byRegion,
                byYear,
                byTag
        );
    }

    /** GET /api/stats/admin —— 全局统计（需管理员） */
    public AdminStatsResponse adminStats() {
        return new AdminStatsResponse(
                nullToZero(userMapper.selectCount(null)),
                nullToZero(userMapper.selectCount(Wrappers.<User>lambdaQuery().eq(User::getIsActive, true))),
                nullToZero(markerMapper.selectCount(null)),
                nullToZero(photoMapper.selectCount(null)),
                countCoveredRegions()
        );
    }

    /**
     * 覆盖行政区数：省 + 省/市 去重后的数量。
     *
     * <p>不要用 {@code regions} 表的行数：地图着色是按标记点实时计算的，
     * 这张表一直为空，KPI 会永远显示 0。
     */
    private long countCoveredRegions() {
        Set<String> areas = new HashSet<>();
        for (Marker marker : markerMapper.selectList(null)) {
            String province = marker.getProvince();
            String city = marker.getCity();
            if (StringUtils.hasText(province)) {
                areas.add(province);
                if (StringUtils.hasText(city)) {
                    areas.add(province + "/" + city);
                }
            }
        }
        return areas.size();
    }

    private long countPhotos(Long userId, List<Marker> markers) {
        if (markers.isEmpty()) {
            return 0L;
        }
        List<Long> markerIds = markers.stream().map(Marker::getId).toList();
        return nullToZero(photoMapper.selectCount(
                Wrappers.<Photo>lambdaQuery().in(Photo::getMarkerId, markerIds)));
    }

    /**
     * 解析 tags 列的 JSON 文本。
     *
     * <p>必须走 JSON 解析而不是按逗号切分：标签本身可能包含逗号（如 "美食,探店"），
     * 朴素切分会把一条标签拆成两条，导致标签统计口径错误。
     */
    private List<String> readTagsSafely(Marker marker) {
        String raw = marker.getTags();
        if (raw == null || raw.isBlank() || "[]".equals(raw)) {
            return List.of();
        }
        try {
            return objectMapper.readValue(raw, new TypeReference<List<String>>() {
            });
        } catch (JsonProcessingException ex) {
            return List.of();
        }
    }

    private long nullToZero(Long value) {
        return value == null ? 0L : value;
    }
}
