package com.trailmark.footprint.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

/**
 * 高德 POI 搜索 DTO。
 *
 * <p>响应结构对齐 Python 版：
 * {@code {"items": [...], "cached": bool, "source": "amap", "coord_system": "GCJ-02"}}。
 */
public final class SearchDtos {

    private SearchDtos() {
    }

    public record SearchResult(
            List<PlaceItem> items,
            boolean cached,
            String source,
            @com.fasterxml.jackson.annotation.JsonProperty("coord_system") String coordSystem
    ) {

        public static SearchResult fresh(List<PlaceItem> items) {
            return new SearchResult(items, false, "amap", "GCJ-02");
        }

        public static SearchResult cached(List<PlaceItem> items) {
            return new SearchResult(items, true, "amap", "GCJ-02");
        }
    }

    /**
     * 单条 POI。
     *
     * <p>{@code photo} / {@code rating} / {@code keytag} 为可选字段：
     * Python 版仅在数据存在时才写入 key，这里用 {@link JsonInclude} 复现同样的省略行为，
     * 避免前端拿到多余的 {@code null} 字段。
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PlaceItem(
            String name,
            String display,
            double lat,
            double lng,
            String province,
            String city,
            String category,
            double confidence,
            String source,
            String photo,
            Double rating,
            String keytag
    ) {
    }
}
