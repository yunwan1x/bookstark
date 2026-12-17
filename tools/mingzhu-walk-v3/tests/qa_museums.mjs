import assert from 'node:assert/strict';

export async function reviewMuseums({page,step,snap,touch,cdp,chooseFrontage,errors}){
  const room=()=>page.evaluate(()=>testWorld.museum());
  const scene=()=>page.evaluate(()=>testWorld.museumStreet());
  const move=async(frames,key='KeyW')=>{
    if(!touch){
      await page.keyboard.down(key);
      try{await step(frames);}finally{await page.keyboard.up(key);}
    }else{
      const b=await page.locator('#touch-controls [data-key="'+key+'"]').boundingBox();
      assert.ok(b,'Touch movement stays available');
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
      try{await step(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    }
  };
  const go=async key=>{await chooseFrontage(page,key);await step(2);};
  const at=async (x,z,yaw,pitch=0,y=0)=>{await page.evaluate(p=>testWorld.museumPose(...p),[x,z,yaw,pitch,y]);await step();};
  const face=yaw=>page.evaluate(y=>testWorld.museumFace(y),yaw);
  const act=async()=>{
    if(touch)await page.locator('#touch-ride').tap();
    else await page.keyboard.press('KeyF');
    await step(2);
  };
  const use=async pattern=>{const s=await room();assert.match(s.prompt,pattern,JSON.stringify(s));await act();};
  const screenshot=async name=>{
    if(touch||process.env.MZ_MUSEUM_STILLS==='0')return;
    await page.evaluate(()=>{document.getElementById('arrival-hint').hidden=true;document.getElementById('game-toast').hidden=true;});
    await snap(name);
  };

  const bridge=await page.evaluate(()=>testWorld.museumBridge());
  assert.deepEqual(bridge.gates,['west','north','east','south']);
  assert.equal(bridge.stops.length,8);
  assert.deepEqual(bridge.failures.slice(0,12),[]);
  assert.ok(bridge.height>2.9&&bridge.closedToCars&&bridge.waterside&&bridge.entry,JSON.stringify(bridge));
  await go('cultureEast');
  await page.evaluate(()=>testWorld.carAt());await act();
  assert.ok(await page.evaluate(()=>testWorld.state.drive));
  await go('cultureBridge');
  assert.equal(await page.evaluate(()=>testWorld.state.drive),false);
  await go('cultureEast');
  await page.evaluate(camera=>testWorld.poseAt(...camera),bridge.camera);await step(2);
  await move(155);
  const climbing=await scene();
  assert.ok(climbing.x<-529&&climbing.height>1.8,JSON.stringify(climbing));
  await go('cultureBridge');
  if(!touch&&process.env.MZ_MUSEUM_STILLS!=='0'){
    await page.evaluate(()=>testWorld.poseAt(-548.1,-2559.8,-1.72,.12));
    await step(2);await screenshot('01-osm-museum-bridge');
  }
  await go('visit-cultureHistory');
  assert.equal((await scene()).marker,'visit-cultureHistory');
  await act();assert.equal((await room()).floor,1);

  const sendLift=async(current,dest,elevation)=>{
    await at(18.4,-16.87,Math.PI,0,current);
    const s=await room();
    if(s.prompt==='呼叫电梯'){await act();await step(136);}
    await move(17);
    await use(/电梯选层/);
    assert.ok(await page.locator('#museum-lift').isVisible());
    await page.locator('#museum-lift').getByRole('button',{name:new RegExp('^'+dest+'F ')}).click();
    await step(168);
    const arrival=await room();
    assert.ok(arrival.floor===dest&&Math.abs(arrival.elevation-elevation)<.10&&arrival.lift.phase==='open',JSON.stringify(arrival));
    await face(0);await move(23);
    assert.ok((await room()).position[1]>-17,JSON.stringify(await room()));
  };
  await sendLift(0,2,5.10);
  await at(-18.22,.55,Math.PI,.04,5.10);
  await use(/铸客大鼎/);await screenshot('02-bronze-ding');

  await sendLift(5.10,4,15.30);
  await at(-18.8,6.46,Math.PI,.105,15.30);
  await screenshot('03-huizhou-courtyard');
  await move(35);
  assert.ok((await room()).position[1]<.5,JSON.stringify(await room()));
  await use(/徽州古宅/);

  await sendLift(15.30,5,20.40);
  await at(-17.22,4.77,Math.PI,-.13,20.40);
  await use(/文房四宝/);
  await sendLift(20.40,1,0);
  await at(0,25.95,0);await use(/走出展馆/);
  assert.ok((await scene()).outside&&(await scene()).height>2.8,JSON.stringify(await scene()));
  console.log('OSM approach, museum doors, four lift stops and all three history exhibits passed.');

  await go('visit-cultureGeology');assert.equal((await scene()).marker,'visit-cultureGeology');
  await act();assert.match((await room()).area,/恐龙厅/);
  await at(0,2.87,Math.PI,.097);await use(/蜥脚类复原骨架/);
  await at(16.10,23.02,Math.PI);
  await move(111);
  const upstairs=await room();assert.ok(upstairs.floor===2&&upstairs.elevation>4.8,JSON.stringify(upstairs));
  await at(14.40,-5.3,-Math.PI/2,.106,4.95);
  await screenshot('04-dinosaur-balcony');
  await at(16.1,3.88,Math.PI,0,4.95);
  await move(112,'KeyS');
  const ground=await room();assert.ok(ground.floor===1&&ground.elevation<.2,JSON.stringify(ground));
  await at(9.85,-17.01,-Math.PI/2);
  await move(55);await use(/巢湖龙化石/);
  await at(-17.55,11.64,-Math.PI/2);
  await move(42);await face(Math.PI);await move(13);
  await use(/转动紫水晶晶簇/);await step(26);
  assert.ok((await room()).spin>.76);
  const expected=['bronze-ding','huizhou-house','writing-tools','sauropod','chaohu-fossil','mineral-cluster'];
  assert.deepEqual(await page.evaluate(()=>testWorld.exhibitProgress()),expected);
  await use(/转动紫水晶晶簇/);
  assert.deepEqual(await page.evaluate(()=>testWorld.exhibitProgress()),expected);
  await at(0,24.4,0);await use(/走出展馆/);

  await page.locator('#map-toggle').click();
  await page.locator('#journalBtn').click();
  await page.locator('[data-tab="exhibits"]').click();
  assert.equal(await page.locator('#journal .journal-count').textContent(),'6 / 6 枚印章');
  assert.equal(await page.locator('#journal-list .journal-card').count(),6);
  assert.ok((await page.locator('#journal-list').textContent()).includes('安徽巢湖'));
  await page.locator('[data-tab="walks"]').click();
  assert.match(await page.locator('#journal-list').textContent(),/从省博物院站走进安徽文博园/);
  await page.locator('#journal-close').click();
  await go('museumStationA');await act();
  const metro=await page.evaluate(()=>metroProbe.state());
  assert.equal(metro.station,'省博物院');assert.equal(metro.line,3);
  await page.evaluate(()=>metroProbe.look(-22.50,-7,-5.25,Math.PI));
  await step();assert.match(await page.locator('#ride').textContent(),/查询出口/);
  await act();assert.match(await page.locator('#game-toast').textContent(),/A 口 · 文博园西门/);
  await page.evaluate(()=>metroProbe.look(-21.22,-7,-5.25,Math.PI));
  await step();assert.match(await page.locator('#ride').textContent(),/查询线路/);
  await act();assert.match(await page.locator('#game-toast').textContent(),/省博物院站 · 3 号线/);
  assert.deepEqual([...errors],[]);
  console.log(touch?'Touch':'Desktop','dinosaur gallery, bidirectional stairs, fossil and rotating mineral, six persistent stamps passed.');
}
