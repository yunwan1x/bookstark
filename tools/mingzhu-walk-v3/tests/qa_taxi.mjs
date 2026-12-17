import assert from 'node:assert/strict';
import {taxiMotion} from '../src/transit/taxi.js';
import {readCareer,transact} from '../src/gameplay/city-contracts.js';

function motionTests(){
  const pose=x=>({x,z:0,y:0,heading:Math.PI/2,bend:0});
  const drive={pose:pose(0),run:0,goal:84,speed:7};
  const red=(t,next,old)=>t<18&&next.x>=20&&old.x<20;
  const queue=(next,old)=>next.x>=53&&old.x<53;
  for(let i=0;i<360;i++)taxiMotion(drive,.05,i*.05,pose,()=>false,red);
  assert.ok(drive.run>=12&&drive.run<20&&drive.speed<.05);
  let i=360;
  for(;i<740;i++)taxiMotion(drive,.05,i*.05,pose,queue,red);
  assert.ok(drive.run>=44&&drive.run<53&&drive.speed<.05);
  for(;i<1200;i++)if(taxiMotion(drive,.05,i*.05,pose,()=>false,red))break;
  assert.equal(drive.run,84);
  const old=readCareer('{"cash":3,"rides":4}');
  const first=transact(old,{kind:'taxi-ride',metres:330,price:0});
  assert.equal(first.taxiRides,1);assert.equal(first.cash,3);assert.equal(first.rides,4);
  assert.equal(transact(first,{kind:'taxi-ride',metres:330,price:0}),null);
  assert.equal(transact(first,{kind:'taxi-ride',metres:330,price:9}),null);
  const repeat=transact({...first,cash:15},{kind:'taxi-ride',metres:330,price:9});
  assert.equal(repeat.cash,6);assert.equal(repeat.taxiRides,2);
}

export async function reviewTaxi({page,step,snap,touch,errors,chooseFrontage}){
  motionTests();
  const audit=await page.evaluate(()=>testWorld.taxiCoverage());
  console.log('Taxi links and approaches',JSON.stringify(audit));
  assert.ok(audit.menu.length>=11&&audit.menu.includes('taxiSouth')&&audit.menu.includes('taxiRunyuan'),JSON.stringify(audit));
  assert.ok(audit.approach&&audit.rail>7000&&!audit.failures.length);
  assert.equal(audit.links,audit.menu.length*(audit.menu.length-1));
  const field=id=>page.locator('#'+id);
  const state=()=>page.evaluate(()=>testWorld.taxiRun());
  const shot=name=>snap((touch?'mobile-':'')+name);
  async function go(key){await chooseFrontage(page,key);await step(3);}
  async function open(){
    if(touch){
      await field('menu-toggle').tap();await field('taxi-btn').tap();
    }else await page.keyboard.press('KeyT');
    await step(2);
    assert.ok(await field('taxi-phone').isVisible());
  }
  async function select(key){await field('taxi-destination').selectOption(key);await step(3);}
  async function press(id){if(touch)await field(id).tap();else await field(id).click();await step(3);}
  async function use(){if(touch)await field('touch-ride').tap();else await page.keyboard.press('KeyF');await step(3);}
  const advance=(count,stage,paint=true)=>page.evaluate(({count,stage,paint})=>testWorld.taxiAdvance(count,stage,Infinity,paint),{count,stage,paint});
  async function waitForStage(previous,target,defer=180){
    let r;
    for(let i=0;i<defer;i++){
      r=await advance(72,previous,false);
      if(r.stage!==previous)break;
    }
    assert.equal(r.stage,target,JSON.stringify(r));
    await step();return {...r,...await state()};
  }
  await go('taxiRunyuan');await open();await select('taxiOufeng');
  assert.match(await field('taxi-origin').textContent(),/华地润园南门/);
  assert.match(await field('taxi-summary').textContent(),/首次免车费/);
  await shot('01-request');
  await press('taxi-call');
  const booked=await state();
  assert.equal(booked.stage,'approach');assert.equal(booked.trips,0);
  if(!touch){
    await open();await press('taxi-cancel');
    assert.equal((await state()).trips,0);
    assert.equal((await state()).stage,'leaving');
    await open();await select('taxiOufeng');await press('taxi-call');
  }
  const starting=await state();assert.ok(starting.goal-starting.run>65);
  const pickup=await waitForStage('approach','waiting',53);
  assert.match(pickup.ride,/上出租车/);
  assert.equal(pickup.trips,0);assert.ok(Math.hypot(pickup.x-pickup.point[0],pickup.z-pickup.point[1])<6);
  await shot('02-pickup');
  await use();
  const aboard=await state();assert.equal(aboard.stage,'riding');assert.equal(aboard.trips,1);
  assert.equal(aboard.wallet,0);assert.equal(aboard.saved.taxiRides,1);
  assert.equal(await field('game-toast').isVisible(),false);
  if(touch){
    const ride=await field('touch-ride').boundingBox();
    assert.ok(ride&&ride.x>(await page.evaluate(()=>innerWidth))/2);
    assert.equal(await page.locator('#touch-controls .touch-pad').isVisible(),false);
  }
  if(!aboard.view){if(touch)await field('touch-view').tap();else await page.keyboard.press('KeyV');await step(3);}
  const first=await advance(100,'riding');assert.equal(first.driver,true,JSON.stringify(first));
  assert.match(first.mode,/后座/);assert.ok(first.run>4);
  assert.ok(Math.hypot(first.camera[0]-first.x,first.camera[2]-first.z)<1.3);
  await shot('03-back-seat');
  const atStreet=await waitForStage('riding','leaving',145);
  assert.equal(atStreet.arrived,'taxiOufeng');assert.equal(atStreet.trips,1);
  assert.ok(Math.hypot(atStreet.point[0]-aboard.point[0],atStreet.point[1]-aboard.point[1])>200);

  await open();await select('taxiRunyuan');
  assert.match(await field('taxi-summary').textContent(),/游戏币不足/);
  assert.ok(await field('taxi-call').isDisabled());
  await page.evaluate(()=>testWorld.taxiWallet(52,1));await step(8);
  assert.ok(await field('taxi-call').isEnabled());
  await press('taxi-call');const next=await state();assert.ok(next.price>0);
  await waitForStage('approach','waiting',60);await use();
  assert.equal((await state()).wallet,52-next.price);assert.equal((await state()).trips,2);
  await advance(110,'riding');await use();
  assert.equal((await state()).early,true);
  const roadside=await waitForStage('riding','leaving',72);
  assert.equal(roadside.arrived,'taxiOufeng');assert.equal(roadside.saved.taxiRides,2);
  assert.equal(roadside.saved.cash,52-next.price);
  assert.match(await field('game-toast').textContent(),/已在路边下车/);
  if(!touch){
    await shot('04-early-exit');
    await go('taxiSouth');await open();await select('taxiLuogang');
    assert.match(await field('taxi-origin').textContent(),/合肥南站 P4/);
    assert.match(await field('taxi-summary').textContent(),/公里.*¥/);
    await press('taxi-call');await waitForStage('approach','waiting',75);
    await shot('05-railway-pickup');
    await use();assert.equal((await state()).stage,'riding');
    const park=await waitForStage('riding','leaving',210);
    assert.equal(park.arrived,'taxiLuogang');assert.equal(park.trips,3);
    console.log('The taxi travelled from Hefei South P4 to Luogang on the surface roads.');
  }
  assert.deepEqual([...errors],[]);
  console.log('Taxi booking, pickup, payment, destination and early stop verified.',JSON.stringify({touch,stops:audit.menu.length,price:next.price}));
}
