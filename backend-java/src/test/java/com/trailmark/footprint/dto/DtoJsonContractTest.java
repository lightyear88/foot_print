package com.trailmark.footprint.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.trailmark.footprint.dto.AdminDtos.ConfigUpdateRequest;
import com.trailmark.footprint.dto.AuthDtos.LoginRequest;
import com.trailmark.footprint.dto.AuthDtos.PasswordChangeRequest;
import com.trailmark.footprint.dto.AuthDtos.RegisterRequest;
import com.trailmark.footprint.dto.AuthDtos.TokenResponse;
import com.trailmark.footprint.dto.AuthDtos.UserResponse;
import com.trailmark.footprint.dto.CommonDtos.ItemsResponse;
import com.trailmark.footprint.dto.CommonDtos.NameValue;
import com.trailmark.footprint.dto.CommonDtos.PagedResponse;
import com.trailmark.footprint.dto.IoDtos.ExportRequest;
import com.trailmark.footprint.dto.IoDtos.ImportRequest;
import com.trailmark.footprint.dto.IoDtos.ImportResult;
import com.trailmark.footprint.dto.MarkerDtos.MarkerCreateRequest;
import com.trailmark.footprint.dto.MarkerDtos.MarkerResponse;
import com.trailmark.footprint.dto.MarkerDtos.MarkerSearchRequest;
import com.trailmark.footprint.dto.PhotoDtos.PhotoResponse;
import com.trailmark.footprint.dto.RegionDtos.RegionResponse;
import com.trailmark.footprint.dto.SearchDtos.SearchResult;
import com.trailmark.footprint.dto.StatsDtos.StatsResponse;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.SpringBootConfiguration;
import org.springframework.boot.test.autoconfigure.json.JsonTest;
import org.springframework.test.context.ContextConfiguration;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 接口契约测试：锁死 JSON 字段名。
 *
 * <p>前端 {@code types.ts} 与十余处 {@code res.data.xxx} 都按 snake_case 取值，
 * 字段名一旦变化，页面会静默地显示空白而不是报错 —— 属于最难排查的一类问题。
 * 这里把每个响应体的字段集合逐个断言出来，等于把接口契约固化进代码。
 *
 * <p>命名策略取自 {@code src/main/resources/application.yml} 的
 * {@code spring.jackson.property-naming-strategy}，因此断言的是真实生效的配置。
 */
@JsonTest
@ContextConfiguration(classes = DtoJsonContractTest.JsonSliceApplication.class)
class DtoJsonContractTest {

    /**
     * 测试专用的最小配置源。
     *
     * <p>不能直接用 {@link com.trailmark.footprint.FootprintApplication}：
     * 它上面的 {@code @MapperScan} 会把各个 MyBatis Mapper 注册成 Bean，
     * 而 JSON 切片测试并不加载 MyBatis 自动配置，导致
     * 「Property 'sqlSessionFactory' or 'sqlSessionTemplate' are required」启动失败。
     */
    @SpringBootConfiguration
    static class JsonSliceApplication {
    }

    @Autowired
    private ObjectMapper objectMapper;

    // ==================== 认证 ====================

    @Test
    @DisplayName("UserResponse 字段名：snake_case，含 is_admin / is_active")
    void userResponseFieldNames() throws Exception {
        UserResponse response = new UserResponse(
                1L, "admin@footprint.com", "管理员", "",
                true, false, LocalDateTime.of(2026, 6, 10, 7, 56, 41));

        JsonNode node = toJson(response);

        assertFields(node,
                "id", "email", "username", "avatar", "is_admin", "is_active", "created_at");
        assertThat(node.get("is_admin").asBoolean()).isTrue();
        assertThat(node.get("is_active").asBoolean()).isFalse();
    }

    @Test
    @DisplayName("TokenResponse 字段名：access_token / token_type")
    void tokenResponseFieldNames() throws Exception {
        TokenResponse response = new TokenResponse(
                "eyJhbGciOiJIUzI1NiJ9.x.y", "bearer",
                new UserResponse(1L, "a@b.com", "n", "", false, true, null));

        JsonNode node = toJson(response);

        assertFields(node, "access_token", "token_type", "user");
        assertThat(node.get("token_type").asText()).isEqualTo("bearer");
    }

    // ==================== 标记点 ====================

