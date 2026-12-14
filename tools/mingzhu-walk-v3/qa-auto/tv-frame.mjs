// Run from the game directory. Use BookStark's opaque srcdoc and storage bootstrap.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync,existsSync} from 'node:fs';
import http from 'node:http';
import {resolve} from 'node:path';
const dir=resolve(process.argv[2]||'release'),label=process.argv[3]||'test';
const read=f=>readFileSync(f,'utf8'),launcher=read('../../source/static/js/tool-runner.js');
const bootstrap=launcher.slice(launcher.indexOf('  function storageBootstrap'),launcher.indexOf(' async function run()'));
const index=`<html><head></head><body style="margin:0"><dialog style="margin:0;padding:0;width:100%;height:100%;max-width:none;max-height:none" open><button class="tv-room" hidden></button><button class="tv-max" hidden></button><div class="living-tv" style="height:100vh"></div></dialog><script type=module>import {mount} from './living-tv.js';mount(document.querySelector('.living-tv'),(window.ctr=new AbortController()).signal)</script></body></html>`;
const server=http.createServer((req,res)=>{
 const path=decodeURIComponent(req.url.split('?')[0]);
 if(path==='/favicon.ico')return res.writeHead(204).end();if(path==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><style>*{margin:0;border:none}iframe{width:100vw;height:100vh}</style>');}
 const name=resolve(dir,path.slice('/api/tool-assets/demo/'.length));
 if(!name.startsWith(dir+'/')||!existsSync(name)){res.statusCode=404;return res.end();}
 res.setHeader('Content-Type',({js:'text/javascript',css:'text/css',webp:'image/webp',wasm:'application/wasm',json:'application/json'})[name.split('.').at(-1)]||'application/octet-stream');
 res.setHeader('Access-Control-Allow-Origin','*');
 res.setHeader('Content-Security-Policy','sandbox allow-scripts');
 return res.end(readFileSync(name));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port,root=base+'/api/tool-assets/demo/';
const policy="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: "+root+"; style-src 'unsafe-inline' "+root+"; img-src data: blob: "+root+"; font-src data: "+root+"; media-src blob: data: https: "+root+"; connect-src https: http: "+root+"; frame-src 'none'; object-src 'none'";
const doc=index.replace('<head>',()=>'<head><base href="'+root+'"><meta http-equiv="Content-Security-Policy" content="'+policy+'"><script>('+bootstrap+')({},"qa","'+base+'","'+root+'",false);</script>');
const browser=await chromium.launch({executablePath:process.env.BROWSER,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1320,height:735}}),errors=[],images=[];
 page.setDefaultTimeout(12000);
 page.on('pageerror',e=>{console.log('error',e.message.slice(0,200));errors.push(e.message)});
 page.on('request',r=>{if(r.url().includes('.webp'))images.push(r.url().split('/').at(-1))});
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='error'||/taint|cross-origin|texture/i.test(m.text()))console.log(m.type(),m.text().slice(0,190))});
 if(process.env.NO_FIRST_CHANNEL)await page.route('https://**/*',r=>{
   if(/channel_cctv2_|cdrmldcctv2_/.test(r.request().url()))return r.abort();
   return r.continue();
 });
 await page.goto(base+'/');
 await page.evaluate(html=>{const f=document.createElement('iframe');f.sandbox='allow-scripts';f.srcdoc=html;document.body.appendChild(f)},doc);
 page.on("response",r=>{if(r.status()>=400)console.log(r.status(),new URL(r.url()).hostname)});
 const f=page.frames().at(-1);
 const player=async id=>{
  await f.waitForFunction(id=>{
    const h=document.querySelector('.living-tv'),v=h?.shadowRoot?.querySelector('video');
    return h?.wall?.getState().slots[0]?.channelId===id&&v?.videoWidth&&v.currentTime>0;
  },id,{timeout:30000});
  console.log('decoded',id,await f.evaluate(()=>[self.origin,document.querySelector('.living-tv').shadowRoot.querySelector('video').videoWidth]));
 };
 if(!process.env.AUTO_BACKUP)await f.waitForFunction(()=>document.querySelector('.living-tv')?.wall?.getState().slots[0]?.channelId==='10002');
 if(process.env.SATELLITE){
   await f.locator('.scope-tab[data-scope="satellite"]').click();
   await f.locator('.channel-row').filter({hasText:process.env.SATELLITE}).first().click();
   await player(process.env.CHANNEL);
   await f.locator('#video-stage').hover();await f.locator('#btn-fullscreen').click();
   await f.locator('.tv-remote button:last-child').click();
   await f.evaluate(()=>ctr.abort());
   console.log('satellite channel controls OK');
 }else if(process.env.HAND_PICK){
   await f.locator('#btn-next-channel').click();
   await page.waitForTimeout(9000);
   assert.equal(await f.evaluate(()=>document.querySelector('.living-tv').wall.getState().slots[0].channelId),'10003');
   console.log('manual channel preserved');await f.evaluate(()=>ctr.abort());
 }else if(process.env.AUTO_BACKUP){
   await f.waitForFunction(()=>{const h=document.querySelector('.living-tv'),v=h?.shadowRoot?.querySelector('video');return v?.videoWidth&&v.currentTime>0&&v.readyState>=2},null,{timeout:30000});
   console.log('first launch',await f.evaluate(()=>document.querySelector('.living-tv').wall.getState().slots[0]));
   await f.locator('#video-stage').hover();await f.locator('#btn-fullscreen').click();
   await f.locator('.tv-remote button:last-child').click();await f.evaluate(()=>ctr.abort());
   console.log('returned from maximized');
 }else if(process.env.NO_FIRST_CHANNEL){
   await f.waitForFunction(()=>document.querySelector('.living-tv').wall.getState().slots[0].channelId==='10023',null,{timeout:12000});
   console.log('selected 浙江卫视 on first-channel failure');await player('10023');
   await page.waitForTimeout(2900);
   console.log('video status after switch',await f.evaluate(()=>document.querySelector('.living-tv').wall.getState().slots[0].health));
   await f.evaluate(()=>ctr.abort());
 }else{
 const click=async s=>{if(['#btn-fav','#btn-fullscreen'].includes(s))await f.locator('#video-stage').hover();await f.locator(s).click()};
 await page.waitForTimeout(1500);
 if((await f.locator('#btn-epg-toggle').getAttribute('aria-pressed'))==='false')await click('#btn-epg-toggle');
 await click('#btn-epg-toggle');assert.equal(await f.isVisible('#epg-drawer'),false);
 await click('#btn-epg-toggle');assert.equal(await f.isVisible('#epg-drawer'),true);
 await click('#btn-theater');assert.equal(await f.isVisible('#epg-drawer'),false);await click('#btn-theater');
 await click('#btn-open-manage');await click('#btn-manage-back');
 await f.locator('#channel-search').fill('财经');await f.locator('#channel-search').fill('');
 await click('#btn-fav');assert.equal(await f.locator('#btn-fav').getAttribute('aria-pressed'),'true');await click('#btn-fav');
 await f.locator('#volume-slider').press('Home');assert.equal(await f.locator('#volume-slider').inputValue(),'0');
 await f.locator('#volume-slider').press('End');
 console.log('guide, theater, source manager, search, favorite and volume OK');
 await click('#btn-fullscreen');
 await page.waitForTimeout(300);console.log('size',await f.evaluate(()=>{const root=document.querySelector('.living-tv').shadowRoot,s=root.getElementById('video-stage');return [s.className,s.clientWidth,innerWidth,root.fullscreenElement?.id,getComputedStyle(s).position]}));
 await f.locator('.tv-remote button:nth-child(2)').click();await f.locator('.tv-remote button:nth-child(2)').click();await player('10004');
 await f.locator('.tv-remote button:last-child').click();
 await click('.layout-btn[data-layout="2"]');
 await f.waitForFunction(()=>document.querySelector('.living-tv').wall.getState().layout===2);
 await click('.layout-btn[data-layout="1"]');
 await f.evaluate(()=>ctr.abort());
 console.log('finished',errors.length);
 }
}finally{await browser.close();server.close();}
