import assert from 'node:assert/strict';

export async function reviewTransit({page,cdp,step,snap,touch,errors,chooseFrontage,minor}){
  const metro=()=>page.evaluate(()=>metroProbe.state());
  const ride=()=>page.evaluate(()=>metroProbe.rideAudit());
  const bus=()=>page.evaluate(()=>testWorld.busCabinState());
  const report=name=>snap((touch?'手机-':'')+name);
  const tap=locator=>touch?locator.tap():locator.click();
  const route=page.locator('#bus-journey');
  const selector=route.locator('#bus-journey-toggle'),stops=route.locator('#bus-journey-stops');
  const go=async(key)=>{await chooseFrontage(page,key);await step(3);};
  async function use(timeout=30000){
    if(touch)await page.locator('#touch-ride').tap({timeout,force:process.env.MZ_QA_NO_SHOTS==='1'});
    else await page.keyboard.press('KeyF');
    await step(2);
  }
  async function hold(key,frames){
    if(!touch){
      await page.keyboard.down(key);
      try{await step(frames);}finally{await page.keyboard.up(key);}
      return;
    }
    const rect=await page.locator('#touch-controls [data-key="'+key+'"]').boundingBox();assert.ok(rect,key);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2}]});
    try{await step(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  }
  const place=async([x,y,z,angle])=>{
    await page.evaluate(([x,y,z,angle])=>metroProbe.look(x,y,z,angle),[x,y,z,angle]);await step(2);
  };
  async function lineCoverage(){
    const verified=[];
    const lines=[['botMetro-dashu-0',2,'大蜀山'],['swanA',4,'天鹅湖'],['swanLibrary',3,'图书馆'],['southRailMetro',4,'合肥南站',1]];
    for(const [key,line,name,transfer] of lines){
      const station=await page.evaluate(([k,next])=>metroProbe.checkStation(k,next),[key,transfer]);
      assert.ok(station.entered&&station.entry.line===line&&station.entry.station===name&&station.line===(transfer??line)&&station.waiting>0,JSON.stringify(station));
      if(minor>=71)assert.equal(station.lift,true,JSON.stringify(station));
      verified.push({station:name,line:station.line,waiting:station.waiting,lift:station.lift});
    }
    console.log('Passenger groups active on the shared station layout',JSON.stringify(verified));
  }
  async function liftRoundTrip(){
    const lift=()=>page.evaluate(()=>metroProbe.liftAudit());
    if(!touch){await place([15.49,-7,.18,1.614]);await report('05-B1 无障碍电梯与盲道');}
    await place([18.39,-7,0,Math.PI/2]);
    let view=await lift();
    assert.ok(view.visible&&view.blocked&&view.finishes.some(v=>v.includes('steel')));
    assert.equal(view.prompt,'呼叫电梯 F');
    await use();await step(14);
    view=await lift();assert.equal(view.prompt,'进入轿厢');assert.ok(view.open);
    await hold('KeyW',13);
    view=await lift();assert.ok(view.aboard&&view.position[0]>20.42,JSON.stringify(view));
    assert.match(view.prompt,/前往 B2/);
    await report('06-B1 进入电梯轿厢');
    await use();await step(39);
    const moving=await lift();
    assert.ok(moving.aboard&&moving.position[1]< -8&&moving.position[1]> -12&&Math.abs(moving.position[1]-moving.car)<.002);
    await hold('KeyS',11);
    view=await lift();assert.ok(view.position[0]>19.76&&view.aboard,'closed doors keep the player in the moving lift');
    await step(57);
    view=await lift();assert.ok(view.open&&view.position[1]===-13&&view.car===-13);
    await hold('KeyS',4);
    view=await lift();assert.ok(!view.aboard&&view.position[0]<19.70&&view.position[1]===-13,JSON.stringify(view));
    if(!touch){await place([15.49,-13,.18,1.614]);await report('07-B2 站台电梯门');}
    await place([18.39,-13,0,Math.PI/2]);
    await hold('KeyW',13);assert.match((await lift()).prompt,/前往 B1/);
    await use();await step(103);
    view=await lift();assert.ok(view.open&&view.position[1]===-7&&view.car===-7);
    const guest=await page.evaluate(()=>metroProbe.liftGuest());
    assert.equal(guest.levels[0],-13);assert.equal(guest.levels.at(-1),-7);
    assert.ok(guest.path.some(([x,y])=>x>20.5&&y>-12.9&&y< -7.1));
    assert.ok(guest.path.some(([x,y])=>x<19.7&&y===-13));
    console.log('Metro lift round-trip, locked doorway and luggage passenger',JSON.stringify({touch,moving,levels:guest.levels}));
  }
  await page.evaluate(()=>testWorld.setWeather('sunny'));
  const segment=process.env.MZ_QA_TRANSIT_SEGMENT;
  if(segment==='lines'&&minor>=61){
    await go('metro');await use(90000);
    assert.ok(await page.evaluate(()=>metroProbe.active()));
    await lineCoverage();assert.deepEqual([...errors],[]);return;
  }
  if(segment!=='bus'){
    await go('metro');await use(90000);
    assert.equal(await page.evaluate(()=>metroProbe.active()),true);
    if(segment==='lift'&&minor>=71){
      await liftRoundTrip();if(!touch)await lineCoverage();assert.deepEqual([...errors],[]);return;
    }
    await page.evaluate(()=>metroProbe.time(8.2));
    await place([-6.36,-7,-.25,Math.PI/2]);
    let layer=await ride();
    assert.ok(layer.stairs&&layer.people.some(p=>p.xyz[1]< -7.04&&p.xyz[1]> -12.98),JSON.stringify(layer));
    assert.ok(layer.people.some(p=>p.name.includes('站台往站厅'))&&layer.people.some(p=>p.name.includes('站厅往站台')));
    await report('01-站厅和站台之间');
    await hold('KeyW',94);
    layer=await ride();
    assert.ok(layer.position[1]< -12.7&&layer.position[0]>9.8,JSON.stringify(layer.position));
    if(minor>=61){
      const flow=await page.evaluate(()=>metroProbe.flowAudit());
      assert.equal(flow.doors.length,12,JSON.stringify(flow));
      assert.deepEqual(flow.invalid,[]);
      for(const [door,{off0,off1,on0,on1}] of flow.doors){
        assert.ok(off0<off1&&off1<on0&&on0<on1,JSON.stringify({door,off0,off1,on0,on1}));
      }
      assert.deepEqual([flow.markings,flow.directionBoards,flow.labels],[48,[6,6],[12,48,12]]);
      await page.evaluate(()=>metroProbe.platformPortrait());await step(2);
      await report('04-站台候车地贴与上下客');
      console.log('Ordered boarding at all twelve active doorways',JSON.stringify(flow));
    }

    const passengers=await page.evaluate(()=>metroProbe.seekTrain(1));await step(3);
    assert.ok(passengers.length>1&&((await metro()).enter===1));
    await use();assert.ok((await metro()).ride);
    const initial=await ride(),target=initial.status.next,destination=initial.stops[target].name;
    assert.equal(await route.getAttribute('data-vehicle'),'metro');
    assert.ok(initial.display===24&&initial.active);
    await tap(selector);await tap(stops.getByRole('button',{name:destination,exact:true}));
    assert.equal((await ride()).status.requestedStop,target);
    await hold('KeyW',10);await hold('KeyD',17);await hold('KeyW',3);
    assert.match(await page.locator('#ride').innerText(),/空座/,JSON.stringify(await ride()));
    await use();assert.ok((await ride()).seat,JSON.stringify(await ride()));
    const boarded=await metro();
    await page.evaluate(at=>metroProbe.time(at),boarded.ride.leave+1.8);await step(4);
    if(minor>=61)assert.ok(initial.doorScreen>0&&(await ride()).doorScreen>initial.doorScreen);
    await report('02-地铁坐席和到站屏');
    let rider;
    if(minor>=61){
      const roster=await page.evaluate(()=>metroProbe.metroRoster(1));
      rider=roster.find(p=>!p.leaving&&p.onboard&&p.seat&&p.order===0&&Math.abs(p.door-initial.position[0])<.03);
      assert.ok(rider,JSON.stringify(roster));
      const playerSeat=(await ride()).seat;
      assert.ok(playerSeat.z<0||Math.abs(playerSeat.x-rider.x)>=.56,JSON.stringify({playerSeat,rider}));
      await page.evaluate(at=>metroProbe.time(at),boarded.ride.arrive+.63);await step(3);
      const arrived=(await page.evaluate(()=>metroProbe.metroRoster(1))).find(p=>p.id===rider.id);
      assert.ok(arrived?.leaving&&arrived.onboard&&Math.hypot(arrived.x-rider.x,arrived.z-rider.z)<.04,JSON.stringify({rider,arrived}));
    }
    await page.evaluate(at=>metroProbe.time(at),boarded.ride.arrive+2.2);await step(4);
    assert.equal((await metro()).station,destination);
    assert.match(await page.locator('.game-toast').textContent(),new RegExp('到达 '+destination));
    assert.equal((await ride()).status.requestedStop,null);
    if(rider){
      await page.evaluate(at=>metroProbe.time(at),boarded.ride.arrive+3.8);await step(2);
      const alighted=(await page.evaluate(()=>metroProbe.metroRoster(1))).find(p=>p.id===rider.id);
      assert.ok(alighted?.leaving&&!alighted.onboard,JSON.stringify({rider,alighted}));
    }
    await use();assert.equal((await ride()).seat,null);
    await use();assert.equal((await metro()).ride,undefined);
    assert.equal(await route.isVisible(),false);
    if(minor>=61&&!touch){
      const terminal=await page.evaluate(()=>metroProbe.terminalUnloading());
      assert.ok(terminal?.left&&terminal.open&&terminal.train&&terminal.retained&&terminal.onlyAlighting,JSON.stringify(terminal));
      console.log('Riding, closing, and unloading at the terminus',JSON.stringify(terminal));
    }
    console.log('Exercised the stairs, subway seat and arrival reminder.',{destination,touch});
    await place([-46.6,0,0,-Math.PI/2]);await use();
    assert.equal(await page.evaluate(()=>metroProbe.active()),false);
    if(minor>=61&&!touch)await lineCoverage();
    if(segment==='metro'){assert.deepEqual([...errors],[]);return;}
  }

  await go('dailyBus0');
  if((await bus()).status.stop!==0)await use();
  let curb=(await bus()).status;
  if(curb.held>11.80){await step(8);await use();curb=(await bus()).status;}
  assert.equal(curb.stop,0,JSON.stringify(curb));
  if(curb.held<3.15)await step(Math.ceil((3.15-curb.held)/.05));
  await use();
  const boardedBus=await bus();
  assert.ok(boardedBus.aboard&&boardedBus.lines.every(([,cabin])=>cabin));
  assert.equal(await route.getAttribute('data-vehicle'),'bus');
  await hold('KeyS',18);
  assert.ok((await bus()).position[1]<boardedBus.position[1]-1.25);
  const sit=route.locator('#bus-seat');
  assert.ok(await sit.isEnabled());
  if(touch)await tap(sit);else await page.keyboard.press('KeyX');
  await step(8);assert.equal((await bus()).seated,true);
  await tap(selector);
  const targetBus=2,name=(await bus()).locations[targetBus];
  await tap(stops.getByRole('button',{name,exact:true}));
  assert.equal((await bus()).status.requestedStop,targetBus);
  await report('03-公交车厢');
  await hold('KeyW',4);assert.equal((await bus()).seated,false);
  assert.ok(await page.evaluate(n=>testWorld.advanceBusUntil(n),targetBus));
  await step(24);assert.equal((await bus()).aboard,false);
  assert.equal(await route.isVisible(),false);
  assert.deepEqual([...errors],[]);
  console.log('Bus aisle walking, seating and alighting at the selected stop passed.',{name,touch});
}
