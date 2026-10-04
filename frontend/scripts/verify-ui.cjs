/**
 * 界面改版验证脚本（可复用做回归）。
 *
 * 覆盖本轮四项改动：
 *   1. 十个分类的 emoji / 顺序在表单里是否正确
 *   2. 聚合徽章与地点标记贴片的实际渲染（形状、外环、渐变）
 *   3. 时间轴抽成独立页面后，城市名是否还有截断
 *   4. 统计页的图表是否正常出图
 *
 * 运行：node scripts/verify-ui.cjs   （需后端已在 :8000 托管 frontend/dist）
 */
const { chromium } = require('playwright-core');
const fs = require('node:fs');

const CHROME = 'C:/Users/QuiShui/AppData/Local/ms-playwright/chromium-1169/chrome-win/chrome.exe';
const BASE = 'http://localhost:8000';
const OUT = 'E:/wb/task/foot_print/_ui_shots';
fs.mkdirSync(OUT, { recursive: true });

const problems = [];
const say = (s) => console.log(s);
const ok = (cond, msg) => { if (!cond) problems.push(msg); };

const run = async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) {
        problems.push(`console: ${m.text()}`);
      }
    });

    // ---------- 0. 登录页（尚未登录时先截图，登录后 /login 会自动跳走） ----------
    await page.goto(`${BASE}/login`, { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/0_login.png` });
    const brandPanel = await page.evaluate(() => {
      const h2 = Array.from(document.querySelectorAll('h2')).find((n) => n.textContent.includes('履痕'));
      return {
        hasBrand: !!h2,
        demoText: document.body.textContent.includes('admin@footprint.com'),
      };
    });
    say(`\n[0] 登录页 品牌栏=${brandPanel.hasBrand} 演示账号=${brandPanel.demoText}`);
    ok(brandPanel.demoText, '登录页未展示正确的演示账号 admin@footprint.com');

    // ---------- 登录 ----------
    await page.fill('input[type="email"]', 'admin@footprint.com');
    await page.fill('input[type="password"]', 'admin123');
    await page.click('button[type="submit"]');
    await page.waitForSelector('[data-dock="toolbar"]', { timeout: 20000 });
    await page.waitForTimeout(3500);

    // ---------- 1. 聚合徽章 ----------
    const clusters = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.fp-cluster')).map((n) => {
        const r = n.getBoundingClientRect();
        const cs = getComputedStyle(n);
        const before = getComputedStyle(n, '::before');
        return {
          count: n.textContent.trim(),
          w: Math.round(r.width),
          radius: cs.borderRadius,
          gradient: /linear-gradient/.test(cs.backgroundImage),
          whiteRing: cs.boxShadow.includes('0px 0px 0px 3px'),
          dashed: /dashed/.test(before.borderStyle),
        };
      }),
    );
    say(`\n[1] 聚合徽章 ${clusters.length} 个  ${JSON.stringify(clusters.slice(0, 4))}`);
    ok(clusters.length > 0, '地图上没有任何聚合徽章');
    clusters.forEach((c) => {
      ok(c.radius === '9999px', `聚合徽章非圆形：${c.radius}`);
      ok(c.gradient, '聚合徽章缺少渐变背景');
      ok(c.whiteRing, '聚合徽章缺少白色外环');
      ok(c.dashed, '聚合徽章缺少外圈虚环');
    });
    await page.screenshot({ path: `${OUT}/1_map_clusters.png` });

    // ---------- 2. 分类清单 ----------
    await page.click('text=添加标记');
    await page.waitForSelector('text=地点分类', { timeout: 8000 });
    await page.waitForTimeout(500);
    const cats = await page.evaluate(() => {
      const label = Array.from(document.querySelectorAll('label')).find((l) => l.textContent.includes('地点分类'));
      const grid = label.parentElement.querySelector('div.grid');
      return Array.from(grid.querySelectorAll('button')).map((b) => ({
        emoji: b.querySelector('div').textContent.trim(),
        name: b.querySelector('span').textContent.trim(),
        color: getComputedStyle(b).borderColor,
      }));
    });
    say(`\n[2] 分类清单 ${cats.length} 项`);
    say('    ' + cats.map((c) => `${c.emoji}${c.name}`).join('  '));
    const EXPECT = [
      ['城市地标', '🏙️'], ['人文古迹', '🏛️'], ['自然风光', '⛰️'], ['主题乐园', '🎡'], ['逛街购物', '🛍️'],
      ['美食探店', '🍽️'], ['住宿体验', '🏨'], ['户外徒步', '🥾'], ['拍照出片', '📷'], ['到此一游', '✅'],
    ];
    ok(cats.length === 10, `分类数量应为 10，实际 ${cats.length}`);
    EXPECT.forEach(([n, e], i) => {
      if (!cats[i]) return;
      ok(cats[i].name === n, `第 ${i + 1} 项应为「${n}」，实际「${cats[i].name}」`);
      ok(cats[i].emoji === e, `「${n}」emoji 应为 ${e}，实际 ${cats[i].emoji}`);
    });
    await page.click('text=主题乐园');
    await page.waitForTimeout(300);
    const selectedBorder = await page.evaluate(() => {
      const label = Array.from(document.querySelectorAll('label')).find((l) => l.textContent.includes('地点分类'));
      const btn = Array.from(label.parentElement.querySelectorAll('button')).find((b) => b.textContent.includes('主题乐园'));
      return getComputedStyle(btn).borderColor;
    });
    say(`    选中「主题乐园」后的描边色 = ${selectedBorder}`);
    ok(selectedBorder === 'rgb(244, 63, 94)', `选中态未使用分类主题色：${selectedBorder}`);
    await page.screenshot({ path: `${OUT}/2_marker_form.png` });
    await page.click('button:has-text("取消")');
    await page.waitForTimeout(400);

    // ---------- 3. 时间轴页 ----------
    await page.goto(`${BASE}/timeline`, { waitUntil: 'load' });
    await page.waitForTimeout(1800);
    await page.click('text=展开全部');
    await page.waitForTimeout(900);
    const timeline = await page.evaluate(() =>
      Array.from(document.querySelectorAll('button'))
        .map((b) => b.textContent.replace(/\s+/g, ' ').trim())
        .filter((t) => / · /.test(t)),
    );
    say(`\n[3] 时间轴城市行 ${timeline.length} 行`);
    timeline.forEach((t) => say(`    ${t}`));
    ok(timeline.length > 0, '时间轴展开后没有任何城市行');
    timeline.forEach((t) => {
      ok(!/·\s*徐\s*$/.test(t), `城市名仍被截断：${t}`);
      ok(!/自治$/.test(t), `自治州后缀剥离不干净：${t}`);
    });
    ok(/江苏 · 徐州/.test(timeline.join(' | ')), '未找到「江苏 · 徐州」（原 bug 的典型样本）');
    ok(/云南 · 大理/.test(timeline.join(' | ')), '未找到「云南 · 大理」（原 bug 的典型样本）');
    await page.screenshot({ path: `${OUT}/3_timeline.png` });

    // ---------- 4. 从时间轴定位回地图，检查地点标记贴片 ----------
    // 地点行要先把城市也展开才会渲染出来
    await page.locator('button:has-text("📁")').first().click();
    await page.waitForTimeout(700);
    const locateButtons = page.locator('button:has-text("定位")');
    say(`\n[4] 可定位的地点行 = ${await locateButtons.count()}`);
    if (await locateButtons.count()) {
      await locateButtons.first().click();
      await page.waitForTimeout(2000);
      say(`    点击后 URL = ${page.url()}`);
      await page.waitForSelector('[data-dock="toolbar"]', { timeout: 25000 });
      await page.waitForTimeout(4500);
      const pins = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.fp-pin')).slice(0, 8).map((n) => {
          const cs = getComputedStyle(n);
          return {
            emoji: n.textContent.trim(),
            border: cs.borderTopWidth,
            round: cs.borderRadius,
            whiteBg: cs.backgroundColor,
          };
        }),
      );
      say(`    地点标记贴片 ${pins.length} 个  ${JSON.stringify(pins.slice(0, 4))}`);
      ok(pins.length > 0, '定位后地图上没有任何地点标记');
      pins.forEach((p) => {
        ok(p.round === '9999px', `标记贴片非圆形：${p.round}`);
        ok(p.whiteBg === 'rgb(255, 255, 255)', `标记贴片底色不是白色：${p.whiteBg}`);
      });
      await page.screenshot({ path: `${OUT}/4_map_pins.png` });
    } else {
      problems.push('时间轴里没有可定位的地点行');
    }

    // ---------- 5. 统计页 ----------
    await page.goto(`${BASE}/stats`, { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    const charts = await page.evaluate(() => document.querySelectorAll('canvas').length);
    say(`\n[5] 统计页图表 canvas 数 = ${charts}`);
    ok(charts >= 4, `统计页图表数量偏少：${charts}`);
    await page.screenshot({ path: `${OUT}/5_stats.png`, fullPage: false });

    // ---------- 6. 地图页：双收起态不重叠 ----------
    await page.goto(`${BASE}/`, { waitUntil: 'load' });
    await page.waitForSelector('[data-dock="toolbar"]', { timeout: 20000 });
    await page.waitForTimeout(3000);
    await page.click('button[title="收起侧边栏"]');
    await page.waitForTimeout(700);
    await page.click('button[title="收起工具栏"]');
    await page.waitForTimeout(700);
    const collapse = await page.evaluate(() => {
      const r = (s) => {
        const el = document.querySelector(s);
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
      };
      return { menu: r('[data-dock="menu"]'), toolbar: r('[data-dock="toolbar"]') };
    });
    say(`\n[6] 双收起态 menu=${JSON.stringify(collapse.menu)} toolbar=${JSON.stringify(collapse.toolbar)}`);
    const a = collapse.menu, b = collapse.toolbar;
    if (a && b) {
      const hit = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      ok(!hit, '菜单按钮与工具栏按钮重叠');
    }
    await page.screenshot({ path: `${OUT}/6_collapsed.png` });

    say('\n================ 结论 ================');
    if (problems.length === 0) {
      say('✅ 全部检查通过');
    } else {
      say(`❌ 发现 ${problems.length} 个问题：`);
      problems.forEach((p) => say(`   - ${p}`));
    }
    process.exitCode = problems.length === 0 ? 0 : 1;
  } finally {
    // 浏览器不关会让 node 进程一直挂着，脚本异常时尤其要注意
    await browser.close();
  }
};

run().catch((e) => {
  console.error('脚本异常:', e);
  process.exitCode = 2;
});

