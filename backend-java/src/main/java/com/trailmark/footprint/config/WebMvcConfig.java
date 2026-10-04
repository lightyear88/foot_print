package com.trailmark.footprint.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Configuration;
import org.springframework.lang.NonNull;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

/**
 * 静态资源托管：让 Spring Boot 单端口同时服务 API 与前端构建产物，
 * 与 Python 版生产模式的 {@code :8000} 行为一致。
 *
 * <p>注意 {@code spring.web.resources.add-mappings=false} 已在 application.yml 中关闭
 * Spring Boot 默认的静态资源映射，避免两个 {@code /**} 处理器互相抢占。
 */
@Slf4j
@Configuration
@RequiredArgsConstructor
public class WebMvcConfig implements WebMvcConfigurer {

    private final AppProperties props;

    @Override
    public void addResourceHandlers(@NonNull ResourceHandlerRegistry registry) {
        Path dist = Paths.get(props.getFrontendDist()).toAbsolutePath().normalize();

        if (!Files.isDirectory(dist)) {
            log.warn("前端构建产物目录不存在：{} —— 静态资源将不可访问，"
                    + "如需生产模式请先执行 cd frontend && npm run build，"
                    + "或通过 app.frontend-dist 指定正确路径", dist);
            return;
        }

        String location = dist.toUri().toString();
        if (!location.endsWith("/")) {
            location += "/";
        }
        log.info("前端静态资源目录：{}", dist);

        registry.addResourceHandler("/**")
                .addResourceLocations(location)
                .resourceChain(false)
                .addResolver(new SpaPathResourceResolver(dist));
    }

    /**
     * 根路径转发到 index.html。
     *
     * <p>{@code "/**"} 的资源处理器**不覆盖根路径**：只注册 {@code "/**"} 时，
     * 首页 {@code /} 会 404，而 {@code /markers} 这类深链接却正常返回。
     * 这个问题躲得过接口测试和深链接测试，只有真的打开首页才会暴露。
     * 把 {@code "/"} 一并写进 {@code addResourceHandler} 也不起作用，
     * 所以这里用 view controller 显式转发。
     *
     * <p>用 {@code forward} 而不是 {@code redirect}：浏览器地址栏保持在 {@code /}，
     * 否则地址会变成 {@code /index.html}，前端路由再解析一次就找不着北了。
     */
    @Override
    public void addViewControllers(@NonNull ViewControllerRegistry registry) {
        registry.addViewController("/").setViewName("forward:/index.html");
    }
}
