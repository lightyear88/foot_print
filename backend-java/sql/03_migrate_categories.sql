-- ============================================================
-- 分类体系调整（2026-10）
--
-- 原先的 10 类里去掉两类：
--   beach 海滨岛屿   → 由 theme    主题乐园 取代
--   gem   私藏宝藏   → 由 shopping 逛街购物 取代
-- 其余 8 类保留（hiking 的显示名由「徒步户外」调整为「户外徒步」）。
--
-- 由于 icon_type 只是字符串，旧数据不会自动归位：不迁移的话前端会
-- 按兜底分类渲染，旧记录全部变成「到此一游」。
--
-- 这里按地点实际性质逐条归位，而不是一刀切成兜底分类 ——
-- 原来「私藏宝藏」实际被当成万能用类别，17 条里绝大多数是古迹/博物馆。
-- 若某些归类不合预期，直接改 markers.icon_type 即可（可选值见
-- frontend/src/lib/categories.ts）。
-- ============================================================

USE footprint;

-- 主题乐园：原海滨岛屿中的「世界之窗」
UPDATE markers SET icon_type = 'theme' WHERE icon_type = 'gem' AND name = '世界之窗';

-- 自然风光：崂山
UPDATE markers SET icon_type = 'mountain' WHERE icon_type = 'gem' AND name = '崂山';

-- 城市地标：夜景/街区/桥
UPDATE markers SET icon_type = 'city'
 WHERE icon_type = 'gem' AND name IN ('栈桥', '朝天门', '大唐不夜城');

-- 人文古迹：古城墙、寺庙、祠堂、府衙、博物馆等
UPDATE markers SET icon_type = 'temple'
 WHERE icon_type = 'gem'
   AND name IN ('八大关', '西安城墙', '白马寺', '嵩山少林寺', '武侯祠',
                '杜甫草堂', '三苏祠', '开封府', '清明上河园',
                '兴庆宫公园', '徐州博物馆', '成都博物馆');

-- 原海滨岛屿的洪崖洞 → 城市地标（吊脚楼群夜景地标）
UPDATE markers SET icon_type = 'city' WHERE icon_type = 'beach';

-- 兜底：理论上不应有剩余，防漏网
UPDATE markers SET icon_type = 'check' WHERE icon_type IN ('gem', 'beach');

-- 校验：不应再存在 beach / gem
SELECT icon_type, COUNT(*) AS cnt FROM markers GROUP BY icon_type ORDER BY cnt DESC;
