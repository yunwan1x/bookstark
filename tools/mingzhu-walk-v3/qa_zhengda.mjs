import assert from 'node:assert/strict';

export async function reviewZhengda({page,step,cdp,snap,touch,chooseFrontage,errors}){
  const prefix=touch?'手机-':'', selected=process.env.MZ_QA_SHOTS?.split(',');
  const advance=n=>page.evaluate(n=>testWorld.advanceZhengda(n),n);
  const floor=()=>page.evaluate(()=>mallProbe.floor);
  const walk=points=>page.evaluate(points=>mallProbe.walk(points),points);
  const prompt=()=>page.locator('#ride').textContent();
  const note=()=>page.locator('#game-toast').textContent();
  const state=()=>page.evaluate(()=>mallProbe.cinema);
  const look=async(...args)=>{await page.evaluate(args=>mallProbe.look(...args),args);await advance(2);};
  const shot=async name=>{
    if(process.env.MZ_QA_NO_SHOTS==='1'||selected&&!selected.includes(prefix+name))return;
    await page.evaluate(()=>{document.querySelector('#arrival-hint').hidden=true;document.querySelector('#game-toast').hidden=true;});
    await step(1);await snap(prefix+name);
  };
  const press=async label=>{
    assert.match(await prompt(),label);
    if(touch){
      const tap=await page.locator('#touch-ride').boundingBox();
      assert.ok(tap&&tap.width>0&&tap.height>0);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:tap.x+tap.width*.5,y:tap.y+tap.height*.5}]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }else await page.keyboard.press('KeyF');
    await advance(2);
  };
  const forward=async frames=>{
    if(touch){
      const p=await page.locator('.touch-pad [data-key="KeyW"]').boundingBox();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x+p.width*.5,y:p.y+p.height*.5}]});
    }else await page.keyboard.down('KeyW');
    try{await advance(frames);}
    finally{
      if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      else await page.keyboard.up('KeyW');
    }
  };
  const audit=async(names,seconds)=>{
    const data=await page.evaluate(([names,seconds])=>mallProbe.audit(names,seconds),[names,seconds]);
    assert.deepEqual(data.blocked,[]);
    assert.ok(data.samples>=120);
    for(const modes of Object.values(data.states))assert.ok(modes.length>=2,JSON.stringify(data.states));
    return data.samples;
  };

  // Verify each side door from the street; do not shortcut to an indoor destination.
  for(const n of [2,3]){
    const key='mallFurong'+n;
    await chooseFrontage(page,key);await advance(3);
    for(let i=0;i<12&&!/进正大广场/.test(await prompt());i++)await forward(8);
    await press(/进正大广场/);assert.equal(await floor(),0);
    await press(new RegExp('从 '+n+' 号门出商场'));
    const result=await page.evaluate(()=>[testWorld.state.outside,testWorld.state.positionKey]);
    assert.deepEqual(result,[true,key]);
  }
  await chooseFrontage(page,'mallGateOne');await advance(3);
  for(let i=0;i<12&&!/进正大广场/.test(await prompt());i++)await forward(8);
  await press(/进正大广场/);assert.equal(await floor(),0);
  await walk([[-17.6,-14.2],[-19,-17.7]]);
  await press(/下 B1/);await advance(129);assert.equal(await floor(),-1);
  await walk([[-18.96,-45.6],[-20,-49.46]]);
  await press(/麻薯试吃/);assert.match(await note(),/刚出炉/);
  assert.equal(await page.evaluate(()=>mallProbe.samples),false);
  await press(/麻薯试吃/);assert.match(await note(),/下一盘/);
  await advance(381);assert.equal(await page.evaluate(()=>mallProbe.samples),true);
  await look(-18.64,-47.4,Math.atan2(-1.24,-3.73),-.051);await shot('01-现烤烘焙馆');
  await look(-20,-49.46,Math.PI);
  await walk([[-16,-46.34],[14.91,-46.34],[14.91,-49.25],[22.91,-51.86]]);
  await press(/查看市井小吃/);assert.match(await note(),/鲜肉包点/);
  await look(21.32,-49.08,Math.atan2(1.70,-4.43),-.09);await shot('02-市井小吃街');
  await look(22.91,-51.86,Math.PI);
  await walk([[17.74,-51.85],[17.74,-60.05],[22.7,-60.08]]);
  await press(/查看鲜活水产/);assert.match(await note(),/增氧缸/);
  const fish=await page.evaluate(()=>mallProbe.fish);
  assert.ok(fish.visible&&fish.count===16);
  await advance(12);assert.notDeepEqual((await page.evaluate(()=>mallProbe.fish)).at,fish.at);
  await page.evaluate(()=>mallProbe.serviceTime(5));
  await look(23.47,-57.75,Math.atan2(-.69,-4.4),-.03);await shot('03-鲜活水族馆');
  let marketSamples=0,cinemaSamples=0;
  if(!touch){
    await look(1.92,-47.4,Math.PI);
    marketSamples=await audit(['等候现烤的顾客','看鱼的家长','水族缸前的孩子','小吃窗口的顾客','推车排队的顾客'].map(n=>'永辉 · '+n),49);
  }
  await look(22.7,-60.08,0);
  await walk([[17.74,-60.05],[17.74,-49.25],[14.91,-49.25],[14.91,-46.34],[-18.96,-46.34],[-19,-36.78]]);
  await press(/回一层/);await advance(129);assert.equal(await floor(),0);
  await walk([[-17.7,-15.8],[0,-11.59]]);
  await page.locator('#mallElevator').selectOption('6');await advance(104);assert.equal(await floor(),6);

  await walk([[-4.7,-16.45],[-5.78,-20.83]]);
  await press(/领取观影票/);assert.match(await note(),/明珠夜色/);
  await look(-4.53,-18.38,Math.atan2(-1.27,-3.70),.01);await shot('04-七楼影城票务大厅');
  await look(-5.78,-20.83,0);
  await walk([[-2.81,-20.85],[-2.81,-24.21],[0,-27.42]]);
  await press(/检票入场/);assert.match(await note(),/检票通过/);
  assert.equal((await state()).scan,true);
  await look(-.50,-25.25,Math.atan2(.47,-3.44),.09);await shot('05-影厅检票口');
  await look(0,-27.42,Math.PI);
  await walk([[.64,-38.67],[1.07,-43.53]]);
  await press(/坐下观影/);
  const seat=await state();assert.ok(seat.seated&&seat.playing&&seat.camera[0]>2.1);
  const standingPosition=await page.evaluate(()=>mallProbe.pos);
  await forward(18);assert.deepEqual(await page.evaluate(()=>mallProbe.pos),standingPosition);
  await shot('06-坐席放映与观众');
  await press(/起身离座/);assert.equal((await state()).seated,false);
  if(!touch){
    await look(-1.95,-23.93,Math.PI);
    cinemaSamples=await audit(['影城 · 从取票到入厅的观众','影城 · 购买爆米花的顾客'],71);
  }
  await look(1.07,-43.53,0);
  await walk([[.64,-28.47],[.75,-25.87],[7.67,-13.23],[10.05,-3.80]]);
  await press(/去屋顶露台/);assert.ok(await page.evaluate(()=>testWorld.state.outside));
  assert.equal(await page.locator('#place').inputValue(),'mallTerrace');
  await press(/进七楼影城/);assert.equal(await floor(),6);
  await press(/去屋顶露台/);assert.ok(await page.evaluate(()=>testWorld.state.outside));
  assert.deepEqual([...errors],[]);
  console.log('Zhengda Plaza',JSON.stringify({touch,marketSamples,cinemaSamples}));
}
