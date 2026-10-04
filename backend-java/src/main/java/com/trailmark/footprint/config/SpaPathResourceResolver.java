package com.trailmark.footprint.config;

import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.lang.NonNull;
import org.springframework.web.servlet.resource.PathResourceResolver;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * SPA 静态资源解析器。
 *
 * <p>复现 Python 版 {@code serve_spa} 的行为：
 * <ol>
 *   <li>请求的静态文件存在就直接返回（favicon、构建产物等）</li>
 *   <li>其余路径回落到 {@code index.html}，交给前端路由处理</li>
 *   <li>{@code /api/**} 一律不接管，返回 {@code null} 让 Spring MVC 正常 404，
 *       否则打错的接口路径会拿到一个 HTML 页面，前端报错会非常难排查</li>
 * </ol>
 */
public class SpaPathResourceResolver extends PathResourceResolver {

    private final Path distDir;
    private final Resource indexHtml;

    public SpaPathResourceResolver(Path distDir) {
        this.distDir = distDir;
        Path index = distDir.resolve("index.html");
        this.indexHtml = Files.isRegularFile(index) ? new FileSystemResource(index) : null;
    }

    @Override
    protected Resource getResource(@NonNull String resourcePath, @NonNull Resource location) throws IOException {
        // /api/** 不归静态资源管
        if (resourcePath.equals("api") || resourcePath.startsWith("api/")) {
            return null;
        }
        // 根路径或目录请求 → index.html。
        // 根路径进来的形态不止一种：空串、"." 都可能出现，统一收敛到首页。
        if (resourcePath.isEmpty() || ".".equals(resourcePath) || resourcePath.endsWith("/")) {
            return indexHtml;
        }
        // 目录穿越防护
        if (resourcePath.contains("..")) {
            return null;
        }
        Resource requested = location.createRelative(resourcePath);
        if (requested.exists() && requested.isReadable()) {
            return requested;
        }
        return indexHtml;
    }
}
