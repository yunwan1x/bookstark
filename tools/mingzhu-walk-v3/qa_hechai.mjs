import assert from 'node:assert/strict';

export async function reviewHechai({page,step,snap,touch,errors,chooseFrontage}){
  const prefix=touch?'手机-':'',state=()=>page.evaluate(()=>testWorld.hechaiState());
  const street=await page.evaluate(()=>testWorld.hechaiStreet());
  const selected=process.env.MZ_QA_SHOTS?.split(',');
  const advance=count=>page.evaluate(n=>testWorld.venueAdvance(n),count);
  const inspect=()=>page.evaluate(()=>testWorld.hechaiInterior());
  const look=(x,z,pitch)=>page.evaluate(args=>testWorld.venueLook(...args),[x,z,pitch]);
  const walk=points=>page.evaluate(points=>testWorld.venueWalk(points),points);
  const shot=async name=>{
    const file=prefix+name;
    if(process.env.MZ_QA_NO_SHOTS==='1'||selected&&!selected.includes(file))return;
    await step(1);await snap(file);
  };
  const go=async key=>{
    if(touch){
      await page.locator('#menu-toggle').tap({force:true});
      await page.locator('#place').selectOption(key);
      await page.locator('#go').tap({force:true});
    }else await chooseFrontage(page,key);
    await advance(3);
  };
  const use=async()=>{
    if(touch)await page.locator('#touch-ride').tap({force:true});
    else await page.keyboard.press('KeyF');
    await advance(2);
  };
  if(process.env.MZ_HECHAI_AUDIT==='1'){
    console.log(JSON.stringify(street));
    return;
  }
  assert.deepEqual(Object.keys(street.connections),['hechaiAppliances','hechaiArt']);
  assert.ok(street.anchors.length===2&&street.routes.length>=4&&street.samples>250,JSON.stringify(street));
  assert.deepEqual(street.blocked,[]);
  await page.evaluate(()=>testWorld.setWeather('sunny'));
  await go('hechaiHallGuide');await shot('01-园区导览牌');
  if(!touch){
    await go('hechaiNorthPortal');
    const {walk:route,arrival}=street.connections.hechaiAppliances;
    await walk(route.slice(1));
    const arrived=await state();
    assert.ok(Math.hypot(arrived.world[0]-arrival[0],arrived.world[1]-arrival[1])<.35,JSON.stringify(arrived));
  }
  for(const [key,title] of [['hechaiAppliances','02-家电故事馆水院'],['hechaiArt','07-当代美术馆入口']]){
    const dest='visit-'+key;
    await go(dest);
    const {world,prompt}=await state();
    assert.match(prompt,/进入合肥/);
    if(!selected||selected.includes(prefix+title)){
      await page.evaluate(key=>testWorld.hechaiExterior(key),key);await shot(title);await go(dest);
    }
    await use();
    const inside=await state();
    assert.ok(inside.inside&&inside.key===dest,JSON.stringify(inside));
    const foyer=await inspect();
    assert.ok(foyer.visitors.length>=8&&foyer.visitors.some(p=>p[0].includes('参观者')));
    if(!touch){
      const guests=await page.evaluate(()=>testWorld.hechaiVisitors(620));
      assert.deepEqual(guests.blocked,[]);
      assert.ok(guests.samples>=150&&guests.states.includes('走动')&&guests.states.length>=4,JSON.stringify(guests));
    }
    if(key==='hechaiAppliances'){
      assert.ok(foyer.finishes.includes('brick')&&foyer.finishes.includes('conveyorRubber')&&foyer.finishes.includes('wood'));
      assert.equal(foyer.objects['输送线 · 装配托盘'].length,6);
      await look(0,17,.085);await shot('03-家电智造门厅');
      await walk([[0,18.6]]);
      assert.equal((await state()).level,.56);
      await walk([[-12.90,15.4],[-12.90,5.51]]);
      const tv=await state();
      assert.ok(tv.level>.88&&tv.prompt==='打开老电视',JSON.stringify(tv));
      const before=await inspect();
      await use();assert.match((await state()).note,/晚间天气/);
      await use();assert.match((await state()).note,/厂区纪事/);
      const after=await inspect();
      assert.ok(after.objects['显像管电视 · 可切换画面'][0].texture>before.objects['显像管电视 · 可切换画面'][0].texture);
      await walk([[-12.90,8.32]]);
      await look(-12.26,4.17,-.11);await shot('04-旧客厅与显像管电视');
      await walk([[-12.90,15.25],[0,15.5],[8.91,12.4],[8.91,10.55]]);
      assert.equal((await state()).prompt,'查看维修铺');
      await look(10.74,7.27,.018);await shot('05-情景老街与维修铺');
      await walk([[4.91,10.7],[3.27,3.97],[0,-8.24]]);
      assert.equal((await state()).prompt,'启动装配线演示');
      await use();const start=await inspect();await advance(48);const moving=await inspect();
      assert.ok(Math.abs(start.objects['输送线 · 装配托盘'][0].at[0]-moving.objects['输送线 · 装配托盘'][0].at[0])>1.5);
      await look(1.25,-11.2,-.08);await shot('06-无线电厂装配线');
      await use();const paused=await inspect();await advance(30);
      assert.deepEqual((await inspect()).objects['输送线 · 装配托盘'],paused.objects['输送线 · 装配托盘']);
    }else{
      assert.ok(foyer.finishes.includes('whitewashedBrick')&&foyer.objects['白砖大穹顶'].length===1);
      assert.ok(foyer.objects['层影 · 悬挂钢板装置'].length===1);
      await look(0,-6,.21);await shot('08-白砖穹顶与光影装置');
      await walk([[0,8.15]]);
      await use();assert.match((await state()).note,/层影/);
      await walk([[4.89,8.55],[7.23,8.55]]);
      assert.equal((await state()).prompt,'坐下看展');
      await use();assert.ok((await state()).seated);
      await look(.3,2.77,.13);await shot('09-坐下看展');
      await use();assert.equal((await state()).seated,false);
      await walk([[4.75,8.57],[4.84,-12.41],[0,-15.22]]);
      await use();assert.match((await state()).note,/厂房构件/);
      await walk([[4.81,-12.2],[4.82,8.42],[0,12.93]]);
    }
    await walk([[0,inside.position[1]]]);
    await use();
    const outside=await state();
    assert.equal(outside.inside,false);
    assert.ok(Math.hypot(outside.world[0]-world[0],outside.world[1]-world[1])<.15);
    console.log(dest,JSON.stringify({touch,visitors:foyer.visitors.length,finishes:foyer.finishes}));
  }
  assert.deepEqual([...errors],[]);
  console.log('Hechai street',JSON.stringify({touch,samples:street.samples,signposts:street.anchors.length,routes:street.routes.length}));
}
