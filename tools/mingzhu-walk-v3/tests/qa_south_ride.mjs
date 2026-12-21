import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {railRidePhase,southTrack,coachSpacing} from '../src/landmarks/south/south-rail.js';

function auditTrack(){
  const map=JSON.parse(readFileSync(new URL('../src/assets/hefei-south-map.json',import.meta.url)));
  const path=southTrack(map,()=>5.65);
  assert.ok(path.limit>760&&path.limit<930,path.limit);
  const start=path.at(0),end=path.at(path.limit);
  assert.ok(start.x>5950&&start.x<6000&&end.x>6800&&end.x<map.bounds[1]);
  assert.ok(railRidePhase(35,path.limit).door>.96);
  assert.equal(railRidePhase(48.6,path.limit).door,0);
  assert.ok(railRidePhase(66,path.limit).speed>35);
  assert.equal(railRidePhase(84,path.limit).run,path.limit);
  assert.ok(railRidePhase(102,path.limit).run<path.limit*.6);
  assert.deepEqual(path.at(railRidePhase(119,path.limit).run),start);
}

export async function reviewRide({page,cdp,step,snap,touch,errors,chooseFrontage}){
  auditTrack();
  const state=()=>page.evaluate(()=>testWorld.railRideState());
  const outside=()=>page.evaluate(()=>testWorld.southState());
  const place=(x,z,yaw=Math.PI,y=0)=>page.evaluate(args=>testWorld.southRoom(...args),[x,z,yaw,y]);
  const shift=phase=>page.evaluate(t=>testWorld.southShift(t),phase);
  const shot=name=>snap((touch?'手机-':'')+name);
  const use=async()=>{
    if(touch)await page.locator('#touch-ride').tap({timeout:60000});
    else await page.keyboard.press('KeyF');
    await step(2);
  };
  async function walk(key,frames){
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
  async function runUntil(time){
    let result;
    for(let i=0;i<6;i++){
      result=await page.evaluate(t=>testWorld.railAdvance(t),time);
      if(result.ride?.time>=time)break;
    }
    assert.ok(result.ride?.time>=time,JSON.stringify(result));
    return result.ride;
  }
  const turn=dx=>page.evaluate(n=>testWorld.railLook(n,0),dx);
  await chooseFrontage(page,'visit-southRailNorthDoor');await step(3);await use();
  assert.equal((await outside()).inside,'visit-southRailNorthDoor');
  await place(.10,22.55);await walk('KeyW',16);await use();
  assert.equal((await outside()).state.screened,true);
  await place(10.8,18.97);await walk('KeyW',69);
  assert.ok((await outside()).position[3]>4.5);
  await place(17.5,-29.7,Math.PI,4.72);await shift(35);await use();
  assert.equal((await outside()).state.surface,'platform');
  await place(8.7,-63.15,Math.PI,1.22);
  await walk('KeyW',14);
  assert.match((await state()).ridePrompt,/登上 01 车/);
  await shift(60);await use();
  assert.equal((await state()).ride,null);
  assert.match(await page.locator('#game-toast').textContent(),/等待开门/);
  await shift(35);await use();
  const onboard=await state();
  assert.ok(onboard.ride&&onboard.ride.car===0&&onboard.ride.coaches===6&&onboard.ride.door>.96);
  assert.match(onboard.ridePrompt,/下车到 12A/);
  if(!touch){
    await use();assert.equal((await state()).ride,null);
    assert.equal((await outside()).state.surface,'platform');
    await use();assert.ok((await state()).ride);
  }
  const view=await page.evaluate(()=>testWorld.railWindow());
  assert.equal(view.length,2,JSON.stringify(view));
  assert.equal(view[0].world,true,JSON.stringify(view));
  assert.equal(view[0].skyInRange,true,JSON.stringify(view[0]));
  assert.ok(view[1].windows===120&&view[1].people>=10,JSON.stringify(view));
  for(const finish of ['coachCarpet','coachMoquette','powderCoat'])
    assert.equal(view[1].finishes[finish],true,JSON.stringify(view));
  console.log('Boarded at 12A and rendered the existing district through the train windows',JSON.stringify(view));
  await walk('KeyW',6);
  await turn(Math.PI/.01);await step(1);await shot('01-一号车厢');
  await turn(-Math.PI/.01);
  await walk('KeyA',59);
  assert.equal((await state()).ride.car,1);
  await use();
  const sitting=await state();
  assert.match(sitting.ride?.seat??'',/^02 车 [0-9]{2}[DF]$/);
  assert.match(sitting.ridePrompt,/起身/);
  const outward=await runUntil(66);
  assert.ok(outward.run>200&&outward.speed>30&&outward.door===0);
  const firstWindow=await page.evaluate(()=>testWorld.railWindow());
  assert.ok(Math.hypot(firstWindow[0].position[0]-view[0].position[0],firstWindow[0].position[2]-view[0].position[2])>200);
  assert.match((await state()).mode,/km\/h/);
  await shot('02-东行窗景');
  await runUntil(82.5);
  const turnaround=await state();
  assert.match(turnaround.ride.phase,/折返/);
  assert.ok(turnaround.eye.x>6780&&turnaround.ride.door===0);
  await runUntil(97);
  await step(1);await shot('03-返程窗景');
  await turn(-.16/.005);
  await walk('KeyW',2);assert.equal((await state()).ride.seat,null);
  await walk('KeyA',72);await walk('KeyS',6);
  assert.match((await state()).ridePrompt,/查看车门状态/);
  await use();assert.ok((await state()).ride);
  assert.match(await page.locator('#game-toast').textContent(),/车门锁定/);
  await runUntil(119);await step(3);
  assert.match((await state()).ridePrompt,/下车到 12A/);
  await use();
  const returned=await outside();
  assert.equal(returned.state.surface,'platform',JSON.stringify(returned));
  assert.equal(returned.state.ride,null);
  assert.ok(Math.abs(returned.position[0]-(8.7145-coachSpacing))<.18);
  await shot('04-回到12A站台');
  await place(25.4,-52.11,0,1.22);await use();
  assert.equal((await outside()).state.surface,'waiting');
  await place(0,38.55,0,0);await use();
  assert.equal((await outside()).inside,'');
  assert.deepEqual([...errors],[]);
  console.log('Confirmed the gangway, window seat, out-and-back track and door interlock',JSON.stringify({touch,car:sitting.ride.car,limit:turnaround.ride.run}));
}
