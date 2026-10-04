package com.trailmark.footprint.security;

/**
 * 认证主体，塞进 SecurityContext。
 *
 * <p>只保留鉴权与业务需要的字段，不把整个 {@code User} 实体（含密码哈希）放进安全上下文。
 */
public record LoginUser(
        Long id,
        String email,
        String username,
        boolean admin,
        boolean active
) {
}
