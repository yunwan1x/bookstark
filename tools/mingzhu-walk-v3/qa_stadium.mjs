import assert from 'node:assert/strict';

export async function reviewStadium({page,step,snap,touch,errors,chooseFrontage}){
  const prefix=touch?'手机-':'',state=()=>page.evaluate(()=>testWorld.stadiumState());
  const selected=process.env.MZ_QA_SHOTS?.split(',');
  const advance=count=>page.evaluate(n=>testWorld.venueAdvance(n),count);
  const shot=async name=>{
    const file=prefix+name;
    if(process.env.MZ_QA_NO_SHOTS==='1'||selected&&!selected.includes(file))return;
    await step(1);await snap(file);
  };
  const go=async key=>{
    if(touch){
      await page.locator('#menu-toggle').tap({force:true});
      await page.locator('#place').selectOption(key);
      await page.locator('#go').tap({force:true});
    }else await chooseFrontage(page,key);
    await advance(3);
  };
  const use=async()=>{
    if(touch)await page.locator('#touch-ride').tap({force:true});
    else await page.keyboard.press('KeyF');
    await advance(2);
  };
  const look=async(x,z,pitch)=>{await page.evaluate(args=>testWorld.venueLook(...args),[x,z,pitch]);await advance(6);};
  const walk=points=>page.evaluate(points=>{testWorld.venueWalk(points);return testWorld.stadiumState();},points);
  const aisle=f=>page.evaluate(f=>testWorld.stadiumAisle(f),f);
  const audit=await page.evaluate(()=>testWorld.stadiumApproach());
  if(process.env.MZ_STADIUM_AUDIT==='1'){
    console.log(JSON.stringify(audit));
    return;
  }
  assert.deepEqual(audit.blocked,[]);
  assert.ok(audit.metres>=1400&&audit.samples>1250&&audit.markers.length>=6&&audit.journeys>=4,JSON.stringify(audit));
  for(const key of ['stadiumGreenAxis','stadiumXiyouCross','stadiumNorthPlaza'])assert.ok(audit.markers.some(m=>m.key===key),key);
  assert.ok(audit.signal?.green&&audit.signal.red&&audit.signal.person&&audit.signal.arms===4);
  await page.evaluate(()=>testWorld.stadiumDay());
  await go('swanB');
  await use();
  assert.ok((await state()).metro,'Enter Line 4 at Tian’e Lake Gate B');
  await page.evaluate(()=>metroProbe.look(-46.6,0,0,-Math.PI/2));await advance(2);
  await use();
  assert.equal((await state()).metro,false);
  if(!touch){
    await go('swanC');
    await shot('01-天鹅湖站 C 口');
    await go('stadiumGreenAxis');
    await shot('02-绿轴公园导向');
    await go('stadiumXiyouCross');
    const ends=await page.evaluate(()=>testWorld.stadiumSignal());
    await shot('03-习友路过街');
    await walk(ends.slice(1));
    const crossed=await state();
    assert.ok(Math.hypot(crossed.world[0]-ends[1][0],crossed.world[1]-ends[1][1])<.6);
  }
  await go('visit-stadiumGateNW');
  const outside=await state();
  assert.match(outside.prompt,/主体育场/);
  if(process.env.MZ_QA_NO_SHOTS!=='1'&&(!selected||selected.includes(prefix+'04-西北检票口'))){
    await page.evaluate(()=>testWorld.stadiumThresholdView());
    await shot('04-西北检票口');
    await go('visit-stadiumGateNW');
  }
  await use();
  const arrival=await state();
  assert.ok(arrival.inside&&arrival.geo&&arrival.instances>25000&&arrival.groups.length===17,JSON.stringify(arrival));
  assert.equal(arrival.entry,'visit-stadiumGateNW');
  const start=[arrival.location.x,arrival.location.z];
  await look(0,0,-.035);
  await shot('05-场边与罩棚');
  const pitch=await walk([[0,-2]]);
  assert.ok(Math.hypot(pitch.location.x,pitch.location.z)<3&&pitch.location.height<1);
  assert.notDeepEqual(arrival.groups,pitch.groups);
  await look(14,33,.05);
  await shot('06-球场与热身球员');
  await walk([start,await aisle(-.09),await aisle(.41),await aisle(.86)]);
  const upper=await state();
  assert.ok(upper.location.height-arrival.location.height>11.5&&upper.prompt==='在看台就座',JSON.stringify(upper.location));
  await use();
  const seated=await state();
  assert.ok(seated.location.seated&&seated.location.row>=24);
  await shot('07-上层看台座席');
  await use();
  assert.equal((await state()).location.seated,false);
  await walk([await aisle(.41),await aisle(-.09),start]);
  await use();
  const back=await state();
  assert.equal(back.inside,false);
  assert.ok(Math.hypot(back.world[0]-outside.world[0],back.world[1]-outside.world[1])<.18);
  if(!touch){
    await go('visit-stadiumGate');
    await use();
    const south=await state();
    assert.ok(south.inside&&south.location.entrance!==arrival.location.entrance);
    await use();
    assert.equal((await state()).inside,false);
  }
  assert.deepEqual([...errors],[]);
  console.log(JSON.stringify({touch,metres:Math.round(audit.metres),samples:audit.samples,markers:audit.markers.length,
    visitors:arrival.groups.length,seat:seated.location.row,highest:upper.location.height}));
}
