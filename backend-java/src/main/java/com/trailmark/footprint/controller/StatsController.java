package com.trailmark.footprint.controller;

import com.trailmark.footprint.dto.StatsDtos.AdminStatsResponse;
import com.trailmark.footprint.dto.StatsDtos.StatsResponse;
import com.trailmark.footprint.security.LoginUser;
import com.trailmark.footprint.service.StatsService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 统计 */
@RestController
@RequestMapping("/api/stats")
@RequiredArgsConstructor
public class StatsController {

    private final StatsService statsService;

    @GetMapping({"", "/"})
    public StatsResponse personalStats(@AuthenticationPrincipal LoginUser user) {
        return statsService.personalStats(user.id());
    }

    @GetMapping("/admin")
    @PreAuthorize("hasRole('ADMIN')")
    public AdminStatsResponse adminStats() {
        return statsService.adminStats();
    }
}
