package com.trailmark.footprint.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** 用户标记的足迹行政区 */
@Data
@TableName("regions")
public class Region {

    @TableId(type = IdType.AUTO)
    private Long id;

    @TableField("user_id")
    private Long userId;

    /** 行政区划代码 */
    private String adcode;

    private String name;

    /** province / city / district */
    private String level;

    private String color;

    @TableField("center_lat")
    private Double centerLat;

    @TableField("center_lng")
    private Double centerLng;

    @TableField("created_at")
    private LocalDateTime createdAt;
}
