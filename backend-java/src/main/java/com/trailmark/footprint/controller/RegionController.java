package com.trailmark.footprint.controller;

import com.trailmark.footprint.dto.CommonDtos.BatchResult;
import com.trailmark.footprint.dto.CommonDtos.ItemsResponse;
import com.trailmark.footprint.dto.CommonDtos.MessageResponse;
import com.trailmark.footprint.dto.RegionDtos.RegionBatchCreateRequest;
import com.trailmark.footprint.dto.RegionDtos.RegionCreateRequest;
import com.trailmark.footprint.dto.RegionDtos.RegionResponse;
import com.trailmark.footprint.security.LoginUser;
import com.trailmark.footprint.service.RegionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 足迹行政区 */
@RestController
@RequestMapping("/api/regions")
@RequiredArgsConstructor
public class RegionController {

    private final RegionService regionService;

    @GetMapping({"", "/"})
    public ItemsResponse<RegionResponse> list(@AuthenticationPrincipal LoginUser user,
                                              @RequestParam(required = false) String level) {
        return regionService.listRegions(user.id(), level);
    }

    @PostMapping({"", "/"})
    public RegionResponse add(@AuthenticationPrincipal LoginUser user,
                              @Valid @RequestBody RegionCreateRequest request) {
        return regionService.addRegion(user.id(), request);
    }

    @PostMapping("/batch")
    public BatchResult batchAdd(@AuthenticationPrincipal LoginUser user,
                                @Valid @RequestBody RegionBatchCreateRequest request) {
        return regionService.batchAdd(user.id(), request.regions());
    }

    /** 颜色走查询参数，与 Python 版一致 */
    @PutMapping("/{regionId}")
    public RegionResponse updateColor(@AuthenticationPrincipal LoginUser user,
                                      @PathVariable Long regionId,
                                      @RequestParam String color) {
        return regionService.updateColor(user.id(), regionId, color);
    }

    @DeleteMapping("/{regionId}")
    public MessageResponse delete(@AuthenticationPrincipal LoginUser user,
                                  @PathVariable Long regionId) {
        regionService.delete(user.id(), regionId);
        return new MessageResponse("删除成功");
    }
}
