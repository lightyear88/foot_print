package com.trailmark.footprint.controller;

import com.trailmark.footprint.dto.AuthDtos.LoginRequest;
import com.trailmark.footprint.dto.AuthDtos.PasswordChangeRequest;
import com.trailmark.footprint.dto.AuthDtos.ProfileUpdateRequest;
import com.trailmark.footprint.dto.AuthDtos.RegisterRequest;
import com.trailmark.footprint.dto.AuthDtos.TokenResponse;
import com.trailmark.footprint.dto.AuthDtos.UserResponse;
import com.trailmark.footprint.dto.CommonDtos.MessageResponse;
import com.trailmark.footprint.security.LoginUser;
import com.trailmark.footprint.service.AuthService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 认证：注册、登录、个人资料 */
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/register")
    public TokenResponse register(@Valid @RequestBody RegisterRequest request) {
        return authService.register(request);
    }

    @PostMapping("/login")
    public TokenResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @GetMapping("/me")
    public UserResponse getProfile(@AuthenticationPrincipal LoginUser user) {
        return authService.getProfile(user.id());
    }

    @PutMapping("/me")
    public UserResponse updateProfile(@AuthenticationPrincipal LoginUser user,
                                      @RequestBody ProfileUpdateRequest request) {
        return authService.updateProfile(user.id(), request);
    }

    @PutMapping("/me/password")
    public MessageResponse changePassword(@AuthenticationPrincipal LoginUser user,
                                          @Valid @RequestBody PasswordChangeRequest request) {
        authService.changePassword(user.id(), request);
        return new MessageResponse("密码修改成功");
    }
}
