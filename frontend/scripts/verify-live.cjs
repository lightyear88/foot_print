/* Read-only integration checks against running services. No API fixtures.
 * BASE, CHROME, TRAILMARK_TEST_EMAIL and TRAILMARK_TEST_PASSWORD are optional.
 * Existing records, profiles and permissions are never changed. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { CHROME, BASE, OUT } = require('./test-env.cjs');

const output = path.join(OUT, 'live');
const report = { fixtureBackend: false, passed: [], counts: {}, externalWarnings: [], errors: [] };
const email = process.env.TRAILMARK_TEST_EMAIL || 'admin@footprint.com';
const password = process.env.TRAILMARK_TEST_PASSWORD || 'admin123';
let browser, page;

async function check(name, fn) {
  await fn();
  report.passed.push(name);
  console.log(`PASS ${name}`);
}
async function screenshot(name) {
  await page.screenshot({ path: path.join(output, `${name}.png`) });
}
async function noOverflow() {
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Horizontal page overflow');
}

async function run() {
  fs.mkdirSync(output, { recursive: true });
  browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  page = await context.newPage();
  page.on('pageerror', err => report.errors.push(err.message));
  page.on('requestfailed', request => {
    if (request.url().startsWith('https://')) report.externalWarnings.push(new URL(request.url()).hostname);
  });
  let writeRequests = 0;
  page.on('request', request => {
    if (['PUT', 'DELETE'].includes(request.method()) && new URL(request.url()).pathname.startsWith('/api/')) writeRequests++;
  });

  await check('真实后端健康检查与登录', async () => {
    const health = await context.request.get(`${BASE}/api/health`);
    assert.equal(health.status(), 200);
    assert.equal((await health.json()).service, 'footprint-api');
    await page.goto(`${BASE}/login`);
    await page.getByRole('heading', { name: '欢迎回来' }).waitFor();
    await screenshot('login');
    await page.getByLabel('邮箱', { exact: true }).fill(email);
    await page.getByLabel('密码', { exact: true }).fill(password);
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await page.locator('[data-map-workspace]').waitFor({ timeout: 20000 });
  });

  const token = await page.evaluate(() => localStorage.getItem('token'));
  assert(token, 'No session token after login');
  const headers = { Authorization: `Bearer ${token}` };
  let markers, currentUser;
  await check('MySQL 真实足迹、统计、行政区与用户数据', async () => {
    const responses = await Promise.all(['/markers', '/stats', '/regions', '/auth/me'].map(p => context.request.get(`${BASE}/api${p}`, { headers })));
    responses.forEach(response => assert.equal(response.status(), 200));
    const [markerData, stats, regions, user] = await Promise.all(responses.map(response => response.json()));
    markers = markerData.items;
    currentUser = user;
    assert(Array.isArray(markers));
    assert(Array.isArray(regions.items));
    assert.equal(stats.marker_count, markerData.total);
    report.counts = { markers: markerData.total, photos: stats.photo_count, provinces: stats.province_count, cities: stats.city_count };
    console.log(`DATA ${JSON.stringify(report.counts)}`);
  });

  await check('真实地图瓦片、标记与工具面板', async () => {
    await page.waitForFunction(() => Array.from(document.querySelectorAll('img.leaflet-tile')).some(img => img.complete && img.naturalWidth > 0), { timeout: 25000 });
    await page.waitForTimeout(700);
    report.counts.loadedTiles = await page.locator('img.leaflet-tile').evaluateAll(images => images.filter(img => img.complete && img.naturalWidth > 0).length);
    if (markers.length) assert(await page.locator('.fp-pin, .fp-cluster').count() > 0);
    await screenshot('map');
    await page.getByRole('button',{name:'最近足迹',exact:true}).click();
    const journal=page.getByRole('dialog',{name:'最近足迹',exact:true});
    const recent=journal.locator('[data-marker-id]');
    assert.equal(await recent.count(),Math.min(markers.length,6));
    if(markers.length) {
      await recent.first().click();await journal.waitFor({state:'hidden'});
      await page.getByRole('button',{name:'查看全部足迹'}).click();
    } else await page.keyboard.press('Escape');
    await page.getByRole('button',{name:'地图设置',exact:true}).click();
    await page.locator('[data-dock="toolbar"]').waitFor();
    await page.getByRole('button', { name: '搜索', exact: true }).click();
    await page.locator('[data-dock="toolbar"]').waitFor({state:'hidden'});
    if (markers.length) {
      await page.getByRole('searchbox').fill(markers[0].name);
      await page.locator('[aria-label="搜索足迹"] button').filter({ hasText: markers[0].name }).first().waitFor();
    }
    await page.getByRole('button', { name: '关闭搜索' }).click();
    await page.getByRole('button', { name: '添加标记', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '记下这一站', exact: true });
    await dialog.waitFor();
    assert.equal(await dialog.locator('[aria-pressed]').count(), 10);
    await screenshot('marker-form');
    await dialog.getByRole('button', { name: '取消', exact: true }).click();
  });

  await check('真实统计图表和时间轴', async () => {
    await page.goto(`${BASE}/stats`);
    await page.getByRole('heading', { name: '足迹统计', exact: true }).waitFor();
    if (markers.length) await page.locator('[data-chart]').first().waitFor();
    if (markers.length) {
      await page.getByRole('region',{name:'统计摘要'}).waitFor();
      assert.equal(await page.locator('[data-chart]').count(),2+(markers.some(m=>m.visit_date?.length>=4)?1:0)+(markers.some(m=>m.visit_date?.length>=7)?1:0));
    }
    await page.waitForTimeout(400);
    await screenshot('stats');
    await page.goto(`${BASE}/timeline`);
    await page.getByRole('heading', { name: '时间轴', exact: true }).waitFor();
    if (markers.length) {
      await page.locator('[data-month-toggle]').first().waitFor();
      await page.getByRole('region',{name:'旅程概览'}).waitFor();
      const photoButton=page.locator('.fp-journey-feature');
      if(await photoButton.count()) {
        await photoButton.click();await page.getByRole('dialog').waitFor();await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'hidden'});
      }
      await page.getByRole('button', { name: '展开全部', exact: true }).click();
      await page.waitForTimeout(300);
      assert(await page.locator('.fp-wind-fill').evaluate(el => el.getTotalLength() > 0));
    }
    await screenshot('timeline');
  });

  await check('个人中心与危险操作确认，仅打开后取消', async () => {
    await page.goto(`${BASE}/profile`);
    await page.getByRole('button', { name: '编辑资料' }).click();
    await page.getByRole('dialog', { name: '编辑资料', exact: true }).getByLabel('昵称').waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await screenshot('profile');
    if (currentUser.is_admin) {
      await page.goto(`${BASE}/admin`);
      await page.locator('tbody tr').first().waitFor();
      const deleteButton = page.locator('button[title="删除"]').first();
      await deleteButton.waitFor();
      await deleteButton.click();
      const dialog = page.getByRole('alertdialog', { name: '删除用户', exact: true });
      await dialog.waitFor();
      await dialog.getByRole('button', { name: '取消', exact: true }).click();
      await screenshot('admin');
    }
    assert.equal(writeRequests, 0, 'Read-only check unexpectedly changed data');
  });

  await check('真实 GeoJSON 导出下载', async () => {
    await page.goto(`${BASE}/import-export`);
    await page.getByRole('heading', { name: '导入导出', exact: true }).waitFor();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: '全部数据', exact: true }).first().click();
    const result = await download;
    assert.equal(result.suggestedFilename(), 'footprint_export.geojson');
    assert.equal(await result.failure(), null);
    const response = await context.request.post(`${BASE}/api/io/export`, { headers, data: { format: 'geojson', export_type: 'all' } });
    assert.equal(response.status(), 200);
    const body = await response.json();
    assert.equal(body.type, 'FeatureCollection');
    assert(Array.isArray(body.features));
    await screenshot('import-export');
  });

  await check('移动端真实页面与减少动态效果', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const routes = ['/stats', '/timeline', '/profile', '/import-export', ...(currentUser.is_admin ? ['/admin'] : []), '/'];
    for (const route of routes) {
      await page.goto(`${BASE}${route}`);
      await page.waitForTimeout(500);
      await noOverflow();
      assert.equal(await page.getByText('暂时无法加载', { exact: true }).count(), 0);
      await screenshot(`mobile-${route.slice(1) || 'map'}`);
    }
    assert.equal(writeRequests, 0);
  });

  const photo = markers.flatMap(marker => marker.photos || [])[0];
  if (photo) await check('真实照片文件可读取', async () => {
    const response = await context.request.get(new URL(photo.url, BASE).href);
    assert.equal(response.status(), 200);
    assert((response.headers()['content-type'] || '').startsWith('image/'));
  });
  assert.deepEqual(report.errors, []);
  report.externalWarnings = [...new Set(report.externalWarnings)];
  console.log(`\n${report.passed.length} live scenarios passed. Screenshots: ${output}`);
}

run().catch(async error => {
  report.errors.push(error.message);
  if (page && !page.isClosed()) await screenshot('failure').catch(() => {});
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(report, null, 2));
  await browser?.close();
});
