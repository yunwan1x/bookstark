import assert from 'node:assert/strict';

export async function reviewFeicui({page,step,snap,cdp,touch,errors,chooseFrontage,minor}){
  const state=()=>page.evaluate(()=>testWorld.westState());
  const go=async key=>{await chooseFrontage(page,key);await step(3);};
  const action=async()=>{
    if(touch)await page.locator('#touch-ride').tap();
    else await page.keyboard.press('KeyF');
    await step(3);
  };
  const move=async(key,n)=>{
    if(touch){
      const button=await page.locator('#touch-controls [data-key="'+key+'"]').boundingBox();
      assert.ok(button);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:button.x+button.width/2,y:button.y+button.height/2}]});
      await step(n);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }else{
      await page.keyboard.down(key);
      await step(n);
      await page.keyboard.up(key);
    }
  };
  await page.evaluate(()=>testWorld.setWeather('sunny'));
  await go('feicuiLakePlaza');
  await page.evaluate(()=>testWorld.westView('feicuiLakePlaza'));
  await step(3);
  await snap(touch?'mobile-east-plaza':'01-east-plaza');
  if(!touch){
    const audit=await page.evaluate(()=>testWorld.feicuiAudit());
    console.log('Feicui geography, continuous decks and street network',JSON.stringify(audit));
    assert.equal(audit.bridges.length,3);
    assert.ok(audit.bridges.every(b=>b.blocked===0&&b.maxError<.18),JSON.stringify(audit.bridges));
    assert.deepEqual(audit.bridges.map(b=>b.closedToCars),[true,true,false]);
    assert.deepEqual(audit.signals,[[true,false],[true,false]]);
    assert.ok(audit.town&&audit.water&&audit.ground<-12&&audit.cars>=20&&audit.docks===3&&audit.places===(minor>=60?11:10)&&audit.westRoute>=3);
    for(const index of [0,1]){
      const before=await page.evaluate(i=>testWorld.bridgeStart(i),index);await step(2);
      await move('KeyW',67);
      const after=await state();
      assert.ok(Math.hypot(after.x-before.x,after.z-before.z)>6.7,JSON.stringify({before,after}));
      assert.ok(after.y>-8.64,JSON.stringify(after));
      await snap(index?'04-west-bridge':'02-east-bridge');
    }
    for(const [id,shot] of [['feicuiLakeIsland','03-island-pavilion'],['feicuiLakeCampus','05-campus-gate'],['feicuiLakeNorth','06-feicui-park']]){
      await go(id);await page.evaluate(k=>testWorld.westView(k),id);await step(3);await snap(shot);
    }
    await page.evaluate(()=>testWorld.poseAt(-3035.84,907.6,Math.PI));await step(3);
    assert.match((await state()).prompt,/长椅/);await action();assert.ok((await state()).seated);
    await action();assert.equal((await state()).seated,false);
  }
  await go('feicuiLakeRentNorth');
  let before=await state();assert.match(before.prompt,/骑共享单车/);
  await action();let mounted=await state();assert.ok(mounted.riding&&!mounted.driving,JSON.stringify(mounted));
  if(touch)assert.equal(await page.locator('#touch-pace').textContent(),'刹车');
  await move('KeyW',49);
  let rolling=await state();
  assert.ok(rolling.speed>3.1&&Math.hypot(rolling.x-mounted.x,rolling.z-mounted.z)>5.5,JSON.stringify({mounted,rolling}));
  await move('KeyA',12);
  let turning=await state();
  assert.ok(Math.abs(turning.heading-rolling.heading)>.14,JSON.stringify({rolling,turning}));
  await move('Space',22);
  assert.ok((await state()).speed<.3);
  await action();let parked=await state();assert.ok(!parked.riding&&/继续骑行/.test(parked.prompt),JSON.stringify(parked));
  await action();assert.ok((await state()).riding);
  await snap(touch?'mobile-rental':'07-bike');
  await go('feicuiLakeRentCampus');
  assert.ok(!(await state()).riding);
  await action();assert.ok((await state()).riding);
  await action();assert.match((await state()).prompt,/共享单车/);
  await go('feicuiParkStationB');
  assert.match((await state()).prompt,/地铁/);
  await action();assert.ok((await state()).metro);
  assert.deepEqual([...errors],[]);
  console.log(touch?'Touch cycling and metro verified.':'Two bridges, benches, cycling, docking and metro verified.');
}
