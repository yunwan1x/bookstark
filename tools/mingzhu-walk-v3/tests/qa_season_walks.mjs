import assert from 'node:assert/strict';
import {createReadStream, mkdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname,resolve,sep} from 'node:path';
const {chromium}=await import(process.env.MZ_PLAYWRIGHT??'playwright');
const root=resolve(process.argv[2]??'release'),out=resolve(process.argv[3]??'qa-seasons');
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
 const page=await browser.newPage({viewport:{width:900,height:600}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE ERROR:',e.stack);});
 const origin='http://127.0.0.1:'+server.address().port;
 await page.addInitScript(()=>localStorage.setItem('mz-render-economy','1'));
 await page.goto(origin,{waitUntil:'commit'});
 await page.waitForSelector('#loading-screen.done',{state:'attached',timeout:Number(process.env.MZ_LOAD_TIMEOUT??240000)});
 console.log('Game loaded');
 async function openRoutes(){
   await page.locator('#journalBtn').evaluate(b=>b.click());
   await page.getByRole('button',{name:'四季寻访',exact:true}).click({timeout:30000});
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
 await openRoutes();
 for(const title of ['春日 · 明珠花市','秋日 · 南艳湖寻鹭','冬夜 · 庐州灯市'])assert(await page.getByText(title,{exact:true}).isVisible());
 await page.screenshot({path:resolve(out,'01-四季寻访路线.png'),timeout:45000});
 await page.locator('.journal-card').filter({hasText:'春日 · 明珠花市'}).getByRole('button',{name:'开始寻访'}).click({timeout:30000});
 assert.match(await page.locator('#districtSeason').textContent(),/春季/);
 const seen=[];
 for(const [place,next] of [['westGate',/喷泉观景步道/],['mingzhuWaterWalk',/音乐喷泉/]]){
  await warp(place);
  await page.waitForFunction(re=>re.test(document.querySelector('#walk-title').textContent),next,{timeout:30000});
  seen.push(place);
 }
 await warp('mingzhuMusicFountain');
 await page.waitForFunction(()=>/Enter/.test(document.querySelector('#walk-distance').textContent),null,{timeout:30000});
 assert(!(await page.evaluate(()=>JSON.parse(localStorage.getItem('mingzhu.v3.journal')??'{}').walks??[])).includes('season-mingzhu-bloom'));
 await page.screenshot({path:resolve(out,'02-终点拍照指引.png'),timeout:45000});
 await page.keyboard.press('KeyP');
 await page.locator('#photo-capture').click({timeout:30000});
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('mingzhu.v3.journal')??'{}').walks?.includes('season-mingzhu-bloom'),null,{timeout:30000});
 await page.keyboard.press('Escape');
 await openRoutes();
 await page.getByText('春季 · 午间 · 已盖章',{exact:true}).waitFor({timeout:30000});
 assert.match(await page.locator('.journal-count').textContent(),/1 \/ 3/);
 await page.screenshot({path:resolve(out,'03-寻访完成盖章.png'),timeout:45000});
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({available:3,checkpoints:seen,photoGate:true,stamp:true,pageErrors:errors}));
}finally{
 await browser?.close();
 server.close();
}
