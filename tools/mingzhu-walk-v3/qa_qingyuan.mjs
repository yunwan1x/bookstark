import assert from 'node:assert/strict';

export async function reviewQingyuan({page,step,snap,cdp,touch,errors,chooseFrontage}){
  const state=()=>page.evaluate(()=>testWorld.campusState());
  const metro=()=>page.evaluate(()=>metroProbe.state());
  const go=async key=>{await chooseFrontage(page,key);await step(3);};
  const shoot=async(key,name,pitch=-.025)=>{
    await go(key);await page.evaluate(([k,p])=>testWorld.campusView(k,p),[key,pitch]);await step(2);await snap(name);
  };
  const use=async()=>{
    if(touch)await page.locator('#touch-ride').tap();
    else await page.keyboard.press('KeyF');
    await step(3);
  };
  const press=async(key,n)=>{
    if(touch){
      const b=await page.locator('#touch-controls [data-key="'+key+'"]').boundingBox();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
      await step(n);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }else{
      await page.keyboard.down(key);await step(n);await page.keyboard.up(key);
    }
  };

  const audit=await page.evaluate(()=>testWorld.campusAudit());
  console.log('Qingyuan campus source and access',audit);
  assert.ok(audit.places===14&&audit.docks===3&&audit.foot&&audit.car&&audit.pond&&audit.road>=3&&audit.west&&audit.mapX>10&&audit.mapX<50&&audit.door&&audit.gym,JSON.stringify(audit));
  assert.equal(audit.subway,'安大磬苑校区');

  await page.evaluate(()=>testWorld.setWeather('sunny'));
  await shoot('qingyuanRun',touch?'mobile-track':'01-track',.037);
  assert.match((await state()).ride,/开始 400 米计时/);
  await use();
  assert.equal((await state()).race.phase,'countdown');
  await step(66);
  assert.equal((await state()).race.phase,'running');
  assert.ok(await page.locator('#campus-timing').isVisible());
  if(touch){
    await press('KeyW',35);
    assert.ok((await state()).race.progress>3);
    await snap('mobile-timing');
    await go('qingyuanSouth');
    assert.equal((await state()).race,null);
  }else{
    await page.keyboard.down('Shift');
    await page.keyboard.down('KeyW');
    let result;
    try{result=await page.evaluate(()=>testWorld.campusLap());}
    finally{await page.keyboard.up('KeyW');await page.keyboard.up('Shift');}
    assert.ok(!result.race&&result.best>=61&&result.best<72,JSON.stringify(result));
    assert.equal(await page.evaluate(()=>Number(localStorage.getItem('mingzhu.qingyuan.400'))),result.best);
    console.log('400 metre race completed using the movement controls',result.best);
    await go('qingyuanRun');await use();await step(66);
    await press('KeyD',135);
    assert.equal((await state()).race,null);
    await shoot('qingyuanCourts','02-basketball');
    await shoot('qingyuanLibrarySquare','03-library',.075);
    await shoot('qingyuanSouth','04-campus-south-gate');
    await go('visit-qingyuanWendiange');
    await use();
    assert.equal((await state()).venue,'visit-qingyuanWendiange');
    await snap('05-library-interior');
    await press('KeyS',12);
    await use();assert.equal((await state()).venue,'');
    await go('visit-qingyuanGym');await use();
    assert.equal((await state()).venue,'visit-qingyuanGym');
  }

  await go('qingyuanRentTrack');assert.match((await state()).ride,/共享单车/);
  await use();assert.ok((await state()).bicycle);
  await press('KeyW',24);const bike=await state();assert.ok(bike.bicycle);
  await go('qingyuanExit3');assert.match((await state()).ride,/地铁/);
  await use();let train=await metro();
  assert.equal(train.station,'安大磬苑校区');assert.equal(train.line,3);
  if(!touch){
    const door=train.positions.reduce((a,b)=>Math.abs(b-15)<Math.abs(a-15)?b:a);
    await page.evaluate(door=>{metroProbe.time(12.4);metroProbe.look(door,-13,3.89,0);},door);await step(3);
    await use();train=await metro();assert.ok(train.ride);
    await page.evaluate(t=>metroProbe.time(t),train.ride.arrive+3.7);await step(3);
    assert.equal((await metro()).station,'工大翡翠湖校区');
    await go('qingyuanExit3');await use();
  }
  await page.evaluate(()=>metroProbe.look(-22.50,-7,-5.25,Math.PI));await step(2);
  assert.match((await state()).ride,/查询出口/);await use();
  assert.equal((await metro()).exit,'qingyuanExit1');
  await page.evaluate(()=>metroProbe.look(-46.6,0,0,Math.PI));await step(2);
  await use();
  assert.ok(!(await state()).station);
  const position=(await state()).pos;
  assert.ok(Math.hypot(position[0]+3235.1,position[1]-2144.9)<10,JSON.stringify(position));
  if(!touch){
    await snap('06-metro-exit');
    await shoot('qingyuanGeese','07-goose-pond',-.07);
  }
  assert.deepEqual([...errors],[]);
  console.log(touch?'Touch track, bike and selected metro exit verified.':'Campus interiors, complete timed lap, subway ride and exit choice verified.');
}
