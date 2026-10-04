package com.trailmark.footprint.config;

import com.baomidou.mybatisplus.annotation.DbType;
import com.baomidou.mybatisplus.extension.plugins.MybatisPlusInterceptor;
import com.baomidou.mybatisplus.extension.plugins.inner.PaginationInnerInterceptor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** MyBatis-Plus 插件配置 */
@Configuration
public class MybatisPlusConfig {

    /**
     * 分页插件。
     *
     * <p>MyBatis-Plus 3.5.9 起 JSqlParser 被拆到独立的 {@code mybatis-plus-jsqlparser} 依赖，
     * 若遗漏该依赖，这里会在启动时抛 ClassNotFoundException。
     */
    @Bean
    public MybatisPlusInterceptor mybatisPlusInterceptor() {
        MybatisPlusInterceptor interceptor = new MybatisPlusInterceptor();
        PaginationInnerInterceptor pagination = new PaginationInnerInterceptor(DbType.MYSQL);
        // 单页上限，防止前端传入超大 page_size
        pagination.setMaxLimit(200L);
        interceptor.addInnerInterceptor(pagination);
        return interceptor;
    }
}
