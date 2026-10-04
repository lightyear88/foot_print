package com.trailmark.footprint.service;

import com.trailmark.footprint.common.ApiException;
import com.trailmark.footprint.config.AppProperties;
import com.trailmark.footprint.mapper.PhotoMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;

/**
 * 照片读取的路径穿越防护。
 *
 * <p>为什么不靠 HTTP 冒烟测试覆盖这一点：Tomcat 默认拒绝 URL 中的 {@code %2F}
 * （{@code ALLOW_ENCODED_SLASH} 关闭），
 * 这类请求在 URL 解析层就被 400 挡下，根本走不到 {@code resolvePhotoFile}。
 * 也就是说，冒烟测试里那条"路径穿越被拒绝"通过与否，反映的是容器的行为，
 * 而不是应用层校验是否真的生效。这里直接调用服务方法，把校验本身锁死。
 */
class PhotoServicePathTraversalTest {

    @TempDir
    Path uploadDir;

    private PhotoService photoService;

    @BeforeEach
    void setUp() {
        AppProperties props = new AppProperties();
        AppProperties.Upload upload = new AppProperties.Upload();
        upload.setDir(uploadDir.toString());
        props.setUpload(upload);

        photoService = new PhotoService(
                mock(PhotoMapper.class), mock(MarkerService.class), props);
    }

    @ParameterizedTest(name = "拒绝可疑文件名: [{0}]")
    @ValueSource(strings = {
            "../footprint.db",           // 最基础的上一级穿越
            "..%2F..%2Ffootprint.db",    // URL 编码的斜杠
            "....//footprint.db",        // 双写绕过
            "..\\..\\footprint.db",      // Windows 反斜杠
            "sub/dir.png",               // 任意子路径
            "sub\\dir.png",
            "/etc/passwd",               // 绝对路径
            "C:\\Windows\\win.ini",
            "..",
            "",
            "   "
    })
    @DisplayName("各种形式的路径穿越与非法文件名一律拒绝，且统一为 404 而不是 500")
    void rejectsSuspiciousFilenames(String filename) {
        assertThatThrownBy(() -> photoService.resolvePhotoFile(filename))
                .as("filename=[%s]", filename)
                .isInstanceOfSatisfying(ApiException.class, ex -> {
                    assertThat(ex.getStatus()).isEqualTo(HttpStatus.NOT_FOUND);
                    assertThat(ex.getMessage()).isEqualTo("照片不存在");
                });
    }

    @Test
    @DisplayName("正常文件名解析到上传目录内的真实文件")
    void resolvesNormalFilename() throws IOException {
        Path file = uploadDir.resolve("ok.png");
        Files.write(file, new byte[]{(byte) 0x89, 'P', 'N', 'G'});

        assertThat(photoService.resolvePhotoFile("ok.png"))
                .isEqualTo(file.toAbsolutePath().normalize());
    }

    @Test
    @DisplayName("文件不存在时返回 404 而不是 500")
    void rejectsMissingFile() {
        assertThatThrownBy(() -> photoService.resolvePhotoFile("ghost.png"))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
    }
}
