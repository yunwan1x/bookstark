import assert from 'node:assert/strict';

export async function reviewOldTownVenues({page,cdp,step,snap,chooseFrontage,touch,errors}){
  const prefix=touch?'手机-':'',state=()=>page.evaluate(()=>testWorld.heritageState());
  const access=await page.evaluate(()=>testWorld.heritageAccess());
  const advance=n=>page.evaluate(n=>testWorld.venueAdvance(n),n);
  const walk=steps=>page.evaluate(steps=>testWorld.venueWalk(steps),steps);
  const room=n=>page.evaluate(n=>testWorld.heritageRoom(n),n);
  const aim=(x,z,pitch=0)=>page.evaluate(args=>testWorld.venueLook(...args),[x,z,pitch]);
  const pose=(x,z,yaw)=>page.evaluate(args=>testWorld.poseAt(...args),[x,z,yaw]);
  const go=async key=>{await chooseFrontage(page,key);await advance(2);};
  const shoot=async(name,x,z,pitch)=>{
    const file=prefix+name, selected=process.env.MZ_QA_SHOTS?.split(',');
    if(process.env.MZ_QA_NO_SHOTS==='1'||selected&&!selected.includes(file))return;
    await aim(x,z,pitch);await step(1);await snap(file);
  };
  const press=async word=>{
    assert.match((await state()).prompt,new RegExp(word));
    if(touch){
      const box=await page.locator('#touch-ride').boundingBox();assert.ok(box);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width*.5,y:box.y+box.height*.5}]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }else await page.keyboard.press('KeyF');
    await advance(2);return state();
  };
  console.log('Old town entrance routes',JSON.stringify({arrivals:access.arrivals,samples:access.samples}));
  if(process.env.MZ_HERITAGE_AUDIT==='1')return;
  assert.ok(Object.values(access.arrivals).every(Boolean));
  assert.ok(access.samples.templeSteps.maxLevel>1.98);
  assert.ok(access.samples.museumWalk.total>=85);
  for(const [key,data] of Object.entries(access.samples))assert.deepEqual(data.blocked,[],key);
  await page.evaluate(()=>testWorld.setWeather('sunny'));
  const visitors={};
  for(const key of ['Li','Mingjiao','Sanguo']){
    const id='visit-oldTown'+key,arrival=access.arrivals[key].slice(0,2);
    if(key==='Li'){
      await go('oldTownLi');
      await shoot('01-李府门楼',6018.8,-9468.6,.11);await walk([arrival]);
    }else if(key==='Mingjiao'){
      await go('oldTownMingjiao');
      const p=access.paths.templeSteps[0];
      await shoot('05-临街石阶',6476.9,-9533.8,.17);
      await walk([p,arrival]);assert.ok((await state()).world[2]>1.84);
    }else{
      if(!touch){
        const path=access.paths.streetGate;
        await pose(...path[2],Math.PI);await advance(2);await walk(path.slice(3));
        assert.ok((await state()).world[1]<-9672);
      }
      await go('oldTownNorthMuseumWalk');await walk([...access.paths.museumWalk.slice(1),arrival]);
      await shoot('08-三国馆北侧步行入口',6194.63,-10266.58,.16);
    }
    const start=await press('进入');assert.equal(start.name,id);
    const count=await room(touch?1:900);assert.ok(count.people>=4,JSON.stringify(count));
    assert.deepEqual(count.blocked,[],key);
    if(!touch)assert.ok(count.activities.length>=3,JSON.stringify(count));
    visitors[key]=count.samples;
    if(key==='Li'){
      await shoot('02-李府前厅与天井',0,7.68,.12);
      await walk([[0,11.52]]);await press('查看前厅展签');assert.match((await state()).note,/李府前厅/);
      await walk([[0,-7.56]]);assert.ok((await state()).level>=.27);
      await press('查看福寿堂陈设');assert.match((await state()).note,/福寿堂/);
      await shoot('03-福寿堂陈设',-5.13,-9,.13);
      await walk([[0,-25.19]]);await press('查看走马楼展签');assert.match((await state()).note,/回廊/);
      await shoot('04-走马楼回廊',0,-34.18,.22);
    }else if(key==='Mingjiao'){
      await walk([[0,4.44],[8.66,4.42]]);await press('查看屋上井');assert.match((await state()).note,/井口/);
      await shoot('06-明教寺屋上井',8.7,1.91,-.06);
      await walk([[0,5.0],[-9.83,-.78]]);await press('查看古钟展签');assert.match((await state()).note,/听松阁/);
      await shoot('07-听松阁古钟',-9.9,-2.97,.125);
      await walk([[0,5],[0,-15.5]]);assert.equal((await state()).level,.34);
      await press('环顾大雄宝殿');assert.match((await state()).note,/柱梁/);
    }else{
      await walk([[0,-1.72]]);const before=(await room()).projection;
      await press('切换环幕图层');assert.match((await state()).note,/津渡与水路/);
      assert.ok((await room()).projection>before);
      await press('切换环幕图层');assert.match((await state()).note,/城郭与街巷/);
      await walk([[.72,2.4]]);await shoot('09-三国馆环幕和沙盘',0,-5.4,.27);
    }
    await walk([start.position.slice(0,2)]);
    const out=await press('返回');assert.equal(out.name,undefined);
    assert.ok(Math.hypot(out.world[0]-arrival[0],out.world[1]-arrival[1])<.45);
  }
  assert.deepEqual([...errors],[]);
  console.log('Old town walkthroughs',JSON.stringify({touch,visitors,stairHeight:access.samples.templeSteps.maxLevel}));
}
