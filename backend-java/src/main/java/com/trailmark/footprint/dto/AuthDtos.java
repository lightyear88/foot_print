package com.trailmark.footprint.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

/**
 * 认证域 DTO。
 *
 * <p>字段命名由全局 {@code spring.jackson.property-naming-strategy: SNAKE_CASE} 映射为 snake_case，
 * 与前端 {@code types.ts} 中的接口定义逐字对齐。
 * 仅 {@code is_*} 形式的布尔字段额外标注 {@link JsonProperty}，
 * 因为 Jackson 对 {@code is} 前缀的 getter 有特殊推断规则，显式声明可消除歧义。
 */
public final class AuthDtos {

    private AuthDtos() {
    }

    /** POST /api/auth/register */
    public record RegisterRequest(
            @NotBlank @Size(min = 5, max = 255) String email,
            @NotBlank @Size(min = 2, max = 100) String username,
            @NotBlank @Size(min = 6, max = 100) String password
    ) {
    }

    /** POST /api/auth/login */
    public record LoginRequest(
            @NotBlank String email,
            @NotBlank String password
    ) {
    }

    /** PUT /api/auth/me */
    public record ProfileUpdateRequest(
            @Size(min = 2, max = 100) String username,
            String avatar
    ) {
    }

    /** PUT /api/auth/me/password */
    public record PasswordChangeRequest(
            @JsonProperty("old_password") @NotBlank String oldPassword,
            @JsonProperty("new_password") @NotBlank @Size(min = 6, max = 100) String newPassword
    ) {
    }

    /** 用户信息响应 */
    public record UserResponse(
            Long id,
            String email,
            String username,
            String avatar,
            @JsonProperty("is_admin") boolean isAdmin,
            @JsonProperty("is_active") boolean isActive,
            @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss") LocalDateTime createdAt
    ) {
    }

    /** 登录 / 注册响应 */
    public record TokenResponse(
            @JsonProperty("access_token") String accessToken,
            @JsonProperty("token_type") String tokenType,
            UserResponse user
    ) {
    }
}
