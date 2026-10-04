package com.trailmark.footprint.service;

import com.trailmark.footprint.common.ApiException;
import com.trailmark.footprint.dto.AuthDtos.LoginRequest;
import com.trailmark.footprint.dto.AuthDtos.PasswordChangeRequest;
import com.trailmark.footprint.dto.AuthDtos.ProfileUpdateRequest;
import com.trailmark.footprint.dto.AuthDtos.RegisterRequest;
import com.trailmark.footprint.dto.AuthDtos.TokenResponse;
import com.trailmark.footprint.dto.AuthDtos.UserResponse;
import com.trailmark.footprint.entity.User;
import com.trailmark.footprint.mapper.UserMapper;
import com.trailmark.footprint.security.JwtService;
import com.trailmark.footprint.util.Times;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 认证与个人资料 */
@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    /** 注册；邮箱重复时返回 400「该邮箱已被注册」 */
    @Transactional
    public TokenResponse register(RegisterRequest request) {
        Long exists = userMapper.selectCount(
                Wrappers.<User>lambdaQuery().eq(User::getEmail, request.email()));
        if (exists != null && exists > 0) {
            throw ApiException.badRequest("该邮箱已被注册");
        }

        User user = new User();
        user.setEmail(request.email());
        user.setUsername(request.username());
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setAvatar("");
        user.setIsAdmin(false);
        user.setIsActive(true);
        user.setCreatedAt(Times.nowUtc());
        user.setUpdatedAt(Times.nowUtc());
        userMapper.insert(user);

        return tokenFor(user);
    }

    /** 登录 */
    public TokenResponse login(LoginRequest request) {
        User user = userMapper.selectOne(
                Wrappers.<User>lambdaQuery().eq(User::getEmail, request.email()));
        if (user == null || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw ApiException.unauthorized("邮箱或密码错误");
        }
        if (!Boolean.TRUE.equals(user.getIsActive())) {
            throw ApiException.forbidden("账户已被禁用");
        }
        return tokenFor(user);
    }

    /** 更新个人资料，仅覆盖传入的字段 */
    @Transactional
    public UserResponse updateProfile(Long userId, ProfileUpdateRequest request) {
        User user = requireUser(userId);

        boolean changed = false;
        if (request.username() != null) {
            user.setUsername(request.username());
            changed = true;
        }
        if (request.avatar() != null) {
            user.setAvatar(request.avatar());
            changed = true;
        }
        if (changed) {
            user.setUpdatedAt(Times.nowUtc());
            userMapper.updateById(user);
        }
        return toResponse(user);
    }

    /** 修改密码 */
    @Transactional
    public void changePassword(Long userId, PasswordChangeRequest request) {
        User user = requireUser(userId);
        if (!passwordEncoder.matches(request.oldPassword(), user.getPasswordHash())) {
            throw ApiException.badRequest("原密码错误");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setUpdatedAt(Times.nowUtc());
        userMapper.updateById(user);
    }

    public UserResponse getProfile(Long userId) {
        return toResponse(requireUser(userId));
    }

    /** 供 Controller 侧复用：把实体转成对外响应 */
    public UserResponse toResponse(User user) {
        return new UserResponse(
                user.getId(),
                user.getEmail(),
                user.getUsername(),
                user.getAvatar() == null ? "" : user.getAvatar(),
                Boolean.TRUE.equals(user.getIsAdmin()),
                Boolean.TRUE.equals(user.getIsActive()),
                user.getCreatedAt()
        );
    }

    private TokenResponse tokenFor(User user) {
        String token = jwtService.createToken(user.getId());
        return new TokenResponse(token, "bearer", toResponse(user));
    }

    private User requireUser(Long userId) {
        User user = userMapper.selectById(userId);
        if (user == null || !Boolean.TRUE.equals(user.getIsActive())) {
            throw ApiException.unauthorized("无法验证凭据");
        }
        return user;
    }
}
