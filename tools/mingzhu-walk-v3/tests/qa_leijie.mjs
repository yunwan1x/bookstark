import assert from 'node:assert/strict';

export async function reviewLeijie({page,cdp,step,snap,touch,chooseFrontage,errors,minor}){
  const audit=await page.evaluate(()=>testWorld.leijieAudit());
  console.log('Leijie map and transport',JSON.stringify(audit));
  assert.ok(audit.keys===10&&!audit.blocked.length&&audit.markers.every(Boolean),JSON.stringify(audit));
  assert.ok(audit.cars>=10&&audit.lighting>25&&audit.signals);
  assert.ok(audit.routes.every(leg=>leg.length>2500&&leg.names.includes('水阳江路')));

  const state=()=>page.evaluate(()=>testWorld.leijieState());
  const camera=async(x,z,yaw,pitch)=>{
    await page.evaluate(args=>testWorld.poseAt(...args),[x,z,yaw,pitch]);await step(4);
  };
  const time=async minute=>{await page.evaluate(t=>testWorld.tradeClock(t),minute);await step(4);};
  const go=async key=>{await chooseFrontage(page,key);await step(6);};
  const shot=async name=>{
    await page.evaluate(()=>{document.getElementById('game-toast').hidden=true;});
    await snap((touch?'mobile-':'')+name);
  };
  const use=async()=>{
    if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');
    await step(3);
  };
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  async function move(key,frames){
    if(touch){
      const box=await page.locator('#touch-controls [data-key="'+key+'"]').boundingBox();
      assert.ok(box);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
      try{await step(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    }else{
      await page.keyboard.down(key);
      try{await step(frames);}finally{await page.keyboard.up(key);}
    }
  }

  if(!touch){
    await page.evaluate(()=>testWorld.leijieDrive());await move('KeyW',69);
    const drive=await page.evaluate(()=>testWorld.groundPose());
    assert.ok(drive.drive&&drive.z< -3497&&Math.abs(drive.y+0.10-drive.body)<.65,JSON.stringify(drive));
  }
  await time(810);await go('leijieGate');
  const day=await state();
  await time(1360);
  const night=await state();
  assert.ok(night.dark>day.dark+.35,JSON.stringify({day:day.dark,night:night.dark}));
  await camera(6331.88,-4414.82,3.7576,.13);
  await shot('01-lantern-gate');
  const entrance=(await state()).pos;
  await move('KeyW',86);
  const inside=await state();
  assert.ok(distance(entrance,inside.pos)>10&&inside.pos[1]< -4423.1,JSON.stringify(inside));
  await go('leijieNightMarket');
  const market=await state();await step(26);const afterMarket=await state();
  const a=market.people,b=afterMarket.people;
  assert.ok(a.length>=2&&a.some((p,i)=>b[i]&&distance([p[0],p[2]],[b[i][0],b[i][2]])>.45),JSON.stringify([market,afterMarket]));

  await page.evaluate(()=>testWorld.tradeWallet(50));
  await go('leijieSugar');assert.match((await state()).street,/看摊.*糖画/);
  await shot('02-sugar-stall');
  await use();assert.match((await state()).street,/购买手作糖画/);await use();
  assert.equal((await state()).wallet.cash,44);
  assert.equal((await state()).saved.marketStamps,256);
  await go('leijieCrayfish');assert.match((await state()).street,/看摊.*夜食/);
  if(!touch)await shot('03-south-market');
  await use();await use();
  assert.equal((await state()).wallet.cash,20);
  assert.equal((await state()).saved.marketStamps,768);

  if(minor>=55){
    await go('leijieSouth');await time(1215);
    await camera(6058.85,-4361.6,.90,-.04);
    const activities=new Set();
    let photo=false;
    for(let i=0;i<8;i++){
      const diners=(await state()).dining;
      assert.equal(diners.length,6);
      for(const [activity,plate] of diners){
        activities.add(activity);assert.equal(plate,activity==='用餐'||activity==='端盘');
      }
      if(!photo&&diners.filter(([activity])=>activity==='用餐').length>=3){
        await shot('06-outdoor-dining');photo=true;
      }
      await step(100);
    }
    assert.deepEqual([...activities].sort(),['往来','用餐','端盘']);
    assert.ok(photo);
  }

  await time(750);await go('leijieBronze');
  if(!touch)await shot('04-bronze-square');
  await camera(6209.6,-4727.56,Math.PI,-.02);
  assert.equal((await state()).reading,'龙耳罍');await use();
  assert.match(await page.locator('#game-toast').innerText(),/龙耳罍.*古代/s);

  await go('leijiePark');
  if(!touch)await shot('05-park');
  await camera(6243,-4157.95,Math.PI,-.035);
  assert.match((await state()).street,/长椅/);await use();
  assert.ok((await state()).seated);await use();
  assert.equal((await state()).seated,false);
  await go('leijieParkBike');await use();
  const bicycle=await state();
  assert.ok(bicycle.riding);
  await move('KeyW',8);assert.ok(distance(bicycle.pos,(await state()).pos)>.12);
  await move('KeyS',13);
  await use();
  assert.equal((await state()).riding,false,await page.locator('#game-toast').innerText());
  assert.match(await page.locator('#game-toast').innerText(),/已归还共享单车/);
  await go('taxiLeijie');
  if(touch){await page.locator('#menu-toggle').tap();await page.locator('#taxi-btn').tap();}
  else await page.keyboard.press('KeyT');
  assert.match(await page.locator('#taxi-origin').textContent(),/罍街南区水阳江路/);
  await page.locator('#taxi-destination').selectOption('taxiSouth');await step(2);
  assert.match(await page.locator('#taxi-summary').textContent(),/首次免车费/);
  assert.deepEqual([...errors],[]);
  console.log('Mapped streets, local taxi, market sales, lighting, plaza, park and bicycle passed',{touch});
}
