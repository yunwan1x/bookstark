// Run from the v3 directory. The probe only lives in the test server response.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,createReadStream} from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
const version=JSON.parse(readFileSync('release/tool.json')).version;
const temp=mkdtempSync(path.join(os.tmpdir(),'mz-stroll-'));
execFileSync('unzip',['-q','bookstark-mingzhu-walk-'+version+'.zip','-d',temp]);
const probe=readFileSync(temp+'/game.js','utf8').replaceAll('requestAnimationFrame(q9)','nextFrame()')+`
let frameId,freeze=false;
function nextFrame(){if(!freeze)frameId=requestAnimationFrame(q9)}
window.qa={
  invalidPose(){return __mzSafeStreetPose([1e30,0,0,0])||__mzSafeStreetPose([0,0,null,0])||__mzSafeStreetPose('broken')},
  stop(){freeze=true;cancelAnimationFrame(frameId)},
  tick(count,draw){
    const render=v7.render;
    try{
      v7.render=()=>{};
      for(let i=1;i<=count;i++){if(i===count&&draw)v7.render=render;q9(vxt+50)}
    }finally{v7.render=render}
    return this.state();
  },
  state(){return {x:o9,z:s9,angle:__mzWalkYaw,key:w9,first:g9||__mzFirstPerson,speed:u9,
    stick:[m9.forward,m9.left],running:m9.has('ShiftLeft'),target:__mzShownAction,ride:__mzBike.riding,
    prepared:__mzSurvey.prepared,pending:__mzSurvey.pending,mode:H('mode').textContent,
    saved:JSON.parse(localStorage.getItem(__mzStrollKey)),prompt:H('ride').textContent}},
  cluster(electric){
    for (const hub of __mzCycles.hubs){
      const cycles=__mzCycles.sites[+hub.key.slice(12)].cycles;
      const i=cycles.findIndex(c=>c.electric);
      if(i<1)continue;
      const a=cycles[i-1],b=cycles[i];
      for(const offset of [1.35,-1.35,1.55,-1.55]){
        const x=(a.x+b.x)/2+Math.sin(a.heading)*offset,z=(a.z+b.z)/2+Math.cos(a.heading)*offset;
        if(!__mzDoorClear(x,z,0))continue;
        H('place').value=hub.key;H('go').click();
        d9=false;a9=u9=0;o9=x;s9=z;V9=new H9.Ball(.42);__mzResetView(Math.atan2(a.x-x,a.z-z),-.3);
        this.tick(2,false);
        const choices=__mzStreetChoices();
        // The last test can have left the requested bike away from its rack.
        if(electric!==undefined&&!choices.some(c=>c.bike?.source&&!!c.bike.source.electric===electric))continue;
        if(!H('nearby-prompt').hidden&&choices[0]?.bike&&choices[1]?.bike&&choices[0].bike.source!==choices[1].bike.source){
          this.bikes=choices.map(c=>c.bike?.source);return choices.map(c=>c.key)
        }
      }
    }
  },
  taken(){return this.bikes.map(b=>!!b?.away)},
};
`;
const server=http.createServer((req,res)=>{
 const file=path.resolve(temp,'.'+(req.url==='/'?'/index.html':req.url));
 if(!file.startsWith(temp+'/'))return res.writeHead(403).end();
 res.setHeader('Content-Type',({'.html':'text/html','.css':'text/css','.js':'text/javascript','.wasm':'application/wasm','.json':'application/json'})[path.extname(file)]||'application/octet-stream');
 if(file===temp+'/game.js')return res.end(probe);
 createReadStream(file).on('error',()=>{res.statusCode=404;res.end()}).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try{
 const touch=process.argv.includes('mobile'),device=touch?'mobile':'desktop',errors=[];
 const page=await browser.newPage(touch?{viewport:{width:390,height:800},hasTouch:true,isMobile:true}:{viewport:{width:1100,height:680}});
 page.setDefaultTimeout(25000);
 const cdp=await page.context().newCDPSession(page);
 page.on('pageerror',e=>{errors.push(e.message);console.log(e)});
 page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text().slice(0,240));}});
 const ready=async()=>{
   await page.waitForFunction(()=>document.querySelector('#loading-screen.done'),null,{timeout:135000});
   await page.evaluate(()=>qa.stop());
   await page.waitForTimeout(400);
 };
 const state=()=>page.evaluate(()=>qa.state());
 const tick=(count=1,draw=false)=>page.evaluate(([n,d])=>qa.tick(n,d),[count,draw]);
 const shot=name=>page.screenshot({path:'qa-stroll/'+device+'-'+name+'.jpg',quality:90});
 const press=key=>page.keyboard.press(key);
 const act=selector=>touch?page.locator(selector).first().tap():page.locator(selector).first().press('Enter');
 const panel=()=>act('#menu-toggle');
 const search=async q=>{
   if(touch){await panel();await page.tap('#place-search');}else await press('/');
   await page.keyboard.insertText(q);
 };
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'commit'});
 await page.waitForSelector('#load-msg');await shot('loading');
 await ready();const start=await state();console.log('Loaded',start);
 assert.ok(start.pending>0);
 assert.equal(await page.evaluate(()=>qa.invalidPose()),false);
 assert.ok(await page.isHidden('#stroll-resume'));await shot('start');
 if(touch){
   const box=await page.locator('#touch-stick').boundingBox(),run=await page.locator('#touch-pace').boundingBox();
   const p={x:box.x+box.width/2,y:box.y+box.height/2,id:1};
   const push={...p,x:p.x+27,y:p.y-35},look={x:257,y:300,id:2},pace={x:run.x+20,y:run.y+20,id:3};
   const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
   await send('touchStart',p);assert.deepEqual((await state()).stick,[0,0]);
   await send('touchMove',{...p,y:p.y-19});await page.waitForFunction(()=>qa.state().stick[0]>0);const slow=(await state()).stick[0];assert.ok(slow>0&&slow<.6);
   await send('touchMove',push);await send('touchStart',push,look,pace);
   await send('touchMove',push,{...look,x:173},pace);
   await page.waitForFunction(angle=>Math.abs(qa.state().angle-angle)>.2,start.angle,{timeout:6000});
   const held=await tick(7,true);
   assert.ok(held.running&&held.stick[0]>.5&&held.stick[1]<-.35&&Math.abs(held.angle-start.angle)>.2,JSON.stringify(held));
   await shot('joystick');
   await send('touchEnd');assert.deepEqual((await state()).stick,[0,0]);assert.ok(!(await state()).running);
   await send('touchStart',push);await send('touchCancel');assert.deepEqual((await state()).stick,[0,0]);
 }else{
   await page.keyboard.down('w');await tick(12);await page.keyboard.up('w');await press('v');
   assert.notEqual((await state()).first,start.first);
 }
 const walked=await tick(12);
 assert.ok(distance(start,walked)>.25,JSON.stringify(walked));assert.equal(walked.speed,0);
 console.log('Moved, turned and stopped',distance(start,walked));
 await search('无此地点');assert.match(await page.textContent('#place-matches'),/未找到/);
 await page.locator('#place-search').fill('');
 await page.keyboard.type('fwmtj');assert.equal((await state()).key,start.key);assert.equal(await page.locator('dialog[open]').count(),0);
 await page.locator('#place-search').fill('逍遥津');await shot('search');
 assert.ok(await page.locator('.place-result').count()>=2);
 if(!touch){await press('ArrowDown');assert.equal(await page.locator('.current').getAttribute('id'),'place-result-1');await press('ArrowUp');}
 await page.locator('#place-search').fill('逍遥阁');
 if(touch)await act('.place-result button');else await press('Enter');
 const arrived=await tick(5,true);
 console.log('Teleported',arrived);
 assert.equal(arrived.key,'oldTownPavilion');assert.ok(arrived.prepared>0);
 await shot('pavilion');
 await panel();await act('#place-star');await act('#place-saved');
 assert.match(await page.textContent('#place-matches'),/逍遥阁/);
 await act('#place-recent');assert.match(await page.textContent('#place-matches'),/逍遥阁/);
 await panel();
 await search('正大广场');await act('.place-result button+button');await tick(8);
 assert.equal((await state()).key,arrived.key);
 assert.ok(await page.isVisible('#dispatch-hud'));
 console.log('Search, travel, favorite, recent and navigation OK');
 const cluster=await page.evaluate(()=>qa.cluster());console.log('Nearby',cluster);
 assert.ok(cluster?.length>=2);
 await tick(1,true);await shot('targets');
 const original=(await state()).target;
 if(touch)await act('#nearby-prompt');else await press('Tab');
 const changed=(await state()).target;assert.notEqual(original,changed);
 if(touch)await act('#touch-ride');else await press('f');
 assert.ok((await tick(2)).ride);
 const taken=await page.evaluate(()=>qa.taken());
 assert.equal(taken[cluster.indexOf(changed)],true);assert.equal(taken[cluster.indexOf(original)],false);
 console.log('Selected and mounted exact bike',changed);
 await search('逍遥阁');await act('.place-result button');
 const left=await tick(46);assert.equal(left.saved?.key,'oldTownPavilion',JSON.stringify(left));
 await page.reload({waitUntil:'commit'});await ready();
 assert.ok(await page.isVisible('#stroll-quick'));
 await shot('return');
 if(touch)await act('#stroll-quick');else {await panel();await act('#stroll-resume');}
 const resumed=await tick(2,true);
 assert.equal(resumed.key,left.key);assert.ok(distance(left,resumed)<.05);assert.equal(resumed.first,left.first);assert.equal(resumed.mode,left.mode);
 assert.ok(await page.isHidden('#stroll-quick'));await shot('resumed');
 await panel();await act('#place-saved');assert.match(await page.textContent('#place-matches'),/逍遥阁/);
 await act('#stroll-recover');assert.equal((await state()).key,left.key);
 if(touch){
   await page.setViewportSize({width:800,height:390});
   await page.waitForTimeout(200);await tick(2,true);await shot('landscape');
   assert.ok(await page.isVisible('#touch-stick'));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),800);
 }
 assert.deepEqual(errors,[]);
 console.log('Reload, resume and persisted favorites OK');
 writeFileSync('qa-stroll/'+device+'.json',JSON.stringify({version,device,walked,arrived,original,changed,taken,left,resumed,errors},null,2));
}finally{await browser.close();server.close();rmSync(temp,{recursive:true,force:true})}
