package com.trailmark.footprint.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** 标记点关联的照片 */
@Data
@TableName("photos")
public class Photo {

    @TableId(type = IdType.AUTO)
    private Long id;

    @TableField("marker_id")
    private Long markerId;

    /** 存储文件名（UUID + 扩展名） */
    private String filename;

    @TableField("original_name")
    private String originalName;

    @TableField("file_size")
    private Long fileSize;

    @TableField("is_cover")
    private Boolean isCover;

    @TableField("uploaded_at")
    private LocalDateTime uploadedAt;
}
