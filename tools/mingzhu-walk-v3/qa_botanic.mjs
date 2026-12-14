import assert from 'node:assert/strict';

export async function reviewBotanic({page,cdp,step,snap,chooseFrontage,touch,errors}){
  const go=async key=>{await chooseFrontage(page,key);await step(3);};
  const details=()=>page.evaluate(()=>testWorld.botanicDetails());
  const metro=()=>page.evaluate(()=>metroProbe.state());
  const action=async()=>{
    if(touch)await page.locator('#touch-ride').tap();
    else await page.keyboard.press('KeyF');
    await step(3);
  };
  const advance=async frames=>{
    if(!touch){
      await page.keyboard.down('KeyW');
      try{await step(frames);}finally{await page.keyboard.up('KeyW');}
      return;
    }
    const r=await page.locator('.touch-pad [data-key="KeyW"]').boundingBox();
    assert.ok(r);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
    try{await step(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  };
  const audit=await page.evaluate(()=>testWorld.botanicAudit());
  console.log('Western corridor',JSON.stringify(audit));
  assert.equal(audit.gaps,0);
  assert.ok(audit.route>45&&audit.viaChangjiang&&audit.roads.some(name=>name.startsWith('长江西路'))&&audit.roads.includes('植物园南路'));
  assert.ok(audit.peak>=8&&audit.rampLength>=520&&audit.expressCars>10);
  assert.deepEqual(audit.blocked,[]);
  assert.ok(audit.gardenWet&&audit.shoreInView&&audit.places.every(p=>p[1]));
  assert.deepEqual(audit.lines,['蜀山西','大蜀山','天柱路','科学大道','十里庙']);
  if(!touch){
    await go('westViaductRamp');
    await page.evaluate(()=>testWorld.botanicDrive());
    const start=await page.evaluate(()=>testWorld.groundPose());
    await advance(94);
    const end=await page.evaluate(()=>testWorld.groundPose());
    assert.ok(end.drive&&Math.hypot(end.x-start.x,end.z-start.z)>25,JSON.stringify({start,end}));
    assert.ok((await details()).level>1.35,JSON.stringify(await details()));
    await snap('01-长江西路高架匝道');
    await go('dashuEast');
    assert.equal((await page.evaluate(()=>testWorld.state)).drive,false);
    await go('westDaputou');
    assert.ok((await details()).stalls>=5);
    await snap('02-大铺头菜市场');
  }
  await go('botanicSouth');
  assert.ok((await details()).visitors>=1);
  const from=await page.evaluate(()=>testWorld.state);
  await advance(36);
  const to=await page.evaluate(()=>testWorld.state);
  assert.ok(Math.hypot(from.x-to.x,from.z-to.z)>2);
  for(const [i,[id,plant]] of [['magnolia','玉兰'],['plum','梅花'],['lotus','荷花'],['bonsai','罗汉松'],['shore','湖岸水杉']].entries()){
    await go('botanic-'+id);
    assert.match((await details()).action,new RegExp('拍摄'+plant));
    await action();
    const {notes}=await details();
    assert.equal(notes.count,i+1,JSON.stringify(notes));
    if(id==='magnolia')await snap(touch?'mobile-03-木兰花径':'03-木兰花径');
    if(id==='shore')await snap(touch?'mobile-04-董铺水库':'04-董铺水库');
  }
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('mingzhu.botanic.observations.v1')));
  assert.equal(saved.length,5);
  await go('botMetro-dashu-0');
  await action();
  assert.equal((await details()).activeMetro,true);
  assert.equal((await metro()).line,2);
  assert.equal((await metro()).station,'大蜀山');
  await page.evaluate(()=>metroProbe.look(-21.22,-7,-5.25,Math.PI));await step(3);
  await action();
  assert.match(await page.locator('#game-toast').textContent(),/大蜀山站.*2 号线/);
  const seen=await page.evaluate(()=>{
    const door=metroProbe.state().positions.reduce((a,b)=>Math.abs(b-15)<Math.abs(a-15)?b:a);
    metroProbe.look(door,-13,3.89,0);
    for(let t=0;t<36;t+=.5){
      metroProbe.time(t);testWorld.step(1);
      if(metroProbe.state().enter===1)return metroProbe.circulation().some(p=>p.name.includes('乘客'));
    }
    return false;
  });
  assert.equal(seen,true);
  await snap(touch?'mobile-05-地铁2号线':'05-地铁2号线');
  await action();
  for(const name of ['天柱路','科学大道']){
    const ride=(await metro()).ride;
    assert.ok(ride);
    await page.evaluate(t=>metroProbe.time(t),ride.arrive+3.3);
    await step(2);
    assert.equal((await metro()).station,name);
    if(name==='天柱路'){
      await page.evaluate(t=>metroProbe.time(t),ride.arrive+12.1);
      await step(3);
    }
  }
  await action();
  assert.equal((await metro()).ride,undefined);
  await page.evaluate(()=>metroProbe.look(-45.1,0,0,Math.PI));await step(2);
  await action();
  assert.equal((await details()).activeMetro,false);
  assert.match((await page.evaluate(()=>testWorld.state)).positionKey,/^botMetro-science-/);
  assert.deepEqual([...errors],[]);
  console.log('West expressway, wetland shore, five field photos, and metro passenger trip verified',touch?'mobile':'desktop');
}
