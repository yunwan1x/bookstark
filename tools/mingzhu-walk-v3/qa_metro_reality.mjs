import assert from 'node:assert/strict';
import {createReadStream, mkdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname,resolve,sep} from 'node:path';
const {chromium}=await import(process.env.MZ_PLAYWRIGHT??'playwright');
const root=resolve(process.argv[2]??'release'),out=resolve(process.argv[3]??'qa-metro-reality');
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
 async function warp(key){
  await page.evaluate(key=>{
   const menu=document.getElementById('place');menu.value=key;
   if(menu.value!==key)throw Error('Unregistered destination '+key);
   document.getElementById('go').click();
  },key);
 }
 const shot=name=>page.screenshot({path:resolve(out,name+'.png'),timeout:45000});
 const press=key=>page.keyboard.press(key);
 const click=sel=>page.locator(sel).first().click({timeout:30000});
 const wait=sel=>page.waitForSelector(sel,{timeout:35000});
 await warp('runyuanWestIndex');
 await shot('04-西门内楼栋导览');
 const fictional=await page.locator('#place option[value^="hefei-forecourt-"]').allTextContents();
 assert.ok(fictional.length>0&&fictional.every(s=>s.includes('游戏点位')),JSON.stringify(fictional));
 await warp('metroA');
 await press('KeyL');
 await wait('#drive-map[open]');
 await click('[data-mode="metro"]');
 assert.match(await page.locator('#drive-count').textContent(),/游戏地图 36 站/);
 await click('#drive-lines [data-line="7"],[data-line="7"]');
 assert.match(await page.locator('#drive-count').textContent(),/游戏地图 9 站 \/ 现实运营 14 站/);
 await shot('05-七号线游戏与现实覆盖');
 await click('#drive-close');
 await press('KeyF');
 await page.waitForTimeout(600);
 const pill=page.locator('#metro-open');
 if(!await pill.isVisible())await press('KeyF'); // Skip the optional approach animation.
 await wait('#metro-open:visible');
 await click('#metro-open');
 await wait('#metro-board[open]');
 assert.match(await page.locator('#metro-name').textContent(),/明珠广场/);
 await page.getByRole('button',{name:'7 号线',exact:true}).click({timeout:30000});
 assert.equal(await page.locator('#metro-stops [data-station]').count(),9);
 assert.equal(await page.locator('#metro-stops [data-station="紫庐"]').count(),0);
 await click('#metro-stops [data-station="南艳湖南"]');
 assert.match(await page.locator('#metro-route').textContent(),/往 省文化和非遗馆 方向.*5 站 · 南艳湖南/);
 await click('#metro-reference summary');
 assert.match(await page.locator('#metro-reference p').textContent(),/要素大市场、滨湖医院、紫庐、嵩山路、省文化和非遗馆/);
 assert.match(await page.locator('#metro-simulation').textContent(),/不作现实导航/);
 await shot('06-明珠广场站乘车指南');
 await click('#metro-stops [data-station="翡翠公园"]');
 assert.match(await page.locator('#metro-route').textContent(),/往 翡翠公园 方向/);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({test:'metro-reality+project-sim-locations',line7Game:9,line7Operating:14,fictionalLocations:fictional.length,pageErrors:errors}));
}finally{
 await browser?.close();
 server.close();
}
