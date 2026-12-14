import assert from 'node:assert/strict';

export async function reviewCityTextures({page,step,snap,touch,errors,chooseFrontage,minor}){
  const prefix=touch?'手机-':'';
  const state=()=>page.evaluate(()=>testWorld.cityTextureState());
  const model=await page.evaluate(()=>testWorld.cityCarMaterial());
  assert.deepEqual(Object.keys(model.names).sort(),['car_interior','car_paint','car_tire','car_trim']);
  assert.ok(model.mask&&model.character!==model.names.car_paint,JSON.stringify(model));
  const sign=await page.evaluate(()=>testWorld.citySignView());
  assert.ok(sign.atlas&&sign.compiled>0&&sign.materials.includes(4)&&sign.surfaces.includes('asphalt'),JSON.stringify(sign));
  await snap(prefix+'01-路牌反光膜和沥青');
  if(minor>=60){
    assert.ok(model.weave?.includes(0)&&model.weave.includes(3)&&model.dust===1&&model.upperDust===0,JSON.stringify(model));
    assert.ok(sign.metal>0,JSON.stringify(sign));
    if(!touch){
      await page.evaluate(()=>testWorld.citySignView(true));
      await snap('22-路牌镀锌背板');
    }
  }
  if(minor>=56){
    assert.deepEqual(model.vehicle,{car_tire:1,car_headlight:2,car_taillight:2,car_paint:3,car_glass:3});
    const pavement=async (x,z,view)=>page.evaluate(args=>testWorld.laneSurfaceView(...args),[x,z,view]);
    const audits=[];
    for(const [label,x,z] of [
      ['莲花路',417,-22],['天鹅湖',-412,-3292],['合肥南站',5782,-2574],
      ['罍街',6185,-4400],['大蜀山东侧',-2388,-5431],['植物园',-1825,-9448],['老城',6142,-5493],
    ]){
      const result=await pavement(x,z,label==='莲花路'||label==='大蜀山东侧'&&!touch);
      assert.ok(result.triangles>90&&result.drains>=2&&result.arrows>=2,JSON.stringify({label,result}));
      assert.ok(result.min>.202&&result.max<.227&&Number.isInteger(result.finish),JSON.stringify(result));
      audits.push({label,...result});
      if(label==='莲花路')await snap(prefix+'11-路口导向箭头');
      if(label==='大蜀山东侧'&&!touch)await snap('12-大蜀山路口');
    }
    const reflected=await page.evaluate(()=>testWorld.cityRoadReflection());
    assert.ok(reflected.program&&reflected.facing>reflected.away+8,JSON.stringify(reflected));
    await snap(prefix+'13-夜间路牌随车灯反光');
    const vehicle=await page.evaluate(()=>testWorld.cityWetCar());
    assert.ok(vehicle.wet>.8&&vehicle.program&&vehicle.visible.car_tire===1&&vehicle.visible.car_glass===3,JSON.stringify(vehicle));
    if(minor>=58){
      const facade=await page.evaluate(()=>testWorld.facadeWeather());
      assert.ok(facade.wet>.8&&facade.ready,JSON.stringify(facade));
    }
    await snap(prefix+'14-雨天车辆细节');
    await page.evaluate(()=>testWorld.setWeather('sunny'));
    console.log('Mapped junction details, measured sign reflection and wet vehicle',JSON.stringify({audits,reflected,vehicle}));
  }
  if(minor>=58){
    const areas=[
      ['runyuanGate',230],['swanEastStreet',240],['tianmenIndustry',360],['qingyuanSouth',290],
      ['nanyanSouthD',630],['southNorthSquare',630],['luogangTerminal',660],
      ['oldTownStreet',235],['leijieGate',440],['dashuBus0',620],['westDaputou',460],
    ];
    const facades=await page.evaluate(keys=>testWorld.facadeCoverage(keys),areas);
    console.log('Mapped facade wall measurements by district',JSON.stringify(facades));
    assert.equal(facades.unmatched,0);
    assert.ok(facades.totals.every(count=>count>30),JSON.stringify(facades));
    assert.ok(facades.zones.every(zone=>zone.walls.some(count=>count>0)),JSON.stringify(facades));
    const views=touch?[
      [3,['oldTownStreet','leijieGate','swanEastStreet'],'15-沿街商业立面'],
    ]:[
      [1,['runyuanGate','swanEastStreet'],'15-住宅窗框与墙脚'],
      [2,['tianmenIndustry','yupingIndustry','shixin'],'16-厂房卷帘门与压型金属'],
      [3,['oldTownStreet','leijieGate','swanEastStreet'],'17-沿街商业立面'],
      [4,['qingyuanSouth','nanyanWestCycle','danxiaSouth'],'18-教学楼外墙'],
      [5,['swanEastStreet','southNorthSquare','oldTownStreet'],'19-办公楼玻璃幕墙'],
    ];
    for(const [style,keys,label] of views){
      let wall=null;
      for(const key of keys){
        wall=await page.evaluate(([key,style])=>testWorld.facadeView(key,style),[key,style]);
        if(wall)break;
      }
      assert.ok(wall?.programs>0&&wall.atlas,JSON.stringify({style,keys,wall}));
      await snap(prefix+label);
    }
    if(!touch){
      await page.evaluate(()=>testWorld.setWeather('night'));await step(4);
      assert.ok((await page.evaluate(()=>testWorld.facadeView('runyuanGate',1,true)))?.programs>0);
      const facade=await page.evaluate(()=>testWorld.facadeWeather());
      assert.ok(facade.dusk===1&&!facade.oldPanes,JSON.stringify(facade));
      await snap('20-夜间分户窗灯');
      await page.evaluate(()=>testWorld.setWeather('sunny'));
    }
  }
  if(minor>=60){
    await page.evaluate(()=>testWorld.streetLunch());
    await chooseFrontage(page,'feicuiDanxiaWayside');await step(3);
    const lane=await page.evaluate(()=>testWorld.cycleWayside());
    assert.ok(lane.visible&&lane.track===0&&lane.period>16,JSON.stringify(lane));
    assert.deepEqual(lane.course,[]);assert.deepEqual(lane.foot,[]);
    await snap(prefix+'23-丹霞西路骑行休息点');
    await page.evaluate(async()=>{
      const {storageKey}=await import('/city-contracts.js');
      const raw=JSON.stringify({cash:16});
      localStorage.setItem(storageKey,raw);
      window.dispatchEvent(new StorageEvent('storage',{key:storageKey,newValue:raw}));
    });
    await chooseFrontage(page,'oldTownMarketWest');await step(3);
    const market=await page.evaluate(()=>testWorld.marketPocket());
    assert.ok(market.near===138&&market.walkClear&&market.vendorClear&&market.people.length>=2,JSON.stringify(market));
    assert.ok(market.fabrics.includes(0)&&market.fabrics.includes(3),JSON.stringify(market));
    if(touch)await snap(prefix+'25-店面玻璃近景');
    const interact=async()=>{
      if(touch)await page.locator('#touch-ride').tap();
      else await page.keyboard.press('KeyF');
      await step(2);
    };
    await interact();
    assert.match((await page.evaluate(()=>testWorld.marketPocket())).prompt,/红糖冰粉/);
    await interact();
    const paid=await page.evaluate(()=>testWorld.marketPocket());
    assert.ok(paid.bag&&paid.cash===market.cash-8,JSON.stringify({market,paid}));
    await page.evaluate(()=>testWorld.marketStreetView());
    await snap(prefix+'24-淮河路冰粉摊');
    console.log('Danxia protected cycle course and Huaihe Road market',JSON.stringify({touch,lane,market,paid}));
  }
  const districts=touch?[
    ['runyuanGate','02-润园南门'],['southNorthSquare','03-合肥南站'],['botanicSouth','04-植物园'],
  ]:[
    ['runyuanGate','02-润园南门'],['mall','03-正大广场'],['swanEastStreet','04-天鹅湖东侧'],
    ['southNorthSquare','05-合肥南站'],['luogangTerminal','06-骆岗航站楼'],['leijieGate','07-罍街'],
    ['oldTownStreet','08-淮河路'],['feicuiLakePlaza','09-翡翠湖'],['dashuEast','10-大蜀山东麓'],
  ];
  const coverage=[];
  let visitorMoved=false;
  for(const [key,label] of districts){
    await chooseFrontage(page,key);await step(3);
    const first=await state();
    assert.ok(first.atlas&&first.surfaces.length,JSON.stringify({key,first}));
    if(first.visitors.length&&!visitorMoved){
      await step(74);
      const after=await state();
      visitorMoved=after.visitors.some((p,i)=>first.visitors[i]?.name===p.name&&
        Math.hypot(p.position[0]-first.visitors[i].position[0],p.position[2]-first.visitors[i].position[2])>.42);
    }
    coverage.push({key,surfaces:first.surfaces,visitors:first.visitors.length});
    if(touch&&key==='southNorthSquare'||!touch&&key==='runyuanGate')await snap(prefix+label);
  }
  assert.ok(visitorMoved,JSON.stringify(coverage));
  assert.deepEqual([...errors],[]);
  console.log('Street materials, vehicle finishes, garment masks, signs and moving visitors',JSON.stringify({touch,coverage,model}));
}
