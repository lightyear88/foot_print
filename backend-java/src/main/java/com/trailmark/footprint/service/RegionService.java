package com.trailmark.footprint.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.trailmark.footprint.common.ApiException;
import com.trailmark.footprint.dto.CommonDtos.BatchResult;
import com.trailmark.footprint.dto.CommonDtos.ItemsResponse;
import com.trailmark.footprint.dto.RegionDtos.RegionCreateRequest;
import com.trailmark.footprint.dto.RegionDtos.RegionResponse;
import com.trailmark.footprint.entity.Region;
import com.trailmark.footprint.mapper.RegionMapper;
import com.trailmark.footprint.util.Times;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.List;

/** 足迹行政区 */
@Service
@RequiredArgsConstructor
public class RegionService {

    private static final String DEFAULT_COLOR = "#3498db";

    private final RegionMapper regionMapper;

    /** GET /api/regions?level= —— 按 level、name 排序 */
    public ItemsResponse<RegionResponse> listRegions(Long userId, String level) {
        List<Region> regions = regionMapper.selectList(
                Wrappers.<Region>lambdaQuery()
                        .eq(Region::getUserId, userId)
                        .eq(StringUtils.hasText(level), Region::getLevel, level)
                        .orderByAsc(Region::getLevel)
                        .orderByAsc(Region::getName));
        return new ItemsResponse<>(regions.stream().map(this::toResponse).toList(), regions.size());
    }

    /** POST /api/regions —— 同一 adcode 重复标记返回 400 */
    @Transactional
    public RegionResponse addRegion(Long userId, RegionCreateRequest request) {
        Long exists = regionMapper.selectCount(
                Wrappers.<Region>lambdaQuery()
                        .eq(Region::getUserId, userId)
                        .eq(Region::getAdcode, request.adcode()));
        if (exists != null && exists > 0) {
            throw ApiException.badRequest("该行政区已标记");
        }
        Region region = build(userId, request);
        regionMapper.insert(region);
        return toResponse(region);
    }

    /** POST /api/regions/batch —— 已存在的跳过并计数 */
    @Transactional
    public BatchResult batchAdd(Long userId, List<RegionCreateRequest> requests) {
        int added = 0;
        int skipped = 0;
        for (RegionCreateRequest request : requests) {
            Long exists = regionMapper.selectCount(
                    Wrappers.<Region>lambdaQuery()
                            .eq(Region::getUserId, userId)
                            .eq(Region::getAdcode, request.adcode()));
            if (exists != null && exists > 0) {
                skipped++;
                continue;
            }
            regionMapper.insert(build(userId, request));
            added++;
        }
        return new BatchResult(added, skipped, requests.size());
    }

    /** PUT /api/regions/{id}?color= —— 仅更新颜色 */
    @Transactional
    public RegionResponse updateColor(Long userId, Long regionId, String color) {
        Region region = requireOwned(userId, regionId);
        region.setColor(color);
        regionMapper.updateById(region);
        return toResponse(region);
    }

    /** DELETE /api/regions/{id} */
    @Transactional
    public void delete(Long userId, Long regionId) {
        requireOwned(userId, regionId);
        regionMapper.deleteById(regionId);
    }

    private Region build(Long userId, RegionCreateRequest request) {
        Region region = new Region();
        region.setUserId(userId);
        region.setAdcode(request.adcode());
        region.setName(request.name());
        region.setLevel(request.level());
        region.setColor(StringUtils.hasText(request.color()) ? request.color() : DEFAULT_COLOR);
        region.setCenterLat(request.centerLat());
        region.setCenterLng(request.centerLng());
        region.setCreatedAt(Times.nowUtc());
        return region;
    }

    private Region requireOwned(Long userId, Long regionId) {
        Region region = regionMapper.selectOne(
                Wrappers.<Region>lambdaQuery()
                        .eq(Region::getId, regionId)
                        .eq(Region::getUserId, userId));
        if (region == null) {
            throw ApiException.notFound("行政区不存在");
        }
        return region;
    }

    private RegionResponse toResponse(Region region) {
        return new RegionResponse(
                region.getId(),
                region.getAdcode(),
                region.getName(),
                region.getLevel(),
                region.getColor(),
                region.getCenterLat(),
                region.getCenterLng(),
                region.getCreatedAt()
        );
    }
}
