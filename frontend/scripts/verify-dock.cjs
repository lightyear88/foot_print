/**
 * 工具栏 / 侧边栏折叠布局验证脚本（一次性验证，可复用做回归）。
 *
 * 逐一切换四种折叠组合，量测停靠列上各元素的实际矩形，断言互不重叠；
 * 并打开色盘确认它落在工具栏宽度内、未被滚动容器裁掉。
 *
 * 运行：node verify-dock.mjs   （需 backend 已在 :8000 托管 frontend/dist）
 */
const { chromium } = require('playwright-core');
const fs = require('node:fs');

const CHROME = 'C:/Users/QuiShui/AppData/Local/ms-playwright/chromium-1169/chrome-win/chrome.exe';
const BASE = 'http://localhost:8000';
const OUT = 'E:/wb/task/foot_print/_dock_shots';
fs.mkdirSync(OUT, { recursive: true });

const log = [];
const say = (s) => { log.push(s); console.log(s); };

const rectOf = (page, sel) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  }, sel);

const overlaps = (a, b) =>
  !!a && !!b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

async function state(page, name) {
  const r = {
    sidebar: await rectOf(page, 'aside'),
    menu: await rectOf(page, '[data-dock="menu"]'),
    toolbar: await rectOf(page, '[data-dock="toolbar"]'),
  };
  say(`\n--- ${name} ---`);
  say(`  menu    = ${JSON.stringify(r.menu)}`);
  say(`  toolbar = ${JSON.stringify(r.toolbar)}`);
  const hit = overlaps(r.menu, r.toolbar);
  say(`  重叠(margin/toolbar) = ${hit ? '❌ 是' : '✅ 否'}`);
  return { ...r, hit };
}

