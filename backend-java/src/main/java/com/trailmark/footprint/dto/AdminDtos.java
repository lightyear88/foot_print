package com.trailmark.footprint.dto;

import com.fasterxml.jackson.annotation.JsonFormat;

import java.time.LocalDateTime;

/** 管理后台 DTO */
public final class AdminDtos {

    private AdminDtos() {
    }

    /**
     * PUT /api/admin/config
     *
     * <p>全部字段用包装类型，null 表示「本次未提交该配置项」，
     * 语义等价于 Python 版的 {@code model_dump(exclude_unset=True)}。
     */
    public record ConfigUpdateRequest(
            Integer clusterRadius,
            Integer maxUploadSizeMb,
            Boolean enableImportExport,
            Boolean enableThirdPartyLogin
    ) {
    }

    /** GET /api/admin/logs 的单条记录 */
    public record OperationLogResponse(
            Long id,
            Long userId,
            String username,
            String action,
            String detail,
            @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss") LocalDateTime createdAt
    ) {
    }
}
