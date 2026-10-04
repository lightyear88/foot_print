package com.trailmark.footprint.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.trailmark.footprint.common.ApiException;
import com.trailmark.footprint.config.AppProperties;
import com.trailmark.footprint.dto.SearchDtos.PlaceItem;
import com.trailmark.footprint.dto.SearchDtos.SearchResult;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 高德地图 POI 搜索。
 *
 * <p>高德全线产品使用 GCJ-02，与前端瓦片一致，无需坐标转换。
 *
 * <p>带进程内缓存：高德个人 key 有 QPS 与日调用量限制，
 * 命中结果缓存 1 小时，空结果只缓存 60 秒（避免手误输入把「查不到」也缓存一整天）。
 */
@Slf4j
@Service
public class AmapSearchService {

    /** 明显与旅行足迹无关的 POI 类型码前缀：公交站 / 停车场 / 厕所 / 加油站 / 收费站 */
    private static final Map<String, Boolean> EXCLUDE_PREFIXES = Map.of(
            "150700", true, "150900", true, "200300", true, "080200", true, "170300", true);

    private static final int MAX_RESULTS = 12;

    private final AppProperties props;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;
    private final Map<String, CacheEntry> cache = new ConcurrentHashMap<>();

    public AmapSearchService(AppProperties props, ObjectMapper objectMapper) {
        this.props = props;
        this.objectMapper = objectMapper;

        Duration timeout = Duration.ofMillis(props.getAmap().getTimeoutMs());
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(timeout);
        factory.setReadTimeout(timeout);

        this.restClient = RestClient.builder()
                .requestFactory(factory)
                .defaultHeader(HttpHeaders.USER_AGENT, "FootprintTracker/1.0")
                .build();
    }

    /** GET /api/search/places?q= */
    public SearchResult search(String query) {
        if (!StringUtils.hasText(query)) {
            return SearchResult.fresh(List.of());
        }
        requireConfigured();
        String keyword = query.trim();
        String cacheKey = keyword.toLowerCase(Locale.ROOT);
        long now = System.currentTimeMillis();

        CacheEntry entry = cache.get(cacheKey);
        if (entry != null) {
            long ttlSeconds = entry.items().isEmpty()
                    ? props.getAmap().getCacheEmptyTtlSeconds()
                    : props.getAmap().getCacheTtlSeconds();
            if (now - entry.timestamp() < ttlSeconds * 1000L) {
                return SearchResult.cached(entry.items());
            }
        }

        List<PlaceItem> items = fetch(keyword);
        cache.put(cacheKey, new CacheEntry(now, items));
        return SearchResult.fresh(items);
    }

    /**
     * 未配置高德 key 时明确报错，而不是拿着空 key 去请求、拿回一个语焉不详的
     * {@code INVALID_USER_KEY}。仓库里不提供默认 key（会泄露到公开仓库），
     * 因此从环境变量 {@code AMAP_KEY} 或 {@code application-local.yml} 注入。
     */
    private void requireConfigured() {
        if (StringUtils.hasText(props.getAmap().getKey())) {
            return;
        }
        log.warn("[Amap] 未配置高德 API key，地点搜索不可用。"
                + "请设置环境变量 AMAP_KEY，或在 application-local.yml 里写入 app.amap.key");
        throw ApiException.serviceUnavailable(
                "地点搜索未配置高德 API key，请设置环境变量 AMAP_KEY 后重启服务");
    }

    private List<PlaceItem> fetch(String keyword) {
        try {
            URI uri = UriComponentsBuilder.fromUriString(props.getAmap().getSearchUrl())
                    .queryParam("keywords", keyword)
                    .queryParam("output", "JSON")
                    .queryParam("key", props.getAmap().getKey())
                    .queryParam("offset", 25)
                    .queryParam("page", 1)
                    .queryParam("extensions", "base")
                    .build()
                    .encode(StandardCharsets.UTF_8)
                    .toUri();

            String body = restClient.get()
                    .uri(uri)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .body(String.class);

            if (!StringUtils.hasText(body)) {
                return List.of();
            }
            JsonNode root = objectMapper.readTree(body);
            if (!"1".equals(root.path("status").asText())) {
                log.warn("[Amap] 接口返回异常状态: {}", root.path("info").asText(""));
                return List.of();
            }
            JsonNode pois = root.path("pois");
            if (!pois.isArray()) {
                return List.of();
            }
            return convert(pois, keyword);
        } catch (Exception ex) {
            // 搜索失败不应该把页面卡住，退化为空结果由前端提示
            log.warn("[Amap] 搜索失败: {}", ex.getMessage());
            return List.of();
        }
    }

