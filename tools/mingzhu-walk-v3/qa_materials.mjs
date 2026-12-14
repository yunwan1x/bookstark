import assert from 'node:assert/strict';

export async function reviewFinishes({page,cdp,step,snap,touch,errors,chooseFrontage,distinctFinishes,extendedFinishes,detailedFinishes}){
  const segment=process.env.MZ_QA_MATERIAL_SEGMENT;
  const room=()=>page.evaluate(()=>testWorld.finishStatus());
  const pose=(...args)=>page.evaluate(args=>testWorld.finishPose(...args),args);
  const metroPose=(...args)=>page.evaluate(args=>metroProbe.look(...args),args);
  const go=async key=>{await chooseFrontage(page,key);await step(3);};
  const use=async()=>{
    if(touch)await page.locator('#touch-ride').tap({timeout:60000});
    else await page.keyboard.press('KeyF');
    await step(3);
  };
  const walk=async(key,frames)=>{
    if(!touch){
      await page.keyboard.down(key);
      try{await step(frames);}finally{await page.keyboard.up(key);}
      return;
    }
    const box=await page.locator('#touch-controls [data-key="'+key+'"]').boundingBox();
    assert.ok(box,key);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
    try{await step(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  };
  const picture=async(name,previous,current=previous,fixture,glazing,windows)=>{
    const rendered=await page.evaluate(()=>testWorld.finishAudit());
    for(const kind of distinctFinishes?current:previous)assert.equal(rendered.maps[kind],true,JSON.stringify({name,rendered,errors:[...errors]}));
    if(distinctFinishes&&fixture)assert.ok(rendered.fixtures.includes(fixture),JSON.stringify({name,rendered}));
    if(distinctFinishes&&glazing)assert.ok(rendered.glass>=glazing,JSON.stringify({name,rendered}));
    if(windows)assert.ok(rendered.windows.includes(fixture)&&rendered.contacts>0,JSON.stringify({name,rendered}));
    assert.deepEqual([...errors],[]);
    await snap((touch?'手机-':'')+name);
    console.log('Decoded and rendered',name,rendered);
  };
  await page.evaluate(()=>{testWorld.setWeather('sunny');testWorld.tradeClock(733);});
  if(!segment||segment==='metro'){
    if(distinctFinishes){
      const trees=await page.evaluate(()=>testWorld.legacyTreeAudit());
      assert.equal(trees.silhouettes,0,JSON.stringify(trees));
      assert.ok(trees.leafy>20,JSON.stringify(trees));
      console.log('City tree geometry',trees);
    }
    await go('metro');await use();assert.ok(await page.evaluate(()=>metroProbe.active()));
    await metroPose(-13.17,-7,2.03,1.01);
    await picture('01-地铁站厅',['stone','steel'],['metroHall','enamel','steel',...(detailedFinishes?['concrete']:[])],'metroHall');
    await metroPose(-12.60,-13,.3,1.24);
    await picture('02-地铁站台',['stone','steel','fabric'],
      ['metroPlatform','acoustic','steel','tactile',...(extendedFinishes?['perforatedSeat','ribbedMetal']:[]),
        ...(detailedFinishes?['concrete']:[])],'metroPlatform');
    if(extendedFinishes){
      await page.evaluate(()=>metroProbe.seekTrain(1));await step(2);
      assert.equal(await page.evaluate(()=>metroProbe.state().enter),1);
      await use();
      const ride=await page.evaluate(()=>metroProbe.state().ride);
      assert.ok(ride);
      await walk('KeyW',10);
      await picture('08-地铁车厢',['rubberDeck','seatWeave','steel',...(detailedFinishes?['powderCoat']:[])]);
      await page.evaluate(time=>metroProbe.time(time),ride.arrive+2.2);await step(2);await use();
      assert.equal(await page.evaluate(()=>metroProbe.state().ride),undefined);
    }
    await metroPose(-46.6,0,0,-Math.PI/2);await use();
    assert.equal(await page.evaluate(()=>metroProbe.active()),false);
  }

  if(!segment||segment==='closeups'){
    const shop=await page.evaluate(()=>testWorld.mealQA().places.find(row=>row[2]===0));
    assert.equal(shop?.[1],'肯德基');
    await go(shop[0]);await use();
    assert.equal((await room()).key,shop[0].slice(6));
    await walk('KeyW',17);
    if(distinctFinishes)await walk('KeyD',7);
    await picture('03-沿街店内',['stone','wood','fabric'],
      extendedFinishes?['ceramics','wallTile','brick','laminate','seatVinyl',...(detailedFinishes?['glazedCeramic','quartz']:[])]
        :['ceramics','wallTile','wood','fabric'],'ceramics');
    if(distinctFinishes)await walk('KeyA',7);
    await walk('KeyS',17);await use();
    assert.equal((await room()).key,undefined);

    await go('visit-luogangTerminalDoor');await use();
    assert.equal((await room()).airport,'terminal');
    if(distinctFinishes){
      await pose(13.7,16.73,-2.51,-.12);
      await picture('07-骆岗航站楼',['stone'],['terminalTerrazzo','steel','acoustic'],'terminalTerrazzo');
    }
    if(detailedFinishes){
      await pose(16.48,15.75,Math.PI,-.22);
      await picture('13-机场安检传送带',['conveyorRubber','powderCoat','steel']);
      const first=await page.evaluate(()=>testWorld.finishAudit().trays);
      await step(12);
      const next=await page.evaluate(()=>testWorld.finishAudit().trays);
      assert.ok(first.length>0&&next.length>0&&first[0]!==next[0],JSON.stringify({first,next}));
    }
    await pose(24.19,18.42,.76,-.12);
    await picture('04-骆岗候机厅',['stone','steel','wood','fabric'],
      extendedFinishes?['gateTerrazzo','steel','laminate','seatVinyl','rubberDeck',...(detailedFinishes?['terminalCarpet','quartz']:[])]
        :['gateTerrazzo','steel','wood','fabric'],
      'gateTerrazzo',6,extendedFinishes);
    await pose(25.17,27.97,0);await use();
    assert.equal((await room()).airport,'jetbridge');
    if(extendedFinishes){
      await pose(-9.98,8.82,Math.PI/2,-.20);
      await picture('09-机场登机廊桥',['bridgeDeck','ribbedMetal','acoustic'],undefined,undefined,2);
      await walk('KeyW',54);
      assert.equal((await room()).airport,'cabin');
    }
    await pose(0,8.82,Math.PI,-.12);
    await picture('05-客舱面料',extendedFinishes?['seatWeave','rubberDeck','steel']:['fabric','steel']);
    await pose(-10.69,8.81,-Math.PI/2);await use();
    await pose(0,20.1,0);await use();
  }
  if(segment&&!['rail-and-shopping','sam'].includes(segment))return;
  if(segment!=='sam'){
    await go('visit-southRailNorthDoor');await use();
    assert.equal((await room()).key,'visit-southRailNorthDoor');
    await pose(10.6,4.6,-2.71,-.10,4.72);
    await picture('06-合肥南站候车厅',['stone','steel','fabric'],
      extendedFinishes?['railGranite','acoustic','steel','seatVinyl',...(detailedFinishes?['quartz']:[])]
        :['railGranite','acoustic','steel','fabric'],'railGranite',24,extendedFinishes);
    if(extendedFinishes){
      await pose(17.5,-29.7,Math.PI,0,4.72);
      await page.evaluate(()=>testWorld.southShift(35));await use();
      assert.equal(await page.evaluate(()=>testWorld.southState().state.surface),'platform');
      await pose(19.2,-61.1,-1.93,-.08,1.22);
      await picture('10-高铁站台',['platformGranite','perforatedSeat','enamel','ribbedMetal','tactile',...(detailedFinishes?['concrete']:[])]);
      await pose(0,38.55,0);await use();
      await go('mallInterior');
      assert.equal((await room()).shop,'mall');
      await page.evaluate(()=>mallProbe.look(-3.6,-13.4,Math.PI+.13,-.10));await step(3);
      await picture('11-正大广场中庭',['stone','steel']);
      await go('mallInterior');await use();
      assert.equal((await room()).shop,null);
    }
  }
  if(extendedFinishes){
    await go('samsEntry');
    for(let i=0;i<11&&!(await page.locator('#ride').textContent()).includes('进山姆');i++)await walk('KeyW',16);
    assert.match(await page.locator('#ride').textContent(),/进山姆/);
    await use();
    assert.equal((await room()).shop,'sam');
    await page.evaluate(()=>samProbe.look(-26.8,-10.2,Math.PI-.15,-.12));await step(3);
    await picture('12-山姆超市',['warehouseResin','steel','wood']);
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
}
