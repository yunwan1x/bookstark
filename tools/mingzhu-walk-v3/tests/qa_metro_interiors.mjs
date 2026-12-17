import assert from 'node:assert/strict';
import {createReadStream, mkdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname,resolve,sep} from 'node:path';
const {chromium}=await import(process.env.MZ_PLAYWRIGHT??'playwright');
const root=resolve(process.argv[2]??'release'),out=resolve(process.argv[3]??'qa-metro-interiors');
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
 const warp=key=>page.evaluate(key=>{
  const place=document.getElementById('place');place.value=key;
  if(place.value!==key)throw Error('Missing in-game entrance '+key);
  document.getElementById('go').click();
 },key);
 const click=sel=>page.locator(sel).first().click({timeout:30000});
 const press=key=>page.keyboard.press(key);
 const wait=sel=>page.waitForSelector(sel,{timeout:40000});
 const shot=name=>page.screenshot({path:resolve(out,name+'.png'),timeout:45000});
 async function enter(key,title){
  await warp(key);
  await page.waitForFunction(()=>/进站/.test(document.querySelector('#ride').textContent),null,{timeout:30000});
  await press('KeyF');await page.waitForTimeout(700);
  const guide=page.locator('#metro-open');
  if(!await guide.isVisible())await press('KeyF');
  await wait('#metro-open:visible');await click('#metro-open');
  await wait('#metro-board[open]');
  assert.match(await page.locator('#metro-name').textContent(),title);
  await click('#metro-audit summary');
  return page.locator('#metro-audit').textContent();
 }
 const fanhua=await enter('fanhuaStationEast',/繁华大道/);
 assert.match(fanhua,/站台.*上行回站厅换乘层.*号线方向通道/);
 assert.match(fanhua,/不是同站台过轨/);
 assert.match(fanhua,/不等于每层都对乘客开放/);
 await shot('01-繁华大道-真实换乘动线');
 await click('#metro-close');
 const mingzhu=await enter('metroA',/明珠广场/);
 assert.match(mingzhu,/安检、验票.*下行至站台/);
 assert.match(mingzhu,/卫生间楼层与门位仍未核/);
 assert.match(await page.locator('#metro-exits [data-exit="metro"]:not([data-direct])').textContent(),/D1 口前往欧风街/);
 assert.doesNotMatch(await page.locator('#metro-exits [data-exit="metroC"]:not([data-direct])').textContent(),/D1 口前往欧风街/);
 await shot('02-明珠广场-站厅与站台核对');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({test:'metro-audited-interior',stations:['繁华大道','明珠广场'],pageErrors:errors}));
}finally{
 await browser?.close();
 server.close();
}
