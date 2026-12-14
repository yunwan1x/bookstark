await page.waitForFunction(()=>houses.count()>70000);
const stats=await page.evaluate(()=>facilityQA.scan());
console.log('facility census',JSON.stringify(stats));
assert.equal(stats.entrances,74641);assert.equal(stats.count,11339);assert.ok(stats.links>0);
assert.equal(stats.venues,655);assert.equal(stats.samples.length,6);
const tap=async selector=>touch?page.locator(selector).first().tap():page.locator(selector).first().click();
const use=async()=>{
 if(touch){await page.waitForTimeout(360);await tap('#touch-ride');}else await press('f');
 await tick(2);
};
const info=()=>page.evaluate(()=>houses.state());
const move=(x,z,yaw=Math.PI)=>page.evaluate(a=>flats.walk(...a),[x,z,yaw]);
const floor=n=>page.evaluate(n=>facilityQA.floor(n),n);
const draw=async name=>{
 await tick(2,true);await shot('facility-'+name);
 assert.equal(await page.evaluate(()=>facilityQA.gl()),0,name+' GL');
};
const choose=async n=>{await tap('[data-floor="'+n+'"]');await tick(2);};
const lift=async n=>{
 const p=await floor(n);await move(0,0);await move(0,-p.D+1.15);
 const st=await info();assert.equal(st.action,'乘电梯',JSON.stringify(st));await use();
 assert.ok(await page.locator('.facility-floors').isVisible());
};
const room=async n=>{
 const p=await floor(n);await move(0,p.z);await move(-1.84,p.z,-Math.PI/2);
 const st=await info();assert.ok(st.action?.startsWith('进入 '+(100*n+1)),JSON.stringify(st));
 await use();const r=await info();assert.ok(r.in.includes(p.first),JSON.stringify(r));
 console.log('room',p.title,r.in);
};
for(const key of ['hospital','school','mall','industry','office','hotel']){
 if(process.env.MZ_VENUE&&key!==process.env.MZ_VENUE)continue;
 const d=await page.evaluate(k=>facilityQA.go(k),key);
 const {side:s,levels,size}=d,W=6.32+size*.36,Z=9+size*.36-3.63;
 console.log('visit',key,d.name,levels);
 if(d.spec){
  if(key==='mall'){
   await draw('mall');
   await move(0,1.72);await move(-W+1.57,1.72);
   const st=await info();assert.ok(st.action?.startsWith('乘扶梯'),JSON.stringify(st));await use();
   assert.match((await info()).in,/2F/);
  }else{
   if(key==='hotel'){
    await move(0,Z+1);await move(s*3.7,Z+1);const balance=(await info()).cash;
    await use();assert.equal((await info()).cash,balance-68);await move(0,Z+1);
   }
   await move(0,Z);await move(-s*(W-1.31),Z,-s*Math.PI/2);
   assert.equal((await info()).action,'前往楼层与房间');await use();
  }
 }
 const f=key==='mall'?2:1;
 if(key==='hospital'){
  await room(1);await draw('register');
  const target=(await page.evaluate(async()=>flats.layout(1,1,1))).zones.find(z=>z.type==='ticket');
  await move(0,target.z);await move(target.side*(Math.abs(target.x)-.99),target.z,target.side*Math.PI/2);
  assert.equal((await info()).action,'领取模拟排队号');await use();
  await move(0,target.z);await move(0,12,0);await use();
 }
 await lift(f);
 if(key==='hospital')await draw('directory');
 if(['hospital','school','industry'].includes(key)){
  await tap('[data-annex]');await tick(3);console.log('annex',(await info()).in);
  await draw(key+'-annex');
  if(key==='school'){
   await move(2,15);await move(2,-3);await move(2,-6.5);await move(0,-6.5);
   assert.equal((await info()).action,'练习投篮');await use();await tick(8);
   await move(2,-6.5);await move(2,11);await move(2,15);await move(0,15.4);
  }
  assert.equal((await info()).action,'返回门厅');await use();
  await lift(1);
 }
 if(key==='hospital'){
  await choose(2);const {D}=await floor(2);await move(-1.91,-D+.88,-Math.PI/2);
  assert.match((await info()).action,/连廊去/);await use();
  await draw('bridge');
  const range=d.facility.bridge.distance;
  for(let j=0;j<8&&(await info()).walk[1]>-range/2+1.31;j++)await move(0,-range/2+1);
  assert.match((await info()).action,/进入.+号/);await use();
  const arrived=await page.evaluate(()=>facilityQA.arrived());
  assert.equal(arrived[0],d.facility.bridge.seed);assert.deepEqual(arrived.slice(1,3),arrived.slice(3));
  console.log('bridge',range.toFixed(2),'m',arrived[0]);continue;
 }
 const next=key==='mall'?levels-1:key==='hotel'?levels:key==='office'?2:key==='school'?2:1;
 if(next===1)await tap('.city-lift header button');else await choose(next);
 await room(next);
 if(key==='industry'||key==='school'||key==='mall'){
  const view=await page.evaluate(async n=>flats.layout(1,n,1),next);
  const zone=view.zones.find(a=>['lab','assembly','auditorium'].includes(a.type));
  if(key==='mall'){
   // The till crosses the centre of the shop. Take the open aisle beside it.
   await move(zone.side*2.48,view.D-1.17);await move(zone.side*2.48,.04);
   await move(0,.04);await move(0,zone.z);
   const watch=await move(zone.x-zone.side*.79,zone.z);
   console.log('screen',watch.walk,watch.action);
   assert.equal(watch.action,'播放或暂停短片');
   await use();await tick(8);await draw('mall-equipment');
   await move(zone.x+zone.side*.19,zone.z);
   assert.equal((await info()).action,'坐下观看');await use();await draw('cinema-seat');
   assert.equal((await info()).action,'起身');await use();
   assert.equal((await info()).action,'坐下观看');
  }else{
   await move(0,zone.z,zone.side*Math.PI/2);await draw(key+'-equipment');
  }
 }
 if(key==='industry'){
  const z=(await page.evaluate(async()=>flats.layout(1,1,1))).zones.find(a=>a.type==='assembly');
  await move(0,z.z);await move(z.side*(Math.abs(z.x)-1.01),z.z,z.side*Math.PI/2);
  const before=await info();assert.match(before.action,/整理流水线/);await use();await tick(180);
  assert.equal((await info()).cash,before.cash+30);
 }
 if(key==='hotel')await draw('suite');
}
assert.deepEqual(errors,[]);
