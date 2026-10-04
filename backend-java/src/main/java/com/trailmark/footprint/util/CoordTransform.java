package com.trailmark.footprint.util;

/**
 * 中国坐标偏移转换：WGS-84 ↔ GCJ-02（火星坐标系）。
 *
 * <p>由于国家测绘法规要求，国内地图服务商（高德、腾讯、百度）使用 GCJ-02 坐标，
 * 与全球通用的 WGS-84 存在 50~700m 的偏移。若把 WGS-84 直接叠加在高德瓦片上会明显错位。
 *
 * <p>约定：数据库统一存 WGS-84，对外接口输出 GCJ-02。
 *
 * <p>本实现逐行对齐 Python 版 {@code coord_transform.py}，常量与运算顺序均保持一致，
 * 保证迁移前后同一坐标的输出结果在 IEEE-754 double 精度下完全相同。
 */
public final class CoordTransform {

    /** 长半轴 */
    private static final double A = 6378240.0;
    /** 偏心率平方 */
    private static final double EE = 0.00669342162296594323;

    private CoordTransform() {
    }

    /** 经纬度对。注意顺序为 (经度, 纬度)，与 GeoJSON 一致。 */
    public record LngLat(double lng, double lat) {
    }

    /** WGS-84 → GCJ-02 */
    public static LngLat wgs84ToGcj02(double lng, double lat) {
        if (outOfChina(lng, lat)) {
            return new LngLat(lng, lat);
        }
        double dLat = transformLat(lng - 105.0, lat - 35.0);
        double dLng = transformLng(lng - 105.0, lat - 35.0);

        double radLat = lat / 180.0 * Math.PI;
        double magic = Math.sin(radLat);
        magic = 1 - EE * magic * magic;
        double sqrtMagic = Math.sqrt(magic);

        dLat = (dLat * 180.0) / ((A * (1 - EE)) / (magic * sqrtMagic) * Math.PI);
        dLng = (dLng * 180.0) / (A / sqrtMagic * Math.cos(radLat) * Math.PI);

        return new LngLat(lng + dLng, lat + dLat);
    }

    /** GCJ-02 → WGS-84（粗略反算，单次迭代，与 Python 版一致） */
    public static LngLat gcj02ToWgs84(double lng, double lat) {
        if (outOfChina(lng, lat)) {
            return new LngLat(lng, lat);
        }
        LngLat gcj = wgs84ToGcj02(lng, lat);
        return new LngLat(lng * 2 - gcj.lng(), lat * 2 - gcj.lat());
    }

    /** 境外坐标不做转换 */
    private static boolean outOfChina(double lng, double lat) {
        if (lng < 72.004 || lng > 137.8347) {
            return true;
        }
        return lat < 0.8293 || lat > 55.8271;
    }

    private static double transformLat(double x, double y) {
        double ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
        ret += (20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0 / 3.0;
        ret += (20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin(y / 3.0 * Math.PI)) * 2.0 / 3.0;
        ret += (160.0 * Math.sin(y / 12.0 * Math.PI) + 320 * Math.sin(y * Math.PI / 30.0)) * 2.0 / 3.0;
        return ret;
    }

    private static double transformLng(double x, double y) {
        double ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
        ret += (20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0 / 3.0;
        ret += (20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin(x / 3.0 * Math.PI)) * 2.0 / 3.0;
        ret += (150.0 * Math.sin(x / 12.0 * Math.PI) + 300.0 * Math.sin(x / 30.0 * Math.PI)) * 2.0 / 3.0;
        return ret;
    }
}
