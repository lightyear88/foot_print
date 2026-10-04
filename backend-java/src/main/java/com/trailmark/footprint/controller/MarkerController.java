package com.trailmark.footprint.controller;

import com.trailmark.footprint.dto.CommonDtos.ItemsResponse;
import com.trailmark.footprint.dto.CommonDtos.MessageResponse;
import com.trailmark.footprint.dto.CommonDtos.PagedResponse;
import com.trailmark.footprint.dto.MarkerDtos.MarkerCreateRequest;
import com.trailmark.footprint.dto.MarkerDtos.MarkerResponse;
import com.trailmark.footprint.dto.MarkerDtos.MarkerSearchRequest;
import com.trailmark.footprint.dto.MarkerDtos.MarkerUpdateRequest;
import com.trailmark.footprint.security.LoginUser;
import com.trailmark.footprint.service.MarkerService;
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
import org.springframework.web.bind.annotation.RestController;

/** 标记点 CRUD 与搜索 */
@RestController
@RequestMapping("/api/markers")
@RequiredArgsConstructor
public class MarkerController {

    private final MarkerService markerService;

    /** 集合路径同时接受 /api/markers 与 /api/markers/ */
    @GetMapping({"", "/"})
    public ItemsResponse<MarkerResponse> list(@AuthenticationPrincipal LoginUser user) {
        return markerService.listMarkers(user.id());
    }

    @PostMapping({"", "/"})
    public MarkerResponse create(@AuthenticationPrincipal LoginUser user,
                                 @Valid @RequestBody MarkerCreateRequest request) {
        return markerService.createMarker(user.id(), request);
    }

    @GetMapping("/{markerId}")
    public MarkerResponse get(@AuthenticationPrincipal LoginUser user,
                              @PathVariable Long markerId) {
        return markerService.getMarker(user.id(), markerId);
    }

    @PutMapping("/{markerId}")
    public MarkerResponse update(@AuthenticationPrincipal LoginUser user,
                                 @PathVariable Long markerId,
                                 @RequestBody MarkerUpdateRequest request) {
        return markerService.updateMarker(user.id(), markerId, request);
    }

    @DeleteMapping("/{markerId}")
    public MessageResponse delete(@AuthenticationPrincipal LoginUser user,
                                  @PathVariable Long markerId) {
        markerService.deleteMarker(user.id(), markerId);
        return new MessageResponse("删除成功");
    }

    @PostMapping("/search")
    public PagedResponse<MarkerResponse> search(@AuthenticationPrincipal LoginUser user,
                                                @RequestBody MarkerSearchRequest request) {
        return markerService.searchMarkers(user.id(), request);
    }
}
