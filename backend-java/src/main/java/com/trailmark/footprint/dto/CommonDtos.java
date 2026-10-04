package com.trailmark.footprint.dto;

import com.trailmark.footprint.entity.Marker;

import java.util.List;

/** 通用响应包装：列表、分页、简单消息 */
public final class CommonDtos {

    private CommonDtos() {
    }

    /** {"items": [...], "total": n} —— 与 Python 版 list_markers / list_regions 一致 */
    public record ItemsResponse<T>(List<T> items, long total) {
    }

    /** 分页响应 */
    public record PagedResponse<T>(List<T> items, long total, int page, int pageSize, int totalPages) {

        public static <T> PagedResponse<T> of(List<T> items, long total, int page, int pageSize) {
            int totalPages = pageSize <= 0 ? 1 : (int) Math.max(1, (total + pageSize - 1) / pageSize);
            return new PagedResponse<>(items, total, page, pageSize, totalPages);
        }
    }

    /** {"message": "..."} */
    public record MessageResponse(String message) {
    }

    /** 批量新增行政区结果 */
    public record BatchResult(int added, int skipped, int total) {
    }

    /** name/value 二元组，供 ECharts 直接消费 */
    public record NameValue(String name, Object value) {
    }

    /** 内部：标记点携带其照片列表的中间结构，避免 N+1 查询 */
    public record MarkerWithPhotos(Marker marker, List<com.trailmark.footprint.entity.Photo> photos) {
    }
}
