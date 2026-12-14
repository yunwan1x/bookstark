import {chromium} from 'playwright';
import {readFileSync,createReadStream,writeFileSync} from 'node:fs';
import http from 'node:http';
import path from 'node:path';
const dir=process.argv[2]||'release',version=JSON.parse(readFileSync(dir+'/tool.json')).version;
const server=http.createServer((req,res)=>{
 const file=path.resolve(dir,'.'+(req.url==='/'?'/index.html':req.url));
 if(!file.startsWith(path.resolve(dir)+'/'))return res.writeHead(403).end();
 res.setHeader('Content-Type',({'.html':'text/html','.css':'text/css','.js':'text/javascript','.wasm':'application/wasm','.json':'application/json'})[path.extname(file)]||'application/octet-stream');
 createReadStream(file).on('error',()=>{res.statusCode=404;res.end()}).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:640,height:420}});
 page.on('pageerror',e=>console.error(e));page.on('console',msg=>{if(msg.type()==='error'||msg.text().startsWith('MZ'))console.log(msg.text().slice(0,360))});
 await page.addInitScript(()=>{
   performance.setResourceTimingBufferSize(600);
   window.marks=[];window.tasks=[];
   new PerformanceObserver(list=>{for(const t of list.getEntries())tasks.push([Math.round(t.startTime),Math.round(t.duration)])}).observe({type:'longtask'});
   document.addEventListener('DOMContentLoaded',()=>{
    const msg=document.getElementById('load-msg'),screen=document.getElementById('loading-screen');
    new MutationObserver(()=>{const mark=[Math.round(performance.now()),msg.innerText];marks.push(mark);console.log('MZ',...mark);if(screen.classList.contains('done'))window.ready=mark[0]}).observe(screen,{subtree:true,attributes:true,childList:true});
   })
 });
 await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'commit'});
 await page.waitForFunction(()=>window.ready,null,{timeout:180000});
 const data=await page.evaluate(()=>({ready,marks,requests:performance.getEntriesByType('resource').length,slowest:tasks.sort((a,b)=>b[1]-a[1]).slice(0,8)}));
 data.version=version;data.runs=[];data.viewport=[640,420];data.renderer='Chromium SwiftShader';
 for(const key of ['mall','oldTownPavilion']){
  if(key!=='mall')await page.evaluate(k=>{document.getElementById('place').value=k;if(document.getElementById('place').value!==k)throw Error(k);document.getElementById('go').click()},key);
  await page.keyboard.down('w');
  const times=await page.evaluate(()=>new Promise(resolve=>{
    let prev=0,times=[];
    function frame(now){if(prev)times.push(Math.round(now-prev));prev=now;if(times.length<28)requestAnimationFrame(frame);else resolve(times)}
    requestAnimationFrame(frame)
  }));
  await page.keyboard.up('w');data.runs.push({key,times});console.log(key,times);
 }
 writeFileSync('qa-stroll/'+version+'-perf.json',JSON.stringify(data,null,2));
}finally{await browser.close();server.close()}
