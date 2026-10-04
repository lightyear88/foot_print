package com.trailmark.footprint.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

/**
 * app.* 配置绑定。
 */
@Data
@ConfigurationProperties(prefix = "app")
public class AppProperties {

    private Jwt jwt = new Jwt();
    private Upload upload = new Upload();
    private Amap amap = new Amap();

    /** 前端构建产物目录，生产模式下由后端托管 */
    private String frontendDist = "../frontend/dist";

    /** 聚合标记半径（像素），透传给前端 */
    private int clusterRadius = 50;

    /** 默认分页大小 */
    private int pageSize = 20;

    @Data
    public static class Jwt {
        private String secret;
        private String algorithm = "HS256";
        /** Token 有效期（分钟），默认 7 天 */
        private long expireMinutes = 10080;
    }

    @Data
    public static class Upload {
        private String dir;
        private long maxSize = 10 * 1024 * 1024;
        private List<String> allowedTypes = List.of(
                "image/jpeg", "image/png", "image/webp", "image/gif");
    }

    @Data
    public static class Amap {
        private String key;
        private String searchUrl = "https://restapi.amap.com/v3/place/text";
        private int timeoutMs = 8000;
        private long cacheTtlSeconds = 3600;
        private long cacheEmptyTtlSeconds = 60;
    }
}
