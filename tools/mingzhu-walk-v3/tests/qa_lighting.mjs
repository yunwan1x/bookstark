import assert from 'node:assert/strict';

export async function reviewLighting({page,cdp,step,snap,touch,errors,chooseFrontage,daylight}){
  const auditPlaces=['swanCivic','swanTVView','cultureDinos','feicuiLakePlaza','qingyuanLibrarySquare',
    'nanyanWestGate','luogangTerminal','luogangSouth'];
  const audit=await page.evaluate(keys=>testWorld.lightingAudit(keys),auditPlaces);
  console.log('Citywide lighting audit',JSON.stringify(audit));
  assert.ok(audit.total>8000,audit.total);
  assert.equal(Object.values(audit.byKind).reduce((sum,count)=>sum+count,0),audit.total);
  assert.equal(audit.wetSites,0);
  assert.ok(audit.byKind.underpass>45&&audit.byKind.deck>25);
  for(const [place,lamps] of Object.entries(audit.coverage))assert.ok(lamps>=2,place+' '+lamps);
  const state=()=>page.evaluate(()=>testWorld.lightState());
  const light=(kind)=>page.evaluate(kind=>testWorld.lightingDifference(kind),kind);
  const weather=async value=>{await page.evaluate(value=>testWorld.setWeather(value),value);await step(34);};
  const record=name=>snap((touch?'mobile-':'')+name);
  if(daylight){
    const visit=async key=>{
      await chooseFrontage(page,key);
      await page.evaluate(key=>testWorld.lightPlace(key,-.13),key);
      return page.evaluate(()=>testWorld.daylightState());
    };
    await weather('sunny');
    const core=await visit('roadSignSpotJunctionBeihai');
    const region=await visit('oldTownStreet');
    const street=await page.evaluate(()=>testWorld.streetPaving());
    console.log('Street paving at eye level',JSON.stringify(street));
    await record('07-淮河路·日间');
    const shadows=touch?null:await page.evaluate(()=>testWorld.facadeShadowPixels());
    if(shadows)console.log('Facade shadows on the lower view',shadows);
    await weather('dawn');
    const dawn=await page.evaluate(()=>testWorld.daylightState());
    await record('08-淮河路·清晨');
    await weather('dusk');
    const dusk=await visit('leijieSouth');
    await record('09-罍街·黄昏');
    await weather('rain');
    const lake=await visit('feicuiLakePlaza');
    await record('10-翡翠湖·雨天铺砖');
    console.log('Daylight and ground materials by use and area',{core,region,dawn,dusk,lake,shadows});
    assert.ok(core.delta<32&&core.cast>0&&core.tiles.paving>0&&core.tiles.asphalt>0,JSON.stringify(core));
    assert.ok(region.delta<32&&region.cast>0&&region.tiles.granite>0,JSON.stringify(region));
    assert.ok(street.every(sample=>sample.hits[0]?.[1]==='outdoorPavers'),JSON.stringify(street));
    assert.deepEqual(region.offset,core.offset);
    if(shadows)assert.ok(shadows.portion>.012&&shadows.mean>.25,JSON.stringify(shadows));
    assert.ok(dawn.offset[0]>0&&dawn.offset[1]<region.offset[1]&&dawn.sky[0]>0,JSON.stringify(dawn));
    assert.ok(dusk.delta<32&&dusk.cast>0&&dusk.offset[0]<0&&dusk.offset[1]<region.offset[1]&&dusk.sky[0]<0,JSON.stringify(dusk));
    assert.ok(lake.delta<32&&lake.tiles.granite>0&&lake.strength<dusk.strength,JSON.stringify(lake));
  }
  await weather('sunny');
  await page.evaluate(()=>testWorld.lightRoad(false));
  assert.equal((await state()).dark,0);
  assert.ok(!(await state()).active.some(kind=>['main','local','path','head'].includes(kind)));
  await weather('dusk');
  assert.ok((await state()).active.some(kind=>kind==='main'||kind==='local'));
  await weather('night');
  const road=await light(),roadState=await state();
  console.log('Night road lighting',road,roadState);
  assert.ok(road.bright>170&&road.mean>.075,JSON.stringify(road));
  assert.ok(roadState.fixtureCounts[0]>12&&roadState.fixtureCounts[0]<=180);
  assert.ok(roadState.active.length<=16);
  await record('01-night-road');

  if(!touch){
    const under=await page.evaluate(()=>testWorld.lightBridge(false));
    const below=await light('underpass');
    console.log('Bridge underside lighting',under,below);
    assert.equal(under.level,0);
    assert.ok((await state()).active.includes('underpass')&&below.bright>115,JSON.stringify(below));
    await record('02-under-deck');
    const over=await page.evaluate(()=>testWorld.lightBridge(true));
    const above=await light('deck'),leak=await light('underpass');
    console.log('Bridge upper lighting',over,above,leak);
    assert.ok(over.level>3&&above.bright>100&&leak.bright<20,JSON.stringify({over,above,leak}));
    await record('03-on-deck');
  }

  await weather('rain');
  await page.evaluate(()=>testWorld.lightRoad(true));
  await step(24);
  const rain=await state(),beam=await light('head');
  console.log('Wet-road headlamps',beam,rain);
  assert.ok(rain.driving&&rain.wet>.8&&rain.active[0]==='head'&&rain.active[1]==='tail');
  assert.ok(beam.bright>100&&beam.mean>.045,JSON.stringify(beam));
  await record('04-wet-headlights');
  await page.evaluate(()=>testWorld.lightRoad(false));
  assert.ok(!(await state()).driving);

  await weather('night');
  await page.evaluate(key=>testWorld.lightPlace(key,-.045),touch?'luogangTerminal':'feicuiLakePlaza');
  assert.ok((await state()).active.includes('path'));
  await record('05-park-path');
  if(!touch){
    await page.evaluate(()=>testWorld.lightPlace('swanTVView',.15));
    await record('06-swan-tv');
  }
  await chooseFrontage(page,'visit-luogangTerminalDoor');await step(3);
  if(touch){
    const use=await page.locator('#touch-ride').boundingBox();
    assert.ok(use);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:use.x+use.width/2,y:use.y+use.height/2}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else await page.keyboard.press('KeyF');
  await step(4);
  const indoors=await state();
  assert.equal(indoors.room,'visit-luogangTerminalDoor');
  assert.equal(indoors.draw,0);
  assert.deepEqual([...errors],[]);
}
