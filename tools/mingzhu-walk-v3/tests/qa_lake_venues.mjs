import assert from 'node:assert/strict';

export async function reviewLakeVenues({page,step,snap,touch,errors,chooseFrontage,cdp}){
  const venue=()=>page.evaluate(()=>testWorld.venue());
  const go=async key=>{await chooseFrontage(page,key);await step(2);};
  const at=async(x,z,yaw,pitch=0,y=0)=>{
    await page.evaluate(p=>testWorld.venuePose(...p),[x,z,yaw,pitch,y]);await step();
  };
  const face=yaw=>page.evaluate(yaw=>testWorld.venueFace(yaw),yaw);
  const move=async (frames,key='KeyW',advance=step)=>{
    if(!touch){
      await page.keyboard.down(key);
      try{await advance(frames);}finally{await page.keyboard.up(key);}
      return;
    }
    const button=await page.locator('#touch-controls [data-key="'+key+'"]').boundingBox();
    assert.ok(button,'movement button is available in the venue');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:button.x+button.width/2,y:button.y+button.height/2}]});
    try{await advance(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  };
  const action=async()=>{
    if(touch)await page.locator('#touch-ride').tap();
    else await page.keyboard.press('KeyF');
    await step(2);
  };
  const shot=async name=>{if(!touch&&process.env.MZ_VENUE_STILLS!=='0')await snap(name);};
  const prompt=async(text,realAction=true)=>{
    const state=await venue();assert.match(state.prompt,text,JSON.stringify(state));
    if(realAction)await action();
  };

  const hasTheatreRoutes=await page.evaluate(()=>Boolean(testWorld.theatrePaths));
  const newShot=name=>snap((touch?'mobile-':'')+name);
  if(hasTheatreRoutes){
    const path=await page.evaluate(()=>testWorld.theatrePaths());
    const outside=()=>page.evaluate(()=>testWorld.theatreOutside());
    assert.ok(path.found&&path.pond&&path.gate[2]>.8,JSON.stringify({gate:path.gate,pond:path.pond}));
    assert.deepEqual(path.approachBlocked,[],'the walk from the wooden bridges to the theatre stays clear');
    assert.deepEqual(path.bridges.map(b=>b.label),['南桥','北桥']);
    for(const b of path.bridges){
      const obstructed=b.samples.filter(p=>!p.clear||!p.vehicle);
      assert.deepEqual(obstructed,[],JSON.stringify({label:b.label,obstructed}));
      assert.ok(Math.max(...b.samples.map(p=>p.level))>1.3);
    }
    console.log('Both mapped bridges have continuous collision-tested decks and the theatre doorway is indexed.');
    async function walkTo([x,z],radius=.60){
      for(let trial=0;trial<10;trial++){
        const s=await outside(),distance=Math.hypot(x-s.point[0],z-s.point[1]);
        if(distance<radius)return s;
        await page.evaluate(([x,z])=>testWorld.theatreFace(x,z),[x,z]);
        await move(Math.min(85,Math.max(2,Math.floor(distance*4.5))),'KeyW',
          count=>page.evaluate(count=>testWorld.theatreWalkFrames(count),count));
      }
      const s=await outside();
      assert.ok(Math.hypot(x-s.point[0],z-s.point[1])<radius,JSON.stringify({goal:[x,z],point:s.point,level:s.level}));
      return s;
    }
    await page.evaluate(()=>testWorld.setWeather('sunny'));
    await page.evaluate(()=>testWorld.theatreView('bridge'));await step(4);
    await newShot('06-东侧木桥与景观水池');
    const sun=await outside();assert.ok(sun.people.length>=2,JSON.stringify(sun));
    await page.evaluate(()=>{testWorld.setWeather('night');testWorld.step(20,.20);});
    const night=await outside();assert.ok(night.lights>.60,JSON.stringify(night));
    await newShot('07-东侧木桥夜景');
    await page.evaluate(()=>testWorld.theatreView('entrance'));await step(3);
    await newShot('10-观众入口灯带');
    await page.evaluate(()=>testWorld.setWeather('sunny'));
    await go('swanTheatreBridge');
    const south=path.bridges[0].points;
    for(const point of [...south].reverse().slice(1))await walkTo(point,.36);
    assert.ok((await outside()).point[0]<-156.50);
    for(const point of [[-159.8,-4095.2],...path.bridges[1].points])await walkTo(point,.37);
    assert.ok((await outside()).point[0]>path.bridges[1].points.at(-1)[0]-.38);
    console.log('Moved across both wooden bridges using ordinary controls.');
    await go('swanTheatreMetro');await action();
    assert.ok((await outside()).metro);
    assert.deepEqual(await page.evaluate(()=>[metroProbe.state().line,metroProbe.state().station]),[3,'合肥大剧院']);
    await page.evaluate(()=>metroProbe.look(-46.6,0,0,Math.PI));await step(2);await action();
    assert.ok(!(await outside()).metro);
    for(const point of [path.metro,[-266.7,-3984.7],[-269.4,-3989.6],[-266.3,-3996.1],path.approach[0]])await walkTo(point);
    for(const point of touch?path.stairs:path.ramp)await walkTo(point,.45);
    await walkTo(path.target,.49);
    await walkTo(path.gate,.92);
    const door=await outside();
    assert.equal(door.near,'visit-swanTheatre',JSON.stringify(door));
    assert.ok(door.level>.80&&!door.driving);
    await action();assert.match((await venue()).mode,/湖畔前厅/);
    await at(touch?3.42:2.51,touch?36.55:35.53,touch?1.59:1.43,.045);await newShot('08-江豚咖啡等候区');
    const foyer=await page.evaluate(()=>testWorld.theatreRoomLife());
    assert.ok(foyer.furniture&&foyer.people.length>=5&&['wood','quartz','seatWeave','glazedCeramic'].every(kind=>foyer.textures.includes(kind)),JSON.stringify(foyer));
    await step(29);assert.notDeepEqual((await page.evaluate(()=>testWorld.theatreRoomLife())).people,foyer.people);
    await at(7.02,36.44,Math.PI/2);await prompt(/查看江豚咖啡菜单/);
    assert.match(await page.locator('#game-toast').textContent(),/美式、拿铁/);
    await at(4.05,38.49,Math.PI/2);await prompt(/在咖啡区坐下/);
    assert.ok((await venue()).resting);
    await prompt(/起身离席/);assert.ok(!(await venue()).resting);
    await at(touch?-3.96:-.92,18.65,-Math.PI/2,.023);await newShot('09-江淮戏曲小展');
    for(const [z,title] of [[15.4,'徽剧'],[18.65,'黄梅戏'],[21.9,'庐剧']]){
      await at(-6.91,z,-Math.PI/2);await prompt(new RegExp(title));
      assert.match(await page.locator('#game-toast').textContent(),new RegExp(title));
    }
    await at(0,41.41,0);await prompt(/走出大剧院/);assert.equal(await venue(),null);
    assert.deepEqual((await outside()).point,door.point);
    assert.equal((await outside()).level,door.level);
    console.log('Theatre routes, from Metro Line 3 exit to the theatre and both signed bridges, café and opera foyer',JSON.stringify({
      touch,gates:path.gate,bridgeSamples:path.bridges.map(b=>b.samples.length),ramp:!touch,night:night.lights,visitors:foyer.people.length,
    }));
  }

  const roof=await page.evaluate(()=>testWorld.roof());
  assert.equal(roof.length,7);assert.ok(roof.every(shell=>shell.valid));
  if(!touch&&process.env.MZ_VENUE_STILLS!=='0'){
    await go('swanTheatre');
    await page.evaluate(()=>testWorld.poseAt(-347,-3963,2.73,.12));await step(2);
    await shot('01-opera-house-roofs');
  }
  await go('visit-swanTheatre');await action();
  assert.match((await venue()).mode,/湖畔前厅/);
  await move(49);await move(22,'KeyA');
  await prompt(/领取观演票/);assert.ok((await venue()).ticket);
  await page.evaluate(()=>testWorld.venueNotes());
  await at(-8,-.38,-Math.PI/2);await move(48);
  const opera=await venue();assert.equal(opera.area,'opera');assert.ok(opera.position[0]<-15);
  await prompt(/就座观演/);assert.equal((await venue()).phase,'seating');
  await step(184);
  const show=await venue();assert.equal(show.phase,'show');assert.ok(show.seated&&show.notes>=7,JSON.stringify(show));
  await page.evaluate(()=>{document.getElementById('game-toast').hidden=true;});
  await shot('02-opera-during-performance');
  await step(505);assert.equal((await venue()).phase,'bow');
  await step(103);assert.equal((await venue()).phase,'exit');
  await step(193);assert.equal((await venue()).phase,'idle');
  await prompt(/起身离席/);assert.ok(!(await venue()).seated);

  await at(8,29.49,Math.PI);
  await move(95);
  const stairs=await venue();assert.ok(stairs.elevation>4.15,JSON.stringify(stairs));
  await face(-Math.PI/2);await move(92);
  assert.ok((await venue()).position[0]<-7.0,JSON.stringify(await venue()));
  await face(Math.PI);await move(242);
  await face(-Math.PI/2);await move(38);
  const balcony=await venue();assert.match(balcony.mode,/音乐厅 · 楼座/);
  await move(22);
  await shot('03-concert-hall-balcony');

  await at(-8,26.65,-Math.PI/2);await move(44);
  assert.equal((await venue()).area,'blackbox');
  await prompt(/就座观演/);assert.equal((await venue()).phase,'seating');
  await prompt(/起身离席/);
  await at(0,41.3,0);await prompt(/走出大剧院/);assert.equal(await venue(),null);
  console.log('Theatre: tickets, all three halls, balcony circulation, seating and performance lifecycle passed',show.notes);

  await go('visit-swanTV');await action();
  assert.match((await venue()).mode,/白色中庭/);
  await shot('04-tv-centre-atrium');
  await at(-9.3,12.65,-Math.PI/2);await move(58);
  assert.equal((await venue()).area,'设备展廊');
  await prompt(/查看 显像管电视机/);
  assert.match(await page.locator('#game-toast').textContent(),/电子束扫描/);

  await at(8.87,24.13,Math.PI);await move(107);
  assert.ok((await venue()).elevation>4.65,JSON.stringify(await venue()));
  await move(64);await face(-Math.PI/2);await move(82);
  assert.match((await venue()).mode,/观察廊/);
  await prompt(/启动试播/);assert.ok((await venue()).recording);
  await step(65);
  const wide=await page.evaluate(()=>testWorld.monitor());
  assert.ok(wide.colors>15,JSON.stringify(wide));
  await face(Math.PI/2);await move(22);await prompt(/切换到 2 号机/);
  const detail=await page.evaluate(()=>testWorld.monitor());
  assert.ok(detail.colors>15&&detail.sum!==wide.sum,JSON.stringify({wide,detail}));
  const cut=await venue();assert.equal(cut.source,1);
  await face(Math.PI);await page.evaluate(()=>{document.getElementById('game-toast').hidden=true;});
  await step();await shot('05-live-directors-desk');
  await step(329);
  const recorded=await venue();assert.ok(recorded.hasTake&&recorded.shots===2&&!recorded.recording,JSON.stringify(recorded));
  await face(Math.PI/2);await move(31);await prompt(/回看最近试播/);
  assert.equal((await venue()).source,0);assert.ok((await venue()).playing);
  await step(160);assert.equal((await venue()).source,1);
  await at(0,26.2,0);await prompt(/走出广电新中心/);assert.equal(await venue(),null);
  await go('swanNorth');assert.ok(await page.evaluate(()=>testWorld.state.outside));
  if(!touch){
    const cues=await page.evaluate(()=>testWorld.venueAudio());
    assert.ok(cues.every(cue=>cue.rms>.005&&cue.peak<.75&&cue.tail<.001),JSON.stringify(cues));
    console.log('Offline audio renders',cues);
  }
  assert.deepEqual([...errors],[]);
  console.log(touch?'Touch':'Desktop','broadcast gallery, stairs, live render targets and replay verified',wide,detail);
}
