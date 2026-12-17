// Standalone test: node tests/qa_zhengda_route.mjs release [report-directory].
// No historical ZIP is required. Only the served JS is instrumented: advance the
// game's clock, aim at waypoints and skip intermediate painting, not collisions.
// The sole jumps between doors are the two separate frontage test setups and
// the start at door one; the indoor loop and floor trip use normal controls.
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createReadStream, mkdirSync,readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname,resolve,sep} from 'node:path';
const {chromium}=await import(process.env.MZ_PLAYWRIGHT??'playwright');
const root=resolve(process.argv[2]??'release'),out=resolve(process.argv[3]??'qa-zhengda-route');
mkdirSync(out,{recursive:true});
const content={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.wasm':'application/wasm','.webp':'image/webp'};
const server=createServer((req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname;
 const file=resolve(root,'.'+(name==='/'?'/index.html':name));
 if(!file.startsWith(root+sep))return res.writeHead(403).end();
 if(name==='/game.js'){
   res.setHeader('Content-Type',content['.js']);

   const anchor='function Te(e=0,t=!1,n=1){';
   const src=readFileSync(file,'utf8');
   assert.equal(src.split(anchor).length,2);
   res.end(src.replaceAll('requestAnimationFrame(q9)','qaFrame(q9)').replace(anchor,`
    window.mallProbe={
      get floor(){return fe},get pos(){return [pe,me]},clear:Ie,
      aim(x,z){he=Math.atan2(x-pe,z-me);ge=0;}
    };`+anchor)+`
let nextFrame,paused=false;
function qaFrame(cb){if(!paused)nextFrame=requestAnimationFrame(cb);}
window.qaMall={
 pause(){paused=true;cancelAnimationFrame(nextFrame);},
 state(){return {inside:!!v9?.active,floor:v9?.active?mallProbe.floor:null,pos:v9?.active?mallProbe.pos:[o9,s9,a9],key:H('place').value,prompt:H('ride').textContent};},
 tick(n=2){
  const draw=v7.render;
  try{v7.render=()=>{};for(let j=0;j<n;j++)q9(vxt+50);}
  finally{v7.render=draw;}
  return this.state();
 },
 walk(points){
  if(!v9?.active||!m9.has('KeyW'))throw Error('Expected indoor input');
  let steps=0,distance=0;
  for(const [x,z] of points){
   let [a,b]=mallProbe.pos;
   const limit=steps+Math.ceil(Math.hypot(x-a,z-b)*12)+25;
   while(Math.hypot(a-x,b-z)>.24){
    if(steps++>limit)throw Error(JSON.stringify({stuck:[a,b],goal:[x,z],state:this.state()}));
    mallProbe.aim(x,z);
    this.tick(1);
    const [c,d]=mallProbe.pos,ds=Math.hypot(a-c,b-d);
    if(!v9?.active||ds>.16||!mallProbe.clear(c,d))throw Error('Invalid indoor walk '+JSON.stringify(this.state()));
    a=c;b=d;distance+=ds;
   }
  }
  return {...this.state(),distance,steps};
 },
 view(){__mzWalkYaw=Math.atan2(124-o9,-281-s9);l9=__mzWrap(__mzWalkYaw-c9);Q=.68;this.tick(10);q9(vxt+50);}
};`);return;
 }
 const stream=createReadStream(file);
 stream.once('error',()=>res.writeHead(404).end());
 stream.once('open',()=>{res.setHeader('Content-Type',content[extname(file)]??'application/octet-stream');stream.pipe(res);});
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 const args=['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'];
 if(process.env.MZ_BROWSER_SINGLE==='1')args.push('--single-process','--no-zygote');
 browser=await chromium.launch({executablePath:process.env.MZ_CHROMIUM,args});
 const page=await browser.newPage({viewport:{width:800,height:512}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE ERROR:',e.stack);});
 const origin='http://127.0.0.1:'+server.address().port;
 await page.addInitScript(()=>localStorage.setItem('mz-render-economy','1'));
 await page.goto(origin,{waitUntil:'commit'});
 await page.waitForSelector('#loading-screen.done',{state:'attached',timeout:Number(process.env.MZ_LOAD_TIMEOUT??240000)});

 await page.evaluate(()=>qaMall.pause());

 const trace=[];
 const log=r=>{console.log(JSON.stringify(r));trace.push(r);return r;};
 const tick=async(n=2)=>page.evaluate(n=>qaMall.tick(n),n);
 const press=async pattern=>{
   assert.match((await tick(1)).prompt,pattern);
   await page.keyboard.press('KeyF');
   return log(await tick(3));
 };
 const walk=async points=>{
   await page.keyboard.down('KeyW');
   try{return log(await page.evaluate(pts=>qaMall.walk(pts),points));}
   finally{await page.keyboard.up('KeyW');}
 };
 const warp=async key=>{
   await page.evaluate(key=>{
    const el=document.getElementById('place');el.value=key;
    if(el.value!==key)throw Error('Unknown position '+key);
    document.getElementById('go').click();
    document.activeElement.blur();
   },key);
   return log(await tick(4));
 };
 const enter=async key=>{
   let s=await warp(key);
   assert.equal(s.inside,false);assert.equal(s.key,key);
   await page.keyboard.down('KeyW');
   try{for(let i=0;i<15&&!/进正大广场/.test(s.prompt);i++)s=await tick(5);}
   finally{await page.keyboard.up('KeyW');}
   log(s);
   assert.equal((await press(/进正大广场/)).floor,0);
 };
 const exit=async n=>{
   const s=await press(n===1?/出正大广场/:new RegExp('从 '+n+' 号门出商场'));
   assert.equal(s.inside,false);
   assert.equal(s.key,n===1?'mallGateOne':'mallFurong'+n);
 };
 const auditCards=async()=>{
   await warp('westGate');
   await page.keyboard.press('KeyL');
   await page.waitForSelector('#drive-map[open]',{timeout:20000});
   const cards=[];
   for(const [key,term] of [['mallGateOne','正大广场'],['mallFurong2','芙蓉路二号门'],['mallFurong3','芙蓉路三号门'],['mallTerrace','摩天轮露台']]){
    await page.locator('#drive-search').fill(term,{timeout:20000});
    await page.locator('#drive-list [data-key="'+key+'"]').first().evaluate(el=>el.click());
    const detail=page.locator('#drive-reality');
    assert.equal(await detail.isVisible(),true,key);
    await detail.locator('summary').evaluate(el=>el.click());
    assert.match(await page.locator('#drive-reality-fact').textContent(),/金寨路与芙蓉路交口.*玻璃栈道.*屋顶摩天轮/);
    assert.equal(new URL(await page.locator('#drive-reality-source').getAttribute('href')).hostname,'www.cpgroup.cn');
    const scope=await page.locator('#drive-reality-scope').textContent();
    assert.match(scope,/游戏.*门位、商户和动线为模拟/);
    assert.match(scope,key==='mallTerrace'?/扶梯下 B1.*观光电梯上七楼.*影城.*露台/:/一号门.*二号门和三号门/);
    cards.push(key);
   }
   await page.locator('#drive-close').evaluate(el=>el.click());
   log({cards});
 };
 await auditCards();
 for(const n of [2,3]){await enter('mallFurong'+n);await exit(n);}
 await enter('mallGateOne');
 for(const [door,points] of [[2,[[0,-3.95],[-31.8,-3.95]]],[3,[[31.8,-3.95]]],[1,[[0,-3.95],[0,-2.4]]]]){
   await walk(points);await exit(door);
   assert.equal((await press(/进正大广场/)).floor,0);
 }
 await walk([[-17.6,-14.2],[-19,-17.7]]);
 await press(/下 B1/);
 assert.equal(log(await tick(129)).floor,-1);
 await walk([[-19,-41],[-19,-36.78]]);
 await press(/回一层/);
 assert.equal(log(await tick(129)).floor,0);
 await walk([[-17.7,-15.8],[0,-11.59]]);
 await page.locator('#mallElevator').selectOption('6',{timeout:20000});
 assert.equal(log(await tick(104)).floor,6);
 await walk([[7.67,-13.23],[10.05,-3.80]]);
 let terrace=await press(/去屋顶露台/);
 assert.equal(terrace.key,'mallTerrace');assert.equal(terrace.inside,false);
 assert.equal((await press(/进七楼影城/)).floor,6);
 terrace=await press(/去屋顶露台/);
 assert.equal(terrace.key,'mallTerrace');assert.equal(terrace.inside,false);assert.equal(terrace.pos[2],49);

 if(process.env.MZ_QA_SHOTS==='terrace'){
   await page.evaluate(()=>qaMall.view());
   await page.screenshot({path:resolve(out,'terrace.png'),timeout:45000});
 }
 assert.deepEqual(errors,[]);
 writeFileSync(resolve(out,'result.json'),JSON.stringify({trace,errors},null,2));
 console.log('PASS Zhengda: three game doors, 1F circuit, B1, 7F, terrace and return');
}finally{await browser?.close();server.close();}
