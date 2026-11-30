package com.trailmark.footprint.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

/** 管理后台 DTO */
public final class AdminDtos {

    private AdminDtos() {
    }

    /** POST /api/admin/users —— 管理员直接建号（可指定是否管理员） */
    public record CreateUserRequest(
            @NotBlank @Email @Size(max = 255) String email,
            @NotBlank @Size(min = 2, max = 100) String username,
            @NotBlank @Size(min = 6, max = 100) String password,
            @JsonProperty("is_admin") Boolean isAdmin
    ) {
    }

    /** POST /api/admin/users/{targetId}/transfer-data */
    public record TransferDataRequest(
            @JsonProperty("source_user_id") @NotNull Long sourceUserId,
            /** move = 改挂到目标账号；copy（默认）= 复制一份，源账号保留 */
            String mode
    ) {
    }

    /** 数据导入结果：实际复制 / 移动了多少条 */
    public record TransferDataResponse(
            Long sourceUserId,
            Long targetUserId,
            String mode,
            int markers,
            int regions,
            int photos
    ) {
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