    @Test
    @DisplayName("MarkerResponse 字段名，含 photo_count")
    void markerResponseFieldNames() throws Exception {
        MarkerResponse response = new MarkerResponse(
                1L, 2L, "广州塔", 23.106388783188468, 113.32441011711589,
                "广东省", "广州市", "广州地标建筑", List.of("景点", "城市"),
                "camera", "2024-07-20",
                LocalDateTime.of(2026, 6, 10, 9, 16, 35),
                LocalDateTime.of(2026, 6, 10, 9, 16, 36),
                List.of(), 0);

        JsonNode node = toJson(response);

        assertFields(node,
                "id", "user_id", "name", "latitude", "longitude", "province", "city",
                "description", "tags", "icon_type", "visit_date",
                "created_at", "updated_at", "photos", "photo_count");
        assertThat(node.get("tags").isArray()).isTrue();
    }

    @Test
    @DisplayName("PhotoResponse 字段名，含 is_cover / marker_id / original_name / file_size")
    void photoResponseFieldNames() throws Exception {
        PhotoResponse response = new PhotoResponse(
                1L, 64L, "abc.png", "Snipaste.png", 243329L, true,
                LocalDateTime.of(2026, 6, 12, 7, 47, 53), "/api/photos/file/abc.png");

        JsonNode node = toJson(response);

        assertFields(node, "id", "marker_id", "filename", "original_name",
                "file_size", "is_cover", "uploaded_at", "url");
    }

    // ==================== 行政区 / 统计 ====================

    @Test
    @DisplayName("RegionResponse 字段名，含 center_lat / center_lng")
    void regionResponseFieldNames() throws Exception {
        RegionResponse response = new RegionResponse(
                1L, "510100", "成都市", "city", "#3498db", 30.65, 104.07,
                LocalDateTime.of(2026, 6, 10, 9, 0, 0));

        JsonNode node = toJson(response);

        assertFields(node, "id", "adcode", "name", "level", "color",
                "center_lat", "center_lng", "created_at");
    }

    @Test
    @DisplayName("StatsResponse 字段名，含 by_region / by_year / by_tag")
    void statsResponseFieldNames() throws Exception {
        StatsResponse response = new StatsResponse(
                3, 5, 0, 48, 1L,
                List.of(new NameValue("西南", 2)),
                List.of(new NameValue("2024", 30)),
                List.of(new NameValue("景点", 20)));

        JsonNode node = toJson(response);

        assertFields(node, "province_count", "city_count", "district_count",
                "marker_count", "photo_count", "by_region", "by_year", "by_tag");
        assertFields(node.get("by_region").get(0), "name", "value");
    }

    // ==================== 分页 / 列表 ====================

    @Test
    @DisplayName("PagedResponse 字段名，含 page_size / total_pages")
    void pagedResponseFieldNames() throws Exception {
        JsonNode node = toJson(PagedResponse.of(List.of("a"), 48, 1, 20));

        assertFields(node, "items", "total", "page", "page_size", "total_pages");
        assertThat(node.get("total_pages").asInt()).isEqualTo(3);
    }

    @Test
    @DisplayName("ItemsResponse 字段名：items / total")
    void itemsResponseFieldNames() throws Exception {
        assertFields(toJson(new ItemsResponse<>(List.of(), 0)), "items", "total");
    }

    // ==================== 导入导出 ====================

    @Test
    @DisplayName("ImportResult 字段名：markers_added / regions_added")
    void importResultFieldNames() throws Exception {
        assertFields(toJson(new ImportResult(12, 0)), "markers_added", "regions_added");
    }

    // ==================== 高德搜索 ====================

    @Test
    @DisplayName("SearchResult 字段名：coord_system；可选字段为空时被省略")
    void searchResultFieldNames() throws Exception {
        SearchDtos.PlaceItem item = new SearchDtos.PlaceItem(
                "广州塔", "广东省 · 广州市 · 海珠区", 23.1065, 113.3245,
                "广东省", "广州市", "attraction", 0.95, "amap",
                null, null, null);

        JsonNode node = toJson(SearchResult.fresh(List.of(item)));

        assertFields(node, "items", "cached", "source", "coord_system");
        assertThat(node.get("coord_system").asText()).isEqualTo("GCJ-02");

        JsonNode first = node.get("items").get(0);
        // photo / rating / keytag 为 null 时必须不出现，模拟 Python 版「仅在有值时写 key」的行为
        assertFields(first, "name", "display", "lat", "lng", "province",
                "city", "category", "confidence", "source");
    }

    // ==================== 请求体反序列化 ====================

