import assert from 'node:assert/strict';
import {busDocked,busShifts,smoothRunBonus} from '../src/transit/bus-driver.js';
import {readCareer,storageKey,transact} from '../src/gameplay/city-contracts.js';

function unitChecks(){
  const old=readCareer('{"cash":9,"rides":5,"wear":12}');
  assert.equal(old.busRuns,0);
  const next=transact(old,{kind:'bus-run',shift:busShifts[0].key,smooth:true});
  assert.equal(next.cash,9+busShifts[0].pay+smoothRunBonus);
  assert.equal(next.busRuns,1);
  assert.equal(next.rides,5);
  assert.equal(next.wear,12);
  assert.equal(transact(old,{kind:'bus-run',shift:'missing'}),null);
  assert.ok(busDocked({x:0,z:0,heading:0},{x:0,z:0,yaw:0}));
  assert.equal(busDocked({x:2.3,z:0,heading:0},{x:0,z:0,yaw:0}),false);
  assert.equal(busDocked({x:0,z:0,heading:Math.PI},{x:0,z:0,yaw:0}),false);
}

// Send normal movement keys through the real fixed-step simulation. The driver
// aims along the lane, leaves braking distance for signals and stops in the bay.
function pilotLeg({points,stop,start,maxFrames}){
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const dock=p=>{
    const c=Math.cos(stop.yaw),s=Math.sin(stop.yaw),x=p.x-stop.x,z=p.z-stop.z;
    return Math.abs(x*c-z*s)<1.92&&Math.abs(x*s+z*c)<3.28&&Math.abs(wrap(p.heading-stop.yaw))<.36;
  };
  return testWorld.busSilent(()=>{
    let cursor=points.findIndex(p=>p.d>=start);
    let travel=0,blockedFrames=0,steeringFrames=0,maxSpeed=0,previous=testWorld.busDriveState();
    for(let frame=0;frame<maxFrames;frame++){
      const p=previous,speed=p.speed;
      maxSpeed=Math.max(maxSpeed,speed);
      if(dock(p)&&speed<.22)return {arrived:true,travel,blockedFrames,steeringFrames,maxSpeed,frame,p};
      const square=q=>(q.x-p.x)**2+(q.z-p.z)**2;
      while(cursor<points.length-1&&square(points[cursor+1])<square(points[cursor]))cursor++;
      const at=points[cursor],remaining=stop.d-at.d;
      const close=Math.hypot(stop.x-p.x,stop.z-p.z);
      const look=6.6+Math.max(0,speed)*.36;
      const ahead=points.slice(cursor).find(q=>q.d-at.d>=look)??points.at(-1);
      const dx=stop.x-p.x,dz=stop.z-p.z,along=dx*Math.sin(stop.yaw)+dz*Math.cos(stop.yaw);
      const lookPast=remaining<8?Math.max(0,look-along):0;
      const targetX=ahead.x+Math.sin(stop.yaw)*lookPast,targetZ=ahead.z+Math.cos(stop.yaw)*lookPast;
      const difference=wrap(Math.atan2(targetX-p.x,targetZ-p.z)-p.heading);
      const keys=[];
      if(Math.abs(difference)>.045){
        keys.push(difference>0?'KeyA':'KeyD');steeringFrames++;
      }
      const turning=points.slice(cursor,cursor+8).some(q=>Math.abs(wrap(q.heading-at.heading))>.28);
      const limit=testWorld.busSpeedLimit();
      const pace=dock(p)?0:Math.min(turning?4.5:8.8,Math.max(1.8,Math.sqrt(3.5*close)),limit);
      if(speed>pace+.17||pace===0)keys.push('Space');
      else if(speed<pace-.23)keys.push('KeyW');
      testWorld.busMotion(keys);
      const next=testWorld.busDriveState(),step=Math.hypot(p.x-next.x,p.z-next.z);
      if(step<.003&&keys.includes('KeyW'))blockedFrames++;
      travel+=step;
      previous=next;
    }
    return {arrived:false,travel,blockedFrames,steeringFrames,maxSpeed,p:previous,point:points[cursor]};
  });
}

