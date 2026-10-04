package com.trailmark.footprint.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.trailmark.footprint.common.ApiException;
import com.trailmark.footprint.dto.IoDtos.ImportResult;
import com.trailmark.footprint.entity.Marker;
import com.trailmark.footprint.mapper.MarkerMapper;
import com.trailmark.footprint.util.Times;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;
import org.xml.sax.InputSource;

import javax.xml.parsers.DocumentBuilder;
import javax.xml.parsers.DocumentBuilderFactory;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * 数据导入导出：GeoJSON / KML / GPX。
 *
 * <p>坐标说明：这三种格式均为 WGS-84，而数据库本身就存 WGS-84，
 * 因此导入导出都不需要坐标转换，与 Python 版行为一致。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ImportExportService {

    private static final String KML_NS = "http://www.opengis.net/kml/2.2";
    private static final String GPX_NS = "http://www.topografix.com/GPX/1/1";

    private static final String CSV_HEADER = "名称,纬度,经度,描述,标签,访问日期,图标类型";

    private final MarkerMapper markerMapper;
    private final ObjectMapper objectMapper;

    /** 导出结果 */
    public record ExportPayload(byte[] content, String mediaType, String filename) {
    }

    // ==================== 导入 ====================

    /** POST /api/io/import */
    @Transactional
    public ImportResult importData(Long userId, String format, String content, boolean parseToRegions) {
        try {
            return switch (format) {
                case "geojson" -> importGeoJson(userId, content);
                case "kml" -> importKml(userId, content);
                case "gpx" -> importGpx(userId, content);
                default -> throw ApiException.badRequest("不支持的格式");
            };
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            // 回滚由 @Transactional 完成
            throw ApiException.badRequest("导入失败: " + ex.getMessage());
        }
    }

    private ImportResult importGeoJson(Long userId, String content) throws Exception {
        JsonNode root = objectMapper.readTree(content);

        List<JsonNode> features = new ArrayList<>();
        JsonNode featuresNode = root.path("features");
        if (featuresNode.isArray() && !featuresNode.isEmpty()) {
            featuresNode.forEach(features::add);
        } else if ("Feature".equals(root.path("type").asText())) {
            features = List.of(root);
        }

        int added = 0;
        for (JsonNode feature : features) {
            JsonNode geometry = feature.path("geometry");
            // 与 Python 版一致：只有 Point 会生成标记点，其余几何类型跳过
            if (!"Point".equals(geometry.path("type").asText())) {
                continue;
            }
            JsonNode coordinates = geometry.path("coordinates");
            if (!coordinates.isArray() || coordinates.size() < 2) {
                continue;
            }

            JsonNode properties = feature.path("properties");
            Marker marker = newMarker(userId);
            marker.setName(textOrDefault(properties.path("name"), "导入点"));
            marker.setLongitude(coordinates.get(0).asDouble());
            marker.setLatitude(coordinates.get(1).asDouble());
            marker.setDescription(textOrDefault(properties.path("description"), ""));
            marker.setTags(readTagsFromProperties(properties.path("tags")));
            marker.setVisitDate(textOrDefault(properties.path("visit_date"), ""));
            markerMapper.insert(marker);
            added++;
        }
        return new ImportResult(added, 0);
    }

    private ImportResult importKml(Long userId, String content) throws Exception {
        Document document = parseXml(content);
        NodeList placemarks = document.getElementsByTagNameNS(KML_NS, "Placemark");

        int added = 0;
        for (int i = 0; i < placemarks.getLength(); i++) {
            Element placemark = (Element) placemarks.item(i);
            NodeList points = placemark.getElementsByTagNameNS(KML_NS, "coordinates");
            if (points.getLength() == 0) {
                continue;
            }
            String text = points.item(0).getTextContent().trim();
            String[] parts = text.split(",");
            if (parts.length < 2) {
                continue;
            }

            Marker marker = newMarker(userId);
            marker.setName(orDefault(directChildText(placemark, KML_NS, "name"), "导入点"));
            marker.setDescription(orDefault(directChildText(placemark, KML_NS, "description"), ""));
            // KML 的 coordinates 顺序是 经度,纬度[,海拔]
            marker.setLongitude(Double.parseDouble(parts[0].trim()));
            marker.setLatitude(Double.parseDouble(parts[1].trim()));
            markerMapper.insert(marker);
            added++;
        }
        return new ImportResult(added, 0);
    }

    private ImportResult importGpx(Long userId, String content) throws Exception {
        Document document = parseXml(content);
        NodeList waypoints = document.getElementsByTagNameNS(GPX_NS, "wpt");

        int added = 0;
        for (int i = 0; i < waypoints.getLength(); i++) {
            Element waypoint = (Element) waypoints.item(i);
            String lat = waypoint.getAttribute("lat");
            String lon = waypoint.getAttribute("lon");
            if (!StringUtils.hasText(lat) || !StringUtils.hasText(lon)) {
                continue;
            }

            Marker marker = newMarker(userId);
            marker.setName(orDefault(directChildText(waypoint, GPX_NS, "name"), "导入点"));
            marker.setDescription(orDefault(directChildText(waypoint, GPX_NS, "desc"), ""));
            marker.setLatitude(Double.parseDouble(lat));
            marker.setLongitude(Double.parseDouble(lon));
            markerMapper.insert(marker);
            added++;
        }
        return new ImportResult(added, 0);
    }

    // ==================== 导出 ====================

    /** POST /api/io/export */
    public ExportPayload export(Long userId, String format, String exportType) {
        String type = StringUtils.hasText(exportType) ? exportType : "all";
        return switch (StringUtils.hasText(format) ? format : "geojson") {
            case "geojson" -> new ExportPayload(
                    exportGeoJson(userId, type).getBytes(StandardCharsets.UTF_8),
                    "application/geo+json",
                    "footprint_" + userId + ".geojson");
            case "csv" -> new ExportPayload(
                    exportCsv(userId, type).getBytes(StandardCharsets.UTF_8),
                    "text/csv; charset=utf-8",
                    "footprint_" + userId + ".csv");
            case "kml" -> new ExportPayload(
                    exportKml(userId, type).getBytes(StandardCharsets.UTF_8),
                    "application/vnd.google-earth.kml+xml",
                    "footprint_" + userId + ".kml");
            default -> throw ApiException.badRequest("不支持的导出格式");
        };
    }

    private String exportGeoJson(Long userId, String exportType) {
        ObjectNode root = objectMapper.createObjectNode();
        root.put("type", "FeatureCollection");
        ArrayNode features = root.putArray("features");

        for (Marker marker : markersFor(userId, exportType)) {
            ObjectNode feature = features.addObject();
            feature.put("type", "Feature");

            ObjectNode geometry = feature.putObject("geometry");
            geometry.put("type", "Point");
            ArrayNode coordinates = geometry.putArray("coordinates");
            coordinates.add(marker.getLongitude());
            coordinates.add(marker.getLatitude());

            ObjectNode properties = feature.putObject("properties");
            properties.put("name", marker.getName());
            properties.put("description", orEmpty(marker.getDescription()));
            ArrayNode tags = properties.putArray("tags");
            for (String tag : readTags(marker.getTags())) {
                tags.add(tag);
            }
            properties.put("visit_date", orEmpty(marker.getVisitDate()));
            properties.put("icon_type", orEmpty(marker.getIconType()));
        }

        try {
            return objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(root);
        } catch (Exception ex) {
            throw new IllegalStateException("GeoJSON 序列化失败", ex);
        }
    }

    private String exportCsv(Long userId, String exportType) {
        StringBuilder builder = new StringBuilder();
        builder.append(CSV_HEADER).append("\r\n");
        for (Marker marker : markersFor(userId, exportType)) {
            builder.append(csvCell(marker.getName())).append(',')
                    .append(marker.getLatitude()).append(',')
                    .append(marker.getLongitude()).append(',')
                    .append(csvCell(orEmpty(marker.getDescription()))).append(',')
                    .append(csvCell(String.join(",", readTags(marker.getTags())))).append(',')
                    .append(csvCell(orEmpty(marker.getVisitDate()))).append(',')
                    .append(csvCell(orEmpty(marker.getIconType())))
                    .append("\r\n");
        }
        return builder.toString();
    }

    private String exportKml(Long userId, String exportType) {
        StringBuilder builder = new StringBuilder();
        builder.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>").append('\n')
                .append("<kml xmlns=\"").append(KML_NS).append("\">").append('\n')
                .append("<Document>").append('\n')
                .append("<name>足迹导出</name>").append('\n');

        for (Marker marker : markersFor(userId, exportType)) {
            builder.append("<Placemark>").append('\n')
                    .append("<name>").append(escapeXml(marker.getName())).append("</name>").append('\n');
            if (StringUtils.hasText(marker.getDescription())) {
                builder.append("<description>").append(escapeXml(marker.getDescription()))
                        .append("</description>").append('\n');
            }
            builder.append("<Point><coordinates>")
                    .append(marker.getLongitude()).append(',').append(marker.getLatitude())
                    .append("</coordinates></Point>").append('\n')
                    .append("</Placemark>").append('\n');
        }

        builder.append("</Document>").append('\n').append("</kml>").append('\n');
        return builder.toString();
    }

    // ==================== 内部工具 ====================

    /** export_type 为 regions 时不导出任何标记点（与 Python 版一致，regions 尚无导出实现） */
    private List<Marker> markersFor(Long userId, String exportType) {
        if (!"all".equals(exportType) && !"markers".equals(exportType)) {
            return List.of();
        }
        return markerMapper.selectList(
                Wrappers.<Marker>lambdaQuery()
                        .eq(Marker::getUserId, userId)
                        .orderByAsc(Marker::getId));
    }

    private Marker newMarker(Long userId) {
        Marker marker = new Marker();
        marker.setUserId(userId);
        // 显式写入默认值，避免落库为 NULL
        marker.setProvince("");
        marker.setCity("");
        marker.setIconType("default");
        marker.setVisitDate("");
        marker.setTags("[]");
        marker.setCreatedAt(Times.nowUtc());
        marker.setUpdatedAt(Times.nowUtc());
        return marker;
    }

    /**
     * 构造 XML 解析器。
     *
     * <p>导入的是用户上传的文件，必须关闭外部实体与 DTD 加载，否则存在 XXE 风险
     * （可被用来读取服务器上的任意文件）。Python 版用的 ElementTree 默认不解析外部实体，
     * 这里需要显式加固才能达到同等安全性。
     */
    private Document parseXml(String content) throws Exception {
        DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
        factory.setNamespaceAware(true);
        factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
        factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
        factory.setFeature("http://apache.org/xml/features/nonvalidating/load-external-dtd", false);
        factory.setXIncludeAware(false);
        factory.setExpandEntityReferences(false);

        DocumentBuilder builder = factory.newDocumentBuilder();
        return builder.parse(new InputSource(new StringReader(content)));
    }

    /** 只取直接子元素，语义对齐 Python 的 {@code placemark.find("kml:name")} */
    private String directChildText(Element parent, String namespace, String tagName) {
        NodeList children = parent.getChildNodes();
        for (int i = 0; i < children.getLength(); i++) {
            Node child = children.item(i);
            if (child.getNodeType() == Node.ELEMENT_NODE
                    && namespace.equals(child.getNamespaceURI())
                    && tagName.equals(child.getLocalName())) {
                return child.getTextContent();
            }
        }
        return null;
    }

    private String textOrDefault(JsonNode node, String fallback) {
        if (node.isMissingNode() || node.isNull()) {
            return fallback;
        }
        String text = node.asText();
        return StringUtils.hasText(text) ? text : fallback;
    }

    private String orDefault(String value, String fallback) {
        return StringUtils.hasText(value) ? value : fallback;
    }

    private String orEmpty(String value) {
        return value == null ? "" : value;
    }

    /** GeoJSON properties.tags 只接受字符串数组，其他形态按空数组处理 */
    private String readTagsFromProperties(JsonNode tagsNode) {
        List<String> tags = new ArrayList<>();
        if (tagsNode.isArray()) {
            tagsNode.forEach(node -> tags.add(node.asText()));
        }
        try {
            return objectMapper.writeValueAsString(tags);
        } catch (Exception ex) {
            return "[]";
        }
    }

    private List<String> readTags(String raw) {
        if (!StringUtils.hasText(raw)) {
            return List.of();
        }
        try {
            return objectMapper.readValue(raw, new com.fasterxml.jackson.core.type.TypeReference<List<String>>() {
            });
        } catch (Exception ex) {
            return List.of();
        }
    }

    /** CSV 单元格：含逗号 / 引号 / 换行时加引号并把内部引号翻倍（RFC 4180） */
    private String csvCell(String value) {
        String text = value == null ? "" : value;
        if (text.contains(",") || text.contains("\"") || text.contains("\n") || text.contains("\r")) {
            return "\"" + text.replace("\"", "\"\"") + "\"";
        }
        return text;
    }

    private String escapeXml(String text) {
        if (text == null) {
            return "";
        }
        return text.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }
}
