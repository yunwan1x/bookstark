// Run from the game directory. Use BookStark's opaque srcdoc and storage bootstrap.
import {chromium} from 'playwright';
import {readFileSync,existsSync} from 'node:fs';
import http from 'node:http';
import {resolve} from 'node:path';
const dir=resolve(process.argv[2]||'release'),label=process.argv[3]||'test';
const read=f=>readFileSync(f,'utf8'),launcher=read('../../source/static/js/tool-runner.js');
const bootstrap=launcher.slice(launcher.indexOf('  function storageBootstrap'),launcher.indexOf(' async function run()'));
const index=read(dir+'/index.html');
const server=http.createServer((req,res)=>{
 const path=decodeURIComponent(req.url.split('?')[0]);
 if(path==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><style>*{margin:0;border:none}iframe{width:100vw;height:100vh}</style>');}
 const name=resolve(dir,path.slice('/api/tool-assets/demo/'.length));
 if(!name.startsWith(dir+'/')||!existsSync(name)){res.statusCode=404;return res.end();}
 res.setHeader('Content-Type',({js:'text/javascript',css:'text/css',webp:'image/webp',wasm:'application/wasm',json:'application/json'})[name.split('.').at(-1)]||'application/octet-stream');
 res.setHeader('Access-Control-Allow-Origin','*');
 res.setHeader('Content-Security-Policy','sandbox allow-scripts');
 return res.end(readFileSync(name));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port,root=base+'/api/tool-assets/demo/';
const network=JSON.parse(read(dir+'/tool.json')).permissions.network?' http: https: ws: wss:':'';
const policy="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: "+root+network+"; style-src 'unsafe-inline' "+root+network+"; img-src data: blob: "+root+network+"; font-src data: "+root+network+"; media-src blob: data: "+root+network+"; connect-src "+root+network+"; frame-src 'none'; object-src 'none'";
const doc=index.replace('<head>',()=>'<head><base href="'+root+'"><meta http-equiv="Content-Security-Policy" content="'+policy+'"><script>('+bootstrap+')({},"qa","'+base+'","'+root+'",false);</script>');
const browser=await chromium.launch({args:['--no-sandbox','--disable-accelerated-2d-canvas','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:970,height:632}}),errors=[],images=[];
 page.setDefaultTimeout(100000);
 page.on('pageerror',e=>{console.log('error',e.message.slice(0,200));errors.push(e.message)});
 page.on('requestfailed',r=>console.log('failed',r.url().slice(-64),r.failure().errorText));
 page.on('request',r=>{if(r.url().includes('.webp'))images.push(r.url().split('/').at(-1))});
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='error'||/taint|cross-origin|texture/i.test(m.text()))console.log(m.type(),m.text().slice(0,190))});
 await page.goto(base+'/');
 await page.evaluate(html=>{const f=document.createElement('iframe');f.sandbox='allow-scripts';f.srcdoc=html;document.body.appendChild(f)},doc);
 const f=page.frames().at(-1);
 await f.waitForSelector('#loading-screen.done',{state:'attached',timeout:160000});
 console.log('loaded',await f.evaluate(()=>self.origin),images);
 await page.screenshot({path:'qa-auto/'+label+'-street.jpg',quality:90});
 if(process.env.CAR_RADIO){
  await f.locator('#menu-toggle').focus();
  await page.keyboard.press('f');
  await f.locator('[data-radio=open]').click({timeout:15000});
  await f.locator('[data-station="cnr:yyzs"]').click();
  await f.waitForFunction(()=>document.querySelector('#car-radio audio')?.currentTime>.35,null,{timeout:32000});
  console.log('radio playing',await f.innerText('.cr-display'));
  await page.screenshot({path:'qa-auto/'+label+'-radio.jpg',quality:90});
  await f.locator('[data-radio=close]').click();
  await page.keyboard.press('f');await f.waitForSelector('#car-radio',{state:'hidden',timeout:15000});
  if(await f.locator('#car-radio audio').count())throw Error('Radio still active after exit');
 }
 await f.locator('#menu-toggle').click();
 if(await f.locator('#drive-menu').count()){
  if(await f.isVisible('#place'))throw Error('旧地点选择框仍可见');
  await f.click('#drive-menu');
  await f.fill('#drive-search','合肥南站');
  await f.click('#drive-list [data-key="southNorthSquare"]');
  await f.waitForFunction(()=>document.querySelector('#drive-stats').textContent.includes('公里'));
  console.log('map',await f.innerText('#drive-destination'),await f.innerText('#drive-stats'));
  await page.screenshot({path:'qa-auto/'+label+'-map.png'});
  await f.click('#drive-close');
  await f.click('#menu-toggle');
 }
 await f.fill('#place-search','绿光派对');await f.waitForSelector('.place-result button');await page.keyboard.press('Enter');
 await f.waitForFunction(()=>document.getElementById('ride').textContent.includes('绿光派对'));
 await page.keyboard.press('f');await f.waitForSelector('#green-party[open]');
 await f.locator('#green-party nav button:last-child').click();
 await f.waitForSelector('#green-party',{state:'hidden'});await f.waitForFunction(()=>document.getElementById('mode').textContent.includes('201'),null,{timeout:60000});
 console.log('home',await f.textContent('#mode'),images);
 await page.screenshot({path:'qa-auto/'+label+'-home.jpg',quality:90});
 console.log('finished',errors.length);
 if(errors.length)process.exitCode=1;
}finally{await browser.close();server.close();}
