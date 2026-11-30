package com.trailmark.footprint.service;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.trailmark.footprint.common.ApiException;
import com.trailmark.footprint.config.AppProperties;
import com.trailmark.footprint.dto.AdminDtos.ConfigUpdateRequest;
import com.trailmark.footprint.dto.AdminDtos.CreateUserRequest;
import com.trailmark.footprint.dto.AdminDtos.OperationLogResponse;
import com.trailmark.footprint.dto.AdminDtos.TransferDataResponse;
import com.trailmark.footprint.dto.AuthDtos.UserResponse;
import com.trailmark.footprint.dto.CommonDtos.PagedResponse;
import com.trailmark.footprint.entity.Marker;
import com.trailmark.footprint.entity.OperationLog;
import com.trailmark.footprint.entity.Photo;
import com.trailmark.footprint.entity.Region;
import com.trailmark.footprint.entity.SystemConfig;
import com.trailmark.footprint.entity.User;
import com.trailmark.footprint.mapper.MarkerMapper;
import com.trailmark.footprint.mapper.OperationLogMapper;
import com.trailmark.footprint.mapper.PhotoMapper;
import com.trailmark.footprint.mapper.RegionMapper;
import com.trailmark.footprint.mapper.SystemConfigMapper;
import com.trailmark.footprint.mapper.UserMapper;
import com.trailmark.footprint.util.Times;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/** 管理后台：用户、系统配置、操作日志 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AdminService {

    private final UserMapper userMapper;
    private final SystemConfigMapper systemConfigMapper;
    private final OperationLogMapper operationLogMapper;
    private final MarkerMapper markerMapper;
    private final RegionMapper regionMapper;
    private final PhotoMapper photoMapper;
    private final AuthService authService;
    private final PasswordEncoder passwordEncoder;
    private final AppProperties props;

    /** POST /api/admin/users —— 管理员建号 */
    @Transactional
    public UserResponse createUser(CreateUserRequest request) {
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
        user.setIsAdmin(Boolean.TRUE.equals(request.isAdmin()));
        user.setIsActive(true);
        user.setCreatedAt(Times.nowUtc());
        user.setUpdatedAt(Times.nowUtc());
        userMapper.insert(user);
        return authService.toResponse(user);
    }

    /**
     * POST /api/admin/users/{targetId}/transfer-data
     *
     * <p>两种模式：
     * <ul>
     *   <li>{@code copy}（默认）：复制一份给目标账号，源账号数据不动；照片文件也会复制成新文件名，
     *       两边各自删除互不影响。</li>
     *   <li>{@code move}：把 markers / regions 的 user_id 改挂到目标账号，照片跟随 marker 走。</li>
     * </ul>
     */
    @Transactional
    public TransferDataResponse transferData(Long sourceUserId, Long targetUserId, String mode) {
        if (sourceUserId == null) {
            throw ApiException.badRequest("请选择要导入数据的账号");
        }
        if (sourceUserId.equals(targetUserId)) {
            throw ApiException.badRequest("源账号和目标账号不能相同");
        }
        requireUser(sourceUserId);
        requireUser(targetUserId);

        if ("move".equalsIgnoreCase(mode)) {
            int markers = markerMapper.update(null, Wrappers.<Marker>lambdaUpdate()
                    .eq(Marker::getUserId, sourceUserId)
                    .set(Marker::getUserId, targetUserId));
            int regions = regionMapper.update(null, Wrappers.<Region>lambdaUpdate()
                    .eq(Region::getUserId, sourceUserId)
                    .set(Region::getUserId, targetUserId));
            // 照片挂在 marker 上，随 marker 一起改挂，不需要单独更新
            return new TransferDataResponse(sourceUserId, targetUserId, "move", markers, regions, 0);
        }

        return copyData(sourceUserId, targetUserId);
    }

    /** 复制模式：逐条复制 marker，并复制其照片文件；regions 按 adcode 去重 */
    private TransferDataResponse copyData(Long sourceUserId, Long targetUserId) {
        Path uploadDir = Paths.get(props.getUpload().getDir()).toAbsolutePath().normalize();
        int markerCount = 0;
        int photoCount = 0;

        List<Marker> sources = markerMapper.selectList(
                Wrappers.<Marker>lambdaQuery().eq(Marker::getUserId, sourceUserId).orderByAsc(Marker::getId));
        for (Marker source : sources) {
            Marker copy = new Marker();
            copy.setUserId(targetUserId);
            copy.setName(source.getName());
            copy.setLatitude(source.getLatitude());
            copy.setLongitude(source.getLongitude());
            copy.setProvince(source.getProvince());
            copy.setCity(source.getCity());
            copy.setDescription(source.getDescription());
            copy.setTags(source.getTags());
            copy.setIconType(source.getIconType());
            copy.setVisitDate(source.getVisitDate());
            copy.setCreatedAt(Times.nowUtc());
            copy.setUpdatedAt(Times.nowUtc());
            markerMapper.insert(copy);
            markerCount++;

            List<Photo> photos = photoMapper.selectList(
                    Wrappers.<Photo>lambdaQuery().eq(Photo::getMarkerId, source.getId()));
            for (Photo photo : photos) {
                String newFilename = duplicatePhotoFile(uploadDir, photo.getFilename());
                if (newFilename == null) {
                    continue;
                }
                Photo duplicated = new Photo();
                duplicated.setMarkerId(copy.getId());
                duplicated.setFilename(newFilename);
                duplicated.setOriginalName(photo.getOriginalName());
                duplicated.setFileSize(photo.getFileSize());
                duplicated.setIsCover(photo.getIsCover());
                duplicated.setUploadedAt(Times.nowUtc());
                photoMapper.insert(duplicated);
                photoCount++;
            }
        }

        Set<String> existingAdcodes = regionMapper.selectList(
                        Wrappers.<Region>lambdaQuery().eq(Region::getUserId, targetUserId))
                .stream().map(Region::getAdcode).collect(Collectors.toSet());
        int regionCount = 0;
        for (Region region : regionMapper.selectList(
                Wrappers.<Region>lambdaQuery().eq(Region::getUserId, sourceUserId))) {
            if (!existingAdcodes.add(region.getAdcode())) {
                continue;
            }
            Region copy = new Region();
            copy.setUserId(targetUserId);
            copy.setAdcode(region.getAdcode());
            copy.setName(region.getName());
            copy.setLevel(region.getLevel());
            copy.setColor(region.getColor());
            copy.setCenterLat(region.getCenterLat());
            copy.setCenterLng(region.getCenterLng());
            copy.setCreatedAt(Times.nowUtc());
            regionMapper.insert(copy);
            regionCount++;
        }

        return new TransferDataResponse(sourceUserId, targetUserId, "copy", markerCount, regionCount, photoCount);
    }

    /** 复制照片文件并返回新文件名；源文件缺失时返回 null（跳过这张图，不阻断整体导入） */
    private String duplicatePhotoFile(Path uploadDir, String filename) {
        if (filename == null || filename.isBlank()) {
            return null;
        }
        int dot = filename.lastIndexOf('.');
        String extension = dot >= 0 ? filename.substring(dot) : "";
        String newFilename = UUID.randomUUID().toString().replace("-", "") + extension;
        try {
            Path source = uploadDir.resolve(filename).normalize();
            if (!source.startsWith(uploadDir) || !Files.isRegularFile(source)) {
                log.warn("复制照片时源文件不存在: {}", filename);
                return null;
            }
            Files.copy(source, uploadDir.resolve(newFilename));
            return newFilename;
        } catch (IOException ex) {
            log.warn("复制照片失败: {} ({})", filename, ex.getMessage());
            return null;
        }
    }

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
