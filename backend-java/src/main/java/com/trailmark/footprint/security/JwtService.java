package com.trailmark.footprint.security;

import com.trailmark.footprint.config.AppProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jws;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;

/**
 * JWT 签发与校验。
 *
 * <p>与 Python 版（python-jose）保持二进制兼容：同样的 HMAC-SHA256、同样的密钥、
 * payload 只用 {@code sub} + {@code exp}，因此迁移后旧 token 无需重新登录即可继续使用。
 *
 * <p>注意：JJWT 的 {@code signWith(Key)} 会按密钥长度自动挑选算法
 * （47 字节密钥会选到 HS384），必须显式指定 HS256 才能与 Python 版签名一致。
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class JwtService {

    private final AppProperties props;
    private SecretKey key;

    /** 启动即构建密钥，密钥过短时直接失败，避免第一次登录才暴露问题 */
    @PostConstruct
    void init() {
        String secret = props.getJwt().getSecret();
        if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException(
                    "app.jwt.secret 至少需要 32 字节（HS256 要求），当前长度不足，请检查配置");
        }
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        log.info("JWT 初始化完成：算法={}, 有效期={} 分钟",
                props.getJwt().getAlgorithm(), props.getJwt().getExpireMinutes());
    }

    /** 签发 token，subject 为用户 id */
    public String createToken(Long userId) {
        Instant now = Instant.now();
        Instant expiration = now.plus(props.getJwt().getExpireMinutes(), ChronoUnit.MINUTES);
        return Jwts.builder()
                .subject(String.valueOf(userId))
                .issuedAt(Date.from(now))
                .expiration(Date.from(expiration))
                .signWith(key, Jwts.SIG.HS256)
                .compact();
    }

    /**
     * 解析并校验 token。
     *
     * @return 用户 id；token 非法、过期或签名不匹配时返回 {@code null}，
     *         由调用方决定是放行为匿名还是拒绝
     */
    public Long parseUserId(String token) {
        try {
            Jws<Claims> jws = Jwts.parser()
                    .verifyWith(key)
                    .build()
                    .parseSignedClaims(token);
            String subject = jws.getPayload().getSubject();
            return subject == null ? null : Long.valueOf(subject);
        } catch (JwtException | IllegalArgumentException ex) {
            log.debug("JWT 校验失败: {}", ex.getMessage());
            return null;
        }
    }
}
