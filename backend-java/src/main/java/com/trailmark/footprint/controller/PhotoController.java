package com.trailmark.footprint.controller;

import com.trailmark.footprint.dto.CommonDtos.MessageResponse;
import com.trailmark.footprint.dto.PhotoDtos.PhotoResponse;
import com.trailmark.footprint.security.LoginUser;
import com.trailmark.footprint.service.PhotoService;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.MediaTypeFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.file.Path;

/** 照片：上传、读取、封面、删除 */
@RestController
@RequestMapping("/api/photos")
@RequiredArgsConstructor
public class PhotoController {

    private final PhotoService photoService;

    /**
     * POST /api/photos/upload/{markerId}
     *
     * <p>{@code is_cover} 必须显式指定名字：{@code @RequestParam} 默认按方法参数名匹配，
     * 而前端在 multipart 表单里用的字段名是 snake_case 的 {@code is_cover}。
     */
    @PostMapping("/upload/{markerId}")
    public PhotoResponse upload(@AuthenticationPrincipal LoginUser user,
                                @PathVariable Long markerId,
                                @RequestParam("file") MultipartFile file,
                                @RequestParam(name = "is_cover", defaultValue = "false") boolean isCover) {
        return photoService.upload(user.id(), markerId, file, isCover);
    }

    /** GET /api/photos/file/{filename} —— 公开访问，前端 <img> 直接引用 */
    @GetMapping("/file/{filename}")
    public ResponseEntity<Resource> getFile(@PathVariable String filename) {
        Path path = photoService.resolvePhotoFile(filename);
        MediaType mediaType = MediaTypeFactory.getMediaType(filename)
                .orElse(MediaType.APPLICATION_OCTET_STREAM);
        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CACHE_CONTROL, "public, max-age=86400")
                .body(new FileSystemResource(path));
    }

    @PutMapping("/{photoId}/cover")
    public MessageResponse setCover(@AuthenticationPrincipal LoginUser user,
                                    @PathVariable Long photoId) {
        photoService.setCover(user.id(), photoId);
        return new MessageResponse("设置封面成功");
    }

    @DeleteMapping("/{photoId}")
    public MessageResponse delete(@AuthenticationPrincipal LoginUser user,
                                  @PathVariable Long photoId) {
        photoService.delete(user.id(), photoId);
        return new MessageResponse("删除成功");
    }
}
