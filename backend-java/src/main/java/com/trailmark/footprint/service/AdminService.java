package com.trailmark.footprint.service;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.trailmark.footprint.common.ApiException;
import com.trailmark.footprint.dto.AdminDtos.ConfigUpdateRequest;
import com.trailmark.footprint.dto.AdminDtos.OperationLogResponse;
import com.trailmark.footprint.dto.AuthDtos.UserResponse;
import com.trailmark.footprint.dto.CommonDtos.PagedResponse;
import com.trailmark.footprint.entity.OperationLog;
import com.trailmark.footprint.entity.SystemConfig;
import com.trailmark.footprint.entity.User;
import com.trailmark.footprint.mapper.OperationLogMapper;
import com.trailmark.footprint.mapper.SystemConfigMapper;
import com.trailmark.footprint.mapper.UserMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 管理后台：用户、系统配置、操作日志 */
@Service
@RequiredArgsConstructor
public class AdminService {

    private final UserMapper userMapper;
    private final SystemConfigMapper systemConfigMapper;
    private final OperationLogMapper operationLogMapper;
    private final AuthService authService;

    /** GET /api/admin/users */
    public PagedResponse<UserResponse> listUsers(int page, int pageSize, String search) {
        var wrapper = Wrappers.<User>lambdaQuery();
        if (StringUtils.hasText(search)) {
            wrapper.and(w -> w.like(User::getEmail, search).or().like(User::getUsername, search));
        }
        wrapper.orderByDesc(User::getCreatedAt);

        IPage<User> result = userMapper.selectPage(new Page<>(page, pageSize), wrapper);
        List<UserResponse> items = result.getRecords().stream().map(authService::toResponse).toList();
        return PagedResponse.of(items, result.getTotal(), page, pageSize);
    }

    /** PUT /api/admin/users/{id}/toggle-active */
    @Transactional
    public String toggleActive(Long userId) {
        User user = requireUser(userId);
        user.setIsActive(!Boolean.TRUE.equals(user.getIsActive()));
        userMapper.updateById(user);
        return "用户已" + (Boolean.TRUE.equals(user.getIsActive()) ? "启用" : "禁用");
    }

    /** PUT /api/admin/users/{id}/toggle-admin */
    @Transactional
    public String toggleAdmin(Long currentUserId, Long userId) {
        if (userId.equals(currentUserId)) {
            throw ApiException.badRequest("不能修改自己的管理员状态");
        }
        User user = requireUser(userId);
        user.setIsAdmin(!Boolean.TRUE.equals(user.getIsAdmin()));
        userMapper.updateById(user);
        return "管理员状态已" + (Boolean.TRUE.equals(user.getIsAdmin()) ? "设置" : "取消");
    }

    /** DELETE /api/admin/users/{id} */
    @Transactional
    public void deleteUser(Long currentUserId, Long userId) {
        if (userId.equals(currentUserId)) {
            throw ApiException.badRequest("不能删除自己");
        }
        requireUser(userId);
        // 该用户下的 markers / regions / photos 由外键级联清理
        userMapper.deleteById(userId);
    }

    /** GET /api/admin/config —— 扁平映射 {配置键: 配置值} */
    public Map<String, String> getConfig() {
        Map<String, String> result = new LinkedHashMap<>();
        for (SystemConfig config : systemConfigMapper.selectList(null)) {
            result.put(config.getConfigKey(), config.getConfigValue());
        }
        return result;
    }

    /** PUT /api/admin/config —— 只更新请求里出现的字段 */
    @Transactional
    public void updateConfig(ConfigUpdateRequest request) {
        Map<String, Object> updates = new LinkedHashMap<>();
        if (request.clusterRadius() != null) {
            updates.put("cluster_radius", request.clusterRadius());
        }
        if (request.maxUploadSizeMb() != null) {
            updates.put("max_upload_size_mb", request.maxUploadSizeMb());
        }
        if (request.enableImportExport() != null) {
            updates.put("enable_import_export", request.enableImportExport());
        }
        if (request.enableThirdPartyLogin() != null) {
            updates.put("enable_third_party_login", request.enableThirdPartyLogin());
        }

        for (Map.Entry<String, Object> entry : updates.entrySet()) {
            SystemConfig existing = systemConfigMapper.selectOne(
                    Wrappers.<SystemConfig>lambdaQuery().eq(SystemConfig::getConfigKey, entry.getKey()));
            // 布尔值统一小写，与初始化的 true/false 保持一致（Python 的 str(True) 会写成 "True"）
            String value = entry.getValue() instanceof Boolean b
                    ? String.valueOf(b)
                    : String.valueOf(entry.getValue());
            if (existing != null) {
                existing.setConfigValue(value);
                systemConfigMapper.updateById(existing);
            } else {
                SystemConfig created = new SystemConfig();
                created.setConfigKey(entry.getKey());
                created.setConfigValue(value);
                created.setDescription("系统配置: " + entry.getKey());
                systemConfigMapper.insert(created);
            }
        }
    }

    /** GET /api/admin/logs */
    public PagedResponse<OperationLogResponse> getLogs(int page, int pageSize) {
        IPage<OperationLog> result = operationLogMapper.selectPage(
                new Page<>(page, pageSize),
                Wrappers.<OperationLog>lambdaQuery().orderByDesc(OperationLog::getCreatedAt));

        List<OperationLogResponse> items = result.getRecords().stream()
                .map(log -> new OperationLogResponse(
                        log.getId(),
                        log.getUserId(),
                        log.getUsername(),
                        log.getAction(),
                        log.getDetail(),
                        log.getCreatedAt()))
                .toList();
        return PagedResponse.of(items, result.getTotal(), page, pageSize);
    }

    private User requireUser(Long userId) {
        User user = userMapper.selectById(userId);
        if (user == null) {
            throw ApiException.notFound("用户不存在");
        }
        return user;
    }
}
