package com.trailmark.footprint.dto;

import com.trailmark.footprint.dto.CommonDtos.NameValue;

import java.util.List;

/** 统计 DTO */
public final class StatsDtos {

    private StatsDtos() {
    }

    /** GET /api/stats */
    public record StatsResponse(
            int provinceCount,
            int cityCount,
            int districtCount,
            int markerCount,
            long photoCount,
            List<NameValue> byRegion,
            List<NameValue> byYear,
            List<NameValue> byTag
    ) {
    }

    /** GET /api/stats/admin */
    public record AdminStatsResponse(
            long totalUsers,
            long activeUsers,
            long totalMarkers,
            long totalPhotos,
            long totalRegions
    ) {
    }
}
