import assert from 'node:assert/strict';

export async function reviewZoo({page,cdp,step,snap,chooseFrontage,touch,errors,minor}){
  const state=()=>page.evaluate(()=>testWorld.zooState());
  const go=async key=>{await chooseFrontage(page,key);await step(3);};
  const use=async()=>{
    if(touch)await page.locator('#touch-ride').tap();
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
  const faceAction=id=>page.evaluate(id=>testWorld.zooWaitFor(id),id);
  const audit=await page.evaluate(()=>testWorld.zooAudit());
  console.log('Zoo paths and public roadway',JSON.stringify(audit));
  assert.equal(audit.sites.length,minor>=57?10:8);
  assert.ok(audit.sites.every(([,clear])=>clear),JSON.stringify(audit.sites));
  assert.ok(audit.parkWays>=300);
  assert.equal(audit.reach.length,10);
  assert.ok(audit.reach.every(([, ,length,blocked])=>length>30&&blocked.length===0),JSON.stringify(audit.reach));
  assert.ok(audit.road>5&&audit.roadGaps===0&&audit.taxi);
  assert.ok(audit.curb&&audit.walkOnly);
  const species=['giraffe','capybara','panda','flamingo','zebra'];
  assert.deepEqual(audit.wildlife.map(s=>s.id),species);
  assert.ok(audit.wildlife.every(s=>s.count>=2&&s.contained));

  await page.evaluate(()=>testWorld.setWeather('sunny'));
  for(const [key,gx,gz] of [['zooEast',-5053.1,-5915.0],['zooSouth',-5781.7,-5927.4]]){
    await go(key);
    if(minor>=57){
      const flow=phase=>page.evaluate(([name,t])=>testWorld.zooEntryFlow(name,t),[key,phase]);
      const queued=await flow(2),opening=await flow(6);
      assert.ok(queued.visitors.some(([,state])=>state==='排队')&&queued.child,JSON.stringify(queued));
      assert.ok(opening.open.some(v=>v>.7)&&opening.visitors.some(([,state])=>state==='扫码'||state==='入园'),JSON.stringify(opening));
      await snap((touch?'手机-':'')+(key==='zooEast'?'07-东门检票客流':'08-南门检票客流'));
    }
    if(key==='zooEast')await snap('01-动物园东门');
    const outside=await state();
    await hold(minor>=57?136:79);
    const inside=await state(),dx=inside.x-outside.x,dz=inside.z-outside.z;
    assert.ok(Math.hypot(dx,dz)>(minor>=57?13:7.2)&&(inside.x-gx)*dx+(inside.z-gz)*dz>0,JSON.stringify({key,outside,inside}));
  }
  if(minor>=57)for(const key of ['zooEastParking','zooSouthParking']){
    await go(key);
    await page.waitForFunction(key=>testWorld.zooParkingScene(key).cars>=5,key);
    const parking=await page.evaluate(k=>testWorld.zooParkingScene(k),key);
    assert.ok(parking.asphalt&&parking.vertices>2000&&parking.clear&&parking.drivable,JSON.stringify(parking));
    await snap((touch?'手机-':'')+(key==='zooEastParking'?'09-东侧停车区':'10-南门停车区'));
  }
  await go('zooDesk');
  let here=await state();
  const before=here.cash;
  assert.equal(here.zooPass,false);
  assert.match(here.prompt,/领取动物观察手记/);
  assert.ok(here.visitors>0);
  await use();
  here=await state();
  assert.equal(here.zooPass,true);
  assert.equal(here.zooMarks,0);
  assert.match(here.prompt,/0\/5/);
  await use();
  assert.equal((await state()).cash,before);

  for(const [index,id] of species.entries()){
    await go('zoo-'+id);
    here=await state();
    assert.equal(here.target,id,JSON.stringify(here));
    assert.ok(here.animals.find(([key])=>key===id)[1]);
    await page.evaluate(()=>testWorld.zooLookAway());
    assert.equal((await state()).doing,false);
    await use();
    assert.equal((await state()).zooMarks,(1<<index)-1);
    await go('zoo-'+id);
    assert.ok(await faceAction(id),'Observe '+id+' from its normal arrival point');
    here=await state();
    assert.equal(here.doing,true);
    assert.match(here.prompt,/记录/);
    await snap('0'+(index+2)+'-'+audit.wildlife[index].name);
    await use();
    assert.equal((await state()).zooMarks,(1<<(index+1))-1);
    await use();
    assert.equal((await state()).zooMarks,(1<<(index+1))-1);
  }

  await go('zooDesk');
  assert.match((await state()).prompt,/交回观察手记/);
  await use();
  here=await state();
  assert.equal(here.zooAward,true);
  assert.equal(here.cash,before+96);
  await use();
  assert.equal((await state()).cash,before+96);
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('mingzhu.career.1')));
  assert.deepEqual([saved.zooPass,saved.zooMarks,saved.zooAward,saved.cash],[true,31,true,before+96]);
  assert.deepEqual([...errors],[]);
  console.log('Passed both gates, five animal behaviors, recorded observations and one reward.',{touch,saved:saved.zooMarks});
}
