import assert from 'node:assert/strict';

export async function reviewAirport({page,cdp,step,snap,touch,errors,chooseFrontage}){
  const read=()=>page.evaluate(()=>testWorld.airportSim());
  const pose=([x,z,yaw])=>page.evaluate(([x,z,yaw])=>testWorld.luogangExhibit(x,z,yaw),[x,z,yaw]);
  const shot=name=>snap((touch?'mobile-':'')+name);
  async function go(key){
    await chooseFrontage(page,key);await step(3);
  }
  async function pressTouch(button,frames=0){
    const rect=await button.boundingBox();
    assert.ok(rect);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2}]});
    try{if(frames)await step(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  }
  async function press(code){
    if(touch&&code==='KeyF')await pressTouch(page.locator('#touch-ride'));
    else await page.keyboard.press(code,{delay:55});
    await step(2);
  }
  async function hold(code,frames,selector){
    if(touch){
      const button=selector??page.locator('#touch-controls [data-key="'+code+'"]');
      await pressTouch(button,frames);
      return;
    }
    await page.keyboard.down(code);
    try{await step(frames);}finally{await page.keyboard.up(code);}
  }
  const sim=async()=> (await read()).airport;
  const okConsole=()=>assert.deepEqual([...errors],[]);
  await page.evaluate(()=>testWorld.setWeather('sunny'));
  assert.deepEqual((await read()).airline,['CZ','MU','CA']);
  const routes=await page.evaluate(()=>testWorld.airportAudit());
  assert.ok(routes.car&&routes.bike&&routes.inBounds&&routes.hall.clear&&routes.numbers);
  assert.ok(routes.places.every(([,clear])=>clear),JSON.stringify(routes.places));
  console.log('Airport routes and fleet.',{touch,apron:routes.places,link:routes.link});
  const groundSupport=await page.evaluate(()=>!!testWorld.airportGround);
  if(groundSupport){
    await go('luogangApronCZ');await page.evaluate(()=>testWorld.airportGroundView('A01'));
    const a=await page.evaluate(()=>testWorld.airportGround('A01'));
    await step(25);const b=await page.evaluate(()=>testWorld.airportGround('A01'));
    assert.ok(a.visible&&a.carts===2&&a.workers===2,JSON.stringify(a));
    const moved=(from,to)=>Math.hypot(...from.map((value,i)=>value-to[i]));
    assert.ok(moved(a.load,b.load)>.2,JSON.stringify({a,b}));
    const tugMoved=await page.evaluate(()=>{
      const start=testWorld.airportGround('A01').tug;
      for(let i=0;i<5;i++){
        testWorld.step(18);
        const end=testWorld.airportGround('A01').tug;
        if(Math.hypot(end[0]-start[0],end[2]-start[2])>.4)return true;
      }
      return false;
    });
    if(!tugMoved){
      await step(145);
      const c=await page.evaluate(()=>testWorld.airportGround('A01'));
      assert.ok(moved(b.tug,c.tug)>.4,JSON.stringify({a,b,c}));
    }
    await shot('11-停机坪地勤');
  }

  if(!touch){
    for(const [code,shotName] of [['CZ','01-南航停机坪'],['MU','02-东航停机坪'],['CA','03-国航停机坪']]){
      const key='luogangApron'+code;
      await go(key);await page.evaluate(k=>testWorld.airportView(k,.07),key);await shot(shotName);
    }
  }

  await go('visit-luogangTerminalDoor');await press('KeyF');
  assert.equal((await read()).room,'visit-luogangTerminalDoor');okConsole();
  const terminal=await sim();assert.equal(terminal.stage,'terminal');
  assert.ok(terminal.terminal.travelers>=20&&terminal.terminal.moving>=6&&terminal.terminal.occupiedSeats>=10);
  await pose([2.0,20.0,Math.atan2(7.4,-7.6)]);await shot('04-值机大厅');
  const gateX=touch?32.64:25.17,gate=touch?'A02':'A01';
  await pose([touch&&terminal.baggage?8.50:4.40,14.54,Math.PI]);await press('KeyF');
  assert.equal((await sim()).pass,terminal.baggage?gate:'A01');
  let checkedTag;
  if(terminal.baggage){
    assert.equal((await read()).prompt,'托运行李');
    await press('KeyF');
    const luggage=(await sim()).baggage;
    checkedTag=touch?'MU-5368':'CZ-3496';
    assert.ok(luggage.checked&&!luggage.arrived&&!luggage.claimed);
    assert.equal(luggage.tag,checkedTag);
  }
  await pose([15.14,15.19,Math.PI*.5]);await hold('KeyW',50);
  const wing=await read();
  assert.equal(wing.airport.stage,'lounge',JSON.stringify(wing));
  assert.ok(wing.position[0]>23.1);
  await pose([23.13,17.58,.68]);await shot('05-候机厅');
  await pose([24.3805,22.97,Math.PI]);await press('KeyF');
  assert.equal((await sim()).seat,true);
  await hold('KeyW',3);
  assert.equal((await sim()).seat,false);
  console.log('Walked from the terminal to the departure lounge.',terminal.terminal);
  await pose([gateX,27.14,0]);await hold('KeyW',5);await press('KeyF');
  let status=await sim();
  assert.equal(status.stage,'jetbridge',JSON.stringify(status));assert.equal(status.gate,gate);
  assert.ok(status.passengers>=14&&status.boarding>=3&&status.seats===108);
  await shot('06-登机廊桥');

  await hold('KeyW',63);
  const boarded=await read();assert.equal(boarded.airport.stage,'cabin',JSON.stringify(boarded));
  assert.ok(Math.abs(boarded.position[0])<.23,JSON.stringify(boarded));
  await pose([0,8.82,Math.PI]);await shot('07-客舱');
  await pose([0,8.82,0]);await hold('KeyW',19);
  assert.equal((await sim()).stage,'cockpit');
  await press('KeyF');assert.equal((await sim()).stage,'pilot');okConsole();
  const flightUI=page.locator('.airport-flight-panel');
  assert.ok(await flightUI.isVisible());
  await shot('08-驾驶舱');
  const brake=flightUI.getByRole('button',{name:'停机刹车'});
  const throttle=flightUI.getByRole('button',{name:'油门＋'});
  if(touch){
    assert.ok(await throttle.isVisible());await pressTouch(brake);await hold('KeyW',75,throttle);
  }else{
    await page.keyboard.down('KeyB');await step(1);await page.keyboard.up('KeyB');await hold('KeyW',75);
  }
  status=await sim();
  assert.ok(!status.flight.brake&&status.flight.speed>3&&status.flight.thrust>.92,JSON.stringify(status.flight));
  if(!touch){
    await hold('ArrowDown',510);
    status=await sim();assert.ok(!status.flight.ground&&status.flight.altitude>8,JSON.stringify(status.flight));
    await page.keyboard.down('KeyG');await step(1);await page.keyboard.up('KeyG');
    await hold('KeyD',28);
    status=await sim();assert.ok(!status.flight.gear&&status.flight.bank<-.31,JSON.stringify(status.flight));
    await page.keyboard.down('KeyV');await step(1);await page.keyboard.up('KeyV');
    assert.equal((await sim()).flight.chase,true);await shot('09-舱外飞行');
    console.log('Pilot rotated, climbed, banked right and retracted the landing gear.',status.flight);
  }
  await flightUI.getByRole('button',{name:'F · 返回客舱'}).click();
  await step(2);
  assert.equal((await sim()).stage,'cockpit');assert.equal(await flightUI.count(),0);

  await pose([0,6.01,Math.PI]);await press('KeyF');assert.equal((await sim()).seated,true);
  await press('KeyF');assert.equal((await sim()).stage,'passenger');
  if(!touch||checkedTag){
    await step(620);
    status=await sim();assert.ok(status.flight.passenger&&status.flight.altitude>12&&!status.flight.ground,JSON.stringify(status.flight));
    await shot('10-乘机窗景');
  }
  await flightUI.getByRole('button',{name:'F · 返回客舱'}).click();await step(2);
  assert.equal((await sim()).seated,true);
  await hold('KeyW',3);assert.equal((await sim()).seated,false);
  await pose([-10.69,8.81,-Math.PI/2]);await press('KeyF');
  assert.equal((await sim()).stage,'lounge');
  if(checkedTag){
    const arrived=(await sim()).baggage;
    assert.ok(arrived.arrived&&!arrived.claimed,JSON.stringify(arrived));
    assert.equal(arrived.tag,checkedTag);
    await pose([-17.32,-8.37,-Math.PI/2]);await hold('KeyW',38);
    const hall=await read();assert.ok(hall.airport.stage==='arrivals'&&hall.position[0]<-23.15,JSON.stringify(hall));
    await pose([-25.01,-4.59,-2.38]);await shot('12-模拟到达厅');
    await pose([-29.79,-7.57,Math.PI]);
    const found=await page.evaluate(()=>testWorld.seekBaggage());
    assert.ok(found.ready&&found.from&&found.to,JSON.stringify(found));
    assert.ok(Math.hypot(found.from[0]-found.to[0],found.from[2]-found.to[2])>.35,JSON.stringify(found));
    assert.equal((await read()).prompt,'领取行李 '+checkedTag);await shot('13-核对行李牌');
    await press('KeyF');
    const collected=(await sim()).baggage;
    assert.ok(collected.claimed&&!collected.atPickup&&!collected.casePosition,JSON.stringify(collected));
    await press('KeyF');assert.equal((await sim()).baggage.tag,checkedTag);
    await pose([-23.52,-8.40,Math.PI/2]);await hold('KeyW',34);
    assert.equal((await sim()).stage,'terminal');
    console.log('Checked the bag, flew, waited for the matching bag on the belt, collected it once and walked back.',{touch,checkedTag});
  }
  if(!touch){
    for(const [x,code] of [[32.64,'MU'],[40.11,'CA']]){
      await pose([x,28.25,0]);await press('KeyF');
      assert.equal((await sim()).code,code);
      await press('KeyF');assert.equal((await sim()).stage,'lounge');
    }
  }
  await pose([0,20.1,0]);await press('KeyF');assert.equal((await read()).room,'');
  okConsole();
  console.log('Airport terminal, three liveries, occupied cabin, manual flight and passenger flight passed.',{touch,gate});
}
