/* Map workspace geometry: sidebar/settings combinations, panel exclusivity,
 * scrollable palettes and viewport bounds. Uses the runner's isolated fixtures. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { CHROME } = require('./test-env.cjs');
const BASE = process.env.BASE || 'http://localhost:8000';
const OUT = path.resolve(__dirname, '../../_dock_shots');
let browser;
const errors = [];
async function inside(inner, outer, message) {
  const a=await inner.boundingBox(), b=await outer.boundingBox();
  assert(a&&b,`${message}: missing rectangle`);
  assert(a.x>=b.x-1&&a.y>=b.y-1&&a.x+a.width<=b.x+b.width+1&&a.y+a.height<=b.y+b.height+1,message);
}
async function rightAnchored(page,panel) {
  const p=await panel.boundingBox(),b=await page.locator('.fp-atlas-map-bar').boundingBox();
  assert(Math.abs(p.x+p.width-b.x-b.width)<2,'panel does not align with its right-side trigger');
  assert(p.y>=b.y+b.height,'panel covers map action buttons');
}
async function run() {
  fs.mkdirSync(OUT,{recursive:true});
  browser=await chromium.launch({executablePath:CHROME,headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`${BASE}/login`);
  await page.getByLabel('邮箱',{exact:true}).fill('admin@footprint.com');
  await page.getByLabel('密码',{exact:true}).fill('admin123');
  await page.getByRole('button',{name:'登录',exact:true}).click();
  await page.locator('[data-map-workspace]').waitFor();
  const settings=page.getByRole('button',{name:'地图设置',exact:true});
  const canvas=page.locator('.fp-atlas-canvas');
  for(const [sidebarCollapsed,settingsOpen] of [[false,false],[false,true],[true,true],[true,false]]) {
    const collapsed=await page.locator('[data-dock="menu"]').count()>0;
    if(collapsed!==sidebarCollapsed) await page.getByRole('button',{name:sidebarCollapsed?'收起侧边栏':'展开菜单',exact:true}).click();
    if((await settings.getAttribute('aria-expanded')==='true')!==settingsOpen) await settings.click();
    await page.waitForTimeout(300);
    await inside(page.locator('.fp-atlas-map'),page.locator('main'),'map exceeds main');
    const mapBox=await canvas.boundingBox(),mainBox=await page.locator('main').boundingBox();
    assert.equal(mapBox.height,mainBox.height);assert.equal(mapBox.width,mainBox.width);
    if(settingsOpen) {await inside(page.locator('[data-dock="toolbar"]'),canvas,'settings exceeds canvas');await rightAnchored(page,page.locator('[data-dock="toolbar"]'));}
    if(sidebarCollapsed) {
      const menu=await page.locator('[data-dock="menu"]').boundingBox();
      const header=await page.locator('.fp-atlas-heading').boundingBox();
      assert(menu.x+menu.width<=header.x||menu.y+menu.height<=header.y,'collapsed menu covers header');
    }
    await page.screenshot({path:path.join(OUT,`sidebar-${sidebarCollapsed}-settings-${settingsOpen}.png`)});
    console.log(`PASS sidebarCollapsed=${sidebarCollapsed} settingsOpen=${settingsOpen}`);
  }
  await settings.click();
  await page.getByRole('button',{name:'视图层级',exact:true}).click();
  await page.locator('[title^="选择颜色"]').first().click();
  const palette=page.locator('.fp-palette');
  await palette.scrollIntoViewIfNeeded();
  assert.equal(await palette.locator('.fp-swatch').count(),15);
  await inside(palette,canvas,'palette is clipped by map canvas');
  await page.screenshot({path:path.join(OUT,'palette-scroll.png')});
  await page.getByRole('button',{name:'搜索',exact:true}).click();
  await page.locator('[data-dock="toolbar"]').waitFor({state:'hidden'});
  await inside(page.locator('[data-dock="secondary"]'),canvas,'search exceeds canvas');
  await rightAnchored(page,page.locator('[data-dock="secondary"]'));
  await page.getByRole('button',{name:'筛选',exact:true}).click();
  await page.getByRole('region',{name:'搜索足迹'}).waitFor({state:'hidden'});
  await inside(page.locator('[data-dock="secondary"]'),canvas,'filter exceeds canvas');
  await rightAnchored(page,page.locator('[data-dock="secondary"]'));
  await page.getByRole('button',{name:'关闭筛选'}).click();
  console.log('PASS palette scrolling and mutually exclusive panels');
  for(const width of [1280,1024,768,390,320]) {
    await page.setViewportSize({width,height:844});
    await page.waitForTimeout(300);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`horizontal overflow at ${width}`);
    await inside(page.locator('.fp-atlas-map'),page.locator('main'),`map exceeds main at ${width}`);
    await settings.click();
    await inside(page.locator('[data-dock="toolbar"]'),canvas,`settings exceeds canvas at ${width}`);
    await page.getByRole('button',{name:'搜索',exact:true}).click();
    await inside(page.locator('[data-dock="secondary"]'),canvas,`search exceeds canvas at ${width}`);
    await page.getByRole('button',{name:'筛选',exact:true}).click();
    await inside(page.locator('[data-dock="secondary"]'),canvas,`filter exceeds canvas at ${width}`);
    await page.getByRole('button',{name:'关闭筛选'}).click();
    await page.screenshot({path:path.join(OUT,`viewport-${width}.png`)});
    console.log(`PASS viewport ${width} × 844`);
  }
  assert.deepEqual(errors,[]);
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{await browser?.close();});