const run = async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (e) => say(`  [pageerror] ${e.message}`));

  await page.goto(`${BASE}/login`, { waitUntil: 'load' });
  await page.fill('input[type="email"]', 'admin@footprint.com');
  await page.fill('input[type="password"]', 'admin123');
  await page.click('button[type="submit"]');
  await page.waitForSelector('[data-dock="toolbar"]', { timeout: 20000 });
  await page.waitForTimeout(1500);

  const results = {};

  // 状态 A：侧边栏展开 + 工具栏展开
  results.A = await state(page, 'A 侧边栏展开 + 工具栏展开');
  await page.screenshot({ path: `${OUT}/A_both_expanded.png` });

  // 状态 B：先收起侧边栏（原 bug 的触发顺序）
  await page.click('button[title="收起侧边栏"]');
  await page.waitForTimeout(600);
  results.B = await state(page, 'B 侧边栏收起 + 工具栏展开  ← 原 bug 场景');
  await page.screenshot({ path: `${OUT}/B_sidebar_collapsed.png` });

  // 状态 C：在 B 之上展开「视图层级」并打开色盘
  await page.click('text=视图层级');
  await page.waitForTimeout(400);
  const swatches = page.locator('[title="选择颜色"]');
  const swatchCount = await swatches.count();
  say(`\n--- C 色盘 ---`);
  say(`  可见色块按钮数 = ${swatchCount}`);
  await swatches.first().click();
  await page.waitForTimeout(500);
  const palette = await page.evaluate(() => {
    const tb = document.querySelector('[data-dock="toolbar"]').getBoundingClientRect();
    // 色盘是工具栏内唯一含 16 个圆形按钮的网格
    const grids = [...document.querySelectorAll('[data-dock="toolbar"] .grid')];
    const g = grids[grids.length - 1];
    if (!g) return { found: false };
    const r = g.getBoundingClientRect();
    const cells = [...g.children].map((c) => {
      const cr = c.getBoundingClientRect();
      return { w: Math.round(cr.width), h: Math.round(cr.height) };
    });
    return {
      found: true,
      toolbar: { x: Math.round(tb.x), w: Math.round(tb.width) },
      palette: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      cells: cells.length,
      cellSize: cells[0],
      fullyInsideToolbar: r.x >= tb.x - 1 && r.right <= tb.right + 1,
      allCellsVisible: cells.every((c) => c.w > 8 && c.h > 8),
    };
  });
  say(`  色盘 rect   = ${JSON.stringify(palette.palette)}`);
  say(`  工具栏 rect = ${JSON.stringify(palette.toolbar)}`);
  say(`  色块数 = ${palette.cells}，单格 = ${JSON.stringify(palette.cellSize)}`);
  say(`  完全落在工具栏内 = ${palette.fullyInsideToolbar ? '✅' : '❌'}`);
  say(`  色块均可见(未裁切) = ${palette.allCellsVisible ? '✅' : '❌'}`);
  results.C = palette;
  await page.screenshot({ path: `${OUT}/C_color_palette.png` });

  // 顺带看一眼二级面板（搜索）是否紧贴工具栏
  await swatches.first().click();
  await page.click('text=搜索');
  await page.waitForTimeout(600);
  const sec = await rectOf(page, '[data-dock="secondary"]');
  const tbExpanded = await rectOf(page, '[data-dock="toolbar"]');
  say(`\n--- D 二级面板 ---`);
  say(`  二级面板 = ${JSON.stringify(sec)}`);
  say(`  工具栏   = ${JSON.stringify(tbExpanded)}`);
  say(`  间距 = ${sec && tbExpanded ? sec.x - (tbExpanded.x + tbExpanded.w) : 'n/a'} px，重叠 = ${overlaps(sec, tbExpanded) ? '❌ 是' : '✅ 否'}`);
  results.D = { sec, tbExpanded };
  await page.screenshot({ path: `${OUT}/D_secondary_panel.png` });
  await page.click('text=搜索');

  // 状态 E：工具栏也收起（两个都收起）
  await page.click('button[title="收起工具栏"]');
  await page.waitForTimeout(600);
  results.E = await state(page, 'E 侧边栏收起 + 工具栏收起');
  await page.screenshot({ path: `${OUT}/E_both_collapsed.png` });

  // 状态 F：展开侧边栏（侧边栏展开 + 工具栏收起）
  await page.click('[data-dock="menu"]');
  await page.waitForTimeout(600);
  results.F = await state(page, 'F 侧边栏展开 + 工具栏收起');
  await page.screenshot({ path: `${OUT}/F_sidebar_expanded.png` });

  await browser.close();

  const bad = Object.entries(results).filter(([, v]) => v && v.hit).map(([k]) => k);
  fs.writeFileSync(`${OUT}/report.txt`, log.join('\n'), 'utf8');
  console.log(`\n================ 桌面端结论 ================`);
  console.log(bad.length === 0 ? '✅ 四种折叠组合均无重叠' : `❌ 仍有重叠：${bad.join(', ')}`);

  // 移动端：抽屉式侧边栏，左上角恒为汉堡按钮，工具栏应让出槽位
  const m = await chromium.launch({ executablePath: CHROME, headless: true });
  const mp = await m.newPage({ viewport: { width: 480, height: 860 } });
  await mp.goto(`${BASE}/login`, { waitUntil: 'load' });
  await mp.fill('input[type="email"]', 'admin@footprint.com');
  await mp.fill('input[type="password"]', 'admin123');
  await mp.click('button[type="submit"]');
  await mp.waitForSelector('[data-dock="toolbar"]', { timeout: 20000 });
  await mp.waitForTimeout(1200);
  const burger = await rectOf(mp, '[data-dock="menu-mobile"]');
  const mtb = await rectOf(mp, '[data-dock="toolbar"]');
  say(`\n--- M 移动端（480×860）---`);
  say(`  汉堡按钮 = ${JSON.stringify(burger)}`);
  say(`  工具栏   = ${JSON.stringify(mtb)}`);
  say(`  重叠 = ${overlaps(burger, mtb) ? '❌ 是' : '✅ 否'}`);
  await mp.screenshot({ path: `${OUT}/M_mobile.png` });
  await m.close();

  console.log(`\n================ 移动端结论 ================`);
  console.log(overlaps(burger, mtb) ? '❌ 汉堡按钮与工具栏重叠' : '✅ 汉堡按钮与工具栏不重叠');
  console.log(`截图目录：${OUT}`);
};

run().catch((e) => { console.error('FAILED:', e); process.exit(1); });
