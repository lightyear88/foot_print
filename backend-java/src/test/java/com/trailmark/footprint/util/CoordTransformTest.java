package com.trailmark.footprint.util;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 坐标转换一致性测试。
 *
 * <p>期望值由 Python 版 {@code coord_transform.py} 实际运行输出，逐位抄录，
 * 用于确保迁移后同一坐标的转换结果与旧后端完全一致 ——
 * 一旦算法写错，地图上的标记点会整体偏移几百米，而且很难察觉。
 */
class CoordTransformTest {

    /** double 层面的容差：Java 与 Python 都是 IEEE-754 双精度，同一运算顺序结果应完全一致 */
    private static final double EPSILON = 1e-12;

    @Test
    @DisplayName("WGS-84 → GCJ-02 与 Python 版逐位一致")
    void wgs84ToGcj02MatchesPython() {
        assertConvert(CoordTransform.wgs84ToGcj02(113.319, 23.109),
                113.32441011711589, 23.106388783188468, "广州塔");
        assertConvert(CoordTransform.wgs84ToGcj02(103.92, 33.26),
                103.92219827877959, 33.257946077355044, "九寨沟");
        assertConvert(CoordTransform.wgs84ToGcj02(116.397, 39.909),
                116.40324351093935, 39.91040339838825, "北京");
        assertConvert(CoordTransform.wgs84ToGcj02(121.4737, 31.2304),
                121.47822306282262, 31.2284577360547, "上海");
    }

    @Test
    @DisplayName("GCJ-02 → WGS-84 与 Python 版逐位一致")
    void gcj02ToWgs84MatchesPython() {
        assertConvert(CoordTransform.gcj02ToWgs84(113.319, 23.109),
                113.31358988288412, 23.111611216811536, "广州塔");
        assertConvert(CoordTransform.gcj02ToWgs84(103.92, 33.26),
                103.91780172122041, 33.26205392264495, "九寨沟");
        assertConvert(CoordTransform.gcj02ToWgs84(116.397, 39.909),
                116.39075648906066, 39.90759660161175, "北京");
        assertConvert(CoordTransform.gcj02ToWgs84(121.4737, 31.2304),
                121.46917693717737, 31.2323422639453, "上海");
    }

    @Test
    @DisplayName("境外坐标原样返回，不做偏移")
    void overseasCoordinatesAreUntouched() {
        // 几内亚湾
        assertConvert(CoordTransform.wgs84ToGcj02(0.0, 0.0), 0.0, 0.0, "零点");
        assertConvert(CoordTransform.gcj02ToWgs84(0.0, 0.0), 0.0, 0.0, "零点");
        // 纽约
        assertConvert(CoordTransform.wgs84ToGcj02(-74.0060, 40.7128), -74.0060, 40.7128, "纽约");
        assertConvert(CoordTransform.gcj02ToWgs84(-74.0060, 40.7128), -74.0060, 40.7128, "纽约");
        // 东京
        assertConvert(CoordTransform.wgs84ToGcj02(139.6917, 35.6895), 139.6917, 35.6895, "东京");
    }

    @Test
    @DisplayName("往返转换误差在十米量级以内")
    void roundTripStaysClose() {
        // 单次迭代反算本身就有约 1e-4 度（≈10m）的残差，这是算法固有精度，不是实现缺陷
        CoordTransform.LngLat gcj = CoordTransform.wgs84ToGcj02(116.397, 39.909);
        CoordTransform.LngLat back = CoordTransform.gcj02ToWgs84(gcj.lng(), gcj.lat());

        assertThat(back.lng()).isCloseTo(116.397, org.assertj.core.data.Offset.offset(1e-4));
        assertThat(back.lat()).isCloseTo(39.909, org.assertj.core.data.Offset.offset(1e-4));
    }

    private void assertConvert(CoordTransform.LngLat actual, double expectLng, double expectLat, String label) {
        assertThat(actual.lng()).as("%s 经度", label).isCloseTo(expectLng, org.assertj.core.data.Offset.offset(EPSILON));
        assertThat(actual.lat()).as("%s 纬度", label).isCloseTo(expectLat, org.assertj.core.data.Offset.offset(EPSILON));
    }
}
