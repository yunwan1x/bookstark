import assert from 'node:assert/strict';
import {createReadStream, readFileSync, mkdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname,resolve,sep} from 'node:path';
const {chromium}=await import(process.env.MZ_PLAYWRIGHT??'playwright');
const root=resolve(process.argv[2]??'release'),out=resolve(process.argv[3]??'qa-materials-round2');
mkdirSync(out,{recursive:true});
const content={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.wasm':'application/wasm','.webp':'image/webp'};
const server=createServer((req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname;
 const file=resolve(root,'.'+(name==='/'?'/index.html':name));
 if(!file.startsWith(root+sep))return res.writeHead(403).end();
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
 const page=await browser.newPage({viewport:{width:960,height:600}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE ERROR:',e.stack);});
 const origin='http://127.0.0.1:'+server.address().port;
 await page.addInitScript(()=>localStorage.setItem('mz-render-economy','1'));
 // The archived base has no dedicated pavilion viewpoint. Retarget the
 // existing game arrival handler, never the screenshot or its pixels.
 await page.route('**/game.js', route => route.fulfill({
  status:200,contentType:'text/javascript',
  body:readFileSync(resolve(root,'game.js'),'utf8')+
    ';window.__mzMaterialPose=(key,pose)=>{e9[key]=pose;const menu=document.getElementById("place");if(![...menu.options].some(o=>o.value===key))menu.append(new Option(key,key));}; window.__mzMaterialDay=()=>{day.select(1);__mzGame.setDaySky(day.sky);__mzClockLabels();};'
 }));
 await page.goto(origin,{waitUntil:'commit'});
 await page.waitForSelector('#loading-screen.done',{state:'attached',timeout:Number(process.env.MZ_LOAD_TIMEOUT??240000)});
 console.log('Game loaded');
 const warp=key=>page.evaluate(key=>{
  const menu=document.getElementById('place');menu.value=key;
  if(menu.value!==key)throw Error('Unregistered destination '+key);
  document.getElementById('go').click();
 },key);
 const mode=process.argv[4]??'after';
 const keys=(process.env.MZ_MATERIAL_SPOTS??'huiyuanAnhuiWall,feicuiLakePlaza,fanhuaWestBus').split(',');
 assert.match(mode,/^(before|after)$/);
 await page.evaluate(()=>window.__mzMaterialPose('huiyuanAnhuiWall',[-584.05,-291.65,2.5066]));
 for(const key of keys){
  assert.match(key,/^[a-zA-Z0-9_-]+$/);
  await page.evaluate(()=>window.__mzMaterialDay());
  await warp(key);
  // Repeat the same in-game camera at each existing warp point in both builds.
  await page.evaluate(()=>new Promise(resolve=>{let n=0;const f=()=>++n>=6?resolve():requestAnimationFrame(f);f();}));
  const path=resolve(out,mode+'-'+key+'.png');
  await page.screenshot({path,timeout:65000});
  console.log('Captured '+mode+' '+key);
 }
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({test:'same-camera-materials',mode,keys,pageErrors:errors}));
}finally{
 await browser?.close();
 server.close();
}
