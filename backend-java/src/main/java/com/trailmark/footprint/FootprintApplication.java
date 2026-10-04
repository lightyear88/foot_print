package com.trailmark.footprint;

import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

/**
 * 履痕 TrailMark 后端入口。
 *
 * <p>由 FastAPI 版本迁移而来，对外接口契约保持完全一致：
 * 路径、方法、字段命名（snake_case）、错误体（{"detail": "..."}）均不变，
 * 前端无需任何改动。
 *
 * <p>排除 {@link UserDetailsServiceAutoConfiguration}：认证完全由
 * {@code JwtAuthenticationFilter} 承担，不需要 Spring 自动装配的内存用户。
 * 不排除的话启动日志里会打印一串 "Using generated security password"，
 * 并注册一个 {@code inMemoryUserDetailsManager} —— 与项目无关的噪声，
 * 也容易让人误以为认证走的是那套默认机制。
 */
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
@ConfigurationPropertiesScan
@MapperScan("com.trailmark.footprint.mapper")
public class FootprintApplication {

    public static void main(String[] args) {
        SpringApplication.run(FootprintApplication.class, args);
    }
}
