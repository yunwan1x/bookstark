import assert from 'node:assert/strict';

export async function reviewPeople({page,cdp,step,snap,chooseFrontage,touch,errors}){
  const suffix=touch?'-手机':'',capture=process.env.MZ_QA_NO_SHOTS!=='1';
  const go=async key=>{
    if(!capture&&touch){
      await page.locator('#menu-toggle').click({force:true});
      await page.locator('#place').selectOption(key);
      await page.locator('#go').click({force:true});
    }else await chooseFrontage(page,key);
    await step(3);
  };
  const action=async()=>{
    if(touch)await page.locator('#touch-ride').tap({force:!capture});
    else await page.keyboard.press('KeyF');
    await step(2);
  };
  const hold=async count=>{
    if(touch){
      const rect=await page.locator('.touch-pad [data-key="KeyW"]').boundingBox();
      assert.ok(rect);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2}]});
    }else await page.keyboard.down('KeyW');
    try{await step(count);}
    finally{
      if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      else await page.keyboard.up('KeyW');
    }
  };
  const gait=()=>page.evaluate(()=>testWorld.playerGait());
  await page.evaluate(()=>testWorld.setWeather('sunny'));
  await go('oldTownStreet');
  await page.evaluate(()=>testWorld.followPath('oldTownStreet'));await step(4);
  const start=await gait();
  assert.equal(start.bones,14);assert.ok(start.shape>1500);
  await hold(29);
  const walking=await gait();
  assert.ok(Math.hypot(walking.x-start.x,walking.z-start.z)>1.1,JSON.stringify({start,walking}));
  assert.ok(walking.motion.walk>.5&&walking.motion.speed>1.1,JSON.stringify(walking));
  assert.notDeepEqual(walking.knee,start.knee);
  if(capture){await page.evaluate(()=>testWorld.portrait());await snap('01-淮河路步态与衣着'+suffix);}
  await step(30);
  const stop=await gait();
  assert.ok(stop.motion.walk<.03&&stop.motion.speed<.09,JSON.stringify(stop));
  await page.evaluate(()=>testWorld.dress(3));await step(2);
  const changed=await gait();
  assert.equal(changed.bones,14);assert.equal(changed.identity,start.identity);
  if(capture){await page.evaluate(()=>testWorld.portrait());await snap('02-换装与人物近景'+suffix);}

  const nearby=await page.evaluate(()=>testWorld.detailedShops());
  assert.ok(nearby.length>0&&nearby.every(p=>p.mesh),JSON.stringify(nearby));
  await step(2);await snap('03-老城商铺人流'+suffix);

  await go('metro');await action();
  assert.equal(await page.evaluate(()=>metroProbe.active()),true);
  await page.evaluate(()=>{metroProbe.watchGateCues();metroProbe.look(-13.4,-7,1.20,Math.PI/2);metroProbe.time(4.83);});
  await step(2);
  let hall=await page.evaluate(()=>metroProbe.hall());
  assert.ok(hall.visible&&hall.walkers.some(w=>w.scan)&&hall.walkers.some(w=>w.name.includes('排队')),JSON.stringify(hall));
  assert.ok(hall.paddles.some(([, ,a])=>Math.abs(a)>.10));
  assert.ok(await page.evaluate(()=>metroProbe.gateCues>0));
  assert.ok(await page.evaluate(()=>metroProbe.clear(-9.85,1.17)));
  assert.equal(await page.evaluate(()=>metroProbe.clear(-9.85,1.82)),false);
  if(capture){await page.evaluate(()=>metroProbe.hallPortrait());await step(1);}
  await snap('04-排队刷码'+suffix);
  await page.evaluate(()=>metroProbe.look(-11,-7,1.17,Math.PI/2));
  await step(3);await hold(28);
  hall=await page.evaluate(()=>metroProbe.hall());
  assert.ok(hall.x>-9.50,'walk through the fare gate');
  const boarding=await page.evaluate(()=>metroProbe.seekTrain(1));
  assert.ok(boarding.some(p=>p.name.includes('上车'))&&boarding.some(p=>p.name.includes('下车')));
  const seated=await page.evaluate(()=>metroProbe.carriage());
  assert.ok(seated.some(p=>p.name.includes('座席')&&p.mesh&&p.thigh<-1.27));
  assert.ok(seated.some(p=>p.name.includes('拉环')&&p.mesh&&Math.abs(p.grip[1]-1.87)<.07&&Math.abs(Math.abs(p.grip[2])-.8576)<.07),JSON.stringify(seated));
  await step(1);
  await snap('05-站台上下客'+suffix);
  await action();
  assert.ok((await page.evaluate(()=>metroProbe.state())).ride);
  await snap('06-乘车与拉环'+suffix);
  assert.deepEqual([...errors],[]);
  console.log(JSON.stringify({touch,bones:start.bones,walkSpeed:walking.motion.speed,storeActors:nearby.length,boarding:boarding.length,riders:seated.length}));
}
