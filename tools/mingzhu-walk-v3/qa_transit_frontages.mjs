import assert from 'node:assert/strict';

export async function reviewTransitFrontages({page,step,snap,touch,errors,chooseFrontage}){
  const state=()=>page.evaluate(()=>testWorld.transitScene());
  const go=async key=>{await chooseFrontage(page,key);await step(2);};
  const pose=args=>page.evaluate(args=>testWorld.southRoom(...args),args);
  const shot=name=>snap((touch?'手机-':'')+name);
  async function use(){
    if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');
    await step(2);
  }
  async function moveProof(sample,match){
    const people=s=>s.people.filter(([name])=>match.test(name));
    assert.ok(people(sample).length>0,JSON.stringify(sample));
    await step(40);
    const next=people(await state());
    assert.ok(next.some(([,pos],i)=>{
      const old=people(sample)[i]?.[1];return old&&Math.hypot(pos[0]-old[0],pos[2]-old[2])>.26;
    }),JSON.stringify({sample,next}));
  }

  await go('southNorthSquare');
  const north=await state();
  assert.ok(north.meshes.some(name=>name.startsWith('合肥南站 · 北广场 · 纹理 2'))&&north.people.some(([name])=>name.includes('北广场')),JSON.stringify(north));
  await moveProof(north,/北广场/);
  if(!touch){
    assert.ok(await page.evaluate(()=>testWorld.frontageLook('北广场 · 换乘 ·')));
    await shot('01-北广场换乘');
    await go('southSouthSquare');
    const south=await state();
    assert.ok(south.meshes.some(name=>name.startsWith('合肥南站 · 南广场 · 纹理 2'))&&south.people.some(([name])=>name.includes('南广场')),JSON.stringify(south));
    await go('visit-southRailSouthDoor');await use();
    assert.equal((await page.evaluate(()=>testWorld.southState())).inside,'visit-southRailSouthDoor');
    await pose([0,38.55,0]);await use();
    assert.ok(!(await page.evaluate(()=>testWorld.southState())).inside);
    await go('swanEastMetro');
    const swan=await state();
    assert.ok(swan.meshes.some(name=>name.startsWith('天鹅湖东站')&&name.includes('地面进站导向')),JSON.stringify(swan));
    assert.ok(swan.people.filter(([name])=>name.startsWith('地铁口')).length>=2,JSON.stringify(swan));
  }
  await go('southRailMetro');
  const portal=await state();
  assert.ok(portal.meshes.some(name=>name.includes('合肥南站 A 口 · 地面进站导向')),JSON.stringify(portal.meshes));
  await moveProof(portal,/地铁口/);
  await go('visit-southRailNorthDoor');await use();
  assert.equal((await page.evaluate(()=>testWorld.southState())).inside,'visit-southRailNorthDoor');
  await pose([0,21.0,Math.PI]);await use();
  assert.ok((await page.evaluate(()=>testWorld.southState())).state.screened);
  await pose([-24.2,-16.7,-2.47,4.72]);
  const lounge=await state();
  assert.ok(lounge.meshes.includes('二层候车厅 · 饮水与行李整理')&&lounge.people.filter(([name])=>name.includes('入座旅客')).length>=2,JSON.stringify(lounge));
  if(touch)await shot('02-二层候车厅');
  await pose([22.9,10.15,Math.PI,-3.65]);await use();
  assert.ok((await page.evaluate(()=>testWorld.southState())).metro);

  await go('visit-luogangTerminalDoor');
  const apron=await state();
  assert.ok(apron.meshes.includes('旧航站楼 · 入馆等候与导览')&&apron.people.some(([name])=>name.startsWith('旧航站楼')),JSON.stringify(apron));
  await use();const airport=await state();
  assert.ok(airport.air&&airport.meshes.includes('航站楼 · 展陈与模拟登机分流'),JSON.stringify(airport));
  assert.ok(airport.people.some(([name])=>name.startsWith('航站楼')),JSON.stringify(airport));
  if(!touch)await shot('03-旧航站楼展陈和候机分流');

  assert.deepEqual([...errors],[]);
  console.log('Verified forecourts, moving street and entrance passengers, travel through the station doors, indoor services and metro transfer.',{touch});
}
