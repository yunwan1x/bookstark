const folder='../mingzhu-look-31260/',read=()=>page.evaluate(()=>lookTest.read());
(await import('node:fs')).mkdirSync(folder,{recursive:true});
const snap=async name=>page.screenshot({path:folder+device+'-'+name+'.jpg',quality:89});
const click=selector=>touch?page.locator(selector).tap():page.locator(selector).click();
const view=async()=>{if(touch)await click('#touch-view');else await press('v');await tick(4);};
const point=(x,y,id=7)=>({x,y,id}),send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints});
const drag=async(dx,dy,button='left')=>{
 if(touch){
  const a=point(238,365);
  await send('Start',a);await send('Move',point(a.x+dx,a.y+dy));await send('End');
 }else{
  await page.mouse.move(485,312);await page.mouse.down({button});
  await page.mouse.move(485+dx,312+dy,{steps:4});await page.mouse.up({button});
 }
};
const reset=async()=>{
 if(touch){await page.touchscreen.tap(187,356);await page.touchscreen.tap(187,356);}
 else await press('r');
 await tick(14);
};
const look=async (dx,dy,n=1)=>{for(let i=0;i<n;i++)await drag(dx,dy);await tick(12);};
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const hold=async(key,n)=>{await page.keyboard.down(key);await tick(n);await page.keyboard.up(key);};
const reports={};
console.log('start',device,JSON.stringify(await read()));
await click('#menu-toggle');await click('#guide-open');
assert.equal(await page.locator('#view-guide').isVisible(),true);
assert.equal(await page.locator('#guide-'+(touch?'finger':'mouse')).isVisible(),true);
await snap('help');
for(const id of ['mouse','finger','ride','options']){
 await click('button[aria-controls=guide-'+id+']');
 assert.ok(await page.locator('#guide-'+id).isVisible());
 assert.ok(await page.locator('#guide-body').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
}
await snap('settings');
await click('#look-invert');await click('#guide-close');
await drag(0,-155);await tick(10);
assert.ok((await read()).pitch<-.35);
if(touch){await click('#menu-toggle');await click('#guide-open');}else await press('Shift+/');
await click('button[aria-controls=guide-options]');await click('#look-defaults');await click('#guide-close');
console.log('help + invert OK');
await reset();assert.ok(Math.abs((await read()).pitch)<.02);
if((await read()).first)await view();
if(touch){
 await send('Start',point(154,327),point(226,327,8));
 await send('Move',point(102,327),point(302,327,8));await send('End');
}else{
 await page.mouse.move(470,320);await page.mouse.wheel(0,-310);await page.waitForTimeout(200);
}
await tick(12);const small=await read();
console.log('zoom',small.zoom);assert.ok(small.zoom<.85);assert.ok(Math.abs(small.pitch)<.02);
await reset();assert.ok(Math.abs((await read()).zoom-1)<.01);
await look(110,-90);const head=reports.head=await read();
assert.ok(head.head[0]<-.34&&head.head[1]<-.11);
await look(110,0);assert.ok((await read()).shoulder<-.035);
await tick(2,true);await snap('turn');
await reset();const start=await read();
if(touch){
 await click('#touch-glance');
 const r=await page.locator('#touch-stick').boundingBox();
 const stick=point(r.x+r.width/2,r.y+r.height/2-41,2);
 await send('Start',stick);await send('Start',stick,point(168,306));
 await send('Move',stick,point(319,180));
}else{
 await page.keyboard.down('w');await page.mouse.move(415,340);
 await page.mouse.down({button:'right'});await page.mouse.move(596,220,{steps:3});
}
await tick(12);
const moving=reports.glance=await read();
console.log('independent',JSON.stringify(moving));
assert.ok(Math.abs(moving.pan)>.54&&moving.pitch>.20);
assert.ok(Math.abs(wrap(moving.h-start.h))<.05&&distance(moving,start)>.22);
assert.ok(Math.abs(moving.zoom-1)<.01);
if(touch){await send('End');await click('#touch-glance');}
else{await page.mouse.up({button:'right'});await page.keyboard.up('w');}
await tick(18);assert.equal((await read()).pan,0);
assert.equal((await read()).stick,0);
await view();assert.ok((await read()).first);
if(touch)await look(0,-240,3);else await hold('PageUp',28);
await tick(8,true);const up=reports.up=await read();
console.log('up',up.actual);assert.ok(up.actual>1.46&&up.actual<1.49);await snap('up');
if(touch)await look(0,238,5);else await hold('PageDown',49);
await tick(10,true);const down=reports.down=await read();
console.log('down',down.actual,down.visible);assert.ok(down.actual< -1.46&&down.visible&&down.head[2]<.01);await snap('down');
await reset();assert.equal((await read()).visible,false);
if(!touch){
 await page.mouse.click(500,300);await page.waitForTimeout(230);
 const lock=await read();console.log('pointer lock',lock.locked);
 if(lock.locked){
  await page.mouse.move(560,216);await tick(4);assert.ok((await read()).pitch>0);
  await press('l');await tick(3);await page.waitForTimeout(180);
  assert.equal((await read()).locked,false);await press('Escape');
 }
}
for(const site of ['greenHome','mallInterior','airportHall']){
 await page.evaluate(k=>drive.goto(k),site);await tick(4);
 if(!(await read()).first)await view();
 await reset();await look(0,-217,3);
 const high=await page.evaluate(()=>lookTest.indoor());
 await look(0,220,5);
 const low=await page.evaluate(()=>lookTest.indoor());
 console.log('room',site,high.pitch,low.pitch);assert.ok(high.pitch>1.46&&low.pitch< -1.46);
 reports[site]={high,low};
 if(site==='greenHome'){await tick(1,true);await snap('home-down');}
 await reset();assert.ok(Math.abs((await page.evaluate(()=>lookTest.indoor())).pitch)<.01);
}
assert.deepEqual(errors,[]);
writeFileSync(folder+device+'.json',JSON.stringify(reports,null,2));
console.log('LOOK OK',device);
