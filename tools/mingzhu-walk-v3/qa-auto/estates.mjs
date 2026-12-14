if(process.env.MZ_LATE_TEXTURES){
 await tick(3,true);
 assert.equal(delayed.length,3);
 const loaded=delayed.map(r=>page.waitForResponse(r.request().url()));
 await Promise.all(delayed.map(r=>r.continue()));
 await Promise.all((await Promise.all(loaded)).map(res=>res.finished()));
 await page.waitForTimeout(1000);await tick(4,true);
 const first=await page.evaluate(()=>estateQA.metrics());
 assert.equal(first.gl,0);console.log('Delayed textures GL OK',first);
}
await page.waitForFunction(()=>houses.count()>70000);
const school=await page.evaluate(()=>estateQA.school());
assert.equal(school.hits.filter(t=>t>=0).length,0,'school drive ends before wall');
assert.ok(school.hits.length&&Math.max(...school.hits)<=-1);
console.log('school clearance',-Math.max(...school.hits));
const expected=process.env.BASELINE==='3.135.0'?8:12;
const survey=await page.evaluate(count=>estateQA.survey(count),expected);
console.log('estate survey',JSON.stringify(survey));
for(const part of Object.values(survey)){
 assert.equal(part.layouts,18);assert.equal(part.groups,Number(version.split('.')[1])>=138?12:8);assert.equal(part.finishes,expected);
 assert.ok(part.styled>20000&&part.residential>17000&&part.flats>330000);
}
assert.equal(survey.core.sourceSpecial,393);
assert.equal(survey.core.special+survey.outer.special,655);
assert.equal(await page.evaluate(()=>estateQA.verify()),36);
const artRequests=[];
page.on('request',r=>{if(r.url().includes('/dav-public/admin/games/mingzhu-walk/paintings/'))artRequests.push(r.url());});
await page.evaluate(()=>estateQA.trackArt());
const use=async()=>{
 if(touch){await page.waitForTimeout(350);await page.tap('#touch-ride');}
 else await press('f');
 await tick(3);
};
const info=()=>page.evaluate(()=>houses.state());
const move=(...a)=>page.evaluate(args=>flats.walk(...args),a);
for(const key of ['core/7','outer/17']){
 const p=await page.evaluate(id=>estateQA.visit(id),key);
 console.log(key,p.number,p.title,p.decor,p.at.action);
 assert.ok(p.at.action?.includes('进入 '+p.number+' 室'));await use();
 let state=await info();
 assert.ok(state.in?.includes(p.title),JSON.stringify(state));
 if(touch){
  const b=await page.locator('#touch-stick').boundingBox();
  assert.ok(b,'indoor stick visible');
  const q={x:b.x+b.width/2,y:b.y+b.height/2,id:1};
  const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await send('touchStart',q);await send('touchMove',{...q,y:q.y-43});
  await page.waitForFunction(()=>qa.state().stick[0]>.5,null,{timeout:3500});
  await tick(6);await send('touchEnd');
 }else{
  await page.keyboard.down('w');await tick(6);await page.keyboard.up('w');
 }
 assert.ok((await info()).walk[1]<state.walk[1]-.12,'forward inside room');
 const {side:s,z}=p.lounge;
 await move(0,z+.34,s*Math.PI/2);
 await tick(2,true);await shot('estate-'+key.split('/')[0]);
 if(key==='core/7'){
  // Face the open balcony, away from the solid end of the aisle.
  await move(0,-p.D+1.46,Math.atan2(s*2.73,-1.36));
  assert.equal(await page.evaluate(()=>estateQA.lighting(3)),3);await shot('estate-night');
  await page.evaluate(()=>estateQA.lighting(null));
  await move(0,z+.34,0);
 }
 await move(0,z+1.39,s*Math.PI/2);
 state=await move(s*(p.W-1.49),z+1.39,s*Math.PI/2);
 console.log('seat',state.walk,state.action);
 assert.equal(state.action,'坐下休息');
 await use();assert.equal((await info()).action,'起身');await use();
 await move(0,z+1.39,0);await move(0,p.D-1.25,0);
 assert.equal((await info()).action,'返回走廊');await use();
 assert.match((await info()).in,/1单元 · 1F/);
}
await page.evaluate(()=>estateQA.exit());await tick(2);
if(process.env.MZ_ROOFS)for(const part of ['core','outer']){
 const snap=await page.evaluate(region=>estateQA.facade(region),part);
 console.log(part,'elevation',snap);assert.ok(snap?.door);await shot('estate-roof-'+part);
}
assert.deepEqual(errors,[]);console.log('estates OK');
if(process.env.MZ_ROOMS){
 const variant=process.env.MZ_ROOMS;
 assert.ok(['before','after'].includes(variant));
 const capture=async name=>{
  await page.locator('#game-toast').waitFor({state:'hidden',timeout:6200});
  await tick(3,true);
  const path='../mingzhu-interiors-31360/'+variant+'/'+(touch?'mobile-':'desktop-')+name+'.jpg';
  await page.screenshot({path,quality:94});
  const status=await page.evaluate(()=>estateQA.metrics());
  assert.equal(status.gl,0);console.log(name,JSON.stringify(status));
 };
 for(const [id,list] of [['core/7',['lounge','bed','kitchen','bath','dining']],['outer/17',['lounge','bed']],['core/4',['lounge']]]){
  const p=await page.evaluate(k=>estateQA.visit(k),id);
  await use();assert.ok((await info()).in.includes(p.title));
  const plan=await page.evaluate(k=>estateQA.examples.get(k).plan,id);
  for(const key of list){
   const a=plan.zones.find(a=>a.type===key),s=a.side;
   const gap=plan.gaps.find(g=>g.name===a.name&&g.side===s);
   const targetZ=gap?.z??(a.z+(key==='lounge'?.48:0));
   await move(0,targetZ,s*Math.PI/2);
   const lateral=key==='lounge'?.01:gap?1.48:.13;
   await move(s*lateral,targetZ,Math.atan2(a.x-s*lateral,a.z+(key==='bed'?-.67:key==='bath'?-.43:.08)-targetZ));
   await page.evaluate(dy=>estateQA.tilt(dy),key==='bed'?80:42);
   await capture(id.replace('/','-')+'-'+key);
   if(key==='lounge'&&id==='core/7'){
    await page.evaluate(()=>estateQA.lighting(3));await capture('night');
    await page.evaluate(()=>estateQA.lighting(null));
   }
   await move(0,targetZ,0);await page.evaluate(()=>estateQA.tilt(0));
  }
 }
 await page.evaluate(()=>estateQA.exit());await tick(2);
 assert.deepEqual(errors,[]);
}
if(process.env.MZ_STYLES){
 const photo=async (folder,name)=>{
  await page.locator('#game-toast').waitFor({state:'hidden',timeout:6200});
  await tick(3,true);
  await page.screenshot({path:'../mingzhu-interiors-31360/'+folder+'/'+name+'.jpg',quality:94});
  const status=await page.evaluate(()=>estateQA.metrics());
  assert.equal(status.gl,0);
 };
 const visitArt=async id=>{
  const p=await page.evaluate(id=>estateQA.visit(id),id);
  assert.ok(p.at.action?.includes('进入 '+p.number+' 室'));
  await use();
  assert.ok((await info()).in?.includes(p.title));
  await move(0,p.lounge.z+.34,p.lounge.side*Math.PI/2);
  await page.evaluate(()=>estateQA.tilt(42));
  await tick(4,true);
  return p;
 };
 const ids=Array.from({length:12},(_,i)=>i);
 const count=()=>page.evaluate(()=>estateQA.art.length);
 await page.evaluate(()=>Object.defineProperty(navigator,'onLine',{value:false,configurable:true}));
 const prev=await count(),seen=artRequests.length;
 const offline=await visitArt(0);
 await photo('offline','0');
 assert.equal(artRequests.length,seen);assert.equal(await count(),prev);
 await page.evaluate(()=>delete navigator.onLine);
 const log=[];
 for(const id of ids){
  const n=await count(),start=artRequests.length;
  const p=await visitArt(id);
  if(id===0)assert.equal(p.id,offline.id);
  const urls=artRequests.slice(start);
  assert.ok(urls.length>=1&&urls.length<=2);
  await page.waitForFunction(target=>estateQA.art.length===target,n+urls.length,{timeout:8500});
  assert.equal(new Set(urls).size,urls.length);
  await photo('styles',id);
  log.push({id,style:p.decor,back:p.back,door:p.id,urls});
  console.log('Gallery',id,p.decor,p.back,p.id,urls.length,'painted',await count()-n);
 }
 (await import('node:fs')).writeFileSync('../mingzhu-interiors-31360/gallery.json',JSON.stringify(log,null,2));
 await page.evaluate(()=>estateQA.exit());await tick(2);
 assert.deepEqual(errors,[]);
 console.log('12 styles and offline preview OK');
}
