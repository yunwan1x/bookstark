import assert from 'node:assert/strict';

export async function reviewAquatics({page,cdp,step,snap,chooseFrontage,touch,errors}){
  const state=()=>page.evaluate(()=>testWorld.aquaticsState());
  const audit=()=>page.evaluate(()=>testWorld.aquaticsAudit());
  const shot=label=>snap((touch?'手机-':'')+label);
  async function pressTouch(selector,frames){
    const box=await page.locator(selector).boundingBox();
    assert.ok(box,selector);
    const point={x:box.x+box.width/2,y:box.y+box.height/2};
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    try{if(frames)await step(frames);}
    finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  }
  async function use(){
    if(touch)await pressTouch('#touch-ride');else await page.keyboard.press('KeyF');
    await step(3);
  }
  async function hold(frames){
    if(!touch){await page.keyboard.down('KeyW');try{await step(frames);}finally{await page.keyboard.up('KeyW');}return;}
    await pressTouch('.touch-pad [data-key="KeyW"]',frames);
  }
  const pose=async(...args)=>{await page.evaluate(p=>testWorld.aquaticsPose(...p),args);await step(2);};
  for(const [key,name,isArena] of [['visit-poolSouthAccess','合肥体育中心游泳馆',true],['visit-nanyanPool','李宁体育园游泳馆',false]]){
    await chooseFrontage(page,key);await step(3);
    const outside=await state(),street=await page.evaluate(k=>testWorld.aquaticsApproach(k),key);
    console.log('Swimming hall entrance',name,JSON.stringify(street));
    assert.ok(street.clear&&street.sign&&street.flow.some(([label])=>label.includes('游泳馆')),JSON.stringify(street));
    assert.match(outside.prompt,new RegExp('进入'+name));
    if(!touch){
      await page.evaluate(k=>testWorld.aquaticsApproach(k,true),key);await step(2);await shot(isArena?'01-奥体游泳馆入口':'06-李宁游泳馆入口');
      await chooseFrontage(page,key);await step(3);
    }
    await use();assert.equal((await state()).name,name);
    await shot(isArena?'02-奥体大厅':'07-李宁大厅');
    await hold(82);
    const publicDeck=await state();assert.ok(publicDeck.position[1]<23.5&&publicDeck.position[1]>20.5,JSON.stringify(publicDeck));
    const first=await audit();
    const expected=isArena?[['竞赛池',25,50],['跳水池',21,25],['训练池',12.5,50]]:[['标准池',25,50],['戏水池',10,10]];
    assert.deepEqual(first.pools.map(p=>p.slice(0,3)),expected);
    assert.ok(first.clear&&first.pools.every(p=>!p[5]));
    assert.ok(first.visitors.some(n=>n.includes('巡视'))&&first.visitors.some(n=>n.includes('工作人员')));
    assert.equal(first.swimmers.length,isArena?6:5);
    assert.ok(first.swimmers.every(row=>row.cap==='swimCap'&&row.bones===14));
    await hold(26);const later=await audit();
    assert.ok(later.swimmers.some((row,i)=>Math.abs(row.z-first.swimmers[i].z)>1&&row.arm!==first.swimmers[i].arm));
    if(isArena){
      await pose(28.75,11,Math.PI/2);await hold(39);
      const higher=await state();assert.ok(higher.position[0]>34.0&&higher.position[3]>1.0,JSON.stringify(higher));
      await pose(34.55,-4,-Math.PI/2);assert.equal((await state()).prompt,'坐下观摩');
      await use();assert.equal((await state()).prompt,'起身');await shot('03-奥体看台竞赛池');
      await use();assert.ok((await state()).position[3]>0);
      await pose(-9.08,13.65,-2.64);await shot('04-奥体跳水区');
      await pose(39.4,21.78,Math.PI/2);await hold(42);
      const annex=await state();assert.ok(annex.position[0]>45.0&&annex.position[3]===0,JSON.stringify(annex));
      await pose(50.67,21.63,Math.PI);await shot('05-奥体训练池');
    }else{
      assert.ok((await state()).position[1]>=20.15,'the player stops at the standard-pool edge');
      await pose(-12.30,21.2,2.79);await shot('08-李宁标准池');
      await pose(20.8,5.1,Math.PI);await shot('09-李宁戏水池');
    }
    await pose(-4,30.50,-Math.PI/2);assert.match((await state()).prompt,/导览/);
    await use();assert.equal((await state()).inside,true);
    await pose(0,36.08,0);await use();assert.equal((await state()).inside,false);
    const restored=(await state()).world;
    assert.ok(Math.hypot(restored[0]-outside.world[0],restored[1]-outside.world[1])<.25,JSON.stringify(restored));
  }
  assert.deepEqual([...errors],[]);
  console.log('Both swimming halls, entrances, wet-area boundaries, moving swimmers and spectator stairs passed.',{touch});
}
