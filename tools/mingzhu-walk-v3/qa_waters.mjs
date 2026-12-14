import assert from 'node:assert/strict';

export async function reviewWater({page,step,snap,touch,errors,chooseFrontage}){
  const audit=await page.evaluate(()=>testWorld.waterInventory());
  console.log('Lake polygons, shore fields and seats',JSON.stringify(audit));
  const names=[...new Set(audit.bodies.map(d=>d.name))];
  for(const landmark of ['天鹅湖','翡翠湖','南艳湖','骆岗公园','董铺水库']){
    assert.ok(names.some(name=>name.startsWith(landmark)),JSON.stringify(names));
  }
  assert.ok(audit.bodies.length>=7&&audit.bodies.every(b=>b.samples>50));
  assert.ok(audit.bodies.find(b=>b.name.includes('天鹅湖')).holes>0);
  assert.deepEqual(audit.water,[true,false]);
  assert.ok(audit.seats.length>=4);
  const state=()=>page.evaluate(()=>testWorld.waterNight());
  const screenshot=name=>snap((touch?'mobile-':'')+name);
  const view=(key,pitch)=>page.evaluate(([key,pitch])=>testWorld.waterView(key,pitch),[key,pitch]);
  const setWeather=weather=>page.evaluate(weather=>testWorld.setWeather(weather),weather);
  function hasReflection(s,name){
    assert.match(s.name??'',name);
    assert.ok(s.weight>=.90&&s.mirror>0,JSON.stringify(s));
  }

  await setWeather('sunny');
  const mirrors=[];
  for(const [key,landmark] of [['swanNorth','天鹅湖'],['feicuiLakePlaza','翡翠湖'],
    ['nanyanEgret','南艳湖'],['luogangBegonia','骆岗公园'],['botanic-bonsai','董铺水库']]){
    const row=await page.evaluate(key=>testWorld.mirrorCoverage(key),key);
    mirrors.push(row);
    assert.ok(row.active?.startsWith(landmark)&&row.coverage>.995,JSON.stringify(row));
  }
  const fallback=await page.evaluate(()=>testWorld.emptyReservoirMirror());
  console.log('Five lake mirrors and empty-buffer recovery',JSON.stringify({mirrors,fallback}));
  assert.ok(fallback.key.startsWith('董铺水库')&&fallback.mirrored>30&&fallback.replaced===0,JSON.stringify(fallback));
  assert.ok(fallback.cropped===1&&fallback.step<4.1&&fallback.field>150000,JSON.stringify(fallback));
  await screenshot('08-植物园水岸与倒影');
  await view('botanic-shore',-.08);
  const reeds=await page.evaluate(()=>testWorld.shoreReeds());
  assert.ok(reeds.visible&&reeds.count>=3&&reeds.sway,JSON.stringify(reeds));
  await screenshot('09-植物园湖滨步道');
  await view('swanNorth',-.065);
  const clear=await state();
  hasReflection(clear,/天鹅湖/);
  assert.equal(clear.facade,0);
  if(!touch)await screenshot('01-swan-day');
  const turned=await page.evaluate(()=>testWorld.waterTurn(.24));
  assert.ok(turned.mirror>clear.mirror&&Math.abs(turned.yaw-clear.yaw)>.20,JSON.stringify(turned));
  await setWeather('night');await view('swanNorth',-.055);
  const night=await state();
  hasReflection(night,/天鹅湖/);
  assert.ok(night.facade>.85&&night.shell>.20&&night.mirror>clear.mirror,JSON.stringify(night));
  const change=await page.evaluate(()=>testWorld.waterMeasure());
  console.log('Reflected skyline versus sky fallback',JSON.stringify(change));
  assert.ok(change.changed>.015&&change.mean>.14,JSON.stringify(change));
  await screenshot('02-swan-night');
  if(!touch){
    await view('swanTVView',.22);await screenshot('03-broadcast-centre');
    await view('swanBeach',-.025);hasReflection(await state(),/天鹅湖/);
    await screenshot('04-swan-south');
  }

  const bench=await page.evaluate(()=>testWorld.waterBench());
  assert.ok(bench.clear,JSON.stringify(bench));
  assert.match(bench.prompt??'',/坐在/);
  const use=async()=>{
    if(touch)await page.locator('#touch-ride').tap();
    else await page.keyboard.press('KeyF');
    await step(2);
  };
  await use();assert.ok((await state()).bench);
  await use();assert.equal((await state()).bench,null);

  await setWeather('rain');await step(31);
  await view('feicuiLakePlaza',-.105);const rainy=await state();
  hasReflection(rainy,/翡翠湖/);
  assert.ok(rainy.rain>.94,JSON.stringify(rainy));
  await screenshot('05-feicui-rain');
  if(!touch){
    await setWeather('dusk');await step(29);await view('nanyanEgret',-.09);
    hasReflection(await state(),/南艳湖/);await screenshot('06-nanyan-dusk');
    await view('luogangBegonia',-.09);
    hasReflection(await state(),/骆岗公园/);await screenshot('07-luogang-bay');
    const bay=await page.evaluate(()=>testWorld.bayView());
    assert.ok(bay.clear&&bay.waterHeading&&bay.lookout&&bay.treesClear,JSON.stringify(bay));
    await chooseFrontage(page,'visit-luogangTerminalDoor');await step(3);
    await use();assert.equal((await state()).room,'visit-luogangTerminalDoor');
    assert.ok(!(await state()).name);
  }
  assert.deepEqual([...errors],[]);
}
