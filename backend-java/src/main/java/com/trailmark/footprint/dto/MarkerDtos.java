package com.trailmark.footprint.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.List;

/** 标记点域 DTO */
public final class MarkerDtos {

    private MarkerDtos() {
    }

    /**
     * POST /api/markers —— 前端提交的是 GCJ-02 坐标，Service 层会转成 WGS-84 落库。
     */
    public record MarkerCreateRequest(
            @NotBlank @Size(max = 200) String name,
            @DecimalMin("-90") @DecimalMax("90") Double latitude,
            @DecimalMin("-180") @DecimalMax("180") Double longitude,
            String province,
            String city,
            String description,
            List<String> tags,
            String iconType,
            String visitDate
    ) {
    }

    /** PUT /api/markers/{id} —— 所有字段可空，只更新传入的部分 */
    public record MarkerUpdateRequest(
            @Size(min = 1, max = 200) String name,
            @DecimalMin("-90") @DecimalMax("90") Double latitude,
            @DecimalMin("-180") @DecimalMax("180") Double longitude,
            String province,
            String city,
            String description,
            List<String> tags,
            String iconType,
            String visitDate
    ) {
    }

    /** POST /api/markers/search */
    public record MarkerSearchRequest(
            String keyword,
            List<String> tags,
            @JsonProperty("visit_year") Integer visitYear,
            @JsonProperty("region_level") String regionLevel,
            Integer page,
            @JsonProperty("page_size") Integer pageSize
    ) {
    }

    /** 标记点响应 —— latitude/longitude 已转换为 GCJ-02 */
    public record MarkerResponse(
            Long id,
            @JsonProperty("user_id") Long userId,
            String name,
            Double latitude,
            Double longitude,
            String province,
            String city,
            String description,
            List<String> tags,
            @JsonProperty("icon_type") String iconType,
            @JsonProperty("visit_date") String visitDate,
            @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss") LocalDateTime createdAt,
            @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss") LocalDateTime updatedAt,
            List<PhotoDtos.PhotoResponse> photos,
            @JsonProperty("photo_count") int photoCount
    ) {
    }
}
