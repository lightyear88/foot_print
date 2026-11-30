package com.trailmark.footprint.service;

import com.trailmark.footprint.common.ApiException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * 行政区 GeoJSON 代理。
 *
 * <p>浏览器直接请求 {@code geo.datav.aliyun.com} 会拿到 403（对方按来源拦截），
 * 于是省 / 市 / 区县图层全都画不出来。改为由后端统一拉取并缓存，
 * 前端只访问同源的 {@code /api/geo/{adcode}}：既绕开 403 与 CORS，
 * 也省掉每个访客重复下载几百 KB 的边界数据。
 */
@Slf4j
@Service
public class GeoJsonService {

    private static final Pattern ADCODE = Pattern.compile("^\\d{6}$");
    /** 单条边界数据通常 100KB~8MB，限个上限避免异常响应打爆内存 */
    private static final int MAX_CACHE_ENTRIES = 200;

    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    private final Map<String, String> cache = new ConcurrentHashMap<>();

    @Value("${app.geo.base-url:https://geo.datav.aliyun.com/areas_v3/bound/}")
    private String baseUrl;

    @Value("${app.geo.timeout-ms:10000}")
    private int timeoutMs;

    /** 返回指定行政区的完整边界 JSON；成功结果进程内缓存。 */
    public String fetch(String adcode) {
        if (adcode == null || !ADCODE.matcher(adcode).matches()) {
            throw ApiException.badRequest("行政区编码不合法");
        }
        String cached = cache.get(adcode);
        if (cached != null) {
            return cached;
        }

        String url = baseUrl.endsWith("/") ? baseUrl + adcode + "_full.json" : baseUrl + "/" + adcode + "_full.json";
        HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofMillis(timeoutMs))
                .header("User-Agent", "TrailMark/1.0 (+https://github.com/lightyear88/foot_print)")
                .header("Referer", "https://geo.datav.aliyun.com/")
                .GET()
                .build();

        try {
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() != 200 || response.body() == null || response.body().isBlank()) {
                log.warn("行政区数据获取失败：adcode={} status={}", adcode, response.statusCode());
                throw ApiException.serviceUnavailable("行政区数据暂时不可用");
            }
            if (cache.size() >= MAX_CACHE_ENTRIES) {
                cache.clear();
            }
            cache.put(adcode, response.body());
            return response.body();
        } catch (IOException ex) {
            log.warn("行政区数据请求异常：adcode={} {}", adcode, ex.getMessage());
            throw ApiException.serviceUnavailable("行政区数据暂时不可用");
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw ApiException.serviceUnavailable("行政区数据请求被中断");
        }
    }
}
