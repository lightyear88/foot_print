package com.trailmark.footprint.controller;

import com.trailmark.footprint.dto.SearchDtos.SearchResult;
import com.trailmark.footprint.service.AmapSearchService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 地点搜索（公开接口，无需登录） */
@RestController
@RequestMapping("/api/search")
@RequiredArgsConstructor
public class SearchController {

    private final AmapSearchService amapSearchService;

    @GetMapping("/places")
    public SearchResult searchPlaces(@RequestParam("q") String keyword) {
        return amapSearchService.search(keyword);
    }
}
