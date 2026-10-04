package com.trailmark.footprint.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 地点标记。
 *
 * <p>注意：{@code latitude}/{@code longitude} 一律以 <b>WGS-84</b> 存储，
 * 对外输出时由 Service 层转换为 GCJ-02。
 */
@Data
@TableName("markers")
public class Marker {

    @TableId(type = IdType.AUTO)
    private Long id;

    @TableField("user_id")
    private Long userId;

    private String name;

    /** WGS-84 纬度 */
    private Double latitude;

    /** WGS-84 经度 */
    private Double longitude;

    /** 省：四川省 / 广东省 … */
    private String province;

    /** 市：成都市 / 广州市 … */
    private String city;

    private String description;

    /** JSON 数组文本，如 ["景点","自然"]。MySQL 中为 JSON 列，此处按字符串读写 */
    private String tags;

    @TableField("icon_type")
    private String iconType;

    /** "2024-01-15" */
    @TableField("visit_date")
    private String visitDate;

    @TableField("created_at")
    private LocalDateTime createdAt;

    @TableField("updated_at")
    private LocalDateTime updatedAt;
}
