package com.trailmark.footprint.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.trailmark.footprint.common.ApiException;
import com.trailmark.footprint.config.AppProperties;
import com.trailmark.footprint.dto.PhotoDtos.PhotoResponse;
import com.trailmark.footprint.entity.Photo;
import com.trailmark.footprint.mapper.PhotoMapper;
import com.trailmark.footprint.util.Times;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/** 照片上传、读取与删除 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PhotoService {

    /** 允许落盘的扩展名；不在其中一律按 .jpg 处理（对齐 Python 版策略） */
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(".jpg", ".jpeg", ".png", ".webp", ".gif");

    private final PhotoMapper photoMapper;
    private final MarkerService markerService;
    private final AppProperties props;

    /**
     * POST /api/photos/upload/{markerId}
     *
     * <p>注意 {@code is_cover} 的绑定方式：前端把它放在 multipart 表单字段里发送，
     * 而 Python 版声明成了查询参数，导致该参数从未生效（库里所有照片 is_cover 都是 0）。
     * Spring 的 {@code @RequestParam} 会同时从查询串和 multipart 表单字段绑定，
     * 因此这里的行为是「修复后」的正确语义：勾选封面就真的会设为封面。
     */
    @Transactional
    public PhotoResponse upload(Long userId, Long markerId, MultipartFile file, boolean isCover) {
        markerService.requireOwned(userId, markerId);

        if (file == null || file.isEmpty()) {
            throw ApiException.badRequest("请选择要上传的图片");
        }
        if (!props.getUpload().getAllowedTypes().contains(file.getContentType())) {
            throw ApiException.badRequest("不支持的图片格式");
        }
        if (file.getSize() > props.getUpload().getMaxSize()) {
            throw ApiException.badRequest("图片大小不能超过10MB");
        }

        String originalName = file.getOriginalFilename() == null ? "image.jpg" : file.getOriginalFilename();
        String extension = extensionOf(originalName);
        String filename = UUID.randomUUID().toString().replace("-", "") + extension;

        Path uploadDir = uploadDir();
        Path target = uploadDir.resolve(filename);
        try {
            Files.createDirectories(uploadDir);
            file.transferTo(target);
        } catch (IOException ex) {
            log.error("照片写入失败: {}", target, ex);
            throw ApiException.badRequest("照片保存失败");
        }

        // 设为封面时，先取消该标记点原有的封面
        if (isCover) {
            clearCover(markerId);
        }

        Photo photo = new Photo();
        photo.setMarkerId(markerId);
        photo.setFilename(filename);
        photo.setOriginalName(originalName);
        photo.setFileSize(file.getSize());
        photo.setIsCover(isCover);
        photo.setUploadedAt(Times.nowUtc());
        photoMapper.insert(photo);

        return markerService.toPhotoResponse(photo);
    }

    /**
     * 读取照片文件。
     *
     * <p>比 Python 版多了一道归属校验：确保最终路径仍落在上传目录内，
     * 防止 {@code ../} 形式的路径穿越读到系统任意文件。
     */
    public Path resolvePhotoFile(String filename) {
        if (filename == null || filename.isBlank() || filename.contains("..")
                || filename.contains("/") || filename.contains("\\")) {
            throw ApiException.notFound("照片不存在");
        }
        Path uploadDir = uploadDir();
        Path target = uploadDir.resolve(filename).normalize();
        if (!target.startsWith(uploadDir) || !Files.isRegularFile(target)) {
            throw ApiException.notFound("照片不存在");
        }
        return target;
    }

    /** PUT /api/photos/{id}/cover */
    @Transactional
    public void setCover(Long userId, Long photoId) {
        Photo photo = requireOwned(userId, photoId);
        clearCover(photo.getMarkerId());
        photo.setIsCover(true);
        photoMapper.updateById(photo);
    }

    /** DELETE /api/photos/{id} */
    @Transactional
    public void delete(Long userId, Long photoId) {
        Photo photo = requireOwned(userId, photoId);
        try {
            Files.deleteIfExists(uploadDir().resolve(photo.getFilename()));
        } catch (IOException ex) {
            log.warn("删除照片文件失败: {} ({})", photo.getFilename(), ex.getMessage());
        }
        photoMapper.deleteById(photoId);
    }

    // ==================== 内部工具 ====================

    private void clearCover(Long markerId) {
        Photo reset = new Photo();
        reset.setIsCover(false);
        photoMapper.update(reset, Wrappers.<Photo>lambdaUpdate()
                .eq(Photo::getMarkerId, markerId)
                .eq(Photo::getIsCover, true));
    }

    /** 校验照片存在且归属于当前用户（requireOwned 内部会抛 404） */
    private Photo requireOwned(Long userId, Long photoId) {
        Photo photo = photoMapper.selectById(photoId);
        if (photo == null) {
            throw ApiException.notFound("照片不存在");
        }
        markerService.requireOwned(userId, photo.getMarkerId());
        return photo;
    }

    private Path uploadDir() {
        return Paths.get(props.getUpload().getDir()).toAbsolutePath().normalize();
    }

    private String extensionOf(String filename) {
        int dot = filename.lastIndexOf('.');
        if (dot < 0) {
            return ".jpg";
        }
        String ext = filename.substring(dot).toLowerCase(Locale.ROOT);
        return ALLOWED_EXTENSIONS.contains(ext) ? ext : ".jpg";
    }
}
