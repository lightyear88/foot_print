package com.trailmark.footprint.controller;

import com.trailmark.footprint.dto.AdminDtos.ConfigUpdateRequest;
import com.trailmark.footprint.dto.AdminDtos.CreateUserRequest;
import com.trailmark.footprint.dto.AdminDtos.OperationLogResponse;
import com.trailmark.footprint.dto.AdminDtos.TransferDataRequest;
import com.trailmark.footprint.dto.AdminDtos.TransferDataResponse;
import com.trailmark.footprint.dto.AuthDtos.UserResponse;
import com.trailmark.footprint.dto.CommonDtos.MessageResponse;
import com.trailmark.footprint.dto.CommonDtos.PagedResponse;
import com.trailmark.footprint.security.LoginUser;
import com.trailmark.footprint.service.AdminService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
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

import java.util.Map;

/**
 * 管理后台。
 *
 * <p>整个控制器要求管理员权限，由类级 {@code @PreAuthorize} 统一把关，
 * 非管理员访问返回 403 + {"detail": "需要管理员权限"}，与 Python 版文案一致。
 */
@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminController {

    private final AdminService adminService;

    @GetMapping("/users")
    public PagedResponse<UserResponse> listUsers(@RequestParam(defaultValue = "1") int page,
                                                 @RequestParam(name = "page_size", defaultValue = "20") int pageSize,
                                                 @RequestParam(defaultValue = "") String search) {
        return adminService.listUsers(page, pageSize, search);
    }

    @PutMapping("/users/{userId}/toggle-active")
    public MessageResponse toggleActive(@PathVariable Long userId) {
        return new MessageResponse(adminService.toggleActive(userId));
    }

    /** 管理员直接建号（不需要走公开注册） */
    @PostMapping("/users")
    public UserResponse createUser(@Valid @RequestBody CreateUserRequest request) {
        return adminService.createUser(request);
    }

    /** 把 source_user_id 账号的足迹导入 / 转移给 path 上的目标用户 */
    @PostMapping("/users/{targetId}/transfer-data")
    public TransferDataResponse transferData(@PathVariable Long targetId,
                                             @Valid @RequestBody TransferDataRequest request) {
        return adminService.transferData(request.sourceUserId(), targetId, request.mode());
    }

    @PutMapping("/users/{userId}/toggle-admin")
    public MessageResponse toggleAdmin(@AuthenticationPrincipal LoginUser user,
                                       @PathVariable Long userId) {
        return new MessageResponse(adminService.toggleAdmin(user.id(), userId));
    }

    @DeleteMapping("/users/{userId}")
    public MessageResponse deleteUser(@AuthenticationPrincipal LoginUser user,
                                      @PathVariable Long userId) {
        adminService.deleteUser(user.id(), userId);
        return new MessageResponse("用户已删除");
    }

    @GetMapping("/config")
    public Map<String, String> getConfig() {
        return adminService.getConfig();
    }

    @PutMapping("/config")
    public MessageResponse updateConfig(@RequestBody ConfigUpdateRequest request) {
        adminService.updateConfig(request);
        return new MessageResponse("配置已更新");
    }

    @GetMapping("/logs")
    public PagedResponse<OperationLogResponse> getLogs(@RequestParam(defaultValue = "1") int page,
                                                       @RequestParam(name = "page_size", defaultValue = "20") int pageSize) {
        return adminService.getLogs(page, pageSize);
    }
}
