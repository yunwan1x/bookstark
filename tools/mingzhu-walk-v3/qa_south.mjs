import assert from 'node:assert/strict';

export async function reviewSouth({page,cdp,step,snap,touch,errors,chooseFrontage}){
  const audit=await page.evaluate(()=>testWorld.southAudit());
  console.log('Hefei South audit',JSON.stringify(audit));
  assert.ok(audit.facade&&audit.platform&&audit.cars>18,JSON.stringify(audit));
  assert.ok(audit.ports.every(([,clear])=>clear),JSON.stringify(audit.ports));
  assert.ok(audit.options.includes('visit-southRailNorthDoor')&&audit.options.includes('visit-southRailSouthDoor'));
  assert.ok(audit.routes.every(r=>r.gaps===0&&r.length>20)&&audit.routes[0].names.includes('龙川路')&&audit.routes[1].names.includes('庐州大道'));
  const state=()=>page.evaluate(()=>testWorld.southState()),metro=()=>page.evaluate(()=>metroProbe.state());
  const go=async key=>{await chooseFrontage(page,key);await step(4);};
  const pose=async(x,z,yaw=Math.PI,y=0,pitch=0)=>page.evaluate(args=>testWorld.southRoom(...args),[x,z,yaw,y,pitch]);
  const record=name=>snap((touch?'mobile-':'')+name);
  const use=async()=>{
    if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');
    await step(3);
  };
  async function forward(frames){
    if(touch){
      const box=await page.locator('#touch-controls [data-key="KeyW"]').boundingBox();
      assert.ok(box);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
      try{await step(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
      return;
    }
    await page.keyboard.down('KeyW');try{await step(frames);}finally{await page.keyboard.up('KeyW');}
  }

  if(!touch){
    await page.evaluate(()=>testWorld.southPose(2413,-1776.6,1.64,true));
    await forward(68);const east=(await state()).outside;
    assert.ok(east[0]>2422,JSON.stringify(east));
  }
  await go('southNorthSquare');
  await page.evaluate(()=>testWorld.southLook(.087));await step(16);
  const a=(await state()).party;await step(32);const b=(await state()).party;
  assert.ok(a.length>3&&b.some((row,i)=>Math.abs(row[0]-(a[i]?.[0]??0))>.22),JSON.stringify([a.length,b.length]));
  await record('01-north-square');
  if(!touch){
    await go('southSouthSquare');await page.evaluate(()=>testWorld.southLook(.094));await record('02-south-square');
    await go('visit-southRailSouthDoor');await use();assert.equal((await state()).inside,'visit-southRailSouthDoor');
    await pose(0,38.55,0);await use();assert.equal((await state()).inside,'');
  }
  await go('visit-southRailNorthDoor');
  assert.match((await state()).ride,/进入合肥南站北进站口/);
  await use();assert.equal((await state()).inside,'visit-southRailNorthDoor');
  await record('03-entrance');
  if(touch){await pose(.12,22.8);await forward(19);}else await forward(114);
  assert.match((await state()).ride,/通过检票安检口/,JSON.stringify(await state()));
  const beforeSecurity=(await state()).position;
  assert.ok(beforeSecurity[1]>=19.50&&beforeSecurity[1]<23);
  await use();assert.equal((await state()).state.screened,true);
  await pose(10.9,19.1);await forward(72);
  const waiting=await state();assert.ok(waiting.position[3]>4.5,JSON.stringify(waiting));
  await pose(10.6,6.7,-2.71,4.72,.06);await record('04-waiting-hall');
  await pose(17.5,-29.7,Math.PI,4.72);
  await page.evaluate(()=>testWorld.southShift(12));await use();
  assert.equal((await state()).state.surface,'entrance');
  await page.evaluate(()=>testWorld.southShift(35));await use();
  assert.equal((await state()).state.surface,'platform');
  const opening=await page.evaluate(()=>testWorld.southPlatformPeople(27.8));
  const exitFlow=await page.evaluate(()=>testWorld.southPlatformPeople(35.9));
  const boardFlow=await page.evaluate(()=>testWorld.southPlatformPeople(45.5));
  assert.ok(opening.train&&opening.off.length<exitFlow.off.length&&boardFlow.on.length<exitFlow.on.length,
    JSON.stringify({opening,exitFlow,boardFlow}));
  await page.evaluate(()=>testWorld.southShift(35));
  await pose(19.2,-61.1,-1.93,1.22,.043);await record('05-train-at-platform');
  await page.evaluate(()=>testWorld.southShift(60));
  assert.match((await state()).state.shift.phase,/驶离/);
  await pose(25.4,-52.11,0,1.22);await use();assert.equal((await state()).state.surface,'waiting');

  await pose(26.4,36.4);await forward(74);
  const concourse=await state();
  assert.ok(concourse.position[3]< -3.5,JSON.stringify(concourse));
  await pose(23.0,19.1,Math.PI,-3.65,.025);await record('06-transfer');
  await pose(22.9,10.15,Math.PI,-3.65,.025);
  assert.match((await state()).ride,/4 号线/);
  await use();assert.equal((await state()).inside,'');
  assert.equal((await state()).metro,true);
  assert.equal((await metro()).line,4);assert.equal((await metro()).station,'合肥南站');
  await page.evaluate(()=>metroProbe.look(-21.22,-7,-5.25,Math.PI));
  await step(2);
  assert.match((await state()).ride,/查询线路/);await use();
  assert.match(await page.locator('#game-toast').textContent(),/淝南/);
  const board=await page.evaluate(()=>{
    const door=metroProbe.state().positions.reduce((a,b)=>Math.abs(b-15)<Math.abs(a-15)?b:a);
    metroProbe.look(door,-13,-3.89,Math.PI);
    for(let t=0;t<36;t+=.50){
      metroProbe.time(t);testWorld.step(1);
      if(metroProbe.state().enter===-1)return true;
    }
    return false;
  });
  assert.ok(board);await use();
  const visited=[];
  for(const name of ['淝南','竹西','薛河','南屏路','姚公庙','天鹅湖东']){
    const ride=(await metro()).ride;assert.ok(ride);
    await page.evaluate(t=>metroProbe.time(t),ride.arrive+3.3);await step(2);
    assert.equal((await metro()).station,name);
    visited.push(name);
    if(name==='天鹅湖东')break;
    await page.evaluate(t=>metroProbe.time(t),ride.arrive+12.1);await step(3);
  }
  await use();assert.equal((await metro()).ride,undefined);
  await page.evaluate(()=>metroProbe.look(-45.1,0,0,Math.PI));await step(2);await use();
  const arrival=await state();assert.equal(arrival.metro,false);
  assert.equal(arrival.key,'swanEastMetro',JSON.stringify(arrival));
  assert.ok(arrival.eastArrivalGap<.5,JSON.stringify(arrival));
  assert.deepEqual([...errors],[]);
  console.log('Railway entrances, stairs, platform, transfer, and line 4 stops passed',JSON.stringify({touch,visited}));
}
