import assert from 'node:assert/strict';
import {readCareer,stops,storageKey} from '../src/gameplay/city-contracts.js';
import {regionalFare} from '../src/transit/regional-fares.js';

export async function reviewWestService({page,step,snap,touch,errors,chooseFrontage}){
  const bus=()=>page.evaluate(()=>testWorld.serviceState());
  const taxi=()=>page.evaluate(()=>testWorld.job());
  const locator=id=>page.locator('#'+id);
  const press=async(id,key)=>{
    if(touch)await locator(id).tap();
    else if(key)await page.keyboard.press(key);
    else await locator(id).click();
  };
  const use=async()=>{await press('touch-ride','KeyF');await step(3);};
  const go=async key=>{await chooseFrontage(page,key);await step(3);};
  const phone=async()=>{
    if(touch){await locator('menu-toggle').tap();await locator('dispatch-btn').tap();}
    else await page.keyboard.press('KeyJ');
    assert.ok(await locator('dispatch-phone').isVisible());
  };
  const at=site=>page.evaluate(([x,z,yaw])=>testWorld.here(x,z,yaw,true),
    [...site.curb,site.yaw??0]);
  const awaitBus=target=>page.evaluate(target=>testWorld.advanceBus(target),target);
  const record=name=>snap((touch?'mobile-':'')+name);
  await page.evaluate(()=>testWorld.setWeather('sunny'));
  const audit=await page.evaluate(()=>testWorld.serviceAudit());
  console.log('West services road and stop audit',JSON.stringify(audit));
  assert.ok(audit.lineTotal>4600&&audit.lineTotal<4800,audit.lineTotal);
  assert.deepEqual(audit.stops.map(s=>s.name),['南门（校内）','梧桐园食堂','桂园食堂','文典阁西门','磬苑体育馆']);
  assert.ok(audit.stops.every(s=>s.clear),JSON.stringify(audit.stops));
  assert.deepEqual(audit.occluded,[]);
  assert.ok(audit.routes.every(r=>r.stopClear&&r.footClear&&r.distance>=1700),JSON.stringify(audit.routes));

  await go('qingyuanBus0');
  assert.match((await bus()).control,/接驳|乘客|磬苑环线|候车/);
  if((await bus()).stop!==0)await use();
  await step(75);
  assert.equal((await bus()).stop,0);
  assert.ok((await bus()).passengers.length>0);
  if(!touch)await record('01-south-stop');
  await use();
  assert.ok((await bus()).aboard);
  if(touch)assert.ok(!(await page.locator('.touch-pad').isVisible()));
  await press('bus-journey-toggle');
  const panel=locator('bus-journey-stops');
  assert.ok(await panel.isVisible());
  assert.equal(await panel.getByRole('button').count(),5);
  await record('02-choose-stop');
  if(!touch){
    await page.keyboard.press('Escape');assert.ok(!(await panel.isVisible()));
    await press('bus-journey-toggle');
  }
  const target=touch?1:3;
  const button=panel.getByRole('button',{name:audit.stops[target].name});
  if(touch)await button.tap();else await button.click();
  await step(1);
  assert.equal((await bus()).requestedStop,target);
  assert.match(await locator('bus-journey-toggle').innerText(),/已预约/);
  if(!touch){
    const first=await awaitBus(1);assert.equal(first.stop,1);
    await step(25);
    assert.ok((await bus()).aboard);
    assert.equal((await bus()).requestedStop,target);
  }
  const final=await awaitBus(target);assert.equal(final.stop,target);
  await step(25);
  const arrived=await bus(),stop=audit.stops[target];
  assert.ok(!arrived.aboard&&arrived.requestedStop===null);
  assert.ok(Math.hypot(arrived.pos[0]-stop.px,arrived.pos[1]-stop.pz)<.55);
  assert.ok(!(await locator('bus-journey').isVisible()));
  if(touch)assert.ok(await page.locator('.touch-pad').isVisible());
  await record('03-selected-stop');

  const fare=regionalFare('campus-training');
  await phone();
  await locator('dispatch-regional-route').selectOption(fare.key);
  assert.match(await locator('dispatch-regional').innerText(),/合工大西门.*安大磬苑站/s);
  await record('04-regional-booking');
  const accept=locator('dispatch-regional').getByRole('button');
  if(touch)await accept.tap();else await accept.click();
  assert.equal((await taxi()).state.job.route,fare.key);
  const board=async()=>{
    await at(stops[fare.from]);
    assert.match((await taxi()).prompt,/接客/);
    await use();
    assert.match((await taxi()).prompt,/等待乘客/);
    await step(95);
    const aboard=await taxi();
    assert.equal(aboard.state.job?.step,'dropoff');
    assert.ok(aboard.passengers.includes(fare.client),JSON.stringify(aboard.passengers));
  };
  await board();
  await phone();
  assert.ok(await locator('dispatch-map-wrap').isVisible());
  await record('05-driving-route');
  await press('dispatch-close','Escape');
  await go('qingyuanSouth');
  assert.equal((await taxi()).state.job.step,'pickup');
  assert.equal((await taxi()).state.cash,0);

  await board();
  if(touch)await page.evaluate(()=>testWorld.taxiImpact(8));
  await at(stops[fare.to]);
  assert.match((await taxi()).prompt,/送客/);
  await use();
  const settled=(await taxi()).state;
  assert.equal(settled.cash,fare.pay+(touch?0:fare.bonus));
  assert.equal(settled.regionalRides,1);
  assert.equal(settled.rides,0);
  assert.equal(settled.job,null);
  const saved=await page.evaluate(key=>localStorage.getItem(key),storageKey);
  assert.deepEqual(readCareer(saved),settled);
  await use();
  assert.equal((await taxi()).state.cash,settled.cash);
  assert.deepEqual([...errors],[]);
  console.log('Passed campus stop reservation, passenger boarding, regional route and settlement.',{touch,cash:settled.cash});
}