    @Test
    @DisplayName("MarkerCreateRequest 能从 snake_case 请求体正确绑定")
    void markerCreateRequestBindsSnakeCase() throws Exception {
        String json = """
                {"name":"广州塔","latitude":23.1,"longitude":113.3,
                 "province":"广东省","city":"广州市","description":"d",
                 "tags":["景点"],"icon_type":"camera","visit_date":"2024-07-20"}
                """;

        MarkerCreateRequest request = objectMapper.readValue(json, MarkerCreateRequest.class);

        assertThat(request.name()).isEqualTo("广州塔");
        assertThat(request.iconType()).isEqualTo("camera");
        assertThat(request.visitDate()).isEqualTo("2024-07-20");
        assertThat(request.tags()).containsExactly("景点");
    }

    @Test
    @DisplayName("MarkerSearchRequest 能从 snake_case 请求体正确绑定")
    void markerSearchRequestBindsSnakeCase() throws Exception {
        String json = """
                {"keyword":"塔","visit_year":2024,"page":1,"page_size":50}
                """;

        MarkerSearchRequest request = objectMapper.readValue(json, MarkerSearchRequest.class);

        assertThat(request.keyword()).isEqualTo("塔");
        assertThat(request.visitYear()).isEqualTo(2024);
        assertThat(request.pageSize()).isEqualTo(50);
    }

    @Test
    @DisplayName("PasswordChangeRequest 能从 old_password / new_password 绑定")
    void passwordChangeRequestBindsSnakeCase() throws Exception {
        PasswordChangeRequest request = objectMapper.readValue(
                "{\"old_password\":\"admin123\",\"new_password\":\"newpass123\"}",
                PasswordChangeRequest.class);

        assertThat(request.oldPassword()).isEqualTo("admin123");
        assertThat(request.newPassword()).isEqualTo("newpass123");
    }

    @Test
    @DisplayName("ConfigUpdateRequest 能从 snake_case 绑定，未提交字段为 null")
    void configUpdateRequestBindsSnakeCase() throws Exception {
        ConfigUpdateRequest request = objectMapper.readValue(
                "{\"cluster_radius\":80,\"enable_import_export\":false}",
                ConfigUpdateRequest.class);

        assertThat(request.clusterRadius()).isEqualTo(80);
        assertThat(request.enableImportExport()).isFalse();
        // 未提交的字段保持 null，语义等价于 Python 的 model_dump(exclude_unset=True)
        assertThat(request.maxUploadSizeMb()).isNull();
        assertThat(request.enableThirdPartyLogin()).isNull();
    }

    @Test
    @DisplayName("ImportRequest / ExportRequest 能绑定 parse_to_regions / export_type")
    void importExportRequestsBindSnakeCase() throws Exception {
        ImportRequest importRequest = objectMapper.readValue(
                "{\"format\":\"geojson\",\"content\":\"{}\",\"parse_to_regions\":true}",
                ImportRequest.class);
        assertThat(importRequest.parseToRegions()).isTrue();

        ExportRequest exportRequest = objectMapper.readValue(
                "{\"format\":\"csv\",\"export_type\":\"markers\"}", ExportRequest.class);
        assertThat(exportRequest.exportType()).isEqualTo("markers");
    }

    @Test
    @DisplayName("登录请求体按 email / password 绑定")
    void loginRequestBinds() throws Exception {
        LoginRequest request = objectMapper.readValue(
                "{\"email\":\"admin@footprint.com\",\"password\":\"admin123\"}", LoginRequest.class);

        assertThat(request.email()).isEqualTo("admin@footprint.com");
        assertThat(request.password()).isEqualTo("admin123");
    }

    @Test
    @DisplayName("注册请求体按 email / username / password 绑定")
    void registerRequestBinds() throws Exception {
        RegisterRequest request = objectMapper.readValue(
                "{\"email\":\"a@b.com\",\"username\":\"秋水\",\"password\":\"secret1\"}",
                RegisterRequest.class);

        assertThat(request.username()).isEqualTo("秋水");
    }

    // ==================== 工具 ====================

    private JsonNode toJson(Object value) throws Exception {
        return objectMapper.readTree(objectMapper.writeValueAsString(value));
    }

    /** 断言 JSON 对象的字段集合恰好等于期望集合（不允许多、不允许少） */
    private void assertFields(JsonNode node, String... expected) {
        List<String> actual = new ArrayList<>();
        node.fieldNames().forEachRemaining(actual::add);
        assertThat(actual).containsExactlyInAnyOrder(expected);
    }
}
