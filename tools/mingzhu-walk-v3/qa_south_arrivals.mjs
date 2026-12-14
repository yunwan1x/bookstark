import assert from 'node:assert/strict';

export async function reviewArrivals({page,cdp,step,snap,touch,errors,chooseFrontage,version}){
  const local=()=>page.evaluate(()=>testWorld.southState());
  const metro=()=>page.evaluate(()=>metroProbe.state());
  const quiet=(n=2)=>page.evaluate(frames=>testWorld.southQuiet(frames),n);
  const pose=(x,z,yaw,y,pitch=0)=>page.evaluate(args=>testWorld.southLocal(...args),[x,z,yaw,y,pitch]);
  const face=(yaw,pitch=0)=>page.evaluate(([angle,tilt])=>testWorld.southFace(angle,tilt),[yaw,pitch]);
  const samples=phase=>page.evaluate(value=>testWorld.southPassengers(value),phase);
  const selected=process.env.MZ_QA_SHOTS?.split(',');
  async function shot(label){
    const name=version+(touch?'-手机-':'-')+label;
    if(process.env.MZ_QA_NO_SHOTS==='1'||selected&&!selected.includes(name))return;
    await page.evaluate(()=>{document.querySelector('#game-toast').hidden=true;});
    await step();await snap(name);
  }
  async function use(label){
    if(label)assert.match((await local()).ride,label);
    if(touch)await page.locator('#touch-ride').tap();
    else await page.keyboard.press('KeyF');
    await quiet();
  }
  async function forward(frames){
    if(!touch){
      await page.keyboard.down('KeyW');
      try{await quiet(frames);}finally{await page.keyboard.up('KeyW');}
      return;
    }
    const button=await page.locator('#touch-controls [data-key="KeyW"]').boundingBox();
    assert.ok(button);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:button.x+button.width/2,y:button.y+button.height/2}]});
    try{await quiet(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  }
  async function moveTo(x,z){
    const [fromX,fromZ]=(await local()).position;
    const distance=Math.hypot(x-fromX,z-fromZ);
    await face(Math.atan2(x-fromX,z-fromZ));
    if(distance>.17)await forward(Math.round(distance/(3.55*.05)));
    const [X,Z]=(await local()).position;
    assert.ok(Math.hypot(x-X,z-Z)<.27,JSON.stringify({from:[fromX,fromZ],asked:[x,z],got:[X,Z]}));
  }
  async function enter(key){
    await chooseFrontage(page,key);await quiet();await use(/进入合肥南站/);
    assert.equal((await local()).inside,key);
  }
  async function publicHall(key){
    await enter(key);
    await pose(26.41,36.4,Math.PI,0);
    await forward(74);
    const hall=await local();assert.ok(hall.position[3]<-3.5&&!hall.state.fromPlatform,JSON.stringify(hall));
  }
  async function arriveAtGround(key,where,label){
    await use(label);
    const arrived=await local();assert.equal(arrived.inside,'');assert.equal(arrived.key,key);
    assert.ok(Math.hypot(where[0]-arrived.outside[0],where[1]-arrived.outside[1])<.22,JSON.stringify(arrived));
  }
  async function boardMetro(to){
    const entered=await metro(),x=entered.positions.reduce((a,b)=>Math.abs(a-15)<Math.abs(b-15)?a:b);
    const direction=entered.line===1?1:-1;
    await page.evaluate(()=>metroProbe.look(-21.22,-7,-5.25,Math.PI));await quiet();
    await use(/查询线路/);
    assert.match(await page.locator('#game-toast').textContent(),entered.line===1?/B2 站厅.*B3 站台/:/B2 站厅.*B4 站台/);
    await page.evaluate(([x,direction])=>metroProbe.look(x,-13,direction*3.89,direction>0?0:Math.PI),[x,direction]);
    let ready=false;
    for(let t=0;t<=36;t+=.50){
      await page.evaluate(t=>metroProbe.time(t),t);await quiet(1);
      if((await metro()).enter===direction){ready=true;break;}
    }
    assert.ok(ready,JSON.stringify(await metro()));
    await use();const trip=(await metro()).ride;assert.ok(trip);
    await page.evaluate(t=>metroProbe.time(t),trip.arrive+3.3);await quiet(2);
    assert.equal((await metro()).station,to);
    await use();assert.equal((await metro()).ride,undefined);
  }

  const destinations=await page.evaluate(()=>testWorld.southDestinations());
  assert.ok(Object.values(destinations).every(target=>target.clear),JSON.stringify(destinations));
  await enter('visit-southRailNorthDoor');
  await pose(.10,22.59,Math.PI,0);await forward(14);
  await use(/通过检票安检口/);assert.equal((await local()).state.screened,true);
  await pose(10.8,19.05,Math.PI,0);await forward(71);
  assert.ok((await local()).position[3]>4.5);
  await pose(17.5,-29.7,Math.PI,4.72);await samples(35);
  await use(/前往站台/);assert.equal((await local()).state.surface,'platform');
  await moveTo(-24.72,-54.0);
  await face(0,-.076);await samples(57);await shot('01-12A站台西侧下行');
  await forward(73);
  const onStair=await local();assert.ok(onStair.state.fromPlatform&&onStair.position[3] > -3.65&&onStair.position[3]<-.6,JSON.stringify(onStair));
  await face(0,-.23);await shot('02-沿楼梯下到B1');
  await forward(90);
  const blocked=await local();
  assert.equal(blocked.position[3],-3.65);assert.equal(blocked.state.openLane,-1);
  assert.ok(blocked.position[1]<-32.26&&blocked.position[1]>-32.55,JSON.stringify(blocked));
  assert.match(blocked.ride,/刷票出站/);

  const stair=await samples(65),atGates=await samples(75.1),after=await samples(92);
  assert.ok(stair.rail.some(p=>p.pos[1]>-3.6&&p.pos[1]<.95),JSON.stringify(stair.rail));
  assert.ok(atGates.rail.some(p=>Math.abs(p.pos[1]+3.65)<.01&&p.activity==='刷票出站'),JSON.stringify(atGates.rail));
  assert.ok(after.rail.some(p=>Math.abs(p.pos[1]+3.65)<.01&&p.pos[2]>-26)&&after.local.length>=3,JSON.stringify(after));
  assert.equal(after.gates.length,5);
  for(const material of ['platformGranite','steel','acoustic'])assert.ok(after.finishes.includes(material),JSON.stringify(after.finishes));

  await face(.22,-.034);await samples(75.1);await shot('03-到达出站闸机与拉杆箱');
  await face(0);await use(/刷票出站/);
  assert.equal((await local()).state.openLane,1);
  await moveTo(-24.72,-26.6);assert.equal((await local()).state.arrivalExited,true);
  await face(Math.PI);await forward(50);
  assert.ok((await local()).position[1]>-30.65,'the rail exit prevents re-entry from the public side');
  await moveTo(-24.72,-21.8);await face(.99,-.026);await shot('04-B1到达大厅与换乘导向');
  await moveTo(-9.02,-21.8);await moveTo(-9.02,10.07);await moveTo(8.65,10.07);
  await face(Math.PI,-.034);await shot('05-前往1号线');
  await use(/前往 1 号线/);
  assert.equal((await local()).inside,'');assert.equal((await metro()).line,1);assert.equal((await metro()).station,'合肥南站');
  assert.match(await page.locator('#game-toast').textContent(),/安检互信/);
  await boardMetro('望湖城');

  await publicHall('visit-southRailSouthDoor');
  await moveTo(22.90,10.13);await face(Math.PI);await use(/前往 4 号线/);
  assert.equal((await metro()).line,4);assert.equal((await metro()).station,'合肥南站');
  await boardMetro('淝南');

  const egress=[
    ['southRideHub',29.10,-7.54,Math.PI/2,/前往P4/, 'visit-southRailNorthDoor'],
    ['southNorthSquare',5.7,-22.99,Math.PI,/前往北广场/,'visit-southRailNorthDoor'],
    ['southSouthSquare',-10.8,22.80,0,/前往南广场/,'visit-southRailSouthDoor'],
  ];
  for(const [key,x,z,yaw,label,door] of egress){
    await publicHall(door);
    await pose(x,z,yaw,-3.65);await quiet();
    await arriveAtGround(key,destinations[key].pose,label);
  }
  assert.deepEqual([...errors],[]);
  console.log('Verified the continuous 12A arrival stairs, luggage flow, one-way exit gates, lines 1 and 4, both squares and P4',JSON.stringify({touch,links:Object.keys(destinations)}));
}
