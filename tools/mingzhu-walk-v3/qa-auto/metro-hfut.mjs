// Existing street portals and route order from the station regression audit.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {metroNetwork,metroEntries,metroOperatingPath,metroWalks,auditedStationFlow} from '../src/metro/drive-metro.js';
import {metroPath} from '../src/metro/metro-guide.js';
const {list}=JSON.parse(readFileSync(new URL('stations.json',import.meta.url)));
const routes={},byKey=new Map();
for(const {line,index,name,key,label,pose} of list){
 (routes[line]??={stops:[]}).stops[index]={name};
 if(label)byKey.set(key,{text:label,coords:pose.slice(0,2)});
}
const network=metroNetwork(routes,list.map(p=>({...p,x:p.pose[0],z:p.pose[1]})));
const before=byKey.size;
metroEntries(network,byKey);
assert.equal(byKey.size,before);
const [north,south]=['大学城北','工大翡翠湖校区'];
const from={line:7,index:routes[7].stops.findIndex(s=>s.name==='徽园')};
for(const [name,target,steps] of [[north,'合工大北门',1],[south,'合工大东南门',2]]){
 const expected=[['7','繁华大道',1],['3',name,steps]];
 for(const path of [metroPath(network,from,name),metroOperatingPath('徽园',name)]){
  assert.deepEqual(path.map(p=>[p.line,p.to,p.count]),expected);
 }
 assert.equal(metroWalks(name,target)[0].exit,'C');
 assert.match(auditedStationFlow(name,3).steps[1],/C 口/);
 assert.equal(auditedStationFlow(name,7),null);
 for(const walk of metroWalks(name)){
  const point=byKey.get(walk.key);
  assert.equal(point.station.name,name);
  assert.equal(point.label,walk.exit+'口');
  assert(point.text.endsWith('往'+walk.short));
  assert(walk.source.startsWith('https://'));
 }
}
assert.equal(metroWalks(north,'合肥工业大学翡翠湖校区北门')[0].key,'universityNorthStationC');
assert.equal(metroWalks(north,'铜冠广场')[0].key,'universityNorthStationA');
assert.equal(metroWalks(south,'合工大东南门')[0].key,'hfutStationC');
assert.equal(metroWalks(north,south).length,0);
assert.equal(metroWalks(south,'北门').length,0);
assert.equal(metroWalks('徽园').length,0);
assert.equal(byKey.get('hfutStationB').text,'工大翡翠湖校区站 · B口');
console.log('HFUT: both campus gates via Fanhua, two C exits and a separate A exit; no new portal.');

// Optional Playwright smoke test: no build, external website or running
// game required. Real controls, with a fixture for the player's position.
if(process.argv.includes('--ui')){
 const {chromium}=createRequire(import.meta.url)('playwright');
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 const src=file=>readFileSync(new URL('../src/'+(file.startsWith('interface.')?'ui/':'metro/')+file,import.meta.url),'utf8');
 try{
  for(const width of [1024,390]){
   const page=await browser.newPage({viewport:{width,height:810}});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.setDefaultTimeout(5000);
   await page.route('**/*',req=>{
    const path=new URL(req.request().url()).pathname;
    if(/^\/(drive-metro|metro-guide|metro-facilities)\.js$/.test(path))
     return req.fulfill({contentType:'text/javascript',body:src(path.slice(1))});
    if(path!=='/')return req.abort();
    return req.fulfill({contentType:'text/html; charset=utf-8',
     body:'<!doctype html><style>*{box-sizing:border-box;margin:0}dialog{margin:auto}'+src('interface.css')+'</style>'+src('interface.html')});
   });
   await page.goto('http://metro.test/');
   await page.evaluate(async({list,routes})=>{
    const {metroControls}=await import('/metro-guide.js'),{metroNetwork}=await import('/drive-metro.js');
    const network=metroNetwork(routes,list.map(p=>({...p,x:p.pose[0],z:p.pose[1]})));
    const byKey=new Map(),halls=new Map();
    for(const p of list){
     if(!p.label)continue;
     if(!halls.has(p.name))halls.set(p.name,[]);
     const info={...p,label:p.label.match(/([A-D]\d*)口/)?.[1]??'地面',access:{walk:75,lift:true}};
     byKey.set(p.key,info);halls.get(p.name).push(info);
    }
    let state;
    const ui=metroControls({network,halls,byKey},()=>state,(key,lift)=>{window.actualExit=[key,lift];return true;},()=>{});
    window.arrive=(name,line)=>{
     state={name,line,index:routes[line].stops.findIndex(s=>s.name===name),exit:halls.get(name)[0].key,aboard:false};
     ui.update(false);document.getElementById('metro-open').click();
    };
   },{list,routes});
   for(const [query,station,key] of [['合工大北门',north,'universityNorthStationC'],['合工大东南门',south,'hfutStationC'],['铜冠广场',north,'universityNorthStationA']]){
    await page.evaluate(()=>window.arrive('徽园',7));
    await page.fill('#metro-search',query);
    assert.equal(await page.locator('#metro-stops button').count(),1);
    await page.click('#metro-stops [data-station="'+station+'"]');
    const route=await page.innerText('#metro-route');
    assert(route.includes('繁华大道')&&route.includes(query));
    await page.click('#metro-live-station');
    await page.fill('#metro-live-search',query);
    assert.equal(await page.locator('#metro-live-list button').count(),1);
    await page.click('#metro-live-list [data-live-station="'+station+'"]');
    assert((await page.innerText('#metro-live-route')).includes(query));
    await page.click('#metro-live-close');await page.click('#metro-close');
    await page.evaluate(name=>window.arrive(name,3),station);
    assert((await page.innerText('#metro-exit-info')).includes(query));
    await page.click('#metro-audit summary');
    assert.equal(await page.locator('#metro-audit a').count(),station===north?3:2);
    const sel='#metro-exits [data-exit="'+key+'"]';
    assert((await page.innerText(sel+':not([data-direct])')).includes('现实导引'));
    assert(!(await page.innerText(sel+'[data-direct]')).includes('现实导引'));
    await page.click(sel+':not([data-direct])');
    assert.deepEqual(await page.evaluate(()=>window.actualExit),[key,false]);
   }
   assert.deepEqual(errors,[]);await page.close();
   console.log('PASS metro UI',width,'gate lookup, route, sources, exit callback and lift distinction.');
  }
 }finally{await browser.close();}
}
