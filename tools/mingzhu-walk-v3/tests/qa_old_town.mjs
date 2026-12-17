import assert from 'node:assert/strict';

export async function reviewOldTown({page,cdp,step,snap,chooseFrontage,touch,errors}){
  const state=()=>page.evaluate(()=>testWorld.oldState());
  const metro=()=>page.evaluate(()=>metroProbe.state());
  const go=async key=>{await chooseFrontage(page,key);await step(3);};
  const action=async()=>{
    if(touch)await page.locator('#touch-ride').tap();
    else await page.keyboard.press('KeyF');
    await step(3);
  };
  const hold=async frames=>{
    if(!touch){
      await page.keyboard.down('KeyW');
      try{await step(frames);}finally{await page.keyboard.up('KeyW');}
      return;
    }
    const box=await page.locator('.touch-pad [data-key="KeyW"]').boundingBox();
    assert.ok(box);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
    try{await step(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  };
  const audit=await page.evaluate(()=>testWorld.oldAudit());
  console.log('Old town audit',JSON.stringify(audit));
  const stops=['合肥南站','望湖城','葛大店','秋浦河路','朱岗','合工大南区','包公园','大东门'];
  assert.deepEqual(audit.stops,stops);
  const arrivals=new Set(audit.checks.map(([key])=>key));
  assert.ok(['oldTownStreet','oldTownNorthOil','oldTownLi','oldTownMingjiao','oldTownGate','oldTownPavilion','oldTownBao',
    'oldMetro-wanghu-A','oldMetro-gedadian-A','oldMetro-gedadian-B','oldMetro-qiupu-A','oldMetro-qiupu-D',
    'oldMetro-zhugang-A','oldMetro-zhugang-D','oldMetro-hegongda-A','oldMetro-hegongda-D','oldMetro-baogong-A',
    'oldMetro-baogong-D','oldMetro-dadongmen-A','oldMetro-dadongmen-B','oldMetro-dadongmen-E'].every(key=>arrivals.has(key)));
  assert.ok(audit.checks.every(([,clear])=>clear),JSON.stringify(audit.checks));
  assert.ok(audit.routes.every(([length,gap])=>length>55&&gap===0));
  assert.deepEqual(audit.cross.badFloor,[]);
  assert.deepEqual(audit.cross.blocks,[]);
  assert.deepEqual(audit.roadBlocked,[]);
  assert.ok(audit.cross.maxJump<.65&&audit.cross.wet>50);
  assert.ok(audit.parkBridges.length>=8&&audit.parkBridges.every(Boolean));
  assert.ok(audit.shops>=22&&audit.shopEntry&&audit.taxi&&audit.traffic>10);
  assert.deepEqual(audit.venues,[true,true]);

  await page.evaluate(()=>testWorld.setWeather('sunny'));
  await go('southRailMetro');
  await action();assert.equal((await metro()).line,4);
  await page.evaluate(()=>metroProbe.look(-14.8,-7,-2.85,Math.PI));await step(2);
  await action();
  let here=await metro();
  assert.equal(here.line,1);
  assert.equal(here.station,'合肥南站');
  await page.evaluate(()=>metroProbe.look(-21.22,-7,-5.25,Math.PI));await step(2);
  await action();
  assert.match(await page.locator('#game-toast').textContent(),/合肥南站.*1 号线/);
  const passengers=await page.evaluate(()=>metroProbe.seekTrain(1));
  assert.ok(passengers.some(p=>p.name.includes('上车'))&&passengers.some(p=>p.name.includes('下车')),JSON.stringify(passengers));
  await step(1);
  await snap('01-地铁1号线乘客');
  await action();
  for(const [i,station] of stops.slice(1).entries()){
    const ride=(await metro()).ride;
    assert.ok(ride,'aboard at '+station);
    await page.evaluate(t=>metroProbe.time(t),ride.arrive+3.3);await step(1);
    assert.equal((await metro()).station,station);
    if(i<6){await page.evaluate(t=>metroProbe.time(t),ride.arrive+12.1);await step(2);}
  }
  await action();assert.equal((await metro()).ride,undefined);
  await page.evaluate(()=>metroProbe.look(-45.1,0,0,Math.PI));await step(2);
  await action();
  assert.equal((await state()).metro,false);
  assert.equal((await state()).place,'oldMetro-dadongmen-A');
  await snap('02-大东门A口');

  await page.evaluate(()=>testWorld.oldBridge());
  const east=await state();await hold(805);const west=await state();
  assert.ok(east.x-west.x>80&&west.x<6812,JSON.stringify({east,west}));
  await snap('03-淮河路桥人行道');
  await page.locator('#map-toggle').click();
  await page.locator('#journalBtn').click();
  await page.locator('#journal-tabs [data-tab=walks]').click();
  await page.locator('.journal-card').filter({hasText:'沿淮河路走进逍遥津'}).getByRole('button',{name:'开始步行'}).click();
  await go('oldTownStreet');assert.ok((await state()).people>0);
  await snap('04-淮河路人流与招牌');
  await go('visit-oldTownMingjiao');
  await action();assert.equal((await state()).inside,'visit-oldTownMingjiao');
  await action();assert.equal((await state()).inside,'');
  await go('visit-oldTownLi');
  assert.match((await state()).prompt,/进入李鸿章故居/);
  await action();assert.equal((await state()).inside,'visit-oldTownLi');
  await action();assert.equal((await state()).inside,'');
  const shop=await page.evaluate(k=>testWorld.oldShop(k),audit.shopEntry);
  assert.match((await state()).prompt,new RegExp(shop));
  await action();assert.equal((await state()).inside,audit.shopEntry);
  await action();assert.equal((await state()).inside,'');
  await go('oldTownNorthOil');
  await go('oldTownGate');await snap('05-逍遥津南门');
  const before=await state();await hold(90);const park=await state();
  assert.ok(park.z<before.z-7,JSON.stringify({before,park}));
  await go('oldTownPavilion');await snap('06-逍遥阁');
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('mingzhu.v3.journal')));
  assert.ok(saved?.walks.includes('huaihe-old-town'));
  assert.deepEqual([...errors],[]);
  console.log('Passed two-way road map, transfer, seven metro legs, bridge, street crowds, shop and exhibition.',{touch});
}
