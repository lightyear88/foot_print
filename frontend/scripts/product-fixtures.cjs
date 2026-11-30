// Deterministic browser fixtures only. No fixture data is bundled into the app.
const photo = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="#d9e4e1"/><path d="M0 400L200 160L400 350L600 80L800 340V500H0" fill="#779b8c"/><circle cx="150" cy="90" r="30" fill="#f6e7bc"/></svg>');
const user = { id: 1, username: '旅行记录者', email: 'admin@footprint.com', is_admin: true, is_active: true, created_at: '2024-05-01T08:00:00', avatar: '' };
const places = [
 ['西湖',30.24,120.14,'浙江省','杭州市','mountain'],['灵隐寺',30.24,120.10,'浙江省','杭州市','temple'],['城市书房',30.26,120.17,'浙江省','杭州市','city'],['西湖咖啡',30.25,120.15,'浙江省','杭州市','food'],
 ['广州塔',23.10,113.32,'广东省','广州市','city'],['云南大理古城',25.69,100.16,'云南省','大理白族自治州','temple'],['洱海',25.75,100.21,'云南省','大理白族自治州','mountain'],['云龙湖',34.23,117.15,'江苏省','徐州市','mountain'],
 ['故宫',39.92,116.39,'北京市','北京市','temple'],['外滩',31.24,121.49,'上海市','上海市','camera'],['鼓浪屿',24.44,118.06,'福建省','厦门市','camera'],['青城山',30.90,103.56,'四川省','成都市','hiking'],
 ['青岛海边',36.06,120.38,'山东省','青岛市','check'],['南京城墙',32.06,118.78,'江苏省','南京市','temple'],['古城客栈',26.87,100.23,'云南省','丽江市','hotel'],['桂林山水',25.27,110.29,'广西壮族自治区','桂林市','mountain'],
 ['太平街',28.19,112.97,'湖南省','长沙市','shopping'],['主题乐园',31.14,121.66,'上海市','上海市','theme'],
];
function makeMarkers() { return places.map(([name,latitude,longitude,province,city,icon_type],i) => ({ id:i+1,user_id:1,name,latitude,longitude,province,city,icon_type,description:'记住沿途的风景，也记住此刻的心情。',tags:[],visit_date:`${2026-Math.floor(i/8)}-${String(10-i%8).padStart(2,'0')}-12`,photo_count:i===0?2:0,photos:i===0?[{id:1,marker_id:1,filename:'journey.svg',original_name:'沿途的风景',is_cover:true,url:photo},{id:2,marker_id:1,filename:'memory.svg',original_name:'另一段记忆',is_cover:false,url:photo}]:[] })); }
async function installFixtures(context, options = {}) {
 const state = { markers:makeMarkers(), user:{...user}, failMarkers:false, failStats:false, failUsers:false, failPlaces:false, failSearch:false, failDelete:false, failLogin:false, failProfile:false, failImport:false, failExport:false, delay:0, requests:[], ...options };
 const users = [state.user,{...user,id:2,username:'山间来信',email:'traveler@example.com',is_admin:false}];
 await context.route('**/api/**', async route => {
  const req=route.request(), url=new URL(req.url());
  if (!url.pathname.startsWith('/api/')) return route.continue();
  const p=url.pathname.replace(/^\/api/,'');
  const body=req.postDataJSON?.() || {};
  state.requests.push({ path:p, method:req.method(), body });
  if(state.delay) await new Promise(r=>setTimeout(r,state.delay));
  const send=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  if(p==='/auth/login') return state.failLogin ? send({detail:'邮箱或密码不正确'},400) : send({access_token:'fixture-token',user:state.user});
  if(p==='/auth/register') return send({access_token:'fixture-token',user:state.user});
  if(p==='/auth/me') { if(req.method()==='PUT') { if(state.failProfile) return send({detail:'更新失败，请重试'},500); Object.assign(state.user,body); } return send(state.user); }
  if(p==='/auth/me/password') return send({detail:'密码已修改'});
  if(p==='/markers' && req.method()==='GET') return state.failMarkers ? send({detail:'加载失败'},503) : send({items:state.markers,total:state.markers.length});
  if(p==='/markers' && req.method()==='POST') { state.markers.push({...state.markers[0],...body,id:99}); return send({id:99,...body}); }
  if(p==='/markers/search') return state.failSearch ? send({detail:'搜索失败'},503) : send({items:state.markers.filter(m=>m.name.includes(body.keyword)),total:1});
  if(/^\/markers\/\d+$/.test(p)) { if(req.method()==='DELETE') { if(state.failDelete) return send({detail:'删除失败，请重试'},500); state.markers=state.markers.filter(m=>m.id!==Number(p.split('/').pop())); } return send({detail:'操作成功'}); }
  if(p==='/regions') return send({items:[]});
  if(p==='/search/places') return state.failPlaces ? send({detail:'服务暂时不可用'},503) : send({items:[{name:'西湖',display:'浙江省杭州市西湖区',lat:30.24,lng:120.14,province:'浙江省',city:'杭州市',category:'attraction',confidence:0.95,source:'amap'}]});
  if(p==='/stats') return state.failStats ? send({detail:'失败'},503) : send({province_count:new Set(state.markers.map(m=>m.province)).size,city_count:new Set(state.markers.map(m=>m.city)).size,district_count:0,marker_count:state.markers.length,photo_count:2,by_year:[{name:'2024',value:2},{name:'2025',value:8},{name:'2026',value:8}],by_region:[],by_tag:[]});
  if(p==='/stats/admin') return send({total_users:2,active_users:2,total_markers:state.markers.length,total_photos:2,total_regions:12});
  if(p==='/admin/users') return state.failUsers ? send({detail:'失败'},503) : send({items:users.filter(u=>u.username.includes(url.searchParams.get('search')||'')||u.email.includes(url.searchParams.get('search')||'')),total:users.length});
  if(/^\/admin\/users\//.test(p)) return state.failDelete ? send({detail:'操作失败，请重试'},500) : send({detail:'操作成功'});
  if(p==='/io/import') return state.failImport ? send({detail:'文件解析失败'},400) : send({markers_added:3});
  if(p==='/io/export') return state.failExport ? send({detail:'导出失败'},500) : route.fulfill({contentType:'application/octet-stream',body:'{"type":"FeatureCollection","features":[]}'});
  if(p.startsWith('/photos/upload/')) return send({id:3});
  return send({detail:`Unhandled fixture: ${p}`},404);
 });
 // Keep browser checks independent of external map / font availability.
 await context.route(/https:\/\/(?!127\.0\.0\.1|localhost).*/, route => {
   const url = route.request().url();
   if(url.includes('datav.aliyun.com')) return route.fulfill({contentType:'application/json',body:'{"type":"FeatureCollection","features":[]}'});
   return route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4//8/AwAI/AL+X1k5AAAAAElFTkSuQmCC','base64')});
 });
 return state;
}
module.exports={installFixtures,user};
