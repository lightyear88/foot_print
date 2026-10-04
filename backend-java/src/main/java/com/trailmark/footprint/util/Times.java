package com.trailmark.footprint.util;

import java.time.LocalDateTime;
import java.time.ZoneOffset;

/**
 * 时间工具。
 *
 * <p>数据库中的时间统一使用 <b>UTC</b>：Python 版用的是 {@code datetime.utcnow()}（naive UTC），
 * 存量数据也是按此时区写入的。Java 侧沿用同一约定，避免迁移后新旧数据出现 8 小时错位。
 */
public final class Times {

    private Times() {
    }

    /** 当前 UTC 时间 */
    public static LocalDateTime nowUtc() {
        return LocalDateTime.now(ZoneOffset.UTC);
    }
}
