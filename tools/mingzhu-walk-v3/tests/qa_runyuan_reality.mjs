import assert from 'node:assert/strict';
import {createReadStream, mkdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname,resolve,sep} from 'node:path';
const {chromium}=await import(process.env.MZ_PLAYWRIGHT??'playwright');
const root=resolve(process.argv[2]??'release'),out=resolve(process.argv[3]??'qa-runyuan-reality');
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
 await page.goto(origin,{waitUntil:'commit'});
 await page.waitForSelector('#loading-screen.done',{state:'attached',timeout:Number(process.env.MZ_LOAD_TIMEOUT??240000)});
 console.log('Game loaded');
 async function openRoutes(){
   await page.locator('#journalBtn').evaluate(b=>b.click());
   await page.getByRole('button',{name:'步行线',exact:true}).click({timeout:30000});
 }
 async function warp(key){
   // Use the existing in-game direct-arrival action to verify checkpoints.
   // This deliberately does not test physically walking between waypoints.
   await page.evaluate(key=>{
    const menu=document.getElementById('place');menu.value=key;
    if(menu.value!==key)throw Error('Unregistered destination '+key);
    document.getElementById('go').click();
   },key);
 }
 const stopIds=['runyuanGate','runyuanBooks','runyuanWestGate'];
 for(const key of stopIds){
  assert.equal(await page.locator(`#place option[value="${key}"]`).count(),1,'missing destination '+key);
 }
 await warp(stopIds[0]);
 await openRoutes();
 const route=page.locator('.journal-card').filter({hasText:'北海路街面 · 从润园南门到西门'});
 assert(await route.isVisible());
 await route.getByRole('button',{name:'开始步行'}).click({timeout:30000});
 await page.waitForFunction(()=>/默墨书房所在街段/.test(document.querySelector('#walk-title').textContent),null,{timeout:30000});
 await page.locator('#eco-quality').evaluate(b=>{if(b.getAttribute('aria-pressed')==='true')b.click()});
 await page.screenshot({path:resolve(out,'01-北海路润园南门外.png'),timeout:45000});

 await warp(stopIds[1]);
 await page.waitForFunction(()=>/润园西门外/.test(document.querySelector('#walk-title').textContent),null,{timeout:30000});
 await page.screenshot({path:resolve(out,'02-默墨书房所在街段.png'),timeout:45000});

 await warp(stopIds[2]);
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('mingzhu.v3.journal')??'{}').walks?.includes('runyuan-public-beihai-lotus'),null,{timeout:30000});
 await page.screenshot({path:resolve(out,'03-莲花路润园西门外.png'),timeout:45000});
 await warp('runyuanWestIndex');
 await page.screenshot({path:resolve(out,'04-西门内楼栋导览.png'),timeout:45000});
 await openRoutes();
 assert(await route.getByText('已走完，可以再次开始。',{exact:true}).isVisible());
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({test:'runyuan-public-corridor',stopIds,completionStored:true,mode:'in-game destination picker (not full physical walk)',pageErrors:errors}));
}finally{
 await browser?.close();
 server.close();
}
