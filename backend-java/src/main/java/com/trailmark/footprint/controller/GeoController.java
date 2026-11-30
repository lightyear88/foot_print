package com.trailmark.footprint.controller;

import com.trailmark.footprint.service.GeoJsonService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.time.Duration;

/**
 * 行政区边界代理。
 *
 * <p>与高德 POI 搜索一样属于「匿名只读」资源，前端在登录页之外也可能用到，
 * 因此在 SecurityConfig 里放行 {@code GET /api/geo/**}。
 */
@RestController
@RequestMapping("/api/geo")
@RequiredArgsConstructor
public class GeoController {

    private final GeoJsonService geoJsonService;

    @GetMapping("/{adcode}")
    public ResponseEntity<byte[]> boundary(@PathVariable String adcode) {
        // 用 byte[] 直出，绕开 StringHttpMessageConverter 的字符集推断，
        // 保证边界数据里的中文地名按 UTF-8 原样返回
        byte[] body = geoJsonService.fetch(adcode).getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_JSON)
                // 行政区边界极少变化，浏览器缓存 7 天，二次进入地图不再请求
                .cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePublic())
                .body(body);
    }
}
