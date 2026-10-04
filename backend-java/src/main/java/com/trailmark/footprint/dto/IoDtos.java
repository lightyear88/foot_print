package com.trailmark.footprint.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/** 导入导出 DTO */
public final class IoDtos {

    private IoDtos() {
    }

    /** POST /api/io/import */
    public record ImportRequest(
            String format,
            String content,
            @JsonProperty("parse_to_regions") Boolean parseToRegions
    ) {
    }

    /** POST /api/io/export */
    public record ExportRequest(
            String format,
            @JsonProperty("export_type") String exportType
    ) {
    }

    /** 导入结果 */
    public record ImportResult(
            @JsonProperty("markers_added") int markersAdded,
            @JsonProperty("regions_added") int regionsAdded
    ) {
    }
}
