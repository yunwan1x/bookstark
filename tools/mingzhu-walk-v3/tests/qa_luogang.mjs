import assert from 'node:assert/strict';

export async function reviewLuogang({page,cdp,step,snap,touch,errors,chooseFrontage,airport=false}){
  const state=()=>page.evaluate(()=>testWorld.luogangState());
  const button=id=>page.locator('#'+id);
  const go=async key=>{await chooseFrontage(page,key);await step(4);};
  const record=name=>snap((touch?'mobile-':'')+name);
  async function use(){
    if(touch)await button('touch-ride').tap();else await page.keyboard.press('KeyF');
    await step(3);
  }
  async function hold(key,frames){
    if(touch){
      const b=await page.locator('#touch-controls [data-key="'+key+'"]').boundingBox();
      assert.ok(b,key);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
      await step(frames);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      return;
    }
    await page.keyboard.down(key);
    try{await step(frames);}finally{await page.keyboard.up(key);}
  }
  const audit=await page.evaluate(()=>testWorld.luogangAudit());
  console.log('Luogang access and shuttle audit',JSON.stringify(audit));
  assert.ok(audit.park&&audit.water&&audit.entrance&&audit.facade&&audit.runway>2700);
  assert.equal(audit.docks,airport?4:3);
  assert.ok(audit.approaches.every(([,clear])=>clear),JSON.stringify(audit.approaches));
  assert.ok(audit.routes.every(r=>r.points>50&&r.across&&!r.outside.length),JSON.stringify(audit.routes));
  assert.deepEqual(audit.bus,[['北草坪',true],['航站楼停机坪',true],['南入口',true],['黄河路步道',true],['全向信标台',true]]);
  assert.deepEqual(audit.blocked,[]);
  await page.evaluate(()=>testWorld.setWeather('sunny'));

  if(airport){
    const details=await page.evaluate(()=>testWorld.airportAudit());
    console.log('Airport entrance, connected road and bike routes, and hangar',JSON.stringify(details));
    assert.ok(details.car&&details.bike&&details.inBounds&&details.link>20&&details.link<60,JSON.stringify(details));
    assert.ok(details.hall.clear&&details.numbers&&details.plane&&details.places.every(([,clear])=>clear),JSON.stringify(details));
    await go('luogangAirportGate');
    await page.evaluate(()=>testWorld.airportView('luogangAirportGate',.11));
    await record('09-庐州大道入园');
    await go('luogangHangar');
    await page.evaluate(()=>testWorld.airportView('luogangHangar',.19,24));
    await record('10-大机库外');
    await page.evaluate(()=>testWorld.airportView('luogangHangar',.12));
    const outside=(await state()).pos;
    await hold('KeyW',170);
    const inside=(await state()).pos;
    assert.ok(Math.hypot(inside[0]-details.hall.inside[0],inside[1]-details.hall.inside[1])<22,JSON.stringify({inside,outside,details}));
    assert.ok(Math.hypot(inside[0]-outside[0],inside[1]-outside[1])>19);
    await record('11-大机库内');
    if(!touch){
      await go('luogangApron');await page.evaluate(()=>testWorld.airportView('luogangApron',.08));await record('12-停机坪');
      await go('luogangRunway14');await page.evaluate(()=>testWorld.airportView('luogangRunway14',-.15));await record('13-旧跑道14号');
    }
  }

  if(!touch){
    await page.evaluate(()=>testWorld.here(4410,664.9,1.94,true));
    await hold('KeyW',72);
    const arrived=await state();
    assert.ok(arrived.driving&&arrived.pos[0]>4450,JSON.stringify(arrived));
    await record('01-approach-road');
    await go('luogangBeacon');await record('02-beacon');
    await go('luogangTerminal');assert.ok((await state()).crowd>=3);await record('03-apron');
  }

  await go('luogangKites');assert.match((await state()).ride,/放飞风筝/);
  await use();const launched=await state();assert.ok(launched.kite);
  await step(28);const sky=await state();
  assert.ok(sky.kitePose.some((value,i)=>Math.abs(value-launched.kitePose[i])>.17));
  await record('04-kite');await use();assert.equal((await state()).kite,false);

  await go('luogangNorthCycle');assert.match((await state()).ride,/共享单车/);
  await use();const mounted=await state();assert.ok(mounted.bike);
  await hold('KeyW',39);const cycled=await state();
  assert.ok(Math.hypot(...cycled.pos.map((value,i)=>value-mounted.pos[i]))>4);
  if(!touch)await record('05-runway-cycling');

  await go('luogangBus0');assert.match((await state()).ride,/观光|候车|乘客/);
  let bus=(await state()).bus;
  if(bus.stop===0&&bus.held>11.1)await step(Math.ceil((12.1-bus.held)/.05));
  if((await state()).bus.stop!==0)await use();
  bus=(await state()).bus;
  if(bus.held<3.15)await step(Math.ceil((3.15-bus.held)/.05));
  assert.equal((await state()).bus.stop,0);assert.ok((await state()).passengers>0);
  await use();assert.equal((await state()).aboard,true);
  if(touch)await button('bus-journey-toggle').tap();else await button('bus-journey-toggle').click();
  const panel=button('bus-journey-stops');assert.ok(await panel.isVisible());
  const terminal=panel.getByRole('button',{name:'航站楼停机坪'});
  if(touch)await terminal.tap();else await terminal.click();
  await step(2);assert.equal((await state()).bus.requestedStop,1);await record('06-shuttle');
  const arrival=await page.evaluate(()=>testWorld.luogangRideTo(1));assert.equal(arrival.stop,1);
  await step(24);assert.equal((await state()).aboard,false);

  await go('visit-luogangTerminalDoor');assert.match((await state()).ride,/进入骆岗旧航站楼/);
  await use();assert.equal((await state()).room,'visit-luogangTerminalDoor');
  await record('07-terminal');
  await page.evaluate(()=>testWorld.luogangExhibit(-12.6,8.0));
  assert.match((await state()).ride,/切换机场与公园地图/);
  await use();assert.equal((await state()).exhibit.modern,true);await record('08-terminal-map');
  await page.evaluate(()=>testWorld.luogangExhibit(13.4,-2.7));assert.match((await state()).ride,/旧航班牌/);
  await use();assert.equal((await state()).exhibit.page,1);
  await page.evaluate(()=>testWorld.luogangExhibit(0,20.15,0));await use();
  assert.equal((await state()).room,'');
  if(!touch){
    await go('chapelNorth');
    await page.waitForFunction(()=>testWorld.sceneName('欧风街 · 婚礼堂'));
    await step(2);
  }
  assert.deepEqual([...errors],[]);
  console.log('Passed Luogang kite, bike, shuttle and terminal exhibition.',{touch,runway:audit.runway});
}
