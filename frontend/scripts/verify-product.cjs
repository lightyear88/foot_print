/* Frontend behavior regression using API contract fixtures; never writes to a real backend.
 * Start Vite, then npm run test:ui. BASE and CHROME can override preview/browser paths. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { CHROME, BASE, OUT } = require('./test-env.cjs');
const { installFixtures, user } = require('./product-fixtures.cjs');
const failures = [], passed = [];
let browser;
async function test(name, fn) { await fn(); passed.push(name); console.log(`PASS ${name}`); }
async function visible(locator) { await locator.waitFor({state:'visible'}); }
async function hidden(locator) { await locator.waitFor({state:'hidden'}); }
async function openPage(context, route) { const p=await context.newPage(); p.on('pageerror',e=>failures.push(e.message)); await p.goto(`${BASE}${route}`); return p; }
async function authenticate(context) { await context.addInitScript(u=>{localStorage.setItem('token','fixture-token');localStorage.setItem('user',JSON.stringify(u));},user); }
async function shot(page,name) { await page.screenshot({path:path.join(OUT,`product-${name}.png`)}); }
async function noOverflow(page) { assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'document overflows horizontally'); }
async function noOverlap(page,a,b) { const x=await page.locator(a).boundingBox(),y=await page.locator(b).boundingBox(); assert(x&&y);assert(!(x.x<y.x+y.width&&y.x<x.x+x.width&&x.y<y.y+y.height&&y.y<x.y+x.height),'dock controls overlap'); }
async function run() {
 fs.mkdirSync(OUT,{recursive:true});
 browser=await chromium.launch({executablePath:CHROME,headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:960}});
 const state=await installFixtures(context);
 let page;
 await test('登录：字段标签、失败反馈、处理中禁用和成功导航',async()=>{
  page=await openPage(context,'/login');
  await visible(page.getByRole('heading',{name:'欢迎回来'}));
  await shot(page,'login');
  await page.getByLabel('邮箱',{exact:true}).fill('admin@footprint.com');
  await page.getByLabel('密码',{exact:true}).fill('incorrect');
  state.failLogin=true;state.delay=250;
  await page.getByRole('button',{name:'登录',exact:true}).click();
  assert(await page.getByRole('button',{name:'登录中…'}).isDisabled());
  await visible(page.getByRole('alert').filter({hasText:'邮箱或密码不正确'}));
  state.failLogin=false;state.delay=0;
  await page.getByLabel('密码',{exact:true}).fill('admin123');
  await page.getByRole('button',{name:'登录',exact:true}).click();
  await visible(page.locator('[data-map-workspace]'));
 });
 await test('地图工作区：侧栏与设置四种组合、边界及单一主操作',async()=>{
  assert.equal(await page.getByRole('button',{name:'添加标记',exact:true}).count(),1);
  for(const [sidebar,toolbar] of [[false,false],[true,false],[true,true],[false,true]]) {
   const currentSidebar=await page.locator('button[title="展开菜单"][data-dock="menu"]').count()>0;
   if(currentSidebar!==sidebar) await page.locator(`button[title="${sidebar?'收起侧边栏':'展开菜单'}"]${sidebar?'': '[data-dock="menu"]'}`).click();
   const settings=page.getByRole('button',{name:'地图设置',exact:true});
   const currentToolbar=await settings.getAttribute('aria-expanded')==='false';
   if(currentToolbar!==toolbar) await settings.click();
   await page.waitForTimeout(300);
   if(sidebar&&!toolbar) await noOverlap(page,'[data-dock="menu"]','[data-dock="toolbar"]');
   const map=await page.locator('.fp-atlas-canvas').boundingBox(),main=await page.locator('main').boundingBox();
   assert.equal(map.height,main.height);assert.equal(map.width,main.width);assert.equal(map.y,main.y);
   await noOverlap(page,'.fp-atlas-heading','.fp-atlas-actions');
   await noOverflow(page);
  }
  await page.getByRole('button',{name:'地图设置',exact:true}).click();
  await shot(page,'map');
  await page.locator('[data-dock="toolbar"] button[title="收起工具栏"]').focus();
  await page.keyboard.press('Escape');await hidden(page.locator('[data-dock="toolbar"]'));
  assert(await page.getByRole('button',{name:'地图设置',exact:true}).evaluate(el=>el===document.activeElement));
  await page.getByRole('button',{name:'地图设置',exact:true}).click();
  await page.locator('[data-dock="toolbar"] button[title="收起工具栏"]').click();
  assert(await page.getByRole('button',{name:'地图设置',exact:true}).evaluate(el=>el===document.activeElement));
 });
 await test('地图概览：鼠标、键盘、触摸调整宽度与刷新记忆',async()=>{
  const slider=page.getByRole('slider',{name:'调整足迹概览宽度'}),card=page.locator('.fp-atlas-heading');
  const before=await card.boundingBox(),handle=await slider.boundingBox();
  await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);await page.mouse.down();
  await page.mouse.move(handle.x+handle.width/2+72,handle.y+handle.height/2,{steps:6});await page.mouse.up();
  const wider=await card.boundingBox();assert(wider.width>=before.width+65);
  await page.reload();await visible(slider);await page.waitForFunction(w=>Math.abs(document.querySelector('.fp-atlas-heading').offsetWidth-w)<=1,wider.width);
  await slider.press('ArrowLeft');assert((await card.boundingBox()).width<wider.width);
  await slider.press('End');await noOverlap(page,'.fp-atlas-heading','.fp-atlas-actions');
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>document.querySelector('.fp-atlas-heading').offsetWidth<=310);
  const mobile=await card.boundingBox(),grip=await slider.boundingBox();
  const client=await context.newCDPSession(page);
  const x=grip.x+grip.width/2,y=grip.y+grip.height/2;
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-60,y}]});
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForFunction(w=>document.querySelector('.fp-atlas-heading').offsetWidth<w-40,mobile.width);
  await noOverflow(page);await client.detach();
  await page.setViewportSize({width:1440,height:960});await slider.dblclick();
  await page.waitForFunction(()=>document.querySelector('.fp-atlas-heading').offsetWidth===486);
 });
 await test('聚合：四种徽章即选即换、刷新记忆、展开与缩放衔接',async()=>{
  const badges=page.locator('.leaflet-marker-pane .fp-cluster');
  await visible(badges.first());
  assert.equal(await badges.first().getAttribute('data-shape'),'pin');
  await page.getByRole('button',{name:'地图设置',exact:true}).click();
  await page.getByRole('button',{name:'聚合标记',exact:true}).click();
  const picker=page.getByRole('group',{name:'聚合标记样式'});await visible(picker);
  const signature=()=>badges.evaluateAll(nodes=>nodes.map(n=>n.textContent+':'+n.parentElement.style.transform).sort());
  const positions=await signature();
  for(const [name,shape] of [['圆章','round'],['叠片','stack'],['六角','hex']]){
   await picker.getByRole('button',{name,exact:true}).click();
   await page.waitForFunction(id=>Array.from(document.querySelectorAll('.leaflet-marker-pane .fp-cluster')).every(n=>n.dataset.shape===id),shape);
   assert.deepEqual(await signature(),positions);
  }
  await page.reload();await visible(badges.first());assert.equal(await badges.first().getAttribute('data-shape'),'hex');
  const zooming=page.locator('.leaflet-map-pane.leaflet-zoom-anim'),clustering=page.locator('.leaflet-map-pane.leaflet-cluster-anim');
  const leg=page.locator('.fp-spider-leg').first();
  const small=badges.filter({hasText:/^[23]$/}).first();
  await small.click();await leg.waitFor({state:'attached',timeout:5000});await clustering.waitFor({state:'detached',timeout:5000});
  await page.locator('.leaflet-container').click({position:{x:100,y:600}});
  await leg.waitFor({state:'detached',timeout:5000});await clustering.waitFor({state:'detached',timeout:5000});
  const waitZoom = async () => {
   await zooming.waitFor({state:'attached',timeout:3000});
   await clustering.waitFor({state:'attached',timeout:3000});
   await clustering.waitFor({state:'detached',timeout:5000});
  };
  await badges.filter({hasText:/^(?:[4-9]|\d{2,})$/}).first().click();
  await waitZoom();
  await page.mouse.move(785,560);await page.mouse.wheel(0,120);
  await waitZoom();
  await page.emulateMedia({reducedMotion:'reduce'});await page.getByRole('button',{name:'查看全部足迹'}).click();
  await visible(badges.first());
  assert(await badges.first().evaluate(el=>parseFloat(getComputedStyle(el).transitionDuration)<.001));
  assert.equal(await clustering.count(),0);
  await page.emulateMedia({reducedMotion:'no-preference'});
 });
 await test('最近足迹：按日期排列、地图定位、复位、空态和失败重试',async()=>{
  const journal=page.getByRole('dialog',{name:'最近足迹',exact:true});
  const rows=journal.locator('[data-marker-id]');
  await page.getByRole('button',{name:'最近足迹',exact:true}).click();await visible(journal);
  assert.equal(await rows.count(),6);
  const ordered=state.markers.toSorted((a,b)=>b.visit_date.localeCompare(a.visit_date)||b.id-a.id);
  assert.equal(await rows.first().getAttribute('data-marker-id'),String(ordered[0].id));
  const before=state.requests.length;
  await rows.first().click();await hidden(journal);
  await page.getByRole('button',{name:'最近足迹',exact:true}).click();assert.equal(await rows.first().getAttribute('aria-pressed'),'true');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'查看全部足迹'}).click();
  await page.getByRole('button',{name:'最近足迹',exact:true}).click();assert.equal(await rows.first().getAttribute('aria-pressed'),'false');await page.keyboard.press('Escape');
  assert.equal(state.requests.length,before,'view-only actions unexpectedly call the API');
  const saved=state.markers;state.markers=[];await page.reload();await page.getByRole('button',{name:'最近足迹',exact:true}).click();await visible(page.getByText('等你记录第一站'));await page.keyboard.press('Escape');
  state.markers=saved;state.failMarkers=true;await page.reload();await visible(page.getByText('足迹数据加载失败'));
  assert.equal(await page.getByText('等你记录第一站').count(),0);
  state.failMarkers=false;await page.getByRole('button',{name:'重新加载',exact:true}).click();await page.getByRole('button',{name:'最近足迹',exact:true}).click();await visible(rows.first());await page.keyboard.press('Escape');
 });
 await test('地图搜索：搜索筛选互斥、等待与失败重试、无结果',async()=>{
  await page.getByRole('button',{name:'搜索',exact:true}).click();
  await visible(page.getByRole('region',{name:'搜索足迹'}));
  assert.equal(await page.getByRole('button',{name:'地图设置',exact:true}).getAttribute('aria-expanded'),'false');
  await page.getByRole('button',{name:'筛选',exact:true}).click();
  await hidden(page.getByRole('region',{name:'搜索足迹'}));
  await page.getByRole('button',{name:'关闭筛选'}).click();
  await page.getByRole('button',{name:'搜索',exact:true}).click();
  state.failSearch=true;
  await page.getByRole('searchbox').fill('西湖');
  await visible(page.getByText('搜索暂时不可用，请重试。'));
  state.failSearch=false;
  await page.getByRole('button',{name:'重新搜索'}).click();
  await visible(page.locator('[aria-label="搜索足迹"] button').filter({hasText:'西湖'}).first());
  await page.getByRole('searchbox').fill('没有这条足迹');
  await visible(page.getByText('没有匹配「没有这条足迹」的地点'));
  await page.getByRole('button',{name:'关闭搜索'}).click();
 });
 await test('地图着色：省界晚于足迹返回时仍使用当前数据',async()=>{
  const c=await browser.newContext({viewport:{width:1200,height:900}}), data=await installFixtures(c);
  data.markers=data.markers.slice(0,2);await authenticate(c);
  let releaseGeometry;const gate=new Promise(resolve=>releaseGeometry=resolve);
  await c.route('https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json',async route=>{
   await gate;
   await route.fulfill({contentType:'application/json',body:JSON.stringify({type:'FeatureCollection',features:[{type:'Feature',properties:{name:'浙江省',adcode:330000},geometry:{type:'Polygon',coordinates:[[[120,30.1],[120.3,30.1],[120.3,30.4],[120,30.4],[120,30.1]]]}}]})});
  });
  try {
   const p=await openPage(c,'/');await visible(p.locator('.fp-pin').first());
   assert.equal(await p.locator('.leaflet-overlay-pane path').count(),0);
   releaseGeometry();await visible(p.locator('.leaflet-overlay-pane path[fill="#6366f1"][fill-opacity="0.22"]'));
  } finally {releaseGeometry();await c.close();}
 });
 await test('标记表单：焦点隔离、POI 异常与键盘选择、日历、保存契约',async()=>{
  await page.getByRole('button',{name:'添加标记',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'添加标记点',exact:true});await visible(dialog);
  assert(await page.evaluate(()=>document.activeElement.closest('dialog')!==null));
  for(let i=0;i<22;i++) await page.keyboard.press('Tab');
  assert(await page.evaluate(()=>document.activeElement.closest('dialog')!==null),'focus escaped modal');
  assert.equal(await dialog.locator('[aria-pressed]').count(),10);
  state.failPlaces=true;
  await dialog.getByRole('combobox').fill('西湖');
  await visible(dialog.getByText('搜索服务暂时不可用'));
  state.failPlaces=false;await dialog.getByRole('button',{name:'重试',exact:true}).click();
  await visible(dialog.getByRole('option').first());
  await dialog.getByRole('combobox').focus();await page.keyboard.press('Enter');
  assert.equal(await dialog.getByLabel('地点名称').inputValue(),'西湖');
  await dialog.getByLabel('访问日期',{exact:false}).click();
  await visible(dialog.getByRole('dialog',{name:'选择访问日期'}));
  await page.keyboard.press('Escape');await hidden(dialog.getByRole('dialog',{name:'选择访问日期'}));
  await visible(dialog);
  await shot(page,'marker');
  const saveButton = dialog.getByRole('button',{name:'保存',exact:true});
  const beforeSave = await saveButton.boundingBox();state.delay=300;
  await saveButton.click();assert(await saveButton.isDisabled());
  const pendingSave = await saveButton.boundingBox();assert.equal(pendingSave.width,beforeSave.width);
  await page.keyboard.press('Escape');await visible(dialog);
  await hidden(dialog);state.delay=0;
  const req=state.requests.findLast(r=>r.path==='/markers'&&r.method==='POST');
  assert.equal(req.body.icon_type,'city');assert.equal(req.body.latitude,30.24);assert.equal(req.body.longitude,120.14);assert.equal(req.body.province,'浙江省');
 });
 await test('统计：数据图表、重试和空态清晰区分',async()=>{
  await page.goto(`${BASE}/stats`);await visible(page.getByRole('heading',{name:'足迹统计',exact:true}));
  await page.locator('[data-chart]').first().waitFor();
  assert.equal(await page.locator('[data-chart]').count(),4);await page.waitForTimeout(400);await shot(page,'stats');
  await visible(page.getByRole('region',{name:'统计摘要'}));
  assert((await page.getByRole('region',{name:'足迹总览'}).innerText()).includes(String(state.markers.length)));
  state.failStats=true;await page.reload();await visible(page.getByText('统计数据加载失败'));
  assert.equal(await page.locator('[data-chart]').count(),0);state.failStats=false;
  await page.getByRole('button',{name:'重新加载'}).click();await visible(page.locator('[data-chart]').first());
  const saved=state.markers;state.markers=[];await page.reload();await visible(page.getByText('从第一个地点开始积累'));assert.equal(await page.locator('[data-chart]').count(),0);
  state.markers=saved.map(m=>({...m,visit_date:''}));await page.reload();await visible(page.getByText('还没有访问日期'));await visible(page.getByText('还没有出行节奏数据'));
  assert.equal(await page.locator('[data-chart]').count(),2);assert((await page.getByRole('region',{name:'统计摘要'}).innerText()).includes(`0 / ${saved.length}`));state.markers=saved;
 });
 await test('时间轴：轨道几何、展开后重测、定位回地图',async()=>{
  await page.goto(`${BASE}/timeline`);await visible(page.locator('[data-month-toggle]').first());
  const feature=page.locator('.fp-journey-feature');await feature.click();
  const photos=page.getByRole('dialog',{name:'照片 · 1 / 2',exact:true});await visible(photos);await page.keyboard.press('Escape');await hidden(photos);
  assert(await feature.evaluate(el=>el===document.activeElement),'timeline photo did not restore focus');
  const geometry=await page.locator('.fp-wind-fill').evaluate(el=>({len:el.getTotalLength(),width:el.getBBox().width}));assert(geometry.len>500);assert(geometry.width>50);
  assert.equal(await page.locator('.fp-wind-track').evaluate(el=>getComputedStyle(el).animationName),'none');
  await page.locator('[data-year-link="2024"]').click();await page.waitForTimeout(100);
  const year=await page.locator('[data-year="2024"]').boundingBox(),nav=await page.locator('.fp-journey-toolbar').boundingBox();
  assert(year.y>=nav.y+nav.height-1&&year.y<300,'year jump is obscured by sticky navigation');
  await page.locator('[data-year-link="2026"]').click();
  await page.getByRole('button',{name:'展开全部'}).click();await page.waitForTimeout(300);
  await shot(page,'timeline');
  assert(await page.getByRole('button').filter({hasText:'江苏 · 徐州'}).count()>0);
  await page.getByRole('button',{name:/^📁.*江苏 · 徐州/}).click();
  await page.getByRole('button').filter({hasText:'定位'}).first().click();
  await visible(page.locator('[data-map-workspace]'));
 });
 await test('时间轴：无照片和日期、加载失败与重试、空态',async()=>{
  const c=await browser.newContext({viewport:{width:390,height:844}}),data=await installFixtures(c);
  data.markers=[{...data.markers[0],id:901,name:'未填写日期的地点',visit_date:'',province:'',city:'',description:'',photos:[],photo_count:0}];
  await authenticate(c);const p=await openPage(c,'/timeline');
  await visible(p.getByText('为地点补充访问日期，留住每一次出发。'));
  assert.equal(await p.locator('.fp-journey-feature').count(),0);await noOverflow(p);
  await p.locator('[data-year-link="未记录日期"]').click();await p.locator('[data-month-toggle="未记录日期"]').click();
  await visible(p.locator('.fp-journey-locate').filter({hasText:'未填写日期的地点'}));
  data.failMarkers=true;await p.reload();await visible(p.getByText('时间轴加载失败'));assert.equal(await p.locator('[data-month-toggle]').count(),0);
  data.failMarkers=false;await p.getByRole('button',{name:'重新加载',exact:true}).click();await visible(p.locator('[data-month-toggle]').first());
  data.markers=[];await p.reload();await visible(p.getByText('你的旅程，从这里开始'));await c.close();
 });
 await test('个人中心：滚动、资料提交、失败重试、密码校验',async()=>{
  await page.goto(`${BASE}/profile`);await visible(page.getByRole('heading',{name:'最近足迹'}));
  assert(await page.locator('[data-scroll-root]').evaluate(el=>el.scrollHeight>el.clientHeight));
  await page.getByRole('button',{name:'编辑资料'}).click();const d=page.getByRole('dialog',{name:'编辑资料',exact:true});
  await d.getByLabel('昵称').fill('远方的来信');state.failProfile=true;
  await d.getByRole('button',{name:'保存资料'}).click();await visible(d.getByRole('alert'));state.failProfile=false;
  await d.getByRole('button',{name:'保存资料'}).click();await hidden(d);await visible(page.getByRole('heading',{name:'远方的来信'}));
  await page.getByRole('button',{name:'修改密码'}).click();const pw=page.getByRole('dialog',{name:'修改密码',exact:true});
  await pw.getByLabel(/^原密码/).fill('admin123');await pw.getByLabel(/^新密码/).fill('newpass123');await pw.getByLabel(/^确认新密码/).fill('different');
  await pw.getByRole('button',{name:'确认修改'}).click();await visible(pw.getByText('两次输入的新密码不一致'));await page.keyboard.press('Escape');await hidden(pw);await shot(page,'profile');
 });
 await test('照片查看：键盘切换、当前缩略图不重置加载、图片错误和退出',async()=>{
  const photosContext=await browser.newContext({viewport:{width:1200,height:900}});const data=await installFixtures(photosContext);data.markers=data.markers.slice(0,2);data.markers[0].photos[1].url=`${BASE}/missing-photo.png`;
  await photosContext.route('**/missing-photo.png',route=>route.fulfill({status:404,body:'missing'}));
  await authenticate(photosContext);const p=await openPage(photosContext,'/');await visible(p.locator('.fp-pin').first());await p.locator('.fp-pin').filter({hasText:'⛰️'}).click();await p.locator('.popup-content img').first().click();
  const viewer=p.getByRole('dialog',{name:'照片 · 1 / 2',exact:true});await visible(viewer);await visible(viewer.getByAltText('沿途的风景'));
  await viewer.getByRole('button',{name:'查看第 1 张照片'}).click();assert.equal(await viewer.getByRole('status').count(),0);
  await p.keyboard.press('ArrowRight');await visible(p.getByText('照片暂时无法显示'));await p.getByRole('button',{name:'重新加载',exact:true}).click();await visible(p.getByText('照片暂时无法显示'));
  await p.keyboard.press('ArrowLeft');await visible(p.getByRole('dialog',{name:'照片 · 1 / 2',exact:true}));await p.keyboard.press('Escape');await hidden(viewer);await photosContext.close();
 });
 await test('导入导出：文件错误、上传成功、导出忙碌与下载',async()=>{
  await page.goto(`${BASE}/import-export`);await visible(page.getByRole('heading',{name:'导入导出',exact:true}));
  state.failImport=true;
  await page.locator('input[type="file"]').setInputFiles({name:'journey.geojson',mimeType:'application/geo+json',buffer:Buffer.from('{"type":"FeatureCollection","features":[]}')});await visible(page.getByText('文件解析失败'));
  state.failImport=false;
  await page.locator('input[type="file"]').setInputFiles({name:'journey.geojson',mimeType:'application/geo+json',buffer:Buffer.from('{"type":"FeatureCollection","features":[]}')});await visible(page.getByText('导入完成 · 3 个标记点'));
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'全部数据',exact:true}).first().click();assert.equal((await download).suggestedFilename(),'footprint_export.geojson');
  state.failExport=true;await page.getByRole('button',{name:'全部数据',exact:true}).first().click();await visible(page.getByText('导出失败，请稍后重试。'));state.failExport=false;await shot(page,'import-export');
 });
 await test('管理：用户加载失败可重试，删除与权限操作必须确认',async()=>{
  state.failUsers=true;await page.goto(`${BASE}/admin`);await visible(page.getByText('用户列表加载失败'));state.failUsers=false;await page.getByRole('button',{name:'重新加载'}).click();await visible(page.getByRole('cell',{name:'traveler@example.com'}));
  await page.getByRole('button',{name:'删除 山间来信',exact:true}).click();const confirm=page.getByRole('alertdialog',{name:'删除用户',exact:true});await visible(confirm);
  assert(await confirm.getByRole('button',{name:'取消',exact:true}).evaluate(el=>el===document.activeElement));
  const before=state.requests.filter(r=>r.method==='DELETE').length;await confirm.getByRole('button',{name:'取消',exact:true}).click();assert.equal(state.requests.filter(r=>r.method==='DELETE').length,before);
  await page.getByRole('button',{name:'禁用 山间来信',exact:true}).click();const active=page.getByRole('alertdialog',{name:'禁用用户',exact:true});await visible(active);await page.keyboard.press('Escape');await hidden(active);
  await page.getByRole('button',{name:'删除 山间来信',exact:true}).click();state.failDelete=true;await confirm.getByRole('button',{name:'删除用户',exact:true}).click();await visible(confirm.getByRole('alert'));state.failDelete=false;await confirm.getByRole('button',{name:'取消',exact:true}).click();await shot(page,'admin');
 });
 await test('减少动态效果：CSS、图表和地图同时响应，运行中切换有效',async()=>{
  await page.emulateMedia({reducedMotion:'reduce'});await page.goto(`${BASE}/stats`);await visible(page.locator('[data-chart]').first());
  const motion=await page.evaluate(()=>Array.from(document.querySelectorAll('.fp-item-in')).every(el=>parseFloat(getComputedStyle(el).animationDuration)<0.001&&getComputedStyle(el).animationDelay==='0s'));assert(motion);
  const options=await page.evaluate(async()=>{const source=performance.getEntriesByType('resource').find(r=>r.name.includes('/echarts_core.js?')).name;const e=await import(source);return Array.from(document.querySelectorAll('[_echarts_instance_]')).map(el=>{const o=e.getInstanceByDom(el)?.getOption();return {animation:o.animation,series:o.series[0].animation,duration:o.series[0].animationDuration};});});assert(options.length>=4);assert(options.every(v=>v.animation===false&&v.series===false&&v.duration===0));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForTimeout(100);
  const optionsAfter=await page.evaluate(async()=>{const source=performance.getEntriesByType('resource').find(r=>r.name.includes('/echarts_core.js?')).name;const e=await import(source);return Array.from(document.querySelectorAll('[_echarts_instance_]')).map(el=>e.getInstanceByDom(el)?.getOption().animation);});assert(optionsAfter.every(v=>v===true));
  await page.emulateMedia({reducedMotion:'reduce'});await page.goto(`${BASE}/`);await visible(page.locator('[data-map-workspace]'));
  await page.evaluate(async()=>{const source=performance.getEntriesByType('resource').find(r=>r.name.includes('/leaflet.js?')).name;const mod=await import(source);const L=mod.default||mod;const original=L.Map.prototype.flyTo;L.Map.prototype.flyTo=function(...args){window.__mapMotion={...args[2],zoomAnimation:this.options.zoomAnimation,fadeAnimation:this.options.fadeAnimation};return original.apply(this,args);};});
  await page.getByRole('button',{name:'搜索',exact:true}).click();await page.getByRole('searchbox').fill('广州塔');await page.locator('[aria-label="搜索足迹"] button').filter({hasText:'广州塔'}).click();
  const flight=await page.evaluate(()=>window.__mapMotion);assert.equal(flight.animate,false);assert.equal(flight.zoomAnimation,false);assert.equal(flight.fadeAnimation,false);
  await page.emulateMedia({reducedMotion:'no-preference'});
 });
 await test('移动端：所有页面无横向溢出，菜单与页头分离，弹窗在视口内',async()=>{
  await page.setViewportSize({width:390,height:844});
  for(const route of ['/stats','/profile','/import-export','/admin','/timeline','/']) {await page.goto(`${BASE}${route}`);await page.waitForTimeout(400);await noOverflow(page);if(route!=='/') await noOverlap(page,'[data-dock="menu-mobile"]','.fp-page-header');await shot(page,`mobile-${route.slice(1)||'map'}`);}
  assert(await page.locator('aside').evaluate(el=>el.inert));
  await page.getByRole('button',{name:'展开菜单',exact:true}).click();await visible(page.getByRole('navigation'));assert(await page.locator('main').evaluate(el=>el.inert));await page.keyboard.press('Escape');assert(!(await page.locator('main').evaluate(el=>el.inert)));
  await page.getByRole('button',{name:'搜索',exact:true}).click();const panel=await page.locator('[data-dock="secondary"]').boundingBox();assert(panel.x>=0&&panel.x+panel.width<=390);await page.getByRole('button',{name:'关闭搜索'}).click();
  await page.getByRole('button',{name:'最近足迹',exact:true}).click();const journal=page.getByRole('dialog',{name:'最近足迹',exact:true});await visible(journal);
  const journalBox=await journal.boundingBox();assert(journalBox.x>=0&&journalBox.x+journalBox.width<=390&&journalBox.height<=844);
  await journal.locator('[data-marker-id]').first().click();await hidden(journal);
  assert(await page.getByRole('button',{name:'最近足迹',exact:true}).evaluate(el=>el===document.activeElement),'journal did not restore focus');
  await page.getByRole('button',{name:'添加标记',exact:true}).click();const box=await page.getByRole('dialog',{name:'添加标记点',exact:true}).boundingBox();assert(box.x>=0&&box.x+box.width<=390&&box.height<=844);await page.keyboard.press('Escape');
 });
 await test('注册与移动登录：密码校验、标签和稳定排版',async()=>{
  const anon=await browser.newContext({viewport:{width:390,height:844}});await installFixtures(anon);const p=await openPage(anon,'/register');await visible(p.getByRole('heading',{name:'创建账号'}));
  await p.getByLabel('昵称').fill('旅人');await p.getByLabel('邮箱',{exact:true}).fill('test@example.com');await p.getByLabel('密码',{exact:true}).fill('secret12');await p.getByLabel('确认密码').fill('different');await p.getByRole('button',{name:'注册',exact:true}).click();await visible(p.getByText('两次输入的密码不一致'));await noOverflow(p);await shot(p,'mobile-register');
  await p.goto(`${BASE}/login`);await visible(p.getByRole('heading',{name:'欢迎回来'}));await noOverflow(p);await shot(p,'mobile-login');await anon.close();
 });
 assert.deepEqual(failures,[],'uncaught browser errors');
 console.log(`\n${passed.length} scenarios passed; no uncaught page errors. Screenshots: ${OUT}`);
 fs.writeFileSync(path.join(OUT,'product-results.json'),JSON.stringify({passed,failures,fixtureBackend:true},null,2));
 await context.close();
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();});
