import assert from 'node:assert/strict';
import {createReadStream, mkdirSync,readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname,resolve,sep} from 'node:path';
const {chromium}=await import(process.env.MZ_PLAYWRIGHT??'playwright');
const root=resolve(process.argv[2]??'release'),out=resolve(process.argv[3]??'qa-metro-district');
mkdirSync(out,{recursive:true});
const content={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.wasm':'application/wasm','.webp':'image/webp'};
// Test-only positioning, as in qa-auto/train-ride. Uses the live train
// clock, boarding action, scene and controller, not a new game shortcut.
const orig=readFileSync(resolve(root,'game.js'),'utf-8'), token='get station(){return Ge?';
assert.equal(orig.split(token).length,2);
const instrumented=orig.replace(token,`qaForVisual(yaw,pitch){ve=yaw;_e=pitch;if(!ye){pe=-13;he=0;me=kb;}else{ge=yaw;pe=12.8;he=ye.direction*jb+.08;}},
 qaPositionDoor(at){ve=_e=0;pe=zb(0);he=at*3.67;me=Ob;},
 qaBoardSignal(){return Je();},
 qaDoorsOpen(){return !!Ze();},
 qaSetView(x,y,z,yaw,pitch){pe=x;me=y;he=z;ve=yaw;_e=pitch;},
 qaLeaveAlign(){pe=-25.6;he=0;me=kb;},
 qaConcourseMark(){pe=-14.8;he=-3.12;me=kb;ve=_e=0;},
 qaName(){return se()[ue]?.name;},
 qaCheckpoint(name){const group=services?.root.getObjectByName(name);return group?{visible:group.visible,meshes:group.children.map(g=>g.name),clear:Array.from({length:43},(_,i)=>-25.6+i*.25).every(x=>[-.65,0,.65].every(z=>!services.blocks(x,kb,z))),casesBlock:[-1.72,1.72].every(z=>services.blocks(-18.85,kb,z))}:null;},
 qaCheckpointView(){pe=-24.35;me=kb;he=-2.85;ge=0;ve=1.04;_e=-.075;},
 qaRestroom(){
  const room=services?.root.getObjectByName('图书馆站 · 无障碍卫生间 · 游戏示意');
  if(!room)return null;
  const clear=(x,z)=>!services.blocks(x,Ob,z);
  return {visible:room.visible&&services.root.visible,parts:room.children.map(o=>o.name),
   passage:Array.from({length:81},(_,i)=>50+i*.11).every(x=>[-2.2,2.2].every(z=>clear(x,z))),
   entry:[-.61,.61].every(z=>clear(55.3,z)),
   blocked:[[55.3,-.63],[55.3,.63],[57.24,-1.3],[58.095,1.015],[58.54,0]].filter(([x,z])=>!clear(x,z)).length};
 },
 qaApproach(x,z){pe=x;he=z;me=Ob;ge=Math.PI/2;ve=0;_e=-.045;},
 qaPosition(){return {x:pe,y:me,z:he,heading:ge};},

 qaOrange(){return metroFleet()?.some(car=>car.root.getObjectByName('4号线 · 活力橙 · 爱心座与车端充电'))??false;},
 get station(){return Ge?`).replaceAll('requestAnimationFrame(q9)','visualNextFrame()')+`
let visualFrame,visualFreeze=false,visualTimeOffset=0;
function visualNextFrame(){
 if(visualFreeze)return;
 visualFrame=requestAnimationFrame(now=>{
  // Accelerated train waits can advance past the browser clock. Keep
  // subsequent live frames monotonic, including after going outdoors.
  visualTimeOffset=Math.max(visualTimeOffset,vxt-now);
  q9(now+visualTimeOffset);
 });
}
window.railProbe={
 view(x,y,z,yaw,pitch){E9.qaSetView(x,y,z,yaw,pitch);},
 orange(){return E9.qaOrange();},
 checkpoint(name){return E9.qaCheckpoint(name);},
 checkpointView(){E9.qaCheckpointView();},
 restroom(){return E9.qaRestroom();},
 approach(x,z){
  visualFreeze=true;cancelAnimationFrame(visualFrame);
  E9.qaApproach(x,z);q9(vxt+50);
 },
 // Keep the real keyboard, game clock, collision and motion controller;
 // skip only the intermediate GPU draws while the test holds a key.
 walkSteps(count){
  const render=v7.render;
  try{
   v7.render=()=>{};
   for(let i=0;i<count;i++)q9(vxt+50);
   return E9.qaPosition();
  }finally{v7.render=render;}
 },
 resume(){visualFreeze=false;visualNextFrame();},
 state(){return E9?.station??null;},
 lifting(){return !!__mzLiftRide;},
 line7(){return Pge[7].stops.map(s=>s.name);},
 line(id){return Pge[id]?.stops.map(s=>s.name)??[];},
 cross(){E9.qaConcourseMark();E9.interact();return E9.station?.line;},
 place(){return document.getElementById('place').value;},
 viewHall(){E9.qaForVisual(Math.PI*.5,.31);},
 viewCar(){E9.qaForVisual(Math.PI,.21);},
 aboard(){return E9.station.aboard;},
 waitArrival(name){
  visualFreeze=true;cancelAnimationFrame(visualFrame);
  const render=v7.render;
  try{
   v7.render=()=>{};
   for(let i=0;i<1600;i++){
    if(E9.station.name===name&&E9.qaDoorsOpen())return true;
    q9(vxt+50);
   }
   return false;
  }finally{v7.render=render;visualFreeze=false;visualNextFrame();}
 },
 alignExit(){E9.qaLeaveAlign();},
 resetStationForVisualCheck(){E9.close();},
 // Invoke the same interaction method as F, immediately after the door
 // condition in the same frame. Avoid headless keyboard timing skidding past it.
 boardReal(dir){
  if(this.waitTrain(dir)!==dir)return false;
  E9.interact();return !!E9.station?.aboard;
 },
 alightReal(name){
  if(!this.waitArrival(name))return false;
  E9.interact();return E9.station?.name===name&&!E9.station.aboard;
 },
 pilotLink(){return __mzWalkLinks.links.find(l=>l.key==='yaosuMarketMetro')?.target.segment.name;},
 landing(key){
  const t=__mzWalkLinks.links.find(l=>l.key===key)?.target;
  return t&&{street:t.segment.name,distance:t.distance,surface:__mzSections.surface(t.x,t.z)};
 },
 portalCounts(){
  return {stations:new Set(Object.values(Pge).flatMap(r=>r.stops.map(stop=>stop.name))).size,
   entrances:metroInfillSurface().length,shops:__mzFill.arcadeBodies};
 },
 // The exit chooses the player's pose and heading. Advance the real outdoor
 // controller with W held; do not teleport onto the guide or force the surface.
 streetSteps(key,walk){
  visualFreeze=true;cancelAnimationFrame(visualFrame);
  const render=v7.render;
  try{
   v7.render=()=>{};
   const [x,z,yaw]=e9[key],target=__mzWalkLinks.links.find(l=>l.key===key)?.target;
   const remaining=()=>Math.hypot(o9-target.x,s9-target.z);
   if(!walk){
    for(let i=0;i<400&&__mzLiftRide;i++)q9(vxt+50);
    for(let i=0;i<20;i++)q9(vxt+50);
   }else{
    for(let i=0;i<96&&remaining()>.12;i++)q9(vxt+50);
   }
   const guideWalk=Array.from({length:41},(_,i)=>i*.25-5).every(u=>
    __mzSections.surface(target.x+Math.cos(yaw)*u,target.z-Math.sin(yaw)*u)==='walk');
   return {moved:Math.hypot(o9-x,s9-z),remaining:remaining(),surface:__mzSections.surface(o9,s9),guideWalk,
    outdoor:!__mzLiftRide&&!E9.station&&this.place()===key,landing:this.landing(key)};
  }finally{v7.render=render;}
 },
 checkPortals(keys){
  if(!__mzFill.arcadeBodies)return 'missing retail geometry';
  for(const key of keys){
   const [x,z,a]=e9[key],sn=Math.sin(a),cs=Math.cos(a);
   if(!this.landing(key))return key+' missing approach';
   for(const d of [0,-7.01])if(__mzFill.blocked(x+sn*d,z+cs*d,0,false,walkingBody,a))
    return key+' blocked spawn or landing';
   for(let i=0;i<=82;i++)for(let j=-13;j<=13;j++){
    const d=-7.02+i*.22,u=j*.24;
    if(__mzFill.blocked(x+sn*d+cs*u,z+cs*d-sn*u,0,false,walkingBody,a))
     return key+' blocked at '+i+','+j;
   }
  }
  return 'clear';
 },
 waitTrain(dir){
  E9.qaPositionDoor(dir);visualFreeze=true;cancelAnimationFrame(visualFrame);
  const render=v7.render;
  try{
   v7.render=()=>{};
   for(let i=0;i<1200;i++){
    if(E9.qaBoardSignal()===dir)break;
    q9(vxt+50);
   }
   return E9.qaBoardSignal();
  }finally{v7.render=render;visualFreeze=false;visualNextFrame();}
 }
};
`;
const server=createServer((req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname;
 const file=resolve(root,'.'+(name==='/'?'/index.html':name));
 if(!file.startsWith(root+sep))return res.writeHead(403).end();
 if(name==='/game.js'){res.setHeader('Content-Type',content['.js']);res.end(instrumented);return;}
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
 const page=await browser.newPage({viewport:process.env.MZ_PORTAL_GROUP?{width:640,height:420}:{width:960,height:600}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE ERROR:',e.stack);});
 const origin='http://127.0.0.1:'+server.address().port;
 await page.addInitScript(()=>localStorage.setItem('mz-render-economy','1'));
 await page.goto(origin,{waitUntil:'commit'});
 await page.waitForSelector('#loading-screen.done',{state:'attached',timeout:Number(process.env.MZ_LOAD_TIMEOUT??240000)});
 console.log('Game loaded');

 const warp=key=>page.evaluate(key=>{
  const m=document.getElementById('place');m.value=key;
  if(m.value!==key)throw Error('Missing game entrance '+key);
  document.getElementById('go').click();
 },key);
 const shot=name=>page.screenshot({path:resolve(out,name+'.png'),timeout:50000});
 const press=key=>page.keyboard.press(key);
 const wait=sel=>page.waitForSelector(sel,{timeout:35000});
 const click=sel=>page.locator(sel).first().click({timeout:30000});

 async function enter(key,name){
  await warp(key);
  await page.waitForFunction(()=>/进站/.test(document.querySelector('#ride').textContent),null,{timeout:35000});
  await press('KeyF');
  if(!await page.locator('#metro-open').isVisible())await press('KeyF');
  await wait('#metro-open:visible');
  const actual=await page.evaluate(()=>railProbe.state().name);
  assert.equal(actual,name);
 }
 const full=process.env.MZ_FULL_LINE7==='1';
 const cross=process.env.MZ_ZILU_CROSS==='1';
 const five=process.env.MZ_LINE5==='1';
 const six=process.env.MZ_LINE6==='1';
 const s1=process.env.MZ_S1_SOUTH==='1';
 const grid=process.env.MZ_GRID_CROSS==='1';
 const security=process.env.MZ_SECURITY_PILOT==='1';
 const triad=process.env.MZ_NORTH_TRIAD==='1';
 const line2East=process.env.MZ_L2_EAST==='1';
 const restroom=process.env.MZ_RESTROOM_PILOT==='1';
 const portalShops=process.env.MZ_PORTAL_SHOPS==='1';
 const dedicated=full||cross||five||six||s1||grid||security||triad||line2East||restroom||portalShops;
 const defaults=process.env.MZ_PILOT_ONLY!=='1'&&!dedicated;
 if(defaults){
 await warp('metroA');
 await press('KeyL');
 await wait('#drive-map[open]');
 await click('[data-mode="metro"]');
 await click('#drive-metro-real');
 await wait('#metro-live-board[open]');
 await click('#metro-live-coverage summary');
 assert.equal(await page.locator('#metro-live-coverage-list li').count(),9);
 await shot('01-全线网可玩进度');
 await click('#metro-live-close');
 await click('#drive-close');

 await enter('swanLibrary','图书馆');
 await page.evaluate(()=>railProbe.view(-21,-7,0,Math.PI/2,.17));
 await shot('02-图书馆站共用换乘厅');
 await click('#metro-open');
 await click('#metro-audit summary');
 assert.match(await page.locator('#metro-audit').textContent(),/共用站厅/);
 await click('#metro-close');

 await enter('swanA','天鹅湖');
 assert.equal(await page.evaluate(()=>railProbe.state().line),4);
 assert.equal(await page.evaluate(()=>railProbe.waitTrain(1)),1);
 await press('KeyF');
 assert(await page.evaluate(()=>railProbe.aboard()));
 await page.evaluate(()=>railProbe.viewCar());
 await page.waitForFunction(()=>railProbe.orange(),null,{timeout:35000});
 await shot('03-4号线活力橙车厢');

 }
 const pilot=await page.locator('#place option[value="yaosuMarketMetro"]').count();
 if(process.env.MZ_PILOT_ONLY==='1')assert(pilot,'missing playable pilot');
 const pilotRoundTrip=!!pilot&&!dedicated;
 if(pilotRoundTrip){
  assert.equal(await page.evaluate(()=>railProbe.pilotLink()),'南京路人行道');
  // Actions and clocks are the released game. The probe only places the
  // tester beside doors and advances real train simulation frames.
  await enter('nanyanSouthD','南艳湖南');
  assert.equal(await page.evaluate(()=>railProbe.waitTrain(1)),1);
  await press('KeyF');assert(await page.evaluate(()=>railProbe.aboard()));
  assert(await page.evaluate(()=>railProbe.waitArrival('要素大市场')));
  await press('KeyF');assert(!await page.evaluate(()=>railProbe.aboard()));
  assert.equal(await page.evaluate(()=>railProbe.state().name),'要素大市场');
  await page.evaluate(()=>railProbe.viewHall());
  await shot('04-要素大市场到站');
  await page.evaluate(()=>railProbe.alignExit());
  await press('KeyF');
  if(await page.evaluate(()=>!!railProbe.state()))await press('KeyF');
  await page.waitForFunction(()=>!railProbe.state()&&railProbe.place()==='yaosuMarketMetro',null,{timeout:35000});
  await shot('05-要素大市场示意出站通道');
  await enter('yaosuMarketMetro','要素大市场');
  assert.equal(await page.evaluate(()=>railProbe.waitTrain(-1)),-1);
  await press('KeyF');assert(await page.evaluate(()=>railProbe.aboard()));
  assert(await page.evaluate(()=>railProbe.waitArrival('南艳湖南')));
  await press('KeyF');assert(!await page.evaluate(()=>railProbe.aboard()));
 }
 if(full){
  const pairs=[['binhuHospitalMetro','滨湖医院'],['ziluMetro','紫庐'],['songshanRoadMetro','嵩山路'],['heritageHallMetro','省文化和非遗馆']];
  const names=await page.evaluate(()=>railProbe.line7());
  assert.equal(names.length,14);
  assert.deepEqual(names.slice(-4),pairs.map(([,name])=>name));
  let previous=['yaosuMarketMetro','要素大市场'];
  for(const current of pairs){
   let [key,name]=current;
   await enter(previous[0],previous[1]);
   assert(await page.evaluate(()=>railProbe.boardReal(1)),previous[1]+' board through vehicle action');
   assert(await page.evaluate(name=>railProbe.alightReal(name),name),name+' arrival with doors open and alighting');
   await page.evaluate(()=>railProbe.alignExit());
   await press('KeyF');
   await page.waitForFunction(key=>!railProbe.state()&&railProbe.place()===key,key,{timeout:38000});
   if(await page.evaluate(()=>railProbe.lifting()))await press('KeyF');
   await page.waitForFunction(()=>!railProbe.lifting(),null,{timeout:38000});
   previous=current;
   console.log('Boarded, arrived, alighted, street exit '+name);
  }
  await enter(previous[0],previous[1]);
  assert(await page.evaluate(()=>railProbe.boardReal(-1)),'terminal return boarding');
  assert(await page.evaluate(()=>railProbe.alightReal('嵩山路')),'terminal return alighting');
 }
 if(cross){
  const names=await page.evaluate(()=>railProbe.line(1));
  const south=['紫庐','滨湖会展中心','高王','骆岗','南站南广场','合肥南站'];
  assert.deepEqual(names.slice(0,south.length),south,'must follow actual Line 1 stop order');
  await enter('ziluMetro','紫庐');
  assert.equal(await page.evaluate(()=>railProbe.state().line),7);
  assert.equal(await page.evaluate(()=>railProbe.cross()),1,'paid-area transfer must switch to the real game Line 1');
  assert.equal(await page.evaluate(()=>railProbe.cross()),7,'reverse paid-area transfer must also work');
  assert.equal(await page.evaluate(()=>railProbe.cross()),1);
  for(const name of south.slice(1)){
   assert(await page.evaluate(()=>railProbe.boardReal(1)),'boarding Line 1 towards '+name);
   assert(await page.evaluate(name=>railProbe.alightReal(name),name),name+' open-door arrival and alighting');
   console.log('Line 1 after interchange: '+name);
  }
  assert.equal(await page.evaluate(()=>railProbe.cross()),4,'existing Hefei South interchange still works');
 }
 if(five){
  const names=await page.evaluate(()=>railProbe.line(5));
  const stretch=['市第三医院','休宁路','凌大塘','望湖城西','合肥南站'];
  const segment=names.length===5?stretch:stretch.slice(1);
  assert.deepEqual(names.slice(-segment.length),segment);
  await enter('southRailMetro','合肥南站');
  await click('#metro-open');
  await page.getByRole('button',{name:'换乘 5号线',exact:true}).click();
  await click('#metro-close');
  assert.equal(await page.evaluate(()=>railProbe.cross()),5,'selected real game line from the shared interchange');
  for(const name of segment.slice(0,-1).reverse()){
   assert(await page.evaluate(()=>railProbe.boardReal(-1)),'Line 5 boarding towards '+name);
   assert(await page.evaluate(name=>railProbe.alightReal(name),name),name+' arrival and alighting');
   console.log('Line 5 after interchange: '+name);
  }
  assert(await page.evaluate(()=>railProbe.boardReal(1)),'Line 5 terminal return boarding');
  assert(await page.evaluate(name=>railProbe.alightReal(name),segment[1]),'Line 5 return arrival');
  await page.evaluate(()=>railProbe.alignExit());
  await press('KeyF');
  await page.waitForFunction(()=>!railProbe.state()&&!railProbe.lifting(),null,{timeout:38000});
 }
 if(six){
  const names=await page.evaluate(()=>railProbe.line(6));
  const segment=['北雁湖','开福寺','梦城','松荫桥','洪岗'];
  assert.deepEqual(names.slice(0,segment.length),segment);
  await enter('honggangMetro','洪岗');
  assert.equal(await page.evaluate(()=>railProbe.state().line),3);
  assert.equal(await page.evaluate(()=>railProbe.cross()),6);
  for(const name of segment.slice(0,-1).reverse()){
   assert(await page.evaluate(()=>railProbe.boardReal(-1)),'Line 6 boarding towards '+name);
   assert(await page.evaluate(name=>railProbe.alightReal(name),name),name+' Line 6 arrival and alighting');
   console.log('Line 6 after interchange: '+name);
  }
  assert.equal(await page.evaluate(()=>railProbe.cross()),4);
  for(const name of ['玉兰大道','金桂','柳树塘','图书馆']){
   assert(await page.evaluate(()=>railProbe.boardReal(1)),'Line 4 boarding towards '+name);
   assert(await page.evaluate(name=>railProbe.alightReal(name),name),name+' Line 4 arrival and alighting');
   console.log('Line 4 after interchange: '+name);
  }
  assert.equal(await page.evaluate(()=>railProbe.cross()),3,'existing library transfer after shared fleet conversion');
 }
 if(s1){
  const via=['国防科技大学','西七里塘','南新庄','合肥西站'];
  const north=['庐州公园','大杨','岗集'];
  const line3=await page.evaluate(()=>railProbe.line(3));
  assert.deepEqual(line3.slice(line3.indexOf('洪岗')+1,line3.indexOf('洪岗')+5),via);
  assert.deepEqual(await page.evaluate(()=>railProbe.line('S1')),['省中医院西区','合肥西站',...north]);
  await enter('honggangMetro','洪岗');
  for(const name of via){
   assert(await page.evaluate(()=>railProbe.boardReal(1)),'Line 3 boarding towards '+name);
   assert(await page.evaluate(name=>railProbe.alightReal(name),name),name+' Line 3 arrival');
   console.log('Line 3 north: '+name);
  }
  assert.equal(await page.evaluate(()=>railProbe.cross()),'S1');
  assert.equal(await page.evaluate(()=>railProbe.cross()),3,'reverse S1 to 3');
  assert.equal(await page.evaluate(()=>railProbe.cross()),'S1');
  assert(await page.evaluate(()=>railProbe.boardReal(-1)),'ride to S1 south terminus');
  assert(await page.evaluate(()=>railProbe.alightReal('省中医院西区')));
  for(const name of ['合肥西站',...north]){
   assert(await page.evaluate(()=>railProbe.boardReal(1)),'S1 boarding towards '+name);
   assert(await page.evaluate(name=>railProbe.alightReal(name),name),name+' S1 arrival');
   console.log('S1 north: '+name);
  }
  await page.evaluate(()=>railProbe.alignExit());
  await press('KeyF');
  await page.waitForFunction(()=>!railProbe.state()&&!railProbe.lifting()&&railProbe.place()==='gangjiMetro',null,{timeout:50000});
 }
 if(grid){
  const towards5=['陆军兵种大学','南七里','市第三医院'];
  const east=await page.evaluate(()=>railProbe.line(6));
  assert.deepEqual(east.slice(east.indexOf('洪岗')+1,east.indexOf('洪岗')+4),towards5);
  const line2=await page.evaluate(()=>railProbe.line(2)),west=line2.indexOf('十里庙');
  assert.deepEqual(line2.slice(west,west+2),['十里庙','西七里塘']);
  await enter('honggangMetro','洪岗');
  assert.equal(await page.evaluate(()=>railProbe.cross()),6);
  for(const name of towards5){
   assert(await page.evaluate(()=>railProbe.boardReal(1)),'Line 6 east boarding towards '+name);
   assert(await page.evaluate(name=>railProbe.alightReal(name),name),name+' Line 6 arrival');
   console.log('Line 6 east: '+name);
  }
  assert.equal(await page.evaluate(()=>railProbe.cross()),5);
  assert.equal(await page.evaluate(()=>railProbe.cross()),6);
  assert.equal(await page.evaluate(()=>railProbe.cross()),5);
  assert(await page.evaluate(()=>railProbe.boardReal(1)));
  assert(await page.evaluate(()=>railProbe.alightReal('休宁路')));
  await page.evaluate(()=>railProbe.alignExit());
  await press('KeyF');
  await page.waitForFunction(()=>!railProbe.state()&&!railProbe.lifting(),null,{timeout:45000});
  await enter('xiqilitangMetro','西七里塘');
  assert.equal(await page.evaluate(()=>railProbe.state().line),3);
  assert.equal(await page.evaluate(()=>railProbe.cross()),2);
  assert(await page.evaluate(()=>railProbe.boardReal(-1)));
  assert(await page.evaluate(()=>railProbe.alightReal('十里庙')));
  assert(await page.evaluate(()=>railProbe.boardReal(1)));
  assert(await page.evaluate(()=>railProbe.alightReal('西七里塘')));
  assert.equal(await page.evaluate(()=>railProbe.cross()),3);
  console.log('Line 2 → Line 3 reverse accepted');
 }
 if(security){
  const label='安检区 · 游戏示意';
  await enter('metroA','明珠广场');
  const on=await page.evaluate(label=>railProbe.checkpoint(label),label);
  assert(on?.visible&&on?.clear&&on?.casesBlock,'checkpoint visible, cabinets solid and floor passage not obstructed');
  assert(on.meshes.includes('安检区 · 传送带与托盘')&&on.meshes.includes('安检区 · 排队栏柱'));
  await page.evaluate(()=>railProbe.checkpointView());
  await page.waitForTimeout(350);
  if(process.env.MZ_SECURITY_SHOT==='1')await shot('明珠广场站-安检样板');
  console.log('Mingzhu security is visible; central route is clear and cabinets are solid');
  // This is a visual and collider-isolation test, not a station exit test.
  await page.evaluate(()=>railProbe.resetStationForVisualCheck());
  await enter('swanLibrary','图书馆');
  const off=await page.evaluate(label=>railProbe.checkpoint(label),label);
  assert(off&&!off.visible&&off.clear,'not duplicated at non-pilot stations');
  console.log('Checkpoint pilot visible at Mingzhu only, passable and separate from fare gates');
 }
 if(restroom){
  const steps=async(key,count)=>{
   await page.keyboard.down(key);
   try{return await page.evaluate(n=>railProbe.walkSteps(n),count);}
   finally{await page.keyboard.up(key);}
  };
  const checkRoom=async visible=>{
   const room=await page.evaluate(()=>railProbe.restroom());
   assert(room&&room.visible===visible&&room.entry&&room.passage,JSON.stringify(room));
   assert.equal(room.blocked,visible?5:0);
   assert(room.parts.includes('无障碍卫生间 · 坐便器与扶手')&&room.parts.includes('无障碍卫生间 · 门楣与洗手台'));
  };
  await enter('swanLibrary','图书馆');
  await checkRoom(true);
  await page.evaluate(()=>railProbe.approach(51.85,0));
  if(process.env.MZ_RESTROOM_SHOT==='1')await shot('图书馆站-站台无障碍卫生间');
  const inside=await steps('KeyW',26);
  assert(inside.x>56.5&&inside.x<56.9&&Math.abs(inside.z)<.05&&inside.y===-13,JSON.stringify(inside));
  const turned=await steps('KeyD',33);
  assert(Math.sin(turned.heading)<-.99,'turn to face the platform');
  const outside=await steps('KeyW',26);
  assert(outside.x<52.1&&Math.abs(outside.z)<.1&&outside.y===-13,JSON.stringify(outside));
  await page.evaluate(()=>railProbe.approach(53,1.15));
  const wall=await steps('KeyW',24);
  assert(wall.x>54.7&&wall.x<55.03,JSON.stringify(wall));
  await page.evaluate(()=>railProbe.resume());
  const other=await page.evaluate(()=>railProbe.cross());
  assert([3,4].includes(other));await checkRoom(true);
  if(other===3)assert.equal(await page.evaluate(()=>railProbe.cross()),4);
  assert(await page.evaluate(()=>railProbe.boardReal(1)));
  assert(await page.evaluate(()=>railProbe.alightReal('天鹅湖')));
  await checkRoom(false);
  await page.evaluate(()=>railProbe.approach(53,1.15));
  const free=await steps('KeyW',24);
  assert(free.x>57.3&&free.y===-13,JSON.stringify(free));
  await page.evaluate(()=>railProbe.resume());
  console.log('Library platform: W in, D turn, W out, solid wall, clear at Swan Lake',{inside,turned,outside,wall,free});
 }
 if(portalShops){
  const stops=[
   ['binhuExpoMetro','滨湖会展中心','庐州大道'],['nanxinzhuangMetro','南新庄','潜山路'],
   ['xinghuaParkMetro','杏花公园','阜南路'],['songyinqiaoMetro','松荫桥','怀宁路'],
   ['lujunBingzhongMetro','陆军兵种大学','望江西路'],['nanqiliMetro','南七里','肥西路'],
   ['thirdHospitalMetro','市第三医院','宿松路'],['xiuningRoadMetro','休宁路','休宁路']
  ];
  const counts=await page.evaluate(()=>railProbe.portalCounts());
  console.log('Portal coverage',counts);
  assert(counts.stations>=87&&counts.entrances>=51&&counts.shops>0);
  const check=await page.evaluate(keys=>railProbe.checkPortals(keys),stops.map(row=>row[0]));
  assert.equal(check,'clear');
  console.log('8 entrances: 17,928 samples and exact endpoints clear of instantiated infill walls');
  if(await page.evaluate(()=>!!railProbe.state()))await page.evaluate(()=>railProbe.resetStationForVisualCheck());
  // On memory-limited runners, use independent sessions for groups 1–3.
  // Keep the full runtime collision audit in every session.
  const group=process.env.MZ_PORTAL_GROUP;
  if(group)assert(['1','2','3'].includes(group),'Unknown portal test group');
  const selected=group?[stops.slice(0,2),stops.slice(2,5),stops.slice(5)][Number(group)-1]:stops;
  const failed=[];
  for(const [key,name,street] of selected){
   if(key==='xiuningRoadMetro'){
    await enter('thirdHospitalMetro','市第三医院');
    assert.equal(await page.evaluate(()=>railProbe.cross()),6);
    assert.equal(await page.evaluate(()=>railProbe.cross()),5);
    assert(await page.evaluate(()=>railProbe.boardReal(1)));
    assert(await page.evaluate(()=>railProbe.alightReal('休宁路')));
    console.log('市第三医院 5 → 6 → 5, boarded and alighted at 休宁路');
   }else await enter(key,name);
   await page.evaluate(()=>railProbe.alignExit());
   await press('KeyF');
   const start=await page.evaluate(key=>railProbe.streetSteps(key,false),key);
   let finish;
   await page.keyboard.down('KeyW');
   try{finish=await page.evaluate(key=>railProbe.streetSteps(key,true),key);}
   finally{await page.keyboard.up('KeyW');await page.evaluate(()=>railProbe.resume());}
   const {landing}=finish;
   if(key==='nanqiliMetro')assert(finish.guideWalk,'南七里: full 10 m guide on continuous sidewalk');
   console.log(name+' F exit, W walk',JSON.stringify({start,finish}));
   if(!start.outdoor||start.moved>.05||!finish.outdoor||finish.remaining>.15||finish.surface!=='walk'||
     landing.surface!=='walk'||landing.street!==street+'人行道'||Math.abs(landing.distance-7.01)>.02)
    failed.push(key);
  }
  assert.deepEqual(failed,[],'exit and continuous keyboard walk to actual sidewalk');
  console.log(JSON.stringify({test:'street-exits',group:group||'all',...counts,passed:selected.map(row=>row[0])}));
 }
 if(triad){
  const l3=['杏花村','四泉桥','郑河','海棠','一里井'];
  const l8=['杏林','庐阳经开区','六中菱湖校区'];
  const l5=['六中菱湖校区','菱湖公园','北五里井','海棠','白水坝','杏花公园','三孝口','稻香楼','中国科大东区','市第三医院'];
  const rideTo=async (direction,names,label)=>{
   for(const name of names){
    assert(await page.evaluate(direction=>railProbe.boardReal(direction),direction),label+' boarding to '+name);
    assert(await page.evaluate(name=>railProbe.alightReal(name),name),label+' arriving and alighting at '+name);
    console.log(label+': '+name);
   }
  };
  await page.evaluate(()=>railProbe.resetStationForVisualCheck());
  await enter('hefeiWestMetro','合肥西站');
  await rideTo(1,l3,'Line 3 north');
  assert.equal(await page.evaluate(()=>railProbe.cross()),8);
  await rideTo(1,l8,'Line 8 north');
  assert.equal(await page.evaluate(()=>railProbe.cross()),5);
  await rideTo(-1,['汲桥路'],'Line 5 northern terminus');
  await rideTo(1,l5.slice(0,4),'Line 5 south');
  assert.equal(await page.evaluate(()=>railProbe.cross()),3);
  assert.equal(await page.evaluate(()=>railProbe.cross()),5);
  await rideTo(1,l5.slice(4),'Line 5 south');
  assert.equal(await page.evaluate(()=>railProbe.cross()),6,'existing Line 6 connection at 市第三医院');
 }
 if(line2East){
  const segment=[['wulidunMetro','五里墩','青阳路'],['sanlianMetro','三里庵','官亭路'],['annongdaMetro','安农大','霍山路']];
  const names=await page.evaluate(()=>railProbe.line(2)),start=names.indexOf('西七里塘');
  assert.deepEqual(names.slice(start-1,start+5),['十里庙','西七里塘',...segment.map(s=>s[1]),'三孝口']);
  const keys=['xiqilitangMetro',...segment.map(s=>s[0]),'sanxiaokouMetro'];
  assert.equal(await page.evaluate(keys=>railProbe.checkPortals(keys),keys),'clear');
  console.log('Line 2 east: 11,205 samples clear of runtime shops and obstacles');
  if(await page.evaluate(()=>!!railProbe.state()))await page.evaluate(()=>railProbe.resetStationForVisualCheck());
  await enter('xiqilitangMetro','西七里塘');
  assert.equal(await page.evaluate(()=>railProbe.cross()),2);
  for(const [key,name,street] of segment){
   assert(await page.evaluate(()=>railProbe.boardReal(1)),'boarding towards '+name);
   assert(await page.evaluate(name=>railProbe.alightReal(name),name),'alighting at '+name);
   await page.evaluate(()=>railProbe.alignExit());
   await press('KeyF');
   await page.waitForFunction(key=>!railProbe.state()&&!railProbe.lifting()&&railProbe.place()===key,key,{timeout:45000});
   await page.waitForFunction(key=>railProbe.landing(key)?.surface==='walk',key,{timeout:25000});
   const landing=await page.evaluate(key=>railProbe.landing(key),key);
   assert.equal(landing.street,street+'人行道');
   assert(Math.abs(landing.distance-7.01)<.02);
   console.log(name+' street exit: '+landing.street+' '+landing.surface);
   if(process.env.MZ_L2_SHOT==='1'&&name==='安农大')await shot('安农大-霍山路接驳');
   await enter(key,name);
   assert.equal(await page.evaluate(()=>railProbe.state().line),2);
  }
  assert(await page.evaluate(()=>railProbe.boardReal(1)));
  assert(await page.evaluate(()=>railProbe.alightReal('三孝口')));
  assert.equal(await page.evaluate(()=>railProbe.cross()),5);
  assert.equal(await page.evaluate(()=>railProbe.cross()),2);
  assert(await page.evaluate(()=>railProbe.boardReal(-1)));
  assert(await page.evaluate(()=>railProbe.alightReal('安农大')));
  console.log('Line 2 east: shared 3 and 5 interchanges, three street exits, return boarding');
 }
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({test:'metro-district',library:defaults||restroom,line4Boarded:defaults||six||restroom,pilotRoundTrip,fullLine7:full,ziluCross:cross,line5:five,line6:six,s1South:s1,gridCross:grid,securityPilot:security,northTriad:triad,line2East,restroom,portalShops,pageErrors:errors}));
}finally{
 await browser?.close();
 server.close();
}
