package com.trailmark.footprint.config;

import com.trailmark.footprint.entity.SystemConfig;
import com.trailmark.footprint.entity.User;
import com.trailmark.footprint.mapper.SystemConfigMapper;
import com.trailmark.footprint.mapper.UserMapper;
import com.trailmark.footprint.util.Times;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.dao.DataAccessException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 启动初始化，对应 Python 版 FastAPI 的 {@code lifespan}：
 * 建上传目录、校验表结构、初始化默认管理员与系统配置。
 *
 * <p>与 Python 版的差异：不再调用 {@code Base.metadata.create_all} 自动建表。
 * 生产级做法是显式执行 SQL 迁移脚本（见 {@code sql/01_schema.sql}），
 * 表结构缺失时启动即失败并给出明确指引，而不是静默建出一张可能与预期不一致的表。
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class DataInitializer implements ApplicationRunner {

    private static final String DEFAULT_ADMIN_EMAIL = "admin@footprint.com";
    private static final String DEFAULT_ADMIN_USERNAME = "管理员";
    private static final String DEFAULT_ADMIN_PASSWORD = "admin123";

    private final AppProperties props;
    private final UserMapper userMapper;
    private final SystemConfigMapper systemConfigMapper;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(ApplicationArguments args) {
        ensureUploadDir();
        verifySchema();
        initDefaultAdmin();
        initDefaultConfig();
    }

    private void ensureUploadDir() {
        Path dir = Paths.get(props.getUpload().getDir()).toAbsolutePath().normalize();
        try {
            Files.createDirectories(dir);
            log.info("照片存储目录：{}", dir);
        } catch (IOException ex) {
            throw new IllegalStateException("无法创建照片存储目录: " + dir, ex);
        }
    }

    private void verifySchema() {
        try {
            userMapper.selectCount(null);
        } catch (DataAccessException ex) {
            SQLException sqlEx = findSqlException(ex);
            if (sqlEx != null) {
                logActionableHint(sqlEx);
            }
            throw ex;
        }
    }

    /**
     * 把底层 SQL 错误翻译成可操作的提示。
     *
     * <p>这里原先笼统地提示"表结构未初始化"，但连接层面的故障（密码错、库不存在、
     * 服务没启动）同样会落到这个 catch 分支 —— 明明该改密码却让人去执行建表脚本，
     * 排查方向直接跑偏。改为按 MySQL 错误码分流。
     */
    private void logActionableHint(SQLException sqlEx) {
        int code = sqlEx.getErrorCode();
        String hint;
        if (code == 1045 || code == 1044) {
            hint = """
                    数据库拒绝连接：凭据错误或权限不足（MySQL 错误码 %d）。
                    检查 src/main/resources/application-local.yml 里的 username / password；
                    该文件不存在时密码默认为空，也会触发此错误。
                    也可以设置环境变量 $env:DB_PASSWORD 后重试。""".formatted(code);
        } else if (code == 1049) {
            hint = """
                    数据库 footprint 不存在（MySQL 错误码 1049）。
                    先建库：
                        mysql -u root -p < sql/01_schema.sql""";
        } else if (code == 1146) {
            hint = """
                    数据表尚未创建（MySQL 错误码 1146），表结构未初始化。
                    执行建表脚本：
                        mysql -u root -p < sql/01_schema.sql
                    需要迁移 Python 版存量数据时，再执行：
                        mysql -u root -p footprint < sql/02_data.sql""";
        } else if (code == 0) {
            hint = """
                    无法建立到 MySQL 的连接（%s）。
                    确认 MySQL 服务已启动、地址端口正确、防火墙未拦截。""".formatted(sqlEx.getMessage());
        } else {
            hint = "数据库访问失败（MySQL 错误码 " + code + "）：" + sqlEx.getMessage();
        }
        log.error("""

                ==========================================================
                {}
                ==========================================================
                """, hint);
    }

    /** 沿异常链向下找第一个 SQLException，驱动层的错误码在它身上 */
    private static SQLException findSqlException(Throwable throwable) {
        Throwable cursor = throwable;
        while (cursor != null) {
            if (cursor instanceof SQLException sqlEx) {
                return sqlEx;
            }
            cursor = cursor.getCause();
        }
        return null;
    }

    private void initDefaultAdmin() {
        Long exists = userMapper.selectCount(
                Wrappers.<User>lambdaQuery().eq(User::getEmail, DEFAULT_ADMIN_EMAIL));
        if (exists != null && exists > 0) {
            return;
        }
        User admin = new User();
        admin.setEmail(DEFAULT_ADMIN_EMAIL);
        admin.setUsername(DEFAULT_ADMIN_USERNAME);
        admin.setPasswordHash(passwordEncoder.encode(DEFAULT_ADMIN_PASSWORD));
        admin.setAvatar("");
        admin.setIsAdmin(true);
        admin.setIsActive(true);
        admin.setCreatedAt(Times.nowUtc());
        admin.setUpdatedAt(Times.nowUtc());
        userMapper.insert(admin);
        log.info("已创建默认管理员账户：{} / {}", DEFAULT_ADMIN_EMAIL, DEFAULT_ADMIN_PASSWORD);
    }

    private void initDefaultConfig() {
        // 用 LinkedHashMap 保证写入顺序稳定，便于对照
        Map<String, String> defaults = new LinkedHashMap<>();
        defaults.put("cluster_radius", "50");
        defaults.put("max_upload_size_mb", "10");
        defaults.put("enable_import_export", "true");
        defaults.put("enable_third_party_login", "false");

        for (Map.Entry<String, String> entry : defaults.entrySet()) {
            Long exists = systemConfigMapper.selectCount(
                    Wrappers.<SystemConfig>lambdaQuery().eq(SystemConfig::getConfigKey, entry.getKey()));
            if (exists != null && exists > 0) {
                continue;
            }
            SystemConfig config = new SystemConfig();
            config.setConfigKey(entry.getKey());
            config.setConfigValue(entry.getValue());
            config.setDescription("系统配置: " + entry.getKey());
            systemConfigMapper.insert(config);
        }
    }
}