export async function reviewBusDriver({page,cdp,step,snap,touch,errors,chooseFrontage}){
  unitChecks();
  const by=id=>page.locator('#'+id);
  const auto=touch?busShifts[1]:busShifts[0];
  const state=()=>page.evaluate(()=>testWorld.busDriveState());
  const shot=name=>snap((touch?'手机-':'')+name);
  const press=async(locator)=>{if(touch)await locator.tap({timeout:60000});else await locator.click({timeout:60000});await step(2);};
  const use=async()=>{if(touch)await press(by('touch-ride'));else{await page.keyboard.press('KeyF');await step(2);}};
  const hold=async(key,frames)=>{
    if(!touch){
      await page.keyboard.down(key);try{await step(frames);}finally{await page.keyboard.up(key);}
      return;
    }
    const button=await page.locator('#touch-controls [data-key="'+key+'"]').boundingBox();
    assert.ok(button,key);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:button.x+button.width/2,y:button.y+button.height/2}]});
    try{await step(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  };
  const openPhone=async()=>{
    if(touch){await press(by('menu-toggle'));await press(by('dispatch-btn'));}
    else {await page.keyboard.press('KeyJ');await step(2);}
    assert.ok(await by('dispatch-phone').isVisible());
  };
  const take=async key=>{
    await openPhone();
    await by('dispatch-bus-route').selectOption(key);
    await press(page.locator('#dispatch-bus button'));
    assert.match((await state()).prompt,/接班开公交/);
    await use();
  };
  const normalRide=async()=>{
    await chooseFrontage(page,'dailyBus0');await use();
    const first=await state();
    if(first.ai.held<3)await step(Math.ceil((3.12-first.ai.held)/.05));
    if(!(await state()).aboard)await use();
    assert.equal((await state()).aboard,true);
    await chooseFrontage(page,'dailyBus3');
    assert.equal((await state()).aboard,false);
  };
  const cancel=async()=>{
    const before=await state();
    await take('to-metro');
    assert.ok((await state()).run);
    await press(page.locator('#bus-duty-hud button'));
    const after=await state();
    assert.equal(after.run,null);
    assert.equal(after.cash,before.cash);
    assert.equal(after.runs,before.runs);
  };
  if(process.env.MZ_QA_BUS_SEGMENT==='handoff'){
    await cancel();
    await normalRide();
    assert.deepEqual([...errors],[]);
    console.log('Verified dispatch cancellation and ordinary passenger boarding on the final package.');
    return;
  }
  await take(auto.key);
  const began=await state();
  console.log('Bus driver start',JSON.stringify(began));
  assert.equal(began.run?.target,auto.from,await by('game-toast').textContent());
  assert.equal(began.view,true);
  assert.match(began.mode,/公交驾驶舱/);
  assert.ok(Math.hypot(began.camera[0]-began.x,began.camera[2]-began.z)>2.8);
  await shot('01-驾驶舱');
  if(touch)await press(by('touch-view'));
  else{await page.keyboard.press('KeyV');await step(3);}
  assert.equal((await state()).view,false);
  const route=await page.evaluate(([from,to])=>testWorld.busRoute(from,to),[auto.from,auto.to]);
  const start=route.stops[auto.from];
  assert.ok(busDocked(began,start));
  await use();
  const queue=await page.evaluate(()=>testWorld.busPeople());
  assert.ok(queue.length>=2,JSON.stringify(queue));
  await hold('KeyW',45);
  const waiting=await state();
  assert.ok(waiting.run?.locked&&waiting.run.door>.9&&waiting.speed===0);
  assert.ok(Math.hypot(waiting.x-began.x,waiting.z-began.z)<.02);
  await use();
  assert.equal((await state()).run?.target,auto.from,'Cannot close doors during boarding');
  await shot('02-乘客上车');
  await step(64);await use();await step(13);
  assert.ok((await state()).run?.riders>=2);
  if(process.env.MZ_QA_BUS_START==='1')return;
  if(touch)await hold('KeyW',26);
  let metres=0,steering=0;
  for(let i=auto.from+1;i<=auto.to;i++){
    const points=route.points.filter(p=>p.d<=route.stops[i].d+.01);
    const end=route.stops[i];
    points.push({...end,heading:end.yaw});
    const sample=await page.evaluate(pilotLeg,{points,stop:end,start:route.stops[i-1].d,maxFrames:4600});
    console.log('Driven leg',i,JSON.stringify(sample));
    assert.ok(sample.arrived,JSON.stringify(sample));
    assert.ok(sample.travel>80&&sample.maxSpeed>3.5,JSON.stringify(sample));
    metres+=sample.travel;steering+=sample.steeringFrames;
    await step(2);
    assert.match((await state()).prompt,/开门上下客/);
    await use();await step(110);
    assert.equal((await state()).run?.locked,true);
    await shot(i===auto.to?'04-终点交班':'03-沿途靠站');
    await use();await step(16);
  }
  const done=await state();
  assert.equal(done.run,null);
  assert.equal(done.cash-began.cash,auto.pay+(done.cash-began.cash>auto.pay?smoothRunBonus:0));
  assert.equal(done.runs-began.runs,1);
  assert.equal(done.wear,began.wear);
  assert.deepEqual(done.privateCar,began.privateCar);
  assert.ok(steering>10&&metres>250);
  const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),storageKey);
  assert.equal(saved.busRuns,done.runs);
  assert.equal(saved.cash,done.cash);
  await use();
  assert.equal((await state()).runs,done.runs);
  assert.deepEqual([...errors],[]);
  console.log('Verified free steering, served stops, door interlock and settled wages.',{metres,steering,touch,cash:done.cash});
}
