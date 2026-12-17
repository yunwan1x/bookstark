import assert from 'node:assert/strict';

export async function reviewSwan({page,step,snap,touch,errors,chooseFrontage,cdp}){
  const lake=()=>page.evaluate(()=>testWorld.lake());
  const metro=()=>page.evaluate(()=>metroProbe.state());
  const crowd=()=>page.evaluate(()=>metroProbe.circulation());
  const go=async key=>{await chooseFrontage(page,key);await step(4);};
  const screenshot=key=>snap((touch?'mobile-':'')+key);
  if(process.env.MZ_QA_SWAN_SEGMENT==='shore-before'){
    await page.evaluate(()=>testWorld.setWeather('sunny'));
    for(const [key,name] of [['swanBeach','基线-黄金海岸'],['swanWest','基线-西岸'],['swanTV','基线-广电入口'],['swanTVView','基线-广电全景']]){
      await go(key);await screenshot(name);
    }
    assert.deepEqual([...errors],[]);return;
  }
  async function use(){
    if(touch)await page.locator('#touch-ride').tap({force:process.env.MZ_QA_NO_SHOTS==='1'});
    else await page.keyboard.press('KeyF');
    await step(3);
  }
  async function throttle(frames){
    if(!touch){
      await page.keyboard.down('KeyW');
      try{await step(frames);}finally{await page.keyboard.up('KeyW');}
      return;
    }
    const box=await page.locator('#touch-controls [data-key="KeyW"]').boundingBox();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
    try{await step(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  }
  if(process.env.MZ_QA_SWAN_SEGMENT==='shore'){
    const view=site=>page.evaluate(key=>testWorld.shoreView(key),site);
    const details=()=>page.evaluate(()=>testWorld.shoreDetails());
    await page.evaluate(()=>testWorld.setWeather('sunny'));
    const parked=(await details()).car;
    await go('swanBeach');const sun=await view('beach');
    assert.deepEqual(sun.car,parked);
    assert.deepEqual(sun.water,[true,false]);
    assert.ok(sun.wetVertices>=70&&sun.people.some(person=>person.name.includes('玩沙'))&&sun.people.some(person=>person.name.includes('巡护员')),JSON.stringify(sun));
    await screenshot('3.72.0-黄金海岸湿沙与亲子活动');
    await step(22);
    assert.notDeepEqual((await details()).people,sun.people);
    if(!touch){
      const west=await view('west');assert.ok(west.people.some(person=>person.name.includes('坐着看湖'))&&west.benches>=6);
      await screenshot('3.72.0-西岸观景台地');
      await view('climb');const levels=[];
      for(let i=0;i<7;i++){await throttle(14);levels.push((await details()).player);}
      assert.ok(levels.some(row=>row[2]>.2&&row[2]<.5)&&levels.some(row=>row[2]>.8),JSON.stringify(levels));
      await view('north');await screenshot('3.72.0-北岸导视与湖景');
    }
    const tv=await view('tv');
    assert.ok(tv.door&&tv.alpha>.4&&tv.doorPath.every(Boolean),JSON.stringify(tv));
    assert.deepEqual(tv.atlas,[384,256]);assert.ok(tv.people.length>=2);
    await screenshot('3.72.0-广电新中心湖侧入口');
    await go('visit-swanTV');await use();assert.equal((await details()).room,'visit-swanTV');
    await use();assert.equal((await details()).room,'');
    if(!touch){
      await page.evaluate(()=>{testWorld.setWeather('night');testWorld.step(27,.20);});
      const dark=await view('tv');assert.ok(dark.backing>.85&&dark.metal>.15,JSON.stringify(dark));
      await screenshot('3.72.0-广电镂空幕墙夜景');
    }
    console.log('Swan Lake shoreline and broadcast centre',JSON.stringify({touch,day:tv,sand: sun.wetVertices,beachVisitors:sun.people.length}));
    assert.deepEqual([...errors],[]);return;
  }
  const initial=await lake();
  assert.deepEqual(initial.buildings,[true,true,true]);assert.ok(initial.north);
  assert.deepEqual(initial.water,[true,false]);
  assert.deepEqual(initial.street,[13,12,3,true,true]);
  assert.ok(initial.links.every(([,size])=>size>=10),JSON.stringify(initial.links));
  console.log('Lake, island and mapped network',initial.links);
  const seam=await page.evaluate(()=>testWorld.lakeSeam());
  assert.ok(seam,'a lane across the old northern edge is clear');
  await throttle(26);
  const travelling=(await lake()).pose;
  assert.ok(travelling[1]<-3002,JSON.stringify({seam,travelling}));
  await use();
  await go('swanNorth');await screenshot('01-northshore');
  if(!touch){
    await go('swanBeach');await screenshot('02-golden-beach');
    await go('swanTVView');await screenshot('03-tv-centre');
    await go('visit-swanTV');await use();assert.ok((await lake()).room);
    await go('visit-swanTheatre');await use();assert.ok((await lake()).room);
    await go('swanFish');await page.evaluate(()=>testWorld.lakeCrossing());await screenshot('09-osm-crosswalk');
  }

  await go('metro');await use();assert.equal((await metro()).station,'明珠广场');
  await page.evaluate(()=>{metroProbe.look(-17.0,-7,-5.50,Math.PI);});await step(2);
  const door=(await metro()).positions.reduce((a,b)=>Math.abs(b-15)<Math.abs(a-15)?b:a);
  const stand=async time=>{
    await page.evaluate(([door,t])=>{metroProbe.time(t);metroProbe.look(door-.57,-13,2.77,.37);},[door,time]);await step(2);
  };
  await stand(8.2);
  const later=(await crowd()).find(p=>p.name==='东侧下车乘客');assert.ok(later?.coach,JSON.stringify(later));
  await stand(10.74);
  const alighted=(await crowd()).find(p=>p.id===later.id);
  assert.ok(alighted&&!alighted.coach&&alighted.p[2]<4.35,JSON.stringify(alighted));
  await stand(11.68);
  const clear=(await crowd()).find(p=>p.id===later.id);
  assert.ok(clear&&!clear.coach&&clear.p[2]<3.1,JSON.stringify(clear));
  const queued=(await crowd()).find(p=>p.name==='东侧上车乘客');assert.ok(queued&&!queued.coach);
  if(touch)await screenshot('06-passengers-exiting');
  await stand(17.2);
  const onboard=(await crowd()).find(p=>p.id===queued.id);
  assert.ok(onboard?.coach&&onboard.p[2]>5.6,JSON.stringify(onboard));
  await page.evaluate(door=>metroProbe.look(door,-13,3.88,0),door);await step(2);
  await use();const train=(await metro()).ride;assert.ok(train,'regular interact boards the train');
  await page.evaluate(at=>metroProbe.time(at),train.leave+1.7);await step(4);
  assert.match(await page.locator('#mode').innerText().catch(()=>page.locator('#ride').innerText()),/地铁|车厢/);
  assert.ok((await crowd()).filter(p=>p.coach).length>=4);
  await page.evaluate(door=>metroProbe.look(door,-13,5.96,Math.PI/2),door);await step(1);
  if(!touch)await screenshot('07-ride-with-passengers');
  await page.evaluate(at=>metroProbe.time(at),train.arrive+3.5);await step(4);
  assert.equal((await metro()).station,'天都路');
  assert.ok((await crowd()).some(p=>p.id===queued.id&&!p.coach),'boarding passenger alights after following the moving train');
  await use();assert.equal((await metro()).ride,undefined);
  console.log('Line 7: exit lane, boarding, coach occupancy, actual next station and exit verified');

  await go('swanA');assert.equal((await lake()).station.line,4);
  await use();assert.equal((await metro()).line,4);assert.equal((await metro()).station,'天鹅湖');
  await page.evaluate(()=>metroProbe.look(-21.22,-7,-5.25,Math.PI));
  await step(2);assert.match(await page.locator('#ride').textContent(),/查询线路/);
  await use();
  assert.match(await page.locator('#game-toast').textContent(),/天鹅湖站 · 4 号线.*天鹅湖东/s);
  await page.evaluate(door=>{metroProbe.time(12.4);metroProbe.look(door,-13,3.89,0);},door);await step(2);
  await use();
  const east=(await metro()).ride;assert.ok(east);
  await page.evaluate(t=>metroProbe.time(t),east.arrive+3.7);await step(2);
  assert.equal((await metro()).station,'天鹅湖东');
  assert.ok((await crowd()).some(p=>p.coach));
  await use();assert.equal((await metro()).ride,undefined);
  await go('swanLibrary');await use();assert.equal((await metro()).station,'图书馆');assert.equal((await metro()).line,3);
  for(const line of [4,3]){
    await page.evaluate(()=>metroProbe.look(-14.9,-7,-2.25,Math.PI));await step(3);
    assert.match(await page.locator('#ride').textContent(),new RegExp(`换乘 ${line} 号线`));
    await use();assert.equal((await metro()).line,line);assert.equal((await metro()).station,'图书馆');
  }
  console.log('Library Line 3 and 4 transfer verified in both directions.');
  assert.deepEqual([...errors],[]);
  console.log(touch?'Touch':'Desktop','lake and islands, cross-boundary drive, public rooms, passenger flow and Line 4 verified.');
}
