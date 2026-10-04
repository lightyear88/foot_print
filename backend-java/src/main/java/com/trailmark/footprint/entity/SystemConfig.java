package com.trailmark.footprint.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

/**
 * 系统配置。
 *
 * <p>{@code key} / {@code value} 在 MySQL 8 中分别是保留字与非保留关键字，
 * 为避免每处查询都要反引号转义，数据库列名改为 {@code config_key} / {@code config_value}。
 * 对外 JSON 结构不受影响（GET /api/admin/config 仍返回 {配置键: 配置值} 扁平映射）。
 */
@Data
@TableName("system_config")
public class SystemConfig {

    @TableId(type = IdType.AUTO)
    private Long id;

    @TableField("config_key")
    private String configKey;

    @TableField("config_value")
    private String configValue;

    private String description;
}