    private List<PlaceItem> convert(JsonNode pois, String query) {
        List<JsonNode> raw = new ArrayList<>();
        pois.forEach(raw::add);

        List<PlaceItem> results = new ArrayList<>();
        for (JsonNode poi : filterRelevant(raw)) {
            String location = poi.path("location").asText("");
            if (!location.contains(",")) {
                continue;
            }
            String[] coords = location.split(",", 2);
            double lng;
            double lat;
            try {
                lng = Double.parseDouble(coords[0]);
                lat = Double.parseDouble(coords[1]);
            } catch (NumberFormatException ex) {
                continue;
            }

            String name = poi.path("name").asText("");
            String province = poi.path("pname").asText("");
            String city = poi.path("cityname").asText("");
            String district = poi.path("adname").asText("");
            String address = poi.path("address").asText("");

            String typecode = poi.path("typecode").asText("");
            String typeName = poi.path("type").asText("");
            Category category = classify(typecode, typeName);
            double confidence = category.confidence();

            // 名称与查询词完全一致时提升置信度，其次按包含关系小幅提升
            if (name.equals(query)) {
                confidence = Math.min(1.0, confidence + 0.1);
            } else if (query.length() >= 2 && name.contains(query)) {
                confidence = Math.min(1.0, confidence + 0.05);
            }

            results.add(new PlaceItem(
                    name,
                    display(province, city, district, address, name),
                    lat,
                    lng,
                    province,
                    city,
                    category.name(),
                    round2(confidence),
                    "amap",
                    firstPhotoUrl(poi),
                    rating(poi),
                    emptyToNull(poi.path("keytag").asText(""))
            ));
        }

        results.sort(Comparator.comparingDouble(PlaceItem::confidence).reversed());
        return results.size() > MAX_RESULTS ? new ArrayList<>(results.subList(0, MAX_RESULTS)) : results;
    }

    /** 拼装展示文本：省 · 市 · 区 · 详细地址，省市同名时只保留一个 */
    private String display(String province, String city, String district, String address, String fallback) {
        List<String> parts = new ArrayList<>(4);
        if (StringUtils.hasText(province)) {
            parts.add(province);
        }
        if (StringUtils.hasText(city) && !city.equals(province)) {
            parts.add(city);
        }
        if (StringUtils.hasText(district)) {
            parts.add(district);
        }
        if (StringUtils.hasText(address)) {
            parts.add(address);
        }
        return parts.isEmpty() ? fallback : String.join(" · ", parts);
    }

    /**
     * 仅在结果较多时过滤掉无关 POI。
     *
     * <p>结果本身很少（≤6）说明用户搜的就是个冷门词，此时宁可全展示也不要做过滤。
     * 过滤后剩余不足 3 条时同样回退到未过滤结果。
     */
    private List<JsonNode> filterRelevant(List<JsonNode> pois) {
        if (pois.size() <= 6) {
            return pois;
        }
        List<JsonNode> filtered = pois.stream()
                .filter(poi -> {
                    String code = poi.path("typecode").asText("");
                    return !EXCLUDE_PREFIXES.containsKey(code.length() >= 6 ? code.substring(0, 6) : code);
                })
                .toList();
        return filtered.size() < 3 ? pois : filtered;
    }

    /**
     * 按高德 typecode 归类。
     *
     * <p>前两位代表大类：11 风景名胜、19 地名地址、10 住宿、05 餐饮、
     * 15 交通设施、06 购物、14 科教文化、07 生活服务。
     */
    private Category classify(String typecode, String typeName) {
        String code = typecode == null ? "" : typecode;
        String prefix = code.length() >= 2 ? code.substring(0, 2) : "";
        String type = typeName == null ? "" : typeName;

        switch (prefix) {
            case "11":
                return new Category("attraction", 0.95);
            case "10":
                return new Category("building", 0.75);
            case "05":
                return new Category("place", 0.65);
            case "15":
                if (containsAny(type, "火车站", "机场", "高铁")) {
                    return new Category("building", 0.72);
                }
                return new Category("place", 0.55);
            case "06":
                return new Category("place", 0.6);
            case "14":
                if (containsAny(type, "博物馆", "展览馆", "纪念馆")) {
                    return new Category("attraction", 0.8);
                }
                return new Category("building", 0.7);
            case "07":
                return new Category("other", 0.5);
            default:
                break;
        }

        // 自然地名：山 / 峰 / 峡 / 湖 / 岛 / 草原 …
        if (code.startsWith("1902") || code.startsWith("1903") || code.startsWith("1904")) {
            return new Category("attraction", 0.92);
        }
        // 热点地名（商圈、地标区域）
        if (code.startsWith("1907")) {
            return new Category("place", 0.78);
        }
        // 行政区划
        if (code.startsWith("1901")) {
            return new Category("city", 0.85);
        }
        return new Category("other", 0.5);
    }

    private boolean containsAny(String text, String... keywords) {
        for (String keyword : keywords) {
            if (text.contains(keyword)) {
                return true;
            }
        }
        return false;
    }

    private String firstPhotoUrl(JsonNode poi) {
        JsonNode photos = poi.path("photos");
        if (photos.isArray() && !photos.isEmpty()) {
            String url = photos.get(0).path("url").asText("");
            return StringUtils.hasText(url) ? url : null;
        }
        return null;
    }

    private Double rating(JsonNode poi) {
        JsonNode bizExt = poi.path("biz_ext");
        if (bizExt.isMissingNode() || bizExt.isNull()) {
            return null;
        }
        String raw = bizExt.path("rating").asText("");
        if (!StringUtils.hasText(raw)) {
            return null;
        }
        try {
            return Double.valueOf(raw);
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    private String emptyToNull(String value) {
        return StringUtils.hasText(value) ? value : null;
    }

    private record CacheEntry(long timestamp, List<PlaceItem> items) {
    }

    private record Category(String name, double confidence) {
    }
}
