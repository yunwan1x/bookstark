import assert from 'node:assert/strict';
import { surveyStream,createRenderScale,pixelRatio } from '../src/core/render-budget.js';
import { roofProfile } from '../src/buildings/roof-profile.js';
import { nextCue } from '../src/vehicles/driver-cabin.js';
import { WalkKeys } from '../src/ui/touch.js';
import { chromium } from 'playwright';
import path from 'node:path';

const batches=[];
const stream=surveyStream([0,0],(rows,phase)=>batches.push([phase,...rows]));
const ring=(x,z)=>[[x,z],[x+2,z],[x,z+1],[x,z]];
assert.equal(stream.defer(ring(5,3),'spawn',0),false);
assert.equal(stream.defer([[1000,40],[0,0]],'long',0),false);
assert.ok(stream.defer(ring(-1010,4000),'road',0));
assert.ok(stream.defer(ring(-1010,4000),'tower',1));
stream.update(0,0,0,0,false);
assert.equal(stream.pending,2);
stream.arrive(-1010,4000);
stream.update(-1010,4000,0,0,false);
assert.deepEqual(batches,[[0,'road'],[1,'tower']]);
assert.equal(stream.pending,0);
assert.equal(stream.prepared,2);
const keys=new WalkKeys();
keys.touch.add('KeyW');keys.forward=.4;
keys.add('KeyW');assert.equal(keys.axis('KeyW','KeyS',keys.forward),1);
keys.delete('KeyW');assert.equal(keys.has('KeyW'),true);
assert.equal(keys.axis('KeyW','KeyS',keys.forward),.4);
keys.clear();assert.equal(keys.forward,0);assert.equal(keys.has('KeyW'),false);
let changes=0;
const scale=createRenderScale(()=>changes++,{getContext:()=>({getExtension:()=>null})});
let now=0;
const frames=(n,ms,smooth=true,hidden=false)=>{
 for(let i=0;i<n;i++)scale.frame(now+=ms,smooth,hidden);
};
frames(200,1000/30);frames(50,700);frames(130,58,true,true);
assert.equal(changes,0);
frames(60,55);assert.equal(scale.value,.91);
frames(130,55);assert.equal(scale.value,1);assert.equal(changes,2);assert.ok(scale.constrained);
frames(100,25);frames(1,200);frames(60,55);assert.equal(scale.value,.91);
frames(90,34);assert.equal(scale.value,.91);
frames(320,17);assert.equal(scale.value,1);assert.equal(scale.constrained,false);
const before=changes;
frames(101,55,false);
assert.equal(changes,before);
for(const mobile of [true,false]){
 const w=mobile?390:1600,h=mobile?844:900;
 const smooth=pixelRatio(w,h,2,mobile,true);
 assert.equal(pixelRatio(w,h,2,mobile,true,.8),.8*smooth);
 assert.equal(pixelRatio(h,w,2,mobile,true),smooth);
 assert.equal(pixelRatio(w,h,2,mobile,false,.8),pixelRatio(w,h,2,mobile,false));
 assert.ok(pixelRatio(w,h,2,mobile,false)>smooth);
}
const quad=[[0,0],[20,0],[20,15],[0,15],[0,0]];
const crown=roofProfile(quad,48,5);
assert.deepEqual(crown,roofProfile(quad.slice(0,-1),48,5));
assert.ok(crown.base<48&&crown.plan.every(([x,z])=>x>0&&x<20&&z>0&&z<15));
assert.equal(roofProfile(quad,48,-1),undefined);
assert.equal(roofProfile([[0,0],[20,0],[1,1],[0,20]],48,5),undefined);
assert.equal(nextCue(null,0,0),null);
const route={points:[{x:0,z:-60},{x:0,z:20},{x:60,z:20,name:'测试路'}],at:1};
assert.deepEqual(nextCue(route,0,4),{kind:'left',label:'左转 · 测试路',range:'16 米'});
assert.equal(nextCue(route,0,15).range,'5 米');
assert.equal(nextCue(route,0,19).range,'1 米');
assert.equal(nextCue({...route,at:2},59,20).kind,'end');
console.log('Survey distances, phase order, keyboard/touch independence and render scale OK');

const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:375,height:690},hasTouch:true,isMobile:true});
 let failures=0;
 await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.pathname==='/assets/district.json'){
     failures++;return route.fulfill({status:503,body:'Offline'});
   }
   return route.fulfill({path:path.resolve('release','.'+url.pathname)});
 });
 await page.goto('http://localhost/index.html',{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#load-retry:visible');
 assert.match(await page.textContent('#load-msg'),/失败/);
 await page.screenshot({path:'qa-stroll/mobile-retry.jpg',quality:88});
 await page.tap('#load-retry');
 await page.waitForSelector('#load-retry:visible');
 assert.ok(failures>=2);
 console.log('Simulated district data failure and touch reload OK');
}finally{await browser.close()}
