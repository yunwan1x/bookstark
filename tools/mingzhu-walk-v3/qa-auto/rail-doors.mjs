// The south platform has a second doorway exactly one car pitch west of the first.
const action=async()=>{if(touch)await act('#touch-ride');else await press('f');await tick(2,true);};
const place=async(...args)=>{await page.evaluate(args=>hubs.place(...args),args);await tick(2,true);};
const view=()=>page.evaluate(()=>hubs.state());
await page.evaluate(()=>drive.goto('visit-southRailNorthDoor'));await tick(10,true);await action();
await place(0,21,Math.PI,0,0);await action();assert.ok((await view()).south.screened);
await place(17.5,-29.6,Math.PI,0,4.72);
const t0=(await view()).south.shift.t;
await tick(Math.round(((32-t0+108)%108)/.05),true);await action();
assert.equal((await view()).south.surface,'platform');
await place(-14.7855,-62.98,Math.PI,0,1.22);
assert.doesNotMatch((await view()).prompt,/登上/);
if(touch){
 const b=await page.locator('#touch-stick').boundingBox();
 const origin={x:b.x+b.width/2,y:b.y+b.height/2,id:1};
 const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
 await send('touchStart',origin);
 try{
  await send('touchMove',{...origin,y:origin.y-48});
  await page.waitForFunction(()=>qa.state().stick[0]>.6,null,{timeout:5000});
  await tick(15,true);
 }finally{await send('touchEnd');}
}else{
 await page.keyboard.down('w');try{await tick(15,true);}finally{await page.keyboard.up('w');}
}
await tick(2,true);
const atDoor=await view();console.log('02',atDoor.pos,atDoor.prompt);
assert.match(atDoor.prompt,/登上 02 车/);assert.ok(atDoor.pos[1]<-64.94);
await shot('south-second');await action();assert.equal((await view()).south.ride.car,1);
await tick(565,true);
for(const mode of ['exterior','forward','inside']){
 if(touch)await act('#touch-view');else await press('v');await tick(3,true);
 const c=await view();
 assert.equal(c.forward,mode==='forward');assert.equal(c.external,mode!=='inside');
 assert.ok(c.south.ride.speed>0&&c.south.ride.car===1);
 if(c.forward)await shot('south-second-forward');
}
await action();assert.ok((await view()).south.ride,'Doors must stay shut in motion');
await tick(1220,true);await action();
const back=await view();assert.equal(back.south.surface,'platform');
assert.ok(Math.abs(back.pos[0]-atDoor.pos[0])<.05&&Math.abs(back.pos[1]-atDoor.pos[1])<.48);
console.log('02 return',back.pos);
await place(25.4,-52,0,0,1.22);await action();await place(0,38.6,0,0,0);await action();
assert.ok(!(await view()).interior);assert.deepEqual(errors,[]);
console.log('second door OK',device);
