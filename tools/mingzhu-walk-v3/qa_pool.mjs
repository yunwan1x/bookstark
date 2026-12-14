import assert from 'node:assert/strict';

export async function reviewPool({page,cdp,step,snap,chooseFrontage,touch,errors}){
  const state=()=>page.evaluate(()=>testWorld.poolState());
  const go=async key=>{await chooseFrontage(page,key);await step(3);};
  const record=name=>snap((touch?'mobile-':'')+name);
  const activate=async button=>{if(touch)await button.tap();else await button.click();};
  const use=async()=>{
    if(touch)await activate(page.locator('#touch-ride'));
    else await page.keyboard.press('KeyF');
    await step(3);
  };
  const hold=async frames=>{
    if(!touch){
      await page.keyboard.down('KeyW');
      try{await step(frames);}finally{await page.keyboard.up('KeyW');}
      return;
    }
    const box=await page.locator('.touch-pad [data-key="KeyW"]').boundingBox();
    assert.ok(box);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
    try{await step(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  };
  const advanceBus=target=>page.evaluate(i=>testWorld.poolTransitTo(i),target);
  const audit=await page.evaluate(()=>testWorld.poolAudit());
  console.log('2002 interchanges',JSON.stringify(audit));
  assert.equal(audit.stops.length,13);
  assert.ok(audit.stops.every(s=>s.arrival&&s.rear),JSON.stringify(audit.stops));
  assert.equal(audit.shops.length,9);
  assert.ok(audit.shops.every(s=>s.door),JSON.stringify(audit.shops));
  assert.equal(audit.estate.length,4);
  assert.ok(audit.estate.every(([,buildings,clear])=>buildings>=4&&clear),JSON.stringify(audit.estate));
  assert.ok(audit.signals>=2);
  await page.evaluate(()=>testWorld.setWeather('sunny'));
  if(!touch){
    await go('pool-golden');
    const gate=await state();assert.ok(gate.people>=3&&gate.dogs>0);
    await record('01-金色池塘西门');
    await hold(56);
    const yard=await state();assert.ok(Math.hypot(gate.x-yard.x,gate.z-yard.z)>4);
  }

  await go('botMetro-science-2');
  await use();assert.equal((await state()).metro,true);
  assert.equal(await page.evaluate(()=>metroProbe.state().station),'科学大道');
  await page.evaluate(()=>metroProbe.look(-45.1,0,0,Math.PI));await step(2);
  await use();assert.equal((await state()).metro,false);
  const station=audit.stops[0],offset=await state();
  assert.ok(Math.hypot(offset.x-station.x,offset.z-station.z)<34);
  for(let i=0;i<9;i++){
    const p=await state(),distance=Math.hypot(p.x-station.x,p.z-station.z);
    if(distance<4.9)break;
    await page.evaluate(({x,z})=>testWorld.poolFace(x,z),station);
    await hold(distance>7?24:12);
  }
  let here=await state();
  assert.ok(Math.hypot(here.x-station.x,here.z-station.z)<5.1,JSON.stringify({here,station}));
  assert.match(here.prompt,/候车|乘坐|乘客/);
  if(here.bus.stop===0&&here.bus.held>10)await step(Math.ceil((12.1-here.bus.held)/.05));
  if((await state()).bus.stop!==0)await use();
  if((await state()).bus.stop!==0){const ready=await advanceBus(0);assert.equal(ready.status.stop,0,JSON.stringify(ready));}
  here=await state();
  if(here.bus.held<3.2)await step(Math.ceil((3.2-here.bus.held)/.05));
  const before=await state();await step(17);const after=await state();
  assert.ok(after.flow.some(([id,x,y,z])=>before.flow.some(([prior,X,Y,Z])=>prior===id&&Math.hypot(x-X,y-Y,z-Z)>.15)));
  await record('02-科学大道候车');
  await use();assert.equal((await state()).aboard,true);
  await activate(page.locator('#bus-journey-toggle'));
  const menu=page.locator('#bus-journey-stops');assert.ok(await menu.isVisible());
  await activate(menu.getByRole('button',{name:'金色池塘西区东门（植物园南门）',exact:true}));
  assert.equal((await state()).bus.requestedStop,6);
  await record('03-2002路车厢');
  await step(192);
  assert.ok((await state()).bus.d>1,'the occupied bus should pull away from C exit');
  const outbound=await advanceBus(6);
  assert.deepEqual(outbound.visits,[1,2,3,4,5,6]);assert.deepEqual(outbound.outside,[]);assert.deepEqual(outbound.wet,[]);
  assert.ok(outbound.total>1700&&outbound.total<2300,JSON.stringify(outbound));
  await step(24);assert.equal((await state()).aboard,false);
  const terminus=audit.stops[6],arrived=await state();
  assert.ok(Math.hypot(arrived.x-terminus.x,arrived.z-terminus.z)<6,JSON.stringify(arrived));
  await record('04-植物园南门下车');
  const inbound=await advanceBus(0);
  assert.deepEqual(inbound.visits,[7,8,9,10,11,12,0]);assert.deepEqual(inbound.outside,[]);assert.deepEqual(inbound.wet,[]);

  await go('poolGoldenShops');
  await record('05-社岗路沿街店铺');
  const shop=await page.evaluate(()=>testWorld.poolAtShop('三刻咖啡'));
  assert.match((await state()).prompt,/进入三刻咖啡/);
  await use();assert.equal((await state()).room,'三刻咖啡');
  await record('06-社区咖啡店');
  await use();assert.equal((await state()).room,'');
  if(!touch){
    const sample=await page.evaluate(async id=>{
      const result=testWorld.setShopShot(id,'enter',.05,2.9);
      return {...result,name:testWorld.activeRetail.find(p=>p.id===id)?.name};
    },shop);
    assert.ok(sample.active&&sample.phase==='enter'&&sample.open>.32,JSON.stringify(sample));
  }
  assert.deepEqual([...errors],[]);
  console.log('Passed metro, complete 2002 round trip, physical transfer, residents and shops.',{touch,metres:Math.round(outbound.total+inbound.total)});
}
