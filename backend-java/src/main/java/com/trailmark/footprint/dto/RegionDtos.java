package com.trailmark.footprint.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDateTime;
import java.util.List;

/** 行政区域 DTO */
public final class RegionDtos {

    private RegionDtos() {
    }

    /** POST /api/regions */
    public record RegionCreateRequest(
            @NotBlank String adcode,
            @NotBlank String name,
            @NotBlank String level,
            String color,
            Double centerLat,
            Double centerLng
    ) {
    }

    /** POST /api/regions/batch */
    public record RegionBatchCreateRequest(
            @NotNull List<RegionCreateRequest> regions
    ) {
    }

    public record RegionResponse(
            Long id,
            String adcode,
            String name,
            String level,
            String color,
            Double centerLat,
            Double centerLng,
            @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss") LocalDateTime createdAt
    ) {
    }
}
