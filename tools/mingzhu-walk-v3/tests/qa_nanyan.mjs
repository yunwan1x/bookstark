import assert from 'node:assert/strict';

export async function reviewNanyan({page,cdp,step,snap,touch,errors,chooseFrontage,northOnly}){
  const state=()=>page.evaluate(()=>testWorld.nanyanState());
  const go=async key=>{await chooseFrontage(page,key);await step(4);};
  const touchPress=async (selector,frames=0)=>{
    const b=await page.locator(selector).boundingBox();
    assert.ok(b,selector);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
    try{if(frames)await step(frames);}
    finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  };
  const use=async()=>{
    if(touch)await touchPress('#touch-ride');
    else await page.keyboard.press('KeyF');
    await step(3);
  };
  const record=name=>snap((touch?'mobile-':'')+name);
  const shoot=async(key,name,pitch)=>{
    await go(key);
    await page.evaluate(([key,pitch])=>testWorld.nanyanPov(key,pitch),[key,pitch]);
    await step(2);await record(name);
  };
  const hold=async(key,frames)=>{
    if(touch)await touchPress('[data-key="'+key+'"]',frames);
    else{
      await page.keyboard.down(key);
      try{await step(frames);}finally{await page.keyboard.up(key);}
    }
  };
  const audit=await page.evaluate(()=>testWorld.nanyanAudit());
  console.log('Nanyan walkability and transport',JSON.stringify(audit));
  assert.ok(audit.water&&audit.parks&&audit.library&&audit.pool&&audit.net>20&&audit.traffic>=40);
  assert.equal(audit.docks,3);
  assert.deepEqual(audit.stations,[['合肥大学',5],['南艳湖南',4]]);
  assert.ok(audit.stands.every(row=>row[1]),JSON.stringify(audit.stands));
  assert.ok(audit.bridges.every(b=>b.blocked===0&&b.gap<.25&&b.car===true),JSON.stringify(audit.bridges));
  await page.evaluate(()=>testWorld.setWeather('sunny'));
  const metro=()=>page.evaluate(()=>metroProbe.state());

  if(!northOnly){
  if(!touch){
    await page.evaluate(()=>testWorld.here(2648.3,1389.1,.226,true));
    const start=(await state()).pos;
    await hold('KeyW',155);
    const arrived=await state();
    assert.ok(Math.hypot(...start)<3000&&Math.hypot(...arrived.pos)>3024,JSON.stringify(arrived));
    assert.ok(arrived.visitors>0);
    await record('01-driving-to-nanyan');
  }
  const bridge=await page.evaluate(()=>testWorld.nanyanBridge(1));
  await hold('KeyW',touch?135:165);
  const walking=await state();
  assert.ok(Math.hypot(walking.pos[0]-bridge.x,walking.pos[1]-bridge.z)>13,JSON.stringify(walking));
  await record('02-causeway');
  if(!touch){
    await shoot('nanyanEgret','03-east-bank',-.035);
    await go('visit-nanyanLibrary');await use();
    assert.equal((await state()).room,'visit-nanyanLibrary');
    await record('04-reading-room');
    await go('visit-nanyanPool');await use();
    assert.equal((await state()).room,'visit-nanyanPool');
    await record('05-swimming-hall');
  }
  await go('nanyanWestCycle');assert.match((await state()).ride,/共享单车/);
  await use();assert.ok((await state()).bike);
  const bike=(await state()).pos;
  await hold('KeyW',36);
  assert.ok(Math.hypot(...(await state()).pos.map((x,i)=>x-bike[i]))>1.2);
  await go('nanyanFootball');assert.match((await state()).ride,/点球练习/);
  await use();assert.equal((await state()).football?.phase,'aim');
  assert.ok(await page.locator('#nanyan-kicks').isVisible());
  await record('06-penalty-aim');
  const attempts=touch?[[.26,.02,'进球']]:[
    [.26,.02,'进球'],[.43,.02,'射偏'],[0,-.08,'门将扑出'],[-.26,.02,'进球'],[.26,.02,'进球'],
  ];
  for(const [i,[angle,pitch,result]] of attempts.entries()){
    await page.evaluate(([angle,pitch])=>testWorld.aimPenalty(angle,pitch),[angle,pitch]);
    await use();assert.equal((await state()).football.phase,'flight');
    await step(29);
    const resolved=(await state()).football;
    assert.equal(resolved.message,result,JSON.stringify(resolved));
    assert.equal(resolved.goals,i===0?1:i===1||i===2?1:i-1);
    if(i<attempts.length-1)await use();
  }
  if(!touch){
    const finished=await state();
    assert.equal(finished.football.phase,'end');
    assert.equal(finished.best,3);
    assert.equal(await page.evaluate(()=>localStorage.getItem('mingzhu.nanyan.penalties')),'3');
    await record('07-penalty-result');
  }
  await go('nanyanUniversityB');assert.match((await state()).ride,/地铁/);
  await use();
  let train=await metro();
  assert.equal(train.station,'合肥大学');
  assert.equal(train.line,7);
  if(!touch){
    const door=train.positions.reduce((a,b)=>Math.abs(b-15)<Math.abs(a-15)?b:a);
    await page.evaluate(x=>{metroProbe.time(12.4);metroProbe.look(x,-13,3.89,0);},door);await step(3);
    await use();train=await metro();assert.ok(train.ride,JSON.stringify(train));
    await page.evaluate(t=>metroProbe.time(t),train.ride.arrive+3.7);await step(3);
    assert.equal((await metro()).station,'南艳湖南');
    assert.match((await state()).ride,/下地铁/);
    await use();
    assert.ok(!(await metro()).ride);
    await record('08-south-station');
  }else{
    await go('nanyanSouthD');await use();
    assert.equal((await metro()).station,'南艳湖南');
  }
  await page.evaluate(()=>metroProbe.look(-22.50,-7,-5.25,Math.PI));await step(2);
  assert.match((await state()).ride,/查询出口/);
  await use();assert.equal((await metro()).exit,'nanyanSouthD');
  await page.evaluate(()=>metroProbe.look(-46.6,0,0,Math.PI));await step(2);await use();
  const outside=await state();
  assert.ok(!outside.station&&Math.hypot(outside.pos[0]-4013.6,outside.pos[1]-2473.3)<8,JSON.stringify(outside));
  console.log('Passed Nanyan football, cycling, shore crossing and metro.',{touch,best:outside.best});
  }
  if(await page.evaluate(()=>Boolean(testWorld.nanyanNorthAudit))){
    const audit=await page.evaluate(()=>testWorld.nanyanNorthAudit());
    console.log('North station walking approach and running circuit',JSON.stringify({...audit,parts:audit.parts.map(p=>[p.length,p.blocked.slice(0,8),p.blocked.length]),
      loopBlocked:audit.loopBlocked.slice(0,12),loopBlockedCount:audit.loopBlocked.length}));
    assert.deepEqual(audit.exits.map(([label,dest])=>[label,dest]),[['A','皖投云锦台'],['B','南艳湖公园'],['C','佳通轮胎'],['D','佳元工业纤维']]);
    assert.equal(audit.surface,'nanyanNorthStationB');
    assert.ok(audit.parts.every(p=>p.blocked.length===0)&&audit.crossings.every(Boolean));
    assert.ok(audit.runningLength>4700&&audit.runningLength<4900&&!audit.loopBlocked.length);
    assert.deepEqual(audit.colors,['紫色塑胶跑道','蓝色塑胶跑道','黄色塑胶跑道','绿色塑胶跑道','红色塑胶跑道']);
    assert.equal(audit.rests.length,6);assert.ok(audit.rests.every(([,seat,info])=>seat&&info));
    await go('nanyanNorthStationB');await use();
    assert.equal((await metro()).station,'南艳湖北');
    await page.evaluate(()=>metroProbe.look(-22.50,-7,-5.25,Math.PI));await step(2);
    for(const exit of ['A','B','C','D','A','B']){
      await use();assert.equal((await metro()).exit,'nanyanNorthStation'+exit);
    }
    await record('09-北站出口查询');
    await page.evaluate(()=>metroProbe.look(-46.6,0,0,Math.PI));await step(2);await use();
    const exterior=await state();assert.ok(!exterior.station&&Math.hypot(exterior.pos[0]-2211.8,exterior.pos[1]-953.4)<.4);
    await shoot('nanyanNorthBus','10-石门路接驳站',-.065);
    assert.ok((await page.evaluate(()=>testWorld.nanyanActors(false))).some(([name])=>/乘客/.test(name)));
    await go('nanyanNorthCross');await hold('KeyW',255);
    const crossed=await state();assert.ok(crossed.pos[0]>2548&&Math.abs(crossed.pos[1]-938)<1.5,JSON.stringify(crossed));
    await shoot('nanyanNorthPark','11-清潭路入园',-.05);
    await page.evaluate(()=>testWorld.nanyanTrackPose(-9));await step(2);await record('12-北岸环湖跑道');
    await go('nanyanRunway');assert.match((await state()).ride,/环湖里程/);await use();
    await page.evaluate(()=>testWorld.nanyanRestPose(5));await step(2);
    assert.match((await state()).ride,/坐在/);await use();assert.match((await state()).ride,/起身/);
    await use();assert.match((await state()).ride,/坐在/);await record('13-北岸智慧驿站');
    await go('nanyanNorthCycle');assert.match((await state()).ride,/共享单车/);await use();
    assert.ok((await state()).bike);
    console.log('Passed north station exit selection, marked crossings, running circuit and rest shelter.',{touch});
  }
  assert.deepEqual([...errors],[]);
}
