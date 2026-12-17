import assert from 'node:assert/strict';

export async function reviewVehicleAccess({page,cdp,step,snap,touch,errors,chooseFrontage}) {
  const state=()=>page.evaluate(()=>testWorld.vehicleState());
  const find=kind=>page.evaluate(kind=>testWorld.findVehicle(kind),kind);
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const use=async()=>{
    if(touch)await page.locator('#touch-ride').tap();
    else await page.keyboard.press('KeyF');
    await step(2);
  };
  async function hold(key,frames){
    if(!touch){
      await page.keyboard.down(key);
      try{await step(frames);}finally{await page.keyboard.up(key);}
      return;
    }
    const box=await page.locator('#touch-controls [data-key="'+key+'"]').boundingBox();
    assert.ok(box,key);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
    try{await step(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  }
  const shot=name=>snap((touch?'mobile-':'')+name);
  await page.evaluate(()=>testWorld.setWeather('sunny'));
  const parked=await find('car');
  assert.ok(parked,'Find a neighborhood car with room to pull away');
  const before=await state();
  assert.ok(before.sourceBlocked,JSON.stringify(before));
  assert.match(before.prompt,/驾驶这辆/);
  await use();
  const borrowed=await state();
  assert.equal(borrowed.loan,parked.key);
  assert.ok(borrowed.drive&&borrowed.away&&!borrowed.sourceBlocked,JSON.stringify(borrowed));
  assert.notEqual(borrowed.plate,before.plate);
  await hold('KeyW',26);
  const drove=await state();
  assert.ok(distance(drove.pos,borrowed.pos)>2&&drove.speed>1.3&&drove.paint,JSON.stringify(drove));
  await use();assert.equal((await state()).loan,parked.key);
  await hold('Space',24);await use();
  const left=await state();
  assert.equal(left.drive,false,JSON.stringify(left));
  assert.deepEqual(left.car,before.car);
  assert.equal(left.plate,before.plate);
  assert.ok(distance(left.parked,left.pos)<2&&distance(left.parked,parked.pos)>2,JSON.stringify(left));
  await use();
  assert.equal((await state()).plate,borrowed.plate);
  await use();
  await shot('01-borrowed-car-parked');
  console.log('Neighborhood car borrowed, driven, parked and reentered',parked.key,borrowed.plate,Math.round(distance(left.parked,parked.pos))+'m');

  for(const [kind,label,mode] of [['pedal','共享单车',/骑行/],['electric','共享电动车',/电动车骑行/]]){
    const bike=await find(kind);
    assert.ok(bike,'Find a '+label+' with free access');
    const original=await state();
    assert.ok(original.sourceDrawn&&original.sourceBlocked,JSON.stringify(original));
    assert.match(original.prompt,new RegExp('骑'+label));
    await use();
    const mounted=await state();
    assert.ok(mounted.riding&&mounted.bikeDrawn&&mounted.away&&!mounted.sourceDrawn&&!mounted.sourceBlocked,JSON.stringify(mounted));
    assert.equal(mounted.electric,kind==='electric');
    assert.match(mounted.mode,mode);
    await hold('KeyW',37);
    const moved=await state();
    assert.ok(distance(moved.pos,mounted.pos)>3&&moved.speed>1.2,JSON.stringify(moved));
    await shot(kind==='pedal'?'02-shared-bicycle':'03-shared-electric');
    await use();assert.ok((await state()).riding);
    await hold('Space',24);await use();
    const parkedBike=await state();
    assert.ok(!parkedBike.riding&&parkedBike.away&&!parkedBike.sourceDrawn,JSON.stringify(parkedBike));
    assert.match(parkedBike.prompt,new RegExp('继续骑'+label));
    await use();assert.ok((await state()).riding);
    await page.evaluate(()=>testWorld.bikeReturn());await step(2);await use();
    const returned=await state();
    assert.ok(!returned.riding&&!returned.away&&returned.sourceDrawn&&returned.sourceBlocked,JSON.stringify(returned));
    console.log(label,'ride, brake, park, remount and return passed',bike.arrival,Math.round(distance(moved.pos,mounted.pos))+'m');
  }

  if(!touch){
    await chooseFrontage(page,'swanTheatre');await step(4);
    const traffic=await find('traffic');
    assert.ok(traffic,'Find a stopped regional traffic car');
    await use();
    const taken=await state();
    assert.ok(taken.drive&&taken.loan===traffic.key&&taken.away,JSON.stringify(taken));
    await use();assert.equal((await state()).drive,false);
    console.log('Stopped regional traffic car can be reused',traffic.key);
  }
  assert.deepEqual([...errors],[]);
}
