// Read-only screenshots for the map and travel journal review.
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright-core');
const {CHROME,BASE,OUT}=require('./test-env.cjs');
const phase=process.env.PHASE||'refined';
(async()=>{
 const dir=path.join(OUT,'review');fs.mkdirSync(dir,{recursive:true});
 const browser=await chromium.launch({executablePath:CHROME,headless:true});
 try {
  const page=await browser.newPage({viewport:{width:1440,height:960}});
  await page.goto(`${BASE}/login`);
  await page.getByLabel('邮箱',{exact:true}).fill(process.env.TRAILMARK_TEST_EMAIL||'admin@footprint.com');
  await page.getByLabel('密码',{exact:true}).fill(process.env.TRAILMARK_TEST_PASSWORD||'admin123');
  await page.getByRole('button',{name:'登录',exact:true}).click();await page.waitForURL(`${BASE}/`);
  await page.waitForTimeout(2000);
  await page.locator('.fp-toast').waitFor({state:'hidden'});
  for(const [name,label] of [['map',''],['settings','地图设置'],['search','搜索'],['filter','筛选'],['recent','最近足迹']]) {
   if(label) await page.getByRole('button',{name:label,exact:true}).click();
   await page.waitForTimeout(350);
   await page.screenshot({path:path.join(dir,`${phase}-${name}-desktop.png`)});
   if (name === 'settings' && phase === 'glass') {
    await page.getByRole('button',{name:'聚合标记',exact:true}).click();
    await page.getByRole('group',{name:'聚合标记样式'}).waitFor();
    await page.waitForTimeout(280);
    await page.screenshot({path:path.join(dir,'glass-clusters-desktop.png')});
   }
  }
  await page.keyboard.press('Escape');
  await page.goto(`${BASE}/timeline`);await page.locator('[data-month-toggle]').first().waitFor();await page.waitForTimeout(350);
  await page.screenshot({path:path.join(dir,`${phase}-timeline-desktop.png`)});
  await page.getByRole('button',{name:'展开全部',exact:true}).click();await page.waitForTimeout(300);
  const city=page.getByRole('button',{name:/^📁/}).first();if(await city.count()) await city.click();
  await page.waitForTimeout(300);await page.screenshot({path:path.join(dir,`${phase}-timeline-expanded.png`)});
  await page.goto(`${BASE}/stats`);await page.locator('[data-chart]').first().waitFor();await page.waitForTimeout(500);
  await page.screenshot({path:path.join(dir,`${phase}-stats-desktop.png`)});
  await page.locator('[data-scroll-root]').evaluate(el=>el.scrollTo({top:600}));await page.waitForTimeout(300);
  await page.screenshot({path:path.join(dir,`${phase}-stats-details.png`)});
  await page.setViewportSize({width:390,height:844});await page.goto(`${BASE}/timeline`);await page.locator('[data-month-toggle]').first().waitFor();await page.waitForTimeout(350);
  await page.screenshot({path:path.join(dir,`${phase}-timeline-mobile.png`)});
  await page.goto(`${BASE}/stats`);await page.locator('[data-chart]').first().waitFor();await page.waitForTimeout(350);
  await page.screenshot({path:path.join(dir,`${phase}-stats-mobile.png`)});
  await page.goto(BASE);await page.locator('[data-map-workspace]').waitFor();await page.waitForTimeout(1000);
  await page.screenshot({path:path.join(dir,`${phase}-map-mobile.png`)});
  console.log(`Captured ${phase} review from ${BASE}`);
 } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
