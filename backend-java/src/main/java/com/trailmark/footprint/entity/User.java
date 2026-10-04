package com.trailmark.footprint.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** 用户 */
@Data
@TableName("users")
public class User {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String email;

    private String username;

    /** bcrypt 哈希，与 Python 版共用（$2b$ 前缀，Spring 的 BCryptPasswordEncoder 可直接校验） */
    @TableField("password_hash")
    private String passwordHash;

    private String avatar;

    @TableField("is_admin")
    private Boolean isAdmin;

    @TableField("is_active")
    private Boolean isActive;

    @TableField("created_at")
    private LocalDateTime createdAt;

    @TableField("updated_at")
    private LocalDateTime updatedAt;
}
