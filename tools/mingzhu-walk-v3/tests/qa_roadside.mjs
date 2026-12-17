import assert from 'node:assert/strict';
import {readCareer,transact} from '../src/gameplay/city-contracts.js';
import {roadsideCooldown,roadsideSites} from '../src/roads/roadside-sites.js';

function checkWallet(){
  const start=readCareer(JSON.stringify({cash:30,taxiRides:3,rides:1,marketStamps:65,job:{mode:'fare',index:1,step:'dropoff'}}));
  const at=1796942500000,action={kind:'roadside-clear',site:'runyuan',at};
  const completed=transact(start,action);
  assert.equal(completed.cash,66);
  assert.equal(completed.roadsideAssists,1);
  assert.deepEqual(completed.job,start.job);
  assert.equal(readCareer(JSON.stringify(completed)).roadsideTimes.runyuan,at);
  assert.equal(transact(completed,action),null);
  assert.equal(transact(completed,{...action,at:at+roadsideCooldown-1}),null);
  assert.equal(transact(completed,{...action,at:at+roadsideCooldown}).roadsideAssists,2);
  assert.equal(transact(completed,{...action,site:'anything'}),null);
}

export async function reviewRoadside({page,cdp,step,snap,touch,errors,chooseFrontage}){
  checkWallet();
  const snapshot=await page.evaluate(()=>testWorld.roadsideAudit());
  console.log('Roadside sites and mapped traffic legs',JSON.stringify(snapshot));
  assert.deepEqual(snapshot.sites.map(site=>site.id),roadsideSites.map(site=>site.id));
  assert.equal(snapshot.options.length,snapshot.sites.length);
  assert.equal(new Set(snapshot.sites.map(s=>s.kind)).size,3);
  assert.ok(snapshot.sites.every(s=>s.clear&&s.approach>=64&&s.merge>=43&&s.endGap<.12));

  const state=()=>page.evaluate(()=>testWorld.roadsideState());
  const go=async key=>{await chooseFrontage(page,key);await step(4);};
  const interact=async()=>{
    if(touch)await page.locator('#touch-ride').tap();
    else await page.keyboard.press('KeyF');
    await step(5);
  };
  const phaseRun=(phase,frames)=>page.evaluate(([p,n])=>testWorld.roadsideAdvance(n,p),[phase,frames]);
  async function forward(frames){
    if(touch){
      const box=await page.locator('#touch-controls [data-key="KeyW"]').boundingBox();
      assert.ok(box);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
      try{await step(frames);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    }else{
      await page.keyboard.down('KeyW');
      try{await step(frames);}finally{await page.keyboard.up('KeyW');}
    }
    await step(14);
  }
  async function to(which,prompt){
    const metres=await page.evaluate(key=>testWorld.roadsideAim(key),which);
    const frames=Math.max(7,Math.round((metres-1.41)*8)+3);
    await forward(frames);
    const p=await state();
    assert.match(p.prompt,prompt,JSON.stringify(p));
  }
  const photo=async name=>{
    await page.evaluate(()=>{document.getElementById('game-toast').hidden=true;});
    await snap((touch?'mobile-':'')+name);
  };

  await page.evaluate(()=>testWorld.roadsideWallet(31));
  await go('roadside-runyuan');
  const witness=await state();
  assert.ok(witness.phase==='waiting'&&witness.kind==='tyre'&&witness.props);
  await to('owner',/询问故障车车主/);
  if(touch)await photo('01-driver');
  await interact();
  const called=await state();
  assert.equal(called.phase,'called',JSON.stringify(called));
  assert.equal(called.wallet.cash,31);
  assert.match(await page.locator('#dispatch-hud-title').textContent(),/轮胎故障/);
  let approach=await phaseRun('called',100);
  assert.ok(approach.run>called.run+7,JSON.stringify(approach));
  for(let i=0;i<8&&approach.phase==='called';i++)approach=await phaseRun('called',144);
  assert.equal(approach.phase,'fetch',JSON.stringify(approach));
  assert.ok(Math.hypot(called.van.x-approach.van.x,called.van.z-approach.van.z)>62);
  console.log('Patrol arrived',approach.van.x,approach.van.z);

  await to('tools',/提起换胎工具箱/);
  await interact();
  assert.ok((await state()).box);
  await to('work',/把工具交给巡修师傅/);
  assert.equal((await state()).wallet.cash,31);
  await interact();
  assert.equal((await state()).phase,'repair');
  const repair=await phaseRun('repair',25);
  assert.equal(repair.wallet.cash,31);
  if(!touch){await page.evaluate(()=>testWorld.roadsideLook('runyuan',8.2,3.7,-1));await photo('02-on-site-repair');}
  const finished=await phaseRun('repair',95);
  assert.equal(finished.phase,'leaving',JSON.stringify(finished));
  assert.equal(finished.wallet.cash,67);
  assert.equal(finished.wallet.roadsideAssists,1);
  assert.equal(finished.raw.marketStamps,65);
  assert.equal(finished.raw.taxiRides,2);
  assert.equal(finished.raw.job.step,'pickup');
  assert.ok(finished.raw.roadsideTimes.runyuan);
  let exit=await phaseRun('leaving',120),moved=exit.trace.some(([car])=>car>5);
  for(let i=0;i<9&&exit.phase==='leaving';i++){
    exit=await phaseRun('leaving',132);moved||=exit.trace.some(([car])=>car>5);
  }
  assert.ok(moved&&exit.phase===undefined,JSON.stringify(exit));

  await go('roadside-runyuan');
  assert.equal((await state()).phase,undefined);
  await go('roadside-leijie');
  assert.ok((await state()).site==='leijie'&&(await state()).phase==='waiting');
  if(!touch){
    await page.evaluate(()=>testWorld.setWeather('night'));await step(5);
    await page.evaluate(()=>testWorld.roadsideLook('leijie',8.0,5.45,-.7));
    await photo('03-leijie-night');
    const approaches=await page.evaluate(()=>testWorld.roadsideOtherApproaches());
    console.log('Patrol arrivals at the other districts',JSON.stringify(approaches));
    assert.ok(approaches.length===roadsideSites.length-1&&approaches.every(site=>site.phase==='fetch'&&site.gap<.12&&
      site.hot===(site.kind!=='tyre')&&site.steam===(site.kind==='heat')),JSON.stringify(approaches));
  }
  if(touch){await page.locator('#menu-toggle').tap();await page.locator('#dispatch-btn').tap();}
  else await page.keyboard.press('KeyJ');
  assert.match(await page.locator('#dispatch-count').textContent(),/救援 1 次/);
  assert.deepEqual([...errors],[]);
  console.log('Discovered, requested, carried, repaired, merged and saved',JSON.stringify({touch,cash:finished.wallet.cash,sites:snapshot.sites.length}));
}
