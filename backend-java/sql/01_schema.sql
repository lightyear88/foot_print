-- ============================================================
-- 履痕 TrailMark —— MySQL 8 建表脚本
--
-- 由 SQLAlchemy 模型（backend/models.py）迁移而来，表结构与语义保持一致。
-- 执行方式：
--   mysql -u root -p < sql/01_schema.sql
--
-- 与 SQLite 原版的差异（均为必要调整，对外接口不受影响）：
--   1. system_config.key / value 在 MySQL 8 中为保留字与非保留关键字，
--      列名改为 config_key / config_value，避免每处查询都要反引号转义。
--   2. 时间列统一为 DATETIME(6)，保留微秒精度，与 SQLite 原值一一对应。
--   3. tags 使用原生 JSON 类型（SQLite 只是把 JSON 当文本存）。
--   4. 补充了索引：markers(user_id)、photos(marker_id, is_cover, uploaded_at)、
--      operation_logs(created_at)，对应原版 SQLAlchemy index=True 的声明。
-- ============================================================

CREATE DATABASE IF NOT EXISTS `footprint`
    DEFAULT CHARACTER SET utf8mb4
    COLLATE utf8mb4_general_ci;

USE `footprint`;

-- 存在外键依赖，删除顺序从子表到父表
DROP TABLE IF EXISTS `photos`;
DROP TABLE IF EXISTS `regions`;
DROP TABLE IF EXISTS `operation_logs`;
DROP TABLE IF EXISTS `markers`;
DROP TABLE IF EXISTS `system_config`;
DROP TABLE IF EXISTS `users`;

-- ------------------------------------------------------------
-- 用户
-- ------------------------------------------------------------
CREATE TABLE `users` (
    `id`            BIGINT       NOT NULL AUTO_INCREMENT,
    `email`         VARCHAR(255) NOT NULL COMMENT '登录邮箱',
    `username`      VARCHAR(100) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL COMMENT 'bcrypt 哈希，与 Python 版共用',
    `avatar`        VARCHAR(500)          DEFAULT '',
    `is_admin`      TINYINT(1)   NOT NULL DEFAULT 0,
    `is_active`     TINYINT(1)   NOT NULL DEFAULT 1,
    `created_at`    DATETIME(6)  NULL COMMENT 'UTC 时间',
    `updated_at`    DATETIME(6)  NULL COMMENT 'UTC 时间',
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_users_email` (`email`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci COMMENT = '用户';

-- ------------------------------------------------------------
-- 地点标记
-- latitude / longitude 一律以 WGS-84 存储，对外输出时转为 GCJ-02
-- ------------------------------------------------------------
CREATE TABLE `markers` (
    `id`          BIGINT       NOT NULL AUTO_INCREMENT,
    `user_id`     BIGINT       NOT NULL,
    `name`        VARCHAR(200) NOT NULL,
    `latitude`    DOUBLE       NOT NULL COMMENT 'WGS-84 纬度',
    `longitude`   DOUBLE       NOT NULL COMMENT 'WGS-84 经度',
    `province`    VARCHAR(50)           DEFAULT '' COMMENT '四川省 / 广东省 等',
    `city`        VARCHAR(50)           DEFAULT '' COMMENT '成都市 / 广州市 等',
    `description` TEXT,
    `tags`        JSON         NULL COMMENT 'JSON 数组，如 ["景点","自然"]',
    `icon_type`   VARCHAR(50)           DEFAULT 'default',
    `visit_date`  VARCHAR(20)           DEFAULT '' COMMENT 'yyyy-MM-dd',
    `created_at`  DATETIME(6)  NULL,
    `updated_at`  DATETIME(6)  NULL,
    PRIMARY KEY (`id`),
    KEY `idx_markers_user_id` (`user_id`),
    KEY `idx_markers_user_updated` (`user_id`, `updated_at`),
    CONSTRAINT `fk_markers_user` FOREIGN KEY (`user_id`)
        REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci COMMENT = '地点标记';

-- ------------------------------------------------------------
-- 照片
-- ------------------------------------------------------------
CREATE TABLE `photos` (
    `id`            BIGINT       NOT NULL AUTO_INCREMENT,
    `marker_id`     BIGINT       NOT NULL,
    `filename`      VARCHAR(255) NOT NULL COMMENT '存储文件名（uuid + 扩展名）',
    `original_name` VARCHAR(255)          DEFAULT '' COMMENT '上传时的原始文件名',
    `file_size`     BIGINT                DEFAULT 0 COMMENT '字节',
    `is_cover`      TINYINT(1)   NOT NULL DEFAULT 0,
    `uploaded_at`   DATETIME(6)  NULL,
    PRIMARY KEY (`id`),
    -- 覆盖「按标记点取照片、封面优先、按上传时间倒序」这一主要查询
    KEY `idx_photos_marker_cover` (`marker_id`, `is_cover`, `uploaded_at`),
    CONSTRAINT `fk_photos_marker` FOREIGN KEY (`marker_id`)
        REFERENCES `markers` (`id`) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci COMMENT = '标记点照片';

-- ------------------------------------------------------------
-- 足迹行政区
-- ------------------------------------------------------------
CREATE TABLE `regions` (
    `id`         BIGINT       NOT NULL AUTO_INCREMENT,
    `user_id`    BIGINT       NOT NULL,
    `adcode`     VARCHAR(20)  NOT NULL COMMENT '行政区划代码',
    `name`       VARCHAR(100) NOT NULL,
    `level`      VARCHAR(10)  NOT NULL COMMENT 'province / city / district',
    `color`      VARCHAR(20)           DEFAULT '#3498db',
    `center_lat` DOUBLE       NULL,
    `center_lng` DOUBLE       NULL,
    `created_at` DATETIME(6)  NULL,
    PRIMARY KEY (`id`),
    -- 对应 Python 版「同一用户同一 adcode 只能标记一次」的业务约束，
    -- 从应用层校验升级为数据库层保证
    UNIQUE KEY `uk_regions_user_adcode` (`user_id`, `adcode`),
    CONSTRAINT `fk_regions_user` FOREIGN KEY (`user_id`)
        REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci COMMENT = '足迹行政区';

-- ------------------------------------------------------------
-- 系统配置
-- ------------------------------------------------------------
CREATE TABLE `system_config` (
    `id`           BIGINT       NOT NULL AUTO_INCREMENT,
    `config_key`   VARCHAR(100) NOT NULL,
    `config_value` TEXT,
    `description`  VARCHAR(255)          DEFAULT '',
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_system_config_key` (`config_key`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci COMMENT = '系统配置';

-- ------------------------------------------------------------
-- 操作日志
-- ------------------------------------------------------------
CREATE TABLE `operation_logs` (
    `id`         BIGINT       NOT NULL AUTO_INCREMENT,
    `user_id`    BIGINT       NULL,
    `username`   VARCHAR(100)          DEFAULT '',
    `action`     VARCHAR(100) NOT NULL,
    `detail`     TEXT,
    `ip_address` VARCHAR(50)           DEFAULT '',
    `created_at` DATETIME(6)  NULL,
    PRIMARY KEY (`id`),
    KEY `idx_oplogs_created_at` (`created_at`),
    KEY `idx_oplogs_user_id` (`user_id`),
    CONSTRAINT `fk_oplogs_user` FOREIGN KEY (`user_id`)
        REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci COMMENT = '操作日志';
