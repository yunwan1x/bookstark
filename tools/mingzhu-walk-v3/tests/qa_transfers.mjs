import assert from 'node:assert/strict';
import {regionalFare,regionalSites,transferPose} from '../src/transit/regional-fares.js';
import {readCareer,storageKey} from '../src/gameplay/city-contracts.js';

export async function reviewTransfers({page,cdp,step,snap,touch,errors,chooseFrontage}){
  const fare=regionalFare(touch?'airfield-rail':'rail-airfield');
  const start=regionalSites[fare.from],finish=regionalSites[fare.to];
  const state=()=>page.evaluate(()=>testWorld.job());
  const bag=()=>page.evaluate(()=>testWorld.transferBag());
  const shot=name=>snap((touch?'手机-':'')+name);
  const pose=(site,misalignment=0)=>page.evaluate(([x,z,yaw])=>testWorld.here(x,z,yaw,true),
    [...site.curb,site.yaw+misalignment]);
  const use=async()=>{
    if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');
    await step(2);
  };
  async function accelerate(){
    if(!touch){
      await page.keyboard.down('KeyW');
      try{await step(16);}finally{await page.keyboard.up('KeyW');}
      return;
    }
    const button=await page.locator('[data-key="KeyW"]').boundingBox();
    assert.ok(button);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:button.x+button.width/2,y:button.y+button.height/2}]});
    try{await step(16);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  }
  await page.evaluate(()=>testWorld.setWeather('sunny'));
  const audit=await page.evaluate(()=>testWorld.transferAudit());
  console.log('Transfer routes and bays',JSON.stringify(audit));
  assert.equal(audit.length,2);
  assert.ok(audit.every(r=>r.length>1500&&r.length<7800&&r.a.walk&&r.a.drive&&r.b.walk&&r.b.drive&&
    r.roads.includes('庐州大道')&&r.roads.includes('大连路')),JSON.stringify(audit));

  await chooseFrontage(page,start.pin);await step(3);
  assert.match((await state()).prompt,/查看旅客接驳单/);
  const [sx,sz,yaw]=transferPose(start);
  const look=await page.evaluate(([x,z,a])=>{
    testWorld.here(x+4.2*Math.sin(a),z+4.2*Math.cos(a),a+Math.PI);
    return testWorld.state.outside;
  },[sx,sz,yaw]);
  assert.equal(look,true);
  await shot('01-旅客候车');
  await page.evaluate(([x,z,a])=>testWorld.here(x,z,a),[sx,sz,yaw]);
  await use();
  assert.ok(await page.locator('#dispatch-phone').isVisible());
  assert.equal(await page.locator('#dispatch-regional-route').inputValue(),fare.key);
  assert.match(await page.locator('#dispatch-regional').textContent(),/装卸行李/);
  const accept=page.locator('#dispatch-regional button');
  if(touch)await accept.tap();else await accept.click();
  await step(3);
  assert.equal((await state()).state.job.route,fare.key);

  await pose(start,Math.PI);
  assert.match((await state()).prompt,/按车位箭头靠边停稳/);
  await use();
  assert.match(await page.locator('#game-toast').textContent(),/请靠边停稳/);
  assert.equal((await state()).state.job.step,'pickup');
  await pose(start);
  assert.match((await state()).prompt,/停车接客与行李/);
  const initial=await bag();
  assert.ok(initial);
  await use();await accelerate();await step(3);
  assert.equal((await state()).state.job.step,'pickup');
  assert.match(await page.locator('#game-toast').textContent(),/行李交接中断/);
  await pose(start);await use();
  assert.match((await state()).prompt,/正在装行李/);
  await step(28);
  assert.ok(await bag(), 'The suitcase rolls beside the approaching traveller.');
  let raised;
  for(let i=0;i<22&&!raised;i++){
    await step(5);
    const sample=await bag();
    if(sample?.pitch<-.31&&sample.position[1]>initial.position[1]+.17)raised=sample;
  }
  assert.ok(raised,'The suitcase must visibly rise into the vehicle.');
  await shot('02-车尾装行李');
  await step(70);
  const aboard=await state();
  assert.equal(aboard.state.cash,0);
  assert.equal(aboard.state.job.step,'dropoff');
  assert.ok(aboard.passengers.includes(fare.client));
  assert.equal(await bag(),null);

  await pose(finish);
  assert.match((await state()).prompt,/下客并卸行李/);
  await use();
  assert.equal((await state()).state.cash,0);
  await step(54);
  assert.ok(await bag(),'The traveller retrieves their suitcase before settlement.');
  await shot('03-目的地下客');
  await step(135);
  const settled=(await state()).state;
  assert.equal(settled.job,null);
  assert.equal(settled.regionalRides,1);
  assert.equal(settled.cash,fare.pay+fare.bonus);
  await use();
  assert.equal((await state()).state.cash,settled.cash);
  const saved=await page.evaluate(key=>localStorage.getItem(key),storageKey);
  assert.equal(readCareer(saved).cash,settled.cash);
  assert.deepEqual([...errors],[]);
  console.log('Verified curb alignment, interruption, luggage handling, occupied vehicle and settlement.',{touch,route:fare.key,cash:settled.cash});
}
