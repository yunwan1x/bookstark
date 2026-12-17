import assert from 'node:assert/strict';

export async function reviewCity({page,step,snap,chooseFrontage,touch,errors}){
  const go=async key=>{await chooseFrontage(page,key);await step(2);};
  const move=async(key,n)=>{await page.keyboard.down(key);try{await step(n);}finally{await page.keyboard.up(key);}};
  const state=()=>page.evaluate(()=>testWorld.localState());
  const shoot=async()=>{if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');await step(2);};
  if(!touch){
    const keys=await page.locator('#place option').evaluateAll(nodes=>nodes.map(n=>n.value));
    const totals={},failures=[];let rooms=0;
    for(let i=0;i<keys.length;i+=42){
      const chunk=await page.evaluate(keys=>testWorld.visitChunk(keys),keys.slice(i,i+42));
      for(const [key,ok,kind,inside,details] of chunk){if(!ok)failures.push({key,details});totals[kind]=(totals[kind]??0)+1;if(inside)rooms++;}
    }
    assert.deepEqual(failures,[]);assert.ok(Object.keys(totals).length>=10);assert.equal(rooms,10);
    const furniture=await page.evaluate(()=>testWorld.checkFurniture());
    assert.ok(furniture.closest>3.0,JSON.stringify(furniture));assert.equal(furniture.groups.length,9);assert.ok(furniture.groups.every(v=>v>0));
    assert.ok(furniture.allIndexed);console.log('All destinations',keys.length,{totals,rooms,furniture});
    await go('jinzhaiMain');await page.evaluate(()=>testWorld.lookAhead());await step(2);
    const onBridge=await state();assert.ok(onBridge.elev>4);await snap('01-金寨路高架-桥面');
    await move('KeyW',35);
    const advanced=await state();assert.ok(Math.hypot(onBridge.x-advanced.x,onBridge.z-advanced.z)>1);assert.ok(advanced.elev>4);
    await go('fanhuaGirder');await page.evaluate(()=>testWorld.lookAhead());await step(2);
    assert.ok((await state()).elev<1);await snap('02-繁华大道-桥下');
    await go('arenaHallDoor');await page.evaluate(()=>testWorld.lookAhead());await step(2);await snap('03-奥体中心-连桥');
    await move('KeyW',27);const portal=await state();assert.equal(portal.prompt,'进入体育馆',JSON.stringify(portal));await shoot();
    assert.equal((await state()).mode,'奥体中心体育馆');
  }else{
    await page.locator('#menu-toggle').tap();await page.locator('#place-search').fill('篮球训练场');
    assert.equal(await page.locator('#place-matches button').count(),1);
    await page.locator('#place-matches button').tap();await step(3);
    assert.equal((await state()).mode,'奥体中心体育馆');
  }
  await snap(touch?'06-奥体训练馆-手机':'04-奥体训练馆-入场');
  if(touch){
    const btn=page.locator('[data-key="KeyW"]').first();const {x,y,width,height}=await btn.boundingBox();
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+width/2,y:y+height/2}]});
    await step(19);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else await move('KeyW',19);
  assert.equal((await state()).action,'投篮 F');
  await shoot();await shoot();await step(43);
  let s=await state();assert.equal(s.ball.attempts,1);assert.equal(s.ball.points,2);assert.equal(s.ball.ball,false);
  if(!touch){
    await move('KeyQ',12);await shoot();await step(45);
    s=await state();assert.equal(s.ball.attempts,2);assert.equal(s.ball.points,2);
    await page.evaluate(()=>testWorld.faceBoard());await step();await snap('05-奥体训练馆-记分牌');
    await go('olympicHallInside');await shoot();
    s=await state();assert.ok(s.outside&&s.elev>4);await go('mingzhuPrimaryHallPreview');
    assert.equal((await state()).mode,'室内运动场预览');await shoot();assert.ok((await state()).outside);
    for(const [type,label] of [[0,'水岸步道'],[2,'校园'],[3,'工业区'],[5,'商业街'],[6,'住宅区'],[7,'公园']]){
      await page.evaluate(type=>testWorld.furnitureView(type),type);await step(2);await snap('街旁-'+label);
      assert.ok((await state()).visible>0);
    }
  }
  assert.deepEqual([...errors],[]);
}
