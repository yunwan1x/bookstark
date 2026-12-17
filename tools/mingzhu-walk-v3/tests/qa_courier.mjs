import assert from 'node:assert/strict';
import {courierShift,courierSites} from '../src/gameplay/courier-shifts.js';
import {readCareer,storageKey} from '../src/gameplay/city-contracts.js';

export async function reviewCourier({page,cdp,step,snap,touch,errors,chooseFrontage}){
  const state=()=>page.evaluate(()=>testWorld.courierState());
  const record=name=>snap((touch?'mobile-':'')+name);
  const at=(id,vehicle=false)=>page.evaluate(([id,vehicle])=>testWorld.courierAt(id,vehicle),[id,vehicle]);
  const go=async key=>{await chooseFrontage(page,key);await step(4);};
  const use=async()=>{
    if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');
    await step(3);
  };
  const hold=async(key,frames)=>{
    if(touch){
      const button=await page.locator('#touch-controls [data-key="'+key+'"]').boundingBox();
      assert.ok(button,key);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:button.x+button.width/2,y:button.y+button.height/2}]});
      await step(frames);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }else{
      await page.keyboard.down(key);
      try{await step(frames);}finally{await page.keyboard.up(key);}
    }
  };
  const audit=await page.evaluate(()=>testWorld.courierAudit());
  console.log('Courier route and pickup audit',JSON.stringify(audit));
  assert.ok(audit.stops.length===12&&audit.stops.every(([,clear])=>clear),JSON.stringify(audit.stops));
  assert.ok(audit.docks.length===4&&audit.docks.every(([,clear])=>clear),JSON.stringify(audit.docks));
  assert.ok(audit.routes.every(r=>r.legs.every(l=>l.points>=4&&l.road>450)),JSON.stringify(audit.routes));
  assert.ok(audit.routes.find(r=>r.key==='nanyan').legs[1].bridge);
  await page.evaluate(()=>testWorld.setWeather('sunny'));

  if(touch){await page.locator('#menu-toggle').tap();await page.locator('#dispatch-btn').tap();}
  else await page.keyboard.press('KeyJ');
  const shift=courierShift(touch?'nanyan':'old-town');
  const phone=page.locator('#dispatch-phone');
  assert.ok(await phone.isVisible());
  const select=page.locator('#dispatch-courier-route');
  assert.equal(await select.locator('option').count(),4);
  await select.selectOption(shift.key);
  const accept=page.locator('#dispatch-courier button');
  await accept.scrollIntoViewIfNeeded();await record('01-dispatch');
  if(touch)await accept.tap();else await accept.click();
  const depot='courier-station-'+shift.key;
  await go(depot);
  assert.equal((await state()).career.job.step,'meal-pickup');
  assert.match((await state()).ride,/取餐/);
  assert.ok((await state()).world);
  await record('02-pickup');
  await use();assert.match((await state()).ride,/核对小票/);
  await step(23);
  let loaded=(await state()).career.job;
  assert.equal(loaded.step,'meal-dropoff');
  assert.ok((await state()).holding);
  const due=loaded.due;
  assert.ok(due>Date.now());

  await at(shift.from,true);
  assert.match((await state()).ride,/骑配送电动车/);
  await use();
  const mounted=await state();
  assert.ok(mounted.riding&&mounted.electric);
  assert.match(await page.locator('#game-toast').innerText(),touch?/用方向键骑行/:/W 前进/);
  await hold('KeyW',34);
  const moved=await state();
  assert.ok(moved.speed>3.5&&Math.hypot(...moved.pos.map((q,i)=>q-mounted.pos[i]))>4,JSON.stringify(moved));
  assert.match(moved.mode,/配送骑行/);
  await record('03-electric-ride');
  await use();assert.ok((await state()).riding);
  if(touch)for(const index of [0,1]){
    const bridge=await page.evaluate(index=>testWorld.courierBridge(index),index);
    await hold('KeyW',50);
    if(index===1)await record('05-greenway-bridge');
    const travelFrames=Math.ceil((bridge.length+4.1)/(6.9*.05));
    await hold('KeyW',travelFrames-50);
    const across=await state(),[x,z]=across.pos;
    const progress=(x-bridge.x)*Math.sin(bridge.yaw)+(z-bridge.z)*Math.cos(bridge.yaw);
    assert.ok(across.riding&&progress>bridge.length-1,JSON.stringify({bridge,across,progress}));
  }
  await hold('Space',22);await use();assert.ok(!(await state()).riding);

  const handoff=async id=>{
    await at(id);assert.match((await state()).ride,/交付餐袋/);
    await use();await step(25);
  };
  await handoff(shift.drops[0].to);
  const first=(await state()).career;
  assert.equal(first.job.delivered,1);
  assert.equal(first.courierOrders,1);
  assert.equal(first.cash,shift.drops[0].pay+shift.drops[0].tip);
  await record('04-first-delivery');
  await go(depot);
  const resumed=(await state()).career;
  assert.equal(resumed.job.step,'meal-pickup');assert.equal(resumed.job.delivered,1);assert.equal(resumed.cash,first.cash);
  await use();await step(24);
  loaded=(await state()).career.job;
  assert.equal(loaded.step,'meal-dropoff');
  assert.equal(loaded.due,due);
  await at(shift.drops[0].to);
  assert.ok(!(await state()).ride.includes('交付餐袋'));
  await handoff(shift.drops[1].to);
  const settled=(await state()).career;
  assert.equal(settled.job,null);
  assert.equal(settled.courierOrders,2);
  assert.equal(settled.cash,shift.pay+shift.bonus);
  const saved=await page.evaluate(key=>localStorage.getItem(key),storageKey);
  assert.deepEqual(readCareer(saved),settled);
  assert.deepEqual([...errors],[]);
  console.log('Courier completed both deliveries with preserved first payment and deadline.',{
    touch,shift:shift.name,recipient:courierSites[shift.drops[1].to].worker,cash:settled.cash,
  });
}
