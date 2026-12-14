const folder='../mingzhu-look-31260/',read=()=>page.evaluate(()=>lookTest.read()),travel=()=>page.evaluate(()=>drive.status());
(await import('node:fs')).mkdirSync(folder,{recursive:true});
const snap=async name=>page.screenshot({path:folder+device+'-'+name+'.jpg',quality:89});
const click=selector=>touch?page.locator(selector).tap():page.locator(selector).click();
const view=async()=>{if(touch)await click('#touch-view');else await press('v');await tick(4);};
const center=async()=>{
 if(touch){await page.touchscreen.tap(187,356);await page.touchscreen.tap(187,356);}
 else await press('Home');
 await tick(3);
};
const use=async()=>{if(touch)await click('#touch-ride');else await press('f');await tick(3);};
const go=async place=>{await page.evaluate(k=>drive.goto(k),place);await tick(4);};
const drag=async(dx,dy)=>{
 if(touch){
  const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints});
  const a={x:176,y:345,id:3};
  await send('Start',a);await send('Move',{...a,x:a.x+dx,y:a.y+dy});await send('End');
 }else{
  await page.mouse.move(466,363);await page.mouse.down();
  await page.mouse.move(466+dx,363+dy,{steps:3});await page.mouse.up();
 }
 await tick(8);
};
const info=()=>page.evaluate(()=>hubs.state());
const period=async()=>{await page.keyboard.down('e');await tick(10);await page.keyboard.up('e');};
const stop=async()=>{
 await click('#travel-stop');
 await page.waitForFunction(()=>!drive.status().active,null,{timeout:2200});
 await tick(4);assert.ok(!(await travel()).active);
};
const start=async key=>{
 const result=await page.evaluate(k=>drive.start(k),key);
 console.log('route',key,result.mode,result.active);assert.ok(result.active);await tick(5);
};
const orbit=async mode=>{
 const s=await read();
 await drag(124,-79);
 if(!touch)await period();
 await tick(46);
 let e=await read();
 for(let i=0;i<12&&distance(s,e)<.25&&e.auto;i++){
   console.log('waiting',mode,(await travel()).info);
   await tick(40);e=await read();
 }
 console.log(mode,JSON.stringify([s,e]));
 assert.equal(e.auto,true);assert.equal(e.mode,mode);
 assert.ok(Math.abs(e.offset)>.50&&e.pitch>.08&&distance(s,e)>.25);
 if(mode==='bike'){
   await tick(88);const riding=await read();
   console.log('rack exit',distance(s,riding),riding.auto);
   assert.ok(distance(s,riding)>4&&riding.auto);
 }
 await stop();
};
await go('mall');await start('visit-huijinSouth');await orbit('foot');
await go('mall');if((await travel()).mode!=='car')await use();
if(!(await read()).first)await view();
assert.equal((await read()).mode,'car');
await center();await drag(141,100);await drag(141,34);await drag(141,12);
await tick(14,true);
const inside=await read();console.log('cabin',JSON.stringify(inside));
assert.ok(inside.offset< -1.91&&inside.actual<-.28);
await snap('driver-side');
await center();assert.equal((await read()).offset,0);
await start('huijinSouth');await orbit('car');
await use();
await go('mall');await page.evaluate(()=>drive.mount(false));await tick(4);
assert.equal((await read()).mode,'bike');
await drag(155,-105);assert.ok((await read()).offset<-.70);
await start('huijinSouth');await orbit('bike');
await use();
await go('portPaihe');await tick(18);await use();
assert.ok((await info()).ride);
await drag(128,-105);const ship=await page.evaluate(()=>lookTest.indoor());
console.log('ship',ship);assert.ok(ship.pitch>.1);await view();assert.ok((await info()).external);
await drag(114,75);await tick(1,true);await snap('boat');
await view();await use();
await go('airportHall');
if(touch)await click('[data-air="pilot"]');else await press('3');
await tick(4);
const flight=()=>page.evaluate(()=>transport.get().flight);
const pilot=await flight();
assert.equal(pilot.view,0);
await drag(88,-65);
const high=await page.evaluate(()=>lookTest.indoor());
await center();
const normal=await page.evaluate(()=>lookTest.indoor());
console.log('air',high,normal);
assert.ok(high.pitch>normal.pitch+.15&&Math.abs(high.yaw-normal.yaw)>.3);
assert.equal((await flight()).view,0);
assert.ok(Math.abs((await flight()).speed-pilot.speed)<.1);
await click('.flight-exit');await tick(3);
await go('mall');assert.equal((await travel()).key,'mall');
assert.deepEqual(errors,[]);
console.log('TRIP OK',device);
