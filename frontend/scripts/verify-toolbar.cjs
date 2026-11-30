/**
 * 工具栏回归：菜单去重 / 排版统一 / 调色盘。
 *
 * 用法：
 *   node scripts/verify-toolbar.cjs
 * 需要本机 8000 端口跑着后端（提供 SPA 与 API）。
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');

const BASE = process.env.BASE || 'http://localhost:8000';
const OUT = path.resolve(__dirname, '../../_ui_shots');
const { CHROME } = require('./test-env.cjs');

const problems = [];
const say = (s) => console.log(s);
const ok = (cond, msg) => {
  if (!cond) problems.push(msg);
};

const run = async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) {
        problems.push(`console: ${m.text()}`);
      }
    });

    // ---------- 登录 ----------
    await page.goto(`${BASE}/login`, { waitUntil: 'load' });
    await page.fill('input[type="email"]', 'admin@footprint.com');
    await page.fill('input[type="password"]', 'admin123');
    await page.click('button[type="submit"]');
    await page.waitForSelector('[data-map-workspace]', { timeout: 20000 });
    await page.getByRole('button',{name:'地图设置',exact:true}).click();
    await page.waitForSelector('[data-dock="toolbar"]');
    await page.waitForTimeout(3000);

    // ---------- 1. 工具栏里不该再有统计 / 时间轴 ----------
    const toolbarText = await page.evaluate(() => {
      const el = document.querySelector('[data-dock="toolbar"]');
      return el ? el.innerText : '';
    });
    say(`\n[1] 工具栏内容：\n${toolbarText.split('\n').map((l) => '    ' + l).join('\n')}`);
    ok(!toolbarText.includes('足迹统计'), '工具栏里仍有「足迹统计」，与侧边栏重复');
    ok(!toolbarText.includes('时间轴'), '工具栏里仍有「时间轴」，与侧边栏重复');
    ok(toolbarText.includes('视图层级'), '工具栏缺少「视图层级」');
    ok(toolbarText.includes('聚合标记'), '工具栏缺少「聚合标记」');
    await page.screenshot({ path: `${OUT}/w1_toolbar.png` });

    // ---------- 2. 排版统一：所有菜单行字号/字重/行高一致 ----------
    const rows = await page.evaluate(() => {
      const panel = document.querySelector('[data-dock="toolbar"]');
      const pick = (label) =>
        Array.from(panel.querySelectorAll('button')).find(
          (b) => b.textContent.replace(/\s+/g, '').includes(label),
        );
      const read = (b) => {
        if (!b) return null;
        const cs = getComputedStyle(b);
        const r = b.getBoundingClientRect();
        return {
          fontSize: cs.fontSize,
          fontWeight: cs.fontWeight,
          height: Math.round(r.height),
          padding: `${cs.paddingTop} ${cs.paddingLeft}`,
          radius: cs.borderRadius,
        };
      };
      return {
        basemap: read(pick('底图')),
        levels: read(pick('视图层级')),
        cluster: read(pick('聚合标记')),
      };
    });
    say('\n[2] 菜单行排版：');
    Object.entries(rows).forEach(([k, v]) => say(`    ${k.padEnd(8)} ${JSON.stringify(v)}`));
    const ref = rows.basemap;
    ['levels', 'cluster'].forEach((k) => {
      const r = rows[k];
      if (!r) return ok(false, `找不到「${k}」行`);
      ok(r.fontSize === ref.fontSize, `「${k}」字号 ${r.fontSize} ≠ 底图 ${ref.fontSize}`);
      ok(r.fontWeight === ref.fontWeight, `「${k}」字重 ${r.fontWeight} ≠ 底图 ${ref.fontWeight}`);
      ok(r.height === ref.height, `「${k}」行高 ${r.height} ≠ 底图 ${ref.height}`);
      ok(r.padding === ref.padding, `「${k}」内边距 ${r.padding} ≠ 底图 ${ref.padding}`);
      ok(r.radius === ref.radius, `「${k}」圆角 ${r.radius} ≠ 底图 ${ref.radius}`);
    });

    // ---------- 3. 调色盘 ----------
    await page.click('button:has-text("视图层级")');
    await page.waitForTimeout(600);
    // 省级默认就是开启的，直接点它右边的色块
    const swatches = page.locator('[data-dock="toolbar"] button[title^="选择颜色"]');
    say(`\n[3] 视图层级下的色块按钮 ${await swatches.count()} 个`);
    ok((await swatches.count()) >= 1, '省级已开启却没有色块按钮');
    await swatches.first().click();
    await page.waitForTimeout(700);

    const palette = await page.evaluate(() => {
      const p = document.querySelector('.fp-palette');
      if (!p) return null;
      const r = p.getBoundingClientRect();
      const sw = Array.from(p.querySelectorAll('.fp-swatch'));
      return {
        rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
        groups: Array.from(p.querySelectorAll('.fp-palette-label')).map((n) => n.textContent),
        swatches: sw.length,
        radius: sw.length ? getComputedStyle(sw[0]).borderRadius : '',
        checked: sw.filter((n) => n.querySelector('svg')).length,
        hex: p.querySelector('.fp-palette-hex')?.textContent || '',
        hasColorInput: !!p.querySelector('input[type="color"]'),
        clipped:
          p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1,
      };
    });
    ok(!!palette, '点开色块后没有出现调色盘');
    if (palette) {
      say(`    面板 ${palette.rect.w}×${palette.rect.h}，分组 [${palette.groups.join(' / ')}]`);
      say(`    色片 ${palette.swatches} 个，选中 ${palette.checked} 个，当前色 ${palette.hex}`);
      say(`    圆角 ${palette.radius}，取色器 ${palette.hasColorInput ? '有' : '无'}，被裁 ${palette.clipped ? '是' : '否'}`);
      ok(palette.swatches === 15, `色片数量应为 15，实际 ${palette.swatches}`);
      ok(palette.checked === 1, `应恰好 1 个色片带选中标记，实际 ${palette.checked}`);
      ok(palette.groups.length === 3, `应有 3 个分组，实际 ${palette.groups.length}`);
      ok(!palette.clipped, '调色盘被容器裁切');
      ok(palette.hasColorInput, '缺少系统取色器');
      ok(palette.radius === '50%' || palette.radius.includes('9999'), `色片应为圆形，实际 ${palette.radius}`);

      // 色盘不能被工具栏裁掉，也不能超出工具栏右缘
      const panelBox = await page.evaluate(() => {
        const el = document.querySelector('[data-dock="toolbar"] > div');
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, bottom: r.bottom };
      });
      ok(
        palette.rect.x >= panelBox.left - 1 && palette.rect.x + palette.rect.w <= panelBox.right + 1,
        `调色盘横向溢出工具栏：${palette.rect.x}~${palette.rect.x + palette.rect.w} vs ${panelBox.left}~${panelBox.right}`,
      );
    }
    await page.screenshot({ path: `${OUT}/w2_palette.png` });

    // ---------- 4. 换色生效并持久化 ----------
    const before = await page.evaluate(
      () => JSON.parse(localStorage.getItem('fp_region_colors') || '{}'),
    );
    const target = page.locator('.fp-swatch').nth(13);
    const targetColor = await target.getAttribute('title');
    await target.click();
    await page.waitForTimeout(700);
    const after = await page.evaluate(
      () => JSON.parse(localStorage.getItem('fp_region_colors') || '{}'),
    );
    say(`\n[4] 省级颜色 ${before.province} → ${after.province}（点的是 ${targetColor}）`);
    ok(
      (after.province || '').toUpperCase() === (targetColor || '').toUpperCase(),
      `换色未生效：期望 ${targetColor}，实际 ${after.province}`,
    );
    const swatchNow = await page.evaluate(
      () => document.querySelector('[data-dock="toolbar"] button[title^="选择颜色"]')?.title,
    );
    ok(
      (swatchNow || '').includes((after.province || '').toUpperCase()),
      `色块按钮的 title 没有跟随：${swatchNow}`,
    );
    // 复原，避免污染后续截图
    await page.locator('.fp-swatch').nth(0).click();
    await page.waitForTimeout(500);

    // ---------- 5. 聚合标记色盘同样可用 ----------
    await page.click('button:has-text("聚合标记")');
    await page.waitForTimeout(600);
    const clusterSwatch = page.locator('[data-dock="toolbar"] button[title^="选择颜色"]');
    await clusterSwatch.first().click();
    await page.waitForTimeout(600);
    const clusterPalette = await page.evaluate(() => {
      const all = document.querySelectorAll('.fp-palette');
      return all.length ? all[all.length - 1].querySelectorAll('.fp-swatch').length : 0;
    });
    say(`\n[5] 聚合标记色盘色片 ${clusterPalette} 个`);
    ok(clusterPalette === 15, `聚合色盘色片应为 15，实际 ${clusterPalette}`);
    await page.screenshot({ path: `${OUT}/w3_cluster_palette.png` });

    // ---------- 6. 侧边栏仍然保留两个入口 ----------
    const sidebar = await page.evaluate(() => {
      const el = document.querySelector('aside');
      return el ? el.innerText : '';
    });
    ok(sidebar.includes('时间轴'), '侧边栏丢了「时间轴」入口');
    ok(sidebar.includes('足迹统计'), '侧边栏丢了「足迹统计」入口');
    say(`\n[6] 侧边栏仍含：时间轴 ${sidebar.includes('时间轴') ? '✓' : '✗'}，足迹统计 ${sidebar.includes('足迹统计') ? '✓' : '✗'}`);
  } finally {
    await browser.close();
  }

  say('\n================ 结论 ================');
  if (problems.length === 0) say('✅ 全部检查通过');
  else {
    say(`❌ 发现 ${problems.length} 个问题：`);
    problems.forEach((p) => say(`   - ${p}`));
  }
  process.exitCode = problems.length === 0 ? 0 : 1;
};

run().catch((e) => {
  console.error('脚本异常:', e);
  process.exitCode = 2;
});
