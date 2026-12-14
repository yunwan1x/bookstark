import assert from 'node:assert/strict';

export async function reviewDashu({page,cdp,step,snap,chooseFrontage,touch,errors,minor}){
  const jump=async key=>{
    await chooseFrontage(page,key);
    await step(3);
    assert.equal(await page.evaluate(()=>testWorld.state.positionKey),key);
  };
  const action=async()=>{
    if(touch)await page.locator('#touch-ride').tap();
    else await page.keyboard.press('KeyF');
    await step(2);
  };
  await jump('dashuEast');
  const audit=await page.evaluate(()=>testWorld.dashuAudit());
  console.log('Dashu mapped route',audit);
  assert.ok(audit.length>680&&audit.length<770);
  assert.ok(audit.climb>175&&audit.climb<210);
  assert.deepEqual(audit.blocked,[]);
  assert.equal(audit.roadGaps,0);
  for(const name of ['习友路','香樟大道','黄山路','玉兰大道'])assert.ok(audit.roadNames.includes(name));
  assert.ok(audit.views.every(p=>p.clear));
  assert.ok(audit.drivers>=8);
  assert.equal(audit.signals,5);
  if(minor>=57){
    const transfer=await page.evaluate(()=>testWorld.dashuTransferAudit());
    assert.ok(transfer&&transfer.distance>4200&&transfer.distance<4500,JSON.stringify(transfer));
    assert.deepEqual(transfer.stops.map(s=>s.name),['大蜀山站 C 口','动物园东门步行口','动物园南门步行口']);
    assert.equal(transfer.roadGaps,0);
    assert.ok(transfer.pathNodes>=12,JSON.stringify(transfer));
    assert.deepEqual(transfer.blocked,[]);
    assert.ok(transfer.groups.every(Boolean)&&transfer.stops.every(s=>s.boarding&&s.alight),JSON.stringify(transfer));
    console.log('Mountain shuttle stops and access',transfer);
  }
  const prompt=page.locator(touch?'#touch-ride':'#indoor-prompt');
  assert.ok((await prompt.textContent()).includes('开始东线徒步'));
  await action();
  assert.match(await page.locator('#game-toast').textContent(),/东线徒步开始/);
  await page.evaluate(()=>testWorld.dashuPoint(61));
  await step(3);
  const before=await page.evaluate(()=>testWorld.groundPose());
  if(touch){
    const r=await page.locator('.touch-pad [data-key="KeyW"]').boundingBox();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
  }else await page.keyboard.down('KeyW');
  await step(36);
  if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  else await page.keyboard.up('KeyW');
  const after=await page.evaluate(()=>testWorld.groundPose());
  assert.ok(Math.hypot(after.x-before.x,after.z-before.z)>3.0,JSON.stringify({before,after}));
  assert.ok(after.y-before.y>.36,JSON.stringify({before,after}));
  await snap('01-东线登山步道');
  for(const [i,text] of ['到达林间歇脚点','到达蜀山二环路','到达石阶中段','东线徒步完成'].entries()){
    await page.evaluate(i=>testWorld.dashuCheckpoint(i),i);
    assert.ok((await page.locator('#game-toast').textContent()).includes(text),text);
  }
  await jump('dashuLookout');
  assert.ok((await page.evaluate(()=>testWorld.groundPose())).y>220);
  assert.ok(await page.evaluate(()=>testWorld.sceneName('大蜀山发射塔 · 航空障碍灯')));
  await snap('02-东侧观景点');
  await jump('dashuNorth');
  assert.ok(await page.evaluate(()=>testWorld.dashuPeople())>=3);
  assert.ok(await page.evaluate(()=>testWorld.sceneName('半边街 · 登山补给')));
  await snap('03-半边街');
  await jump('dashuShufeng');
  await page.evaluate(()=>testWorld.setWeather('rain'));
  await step(5);
  assert.equal(await page.evaluate(()=>testWorld.state.weather),'rain');
  await snap('04-蜀峰湾公园小雨');
  if(minor>=57){
    await page.evaluate(()=>testWorld.setWeather('sunny'));
    for(const [label,file] of [['半边街游客服务','05-半边街游客服务'],['东线徒步图','06-东线登山口休息区']]){
      const people=await page.evaluate(label=>testWorld.dashuFrontageView(label),label);
      assert.ok(people>=1,label);
      await snap(file);
    }
    const ride=()=>page.evaluate(()=>testWorld.dashuRide());
    const to=(target,min=0)=>page.evaluate(([target,min])=>testWorld.dashuBusTo(target,min),[target,min]);
    await jump('dashuBus0');
    const stop=await to(0,4.3);assert.equal(stop.stop,0);
    await step(3);
    assert.match((await page.locator('#ride').textContent()),/乘坐大蜀山游园接驳/);
    assert.ok((await ride()).passengers>0);await snap('07-C口候车');
    await action();
    const boarded=await ride();
    assert.ok(boarded.aboard&&boarded.wheel&&boarded.finishes.includes('coachMoquette')&&boarded.finishes.includes('rubberDeck'),JSON.stringify(boarded));
    await page.locator('#bus-journey-toggle').click();
    const target=page.locator('#bus-journey-stops').getByRole('button',{name:'动物园南门步行口'});
    await target.click();assert.equal((await ride()).status.requestedStop,2);
    await snap('08-游园接驳车内');
    const east=await to(1);assert.equal(east.stop,1);assert.equal(east.outside,0);assert.ok(east.travel>3000);
    await step(26);assert.ok((await ride()).aboard);
    const south=await to(2);assert.equal(south.stop,2);assert.equal(south.outside,0);assert.ok(south.travel>720);
    await step(26);assert.equal((await ride()).aboard,false);
    assert.match(await page.locator('#game-toast').textContent(),/已到站.*动物园南门/s);
    const back=await to(0);assert.equal(back.stop,0);assert.equal(back.outside,0);assert.ok(back.travel>4750);
    console.log('Tour shuttle passed all three stops and the mapped western return', {east,south,back});
  }
  await jump('swanLibrary');
  assert.equal(await page.evaluate(()=>testWorld.state.outside),true);
  assert.deepEqual([...errors],[]);
  console.log('Dashu',touch?'mobile':'desktop','keyboard or touch climb',Math.round(100*(after.y-before.y))/100,'game metres',audit.views.length,'place entries');
}
