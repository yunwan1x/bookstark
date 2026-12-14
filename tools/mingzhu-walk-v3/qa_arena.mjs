import assert from 'node:assert/strict';

export async function reviewArena({page,step,snap,cdp,touch,errors,chooseFrontage,version}){
  const state=()=>page.evaluate(()=>testWorld.arenaState());
  const jump=async key=>{await chooseFrontage(page,key);await step(2);};
  const aim=async(yaw,pitch=0)=>{await page.evaluate(args=>testWorld.arenaLook(...args),[yaw,pitch]);await step(1);};
  const shot=label=>snap(version+'-'+(touch?'手机-':'')+label);
  const walk=async frames=>{
    if(frames<1)return;
    if(touch){
      const button=await page.locator('#touch-controls [data-key="KeyW"]').boundingBox();
      assert.ok(button);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:button.x+button.width/2,y:button.y+button.height/2}]});
    }else await page.keyboard.down('KeyW');
    try{await step(frames);}
    finally{
      if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      else await page.keyboard.up('KeyW');
    }
  };
  const axis=async(component,target)=>{
    const position=(await state()).score[component],delta=target-position;
    await aim(component==='x'?(delta>0?Math.PI/2:-Math.PI/2):(delta>0?0:Math.PI));
    await walk(Math.round(Math.abs(delta)/.145));
  };
  const action=async()=>{
    if(touch)await page.locator('#touch-ride').tap({force:process.env.MZ_QA_NO_SHOTS==='1'});
    else await page.keyboard.press('KeyF');
    await step(2);
  };
  const sample=(key,t)=>page.evaluate(args=>testWorld.parkDrill(...args),[key,t]);

  await page.evaluate(()=>testWorld.setWeather('sunny'));
  await jump('olyParkRooftopPractice');await aim(.56,.03);
  assert.ok((await state()).elevation>4.8&& (await state()).courtSurfaces>=8);
  const drill=await sample('olyParkRooftopPractice');
  assert.ok(drill.visible&&drill.outfits.length===2&&drill.outfits.every(c=>['track','tee','hoodie','cargo','polo'].includes(c)));
  for(const [time,phase] of [[1.5,'运球'],[4.2,'传球'],[5.4,'接球'],[6.7,'投篮'],[7.9,'捡球'],[9.5,'回位'],[12.6,'回传']]){
    const row=await sample('olyParkRooftopPractice',time);
    assert.equal(row.phase,phase);
    assert.ok(row.ball.every(Number.isFinite)&&row.ball[1]>=.15,JSON.stringify(row));
  }
  await step(1);await shot('01-OLY-PARK高台球场');
  const roof=await state();await walk(17);
  const advanced=await state();
  assert.ok(Math.hypot(advanced.x-roof.x,advanced.z-roof.z)>1&&advanced.elevation>4.8,JSON.stringify({roof,advanced}));
  await jump('olyParkHalfCourt');await aim(.87,.02);
  assert.ok((await state()).elevation<.85&&(await sample('olyParkHalfCourt')).visible);
  await shot('02-OLY-PARK地面半场');

  await jump('arenaHallDoor');await aim(.194+Math.PI,.055);
  assert.ok((await state()).elevation>4.8);
  await shot('03-连桥观众入口');
  await walk(27);assert.match((await state()).prompt,/进入体育馆/);
  await action();assert.ok((await state()).inside);
  assert.match((await state()).prompt,/返回连桥/);
  await walk(19);assert.equal((await state()).prompt,'投篮 F');
  await action();await step(44);
  assert.deepEqual((({points,attempts,ball})=>({points,attempts,ball}))((await state()).score),{points:2,attempts:1,ball:false});

  await axis('z',0);await axis('x',16.98);
  const upper=(await state()).score;
  assert.ok(upper.y>3.50&&upper.x>16.72,JSON.stringify(upper));
  await page.evaluate(()=>{document.getElementById('game-toast').hidden=true;});
  await aim(-Math.PI/2);await shot('04-东侧看台与球场');
  await axis('x',12.65);await axis('z',1.09);
  const seat=await state();
  assert.ok(seat.score.y>1.52&&seat.score.y<1.68,JSON.stringify(seat));
  assert.equal(seat.prompt,'在看台就座 F');
  await action();const seated=await state();
  assert.ok(seated.score.seated&&seated.detail.includes('3 排'),JSON.stringify(seated));
  await walk(7);assert.equal((await state()).score.x,seated.score.x);
  await shot('05-看台就座视角');
  await action();assert.ok(!(await state()).score.seated);
  await axis('z',0);await axis('x',-8.86);await axis('z',10.55);
  assert.equal((await state()).prompt,'返回连桥 F');
  await action();assert.ok(!(await state()).inside&&(await state()).elevation>4.8);
  assert.deepEqual([...errors],[]);
  console.log('Arena walkthrough',JSON.stringify({touch,roof:roof.elevation,upper:upper.y,seat:seated.detail,finished:'连桥'}));
}
