/**
 * 地点分类与行政地名的单一数据源。
 *
 * 分类清单此前在 MapView / MarkerForm / Home / TimelineView / Profile / StatsPanel
 * 六处各抄了一份，改一个 emoji 要翻六个文件，漏一处就会出现「表单里是新的、
 * 地图上是旧的」这种不一致。这里收敛成唯一来源，其余文件一律 import。
 *
 * 数组顺序即 UI 中的展示顺序（表单 5 列网格、筛选项），不要随意调整。
 */

export interface Category {
  /** 存进数据库 icon_type 字段的值，改动需配套数据迁移 */
  value: string;
  label: string;
  emoji: string;
  color: string;
}

export const CATEGORIES: Category[] = [
  { value: 'city',     label: '城市地标', emoji: '🏙️', color: '#6366f1' },
  { value: 'temple',   label: '人文古迹', emoji: '🏛️', color: '#a855f7' },
  { value: 'mountain', label: '自然风光', emoji: '⛰️', color: '#10b981' },
  { value: 'theme',    label: '主题乐园', emoji: '🎡', color: '#f43f5e' },
  { value: 'shopping', label: '逛街购物', emoji: '🛍️', color: '#d946ef' },
  { value: 'food',     label: '美食探店', emoji: '🍽️', color: '#f59e0b' },
  { value: 'hotel',    label: '住宿体验', emoji: '🏨', color: '#0ea5e9' },
  { value: 'hiking',   label: '户外徒步', emoji: '🥾', color: '#84cc16' },
  { value: 'camera',   label: '拍照出片', emoji: '📷', color: '#8b5cf6' },
  { value: 'check',    label: '到此一游', emoji: '✅', color: '#3b82f6' },
];

/** 兜底分类：历史数据里出现未知 icon_type 时使用 */
export const DEFAULT_CATEGORY: Category =
  CATEGORIES.find(c => c.value === 'check')!;

const CATEGORY_MAP: Record<string, Category> = CATEGORIES.reduce((acc, c) => {
  acc[c.value] = c;
  return acc;
}, {} as Record<string, Category>);

/** 按 icon_type 取分类，未知值回退到兜底分类，绝不返回 undefined */
export function getCategory(value?: string | null): Category {
  if (!value) return DEFAULT_CATEGORY;
  return CATEGORY_MAP[value] || DEFAULT_CATEGORY;
}

/** value → emoji，供只需要图标的地方使用 */
export const ICON_EMOJI: Record<string, string> = CATEGORIES.reduce((acc, c) => {
  acc[c.value] = c.emoji;
  return acc;
}, {} as Record<string, string>);

/** value → 中文名 */
export const ICON_LABELS: Record<string, string> = CATEGORIES.reduce((acc, c) => {
  acc[c.value] = c.label;
  return acc;
}, {} as Record<string, string>);

/** value → 主题色 */
export const ICON_COLORS: Record<string, string> = CATEGORIES.reduce((acc, c) => {
  acc[c.value] = c.color;
  return acc;
}, {} as Record<string, string>);

// ===== 行政地名规整 =====

/** 省级后缀，只在词尾剥离 */
const PROVINCE_SUFFIX = /(特别行政区|维吾尔自治区|回族自治区|壮族自治区|自治区|省|市)$/;

/**
 * 市级后缀，只在词尾剥离。
 *
 * 注意这里必须用 `$` 锚定的单次替换，不能写成 `/市|州|地区|盟/g` 的全量替换 ——
 * 那样会把「徐州市」的「州」也当后缀吃掉，得到「徐」；「大理白族自治州」
 * 会变成「大理白族自治」。时间轴里城市名显示不全就是这个原因。
 */
const CITY_SUFFIX = /(自治州|自治县|地区|林区|盟|市|州)$/;

/**
 * 民族名清单，用于剥掉自治州名里残留的族名。
 *
 * 「大理白族自治州」去掉「自治州」后剩「大理白族」，靠正则无法区分
 * 「白族」是族名还是地名的一部分（正则的贪婪/懒惰都会在「黔东南苗族侗族自治州」
 * 上做出错误切割），所以直接用白名单逐段剥离，结果可控。
 */
const ETHNIC_NAMES = [
  '维吾尔族', '柯尔克孜族', '哈萨克族', '塔吉克族', '乌孜别克族', '俄罗斯族',
  '达斡尔族', '鄂温克族', '鄂伦春族', '朝鲜族', '蒙古族', '满族', '回族', '藏族',
  '苗族', '彝族', '壮族', '布依族', '侗族', '瑶族', '白族', '土家族', '哈尼族',
  '傣族', '黎族', '傈僳族', '佤族', '畲族', '高山族', '拉祜族', '水族', '东乡族',
  '纳西族', '景颇族', '土族', '仫佬族', '羌族', '布朗族', '撒拉族', '毛南族',
  '仡佬族', '锡伯族', '阿昌族', '普米族', '怒族', '德昂族', '保安族', '裕固族',
  '京族', '塔塔尔族', '独龙族', '赫哲族', '门巴族', '珞巴族', '基诺族',
];
// 长名优先，避免「维吾尔族」被「族」类短名截断
const ETHNIC_SORTED = [...ETHNIC_NAMES].sort((a, b) => b.length - a.length);

function stripEthnicSuffix(name: string): string {
  let s = name;
  let changed = true;
  while (changed) {
    changed = false;
    for (const e of ETHNIC_SORTED) {
      if (s.endsWith(e) && s.length > e.length) {
        s = s.slice(0, -e.length);
        changed = true;
        break;
      }
    }
  }
  return s;
}

/** 云南省 → 云南；内蒙古自治区 → 内蒙古 */
export function trimProvince(name?: string | null): string {
  if (!name) return '';
  return name.replace(PROVINCE_SUFFIX, '') || name;
}

/**
 * 徐州市 → 徐州；大理白族自治州 → 大理；阿坝藏族羌族自治州 → 阿坝。
 * 只剥词尾的行政/族名后缀，不动中间的字。
 */
export function trimCity(name?: string | null): string {
  if (!name) return '';
  const isAutonomous = /自治州$/.test(name);
  let s = name.replace(CITY_SUFFIX, '');
  if (isAutonomous) s = stripEthnicSuffix(s);
  return s || name;
}

/**
 * 组合成「省 · 市」的展示文案，省市同名时（如重庆市/重庆市）只留一个。
 */
export function formatLocation(province?: string | null, city?: string | null): string {
  const p = trimProvince(province);
  const c = trimCity(city);
  if (!p && !c) return '';
  if (!p) return c;
  if (!c) return p;
  if (p === c) return p;
  return `${p} · ${c}`;
}

/**
 * 城市全称（含行政后缀），用于需要完整地名的场合。
 */
export function fullLocation(province?: string | null, city?: string | null): string {
  const parts = [province, city].filter(Boolean) as string[];
  return parts.join('');
}
