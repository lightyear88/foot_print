/**
 * 时间轴 S 形流水轨道的可视/几何验证。
 *
 * 用法：
 *   node scripts/verify-timeline.cjs
 * 需要本机 8000 端口跑着后端（提供 SPA 与 API），以及 playwright-core。
 * NODE_PATH 指向 playwright-core 的安装目录（见 README）。
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');

const BASE = process.env.BASE || 'http://localhost:8000';
const OUT = path.resolve(__dirname, '../../_ui_shots');
const CHROME =
  'C:/Users/QuiShui/AppData/Local/ms-playwright/chromium-1169/chrome-win/chrome.exe';

const problems = [];
const say = (s) => console.log(s);
const ok = (cond, msg) => {
  if (!cond) problems.push(msg);
};

const run = async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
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
  await page.waitForSelector('[data-dock="toolbar"]', { timeout: 20000 });

  // ---------- 时间轴页 ----------
  await page.goto(`${BASE}/timeline`, { waitUntil: 'load' });
  await page.waitForSelector('.fp-wind-svg', { timeout: 15000 });
  await page.waitForTimeout(3200); // 等生长动画跑完

  const geo = await page.evaluate(() => {
    const track = document.querySelector('.fp-wind');
    const tRect = track.getBoundingClientRect();
    const fill = document.querySelector('.fp-wind-fill');
    const trackPath = document.querySelector('.fp-wind-track');
    const cards = Array.from(document.querySelectorAll('.fp-wind-card')).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        x: Math.round(r.left - tRect.left),
        y: Math.round(r.top - tRect.top),
        w: Math.round(r.width),
        h: Math.round(r.height),
      };
    });
    return {
      trackW: Math.round(tRect.width),
      trackH: Math.round(tRect.height),
      pathLen: fill ? Math.round(fill.getTotalLength()) : 0,
      trackDash: trackPath ? getComputedStyle(trackPath).strokeDasharray : '',
      trackAnim: trackPath ? getComputedStyle(trackPath).animationName : '',
      dashArray: fill ? getComputedStyle(fill).strokeDasharray : '',
      dashOffset: fill ? parseFloat(getComputedStyle(fill).strokeDashoffset) : -1,
      cards,
      nodes: document.querySelectorAll('.fp-wind-node').length,
      years: document.querySelectorAll('.fp-wind-year').length,
    };
  });

  say(`\n[1] 轨道 ${geo.trackW}×${geo.trackH}，曲线长度 ${geo.pathLen}px`);
  say(`    卡片 ${geo.cards.length} 张，节点圆点 ${geo.nodes} 个，年份牌 ${geo.years} 个`);
  ok(geo.pathLen > 500, `曲线长度异常：${geo.pathLen}`);
  ok(geo.nodes > 0, '轨道上没有节点圆点');
  ok(/linear-gradient|fpWindFlow/.test(geo.trackAnim) || geo.trackAnim === 'fpWindFlow', '轨道底纹没有流动动画');
  ok(geo.trackDash.startsWith('1px') || geo.trackDash.startsWith('1'), `轨道底纹应是虚线：${geo.trackDash}`);

  // ---------- 左右交替 ----------
  const mid = geo.trackW / 2;
  const sides = geo.cards.map((c) => (c.x + c.w / 2 < mid ? 'L' : 'R'));
  say(`\n[2] 卡片站位：${sides.join(' ')}`);
  ok(new Set(sides).size === 2, '卡片没有左右交替');
  let altBreaks = 0;
  for (let i = 1; i < sides.length; i++) if (sides[i] === sides[i - 1]) altBreaks++;
  ok(altBreaks === 0, `有 ${altBreaks} 处连续同侧，S 形节奏断了`);

  // ---------- 两列互不重叠，且给曲线留出中间通道 ----------
  const leftCards = geo.cards.filter((_, i) => sides[i] === 'L');
  const rightCards = geo.cards.filter((_, i) => sides[i] === 'R');
  const leftMax = Math.max(...leftCards.map((c) => c.x + c.w), 0);
  const rightMin = Math.min(...rightCards.map((c) => c.x), Infinity);
  const chW = rightMin - leftMax;
  say(`\n[3] 左列最右 ${leftMax}px，右列最左 ${Math.round(rightMin)}px，中间通道宽 ${Math.round(chW)}px`);
  ok(rightMin > leftMax, '左右两列卡片发生重叠');

  // ---------- 曲线严格落在通道内 ----------
  const inChannel = await page.evaluate(() => {
    const path = document.querySelector('.fp-wind-fill');
    const total = path.getTotalLength();
    const out = [];
    for (let i = 0; i <= 500; i++) {
      // 无 viewBox 时，getPointAtLength 返回的就是相对 svg 左上角的 CSS 像素，
      // 也正是轨道坐标系，不要再减 rect.left/top。
      const p = path.getPointAtLength((total * i) / 500);
      out.push({ x: p.x, y: p.y });
    }
    return {
      minX: Math.min(...out.map((o) => o.x)),
      maxX: Math.max(...out.map((o) => o.x)),
      minY: Math.min(...out.map((o) => o.y)),
      maxY: Math.max(...out.map((o) => o.y)),
    };
  });
  say(
    `    曲线横向范围 ${Math.round(inChannel.minX)}–${Math.round(inChannel.maxX)}px，纵向 ${Math.round(
      inChannel.minY,
    )}–${Math.round(inChannel.maxY)}px`,
  );
  ok(
    inChannel.minX >= leftMax - 2 && inChannel.maxX <= rightMin + 2,
    `曲线越出了中间通道：${Math.round(inChannel.minX)}–${Math.round(inChannel.maxX)} 不在 ${leftMax}–${Math.round(rightMin)}`,
  );

  // ---------- 曲线确实是 S 形（横向往返摆动） ----------
  const dirs = [];
  for (let i = 1; i < sides.length; i++) dirs.push(sides[i]);
  const swing = inChannel.maxX - inChannel.minX;
  say(`    摆动幅度 ${Math.round(swing)}px（轨道宽 ${geo.trackW}px 的 ${Math.round((swing / geo.trackW) * 100)}%）`);
  ok(swing > 60, `曲线摆动幅度太小，看起来会是直线：${Math.round(swing)}px`);

  await page.screenshot({ path: `${OUT}/t1_timeline_top.png` });

  // ---------- 滚动：水位应推进 ----------
  const scroller = await page.$('[data-scroll-root]');
  const before = geo.dashOffset;
  await scroller.evaluate((el) => el.scrollTo({ top: el.scrollHeight * 0.45 }));
  await page.waitForTimeout(900);
  const midState = await page.evaluate(() => {
    const fill = document.querySelector('.fp-wind-fill');
    return {
      dashOffset: parseFloat(getComputedStyle(fill).strokeDashoffset),
      activeCards: document.querySelectorAll('.fp-wind-card.is-active').length,
      activeNodes: document.querySelectorAll('.fp-wind-node.is-active').length,
    };
  });
  say(`\n[4] 滚动前 dashoffset=${Math.round(before)}，滚到 45% 后 =${Math.round(midState.dashOffset)}`);
  say(`    高亮卡片 ${midState.activeCards} 张，高亮节点 ${midState.activeNodes} 个`);
  ok(midState.dashOffset < before - 50, '滚动后水位线没有推进');
  ok(midState.activeNodes === 1, `应恰好有 1 个节点高亮，实际 ${midState.activeNodes}`);
  await page.screenshot({ path: `${OUT}/t2_timeline_mid.png` });

  // ---------- 展开一个月，曲线要重新贴合 ----------
  await scroller.evaluate((el) => el.scrollTo({ top: 0 }));
  await page.waitForTimeout(500);
  const cardCount = await page.locator('.fp-wind-card').count();
  await page.locator('.fp-wind-card [data-month-toggle]').nth(1).click();
  await page.waitForTimeout(1200);
  const afterExpand = await page.evaluate(() => {
    const track = document.querySelector('.fp-wind');
    const tRect = track.getBoundingClientRect();
    const cards = Array.from(document.querySelectorAll('.fp-wind-card')).map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.textContent.slice(0, 6), h: Math.round(r.height) };
    });
    const fill = document.querySelector('.fp-wind-fill');
    return {
      trackH: Math.round(tRect.height),
      pathLen: Math.round(fill.getTotalLength()),
      tallest: Math.max(...cards.map((c) => c.h)),
    };
  });
  say(`\n[5] 展开 1 个月后：轨道高 ${afterExpand.trackH}px，曲线长 ${afterExpand.pathLen}px，最高卡片 ${afterExpand.tallest}px`);
  ok(afterExpand.pathLen > geo.pathLen, '展开后曲线长度没有随之增长，说明没有重新测量');
  ok(afterExpand.tallest > 90, '展开区域似乎没有撑开');
  await page.screenshot({ path: `${OUT}/t3_timeline_expanded.png` });

  // ---------- 展开全部 ----------
  await page.click('text=展开全部');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/t4_timeline_all.png` });
  const fullH = await scroller.evaluate((el) => el.scrollHeight);
  say(`\n[6] 展开全部后页面高度 ${fullH}px，可滚动 ${fullH > 900 ? '是' : '否'}`);

  // ---------- 窄屏降级 ----------
  await page.setViewportSize({ width: 640, height: 900 });
  await page.waitForTimeout(900);
  const narrow = await page.evaluate(() => ({
    hasSvg: !!document.querySelector('.fp-wind-svg'),
    cardW: Math.round(document.querySelector('.fp-wind-card').getBoundingClientRect().width),
    trackW: Math.round(document.querySelector('.fp-wind').getBoundingClientRect().width),
  }));
  say(`\n[7] 窄屏 640px：曲线 ${narrow.hasSvg ? '仍在' : '已隐藏'}，卡片宽 ${narrow.cardW}px / 轨道 ${narrow.trackW}px`);
  ok(!narrow.hasSvg, '窄屏应该隐藏 S 形曲线，退回单列');
  ok(narrow.cardW >= narrow.trackW - 4, '窄屏卡片应占满整行');
  await page.screenshot({ path: `${OUT}/t5_timeline_narrow.png` });

  await browser.close();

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
