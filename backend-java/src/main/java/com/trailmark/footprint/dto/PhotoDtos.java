package com.trailmark.footprint.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDateTime;

/** 照片域 DTO */
public final class PhotoDtos {

    private PhotoDtos() {
    }

    public record PhotoResponse(
            Long id,
            @JsonProperty("marker_id") Long markerId,
            String filename,
            @JsonProperty("original_name") String originalName,
            @JsonProperty("file_size") Long fileSize,
            @JsonProperty("is_cover") boolean isCover,
            @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss") LocalDateTime uploadedAt,
            String url
    ) {
    }
}
