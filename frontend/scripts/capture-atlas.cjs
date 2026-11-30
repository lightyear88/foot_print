const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { CHROME, BASE, OUT } = require('./test-env.cjs');
const phase = process.env.PHASE || 'after';
(async () => {
  fs.mkdirSync(path.join(OUT, 'atlas'), { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    await page.goto(`${BASE}/login`);
    await page.getByLabel('邮箱', { exact: true }).fill(process.env.TRAILMARK_TEST_EMAIL || 'admin@footprint.com');
    await page.getByLabel('密码', { exact: true }).fill(process.env.TRAILMARK_TEST_PASSWORD || 'admin123');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await page.waitForURL(`${BASE}/`);
    await page.waitForFunction(() => Array.from(document.querySelectorAll('img.leaflet-tile')).some(img => img.complete && img.naturalWidth));
    await page.waitForTimeout(4500);
    await page.screenshot({ path: path.join(OUT, 'atlas', `${phase}-desktop.png`) });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.waitForFunction(() => Array.from(document.querySelectorAll('img.leaflet-tile')).some(img => img.complete && img.naturalWidth));
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT, 'atlas', `${phase}-mobile.png`) });
    console.log(`Captured ${phase} from ${BASE}`);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
