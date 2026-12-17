import assert from 'node:assert/strict';

export async function reviewAquarium({page,step,snap,cdp,touch,errors,chooseFrontage,version}) {
  const state=()=>page.evaluate(()=>testWorld.indoors());
  const audit=()=>page.evaluate(()=>testWorld.aquariumAudit());
  const aim=async (yaw,pitch=0)=>{
    await page.evaluate(([a,b])=>testWorld.aquariumLook(a,b),[yaw,pitch]);await step();
  };
  const shot=name=>snap(version+'-'+(touch?'手机-':'')+name);
  const action=async ()=>{
    if(touch)await page.locator('#touch-ride').tap({force:true});
    else await page.keyboard.press('KeyF');
    await step(2);
  };
  async function walk(frames) {
    if(!frames)return;
    if(touch) {
      const rect=await page.locator('#touch-controls [data-key="KeyW"]').boundingBox();
      assert.ok(rect);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',
        touchPoints:[{x:rect.x+rect.width*.5,y:rect.y+rect.height*.5}]});
    } else await page.keyboard.down('KeyW');
    try {await step(frames);}
    finally {
      if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      else await page.keyboard.up('KeyW');
    }
  }
  async function axis(index,target) {
    const from=(await state()).position[index], delta=target-from;
    const yaw=index===0?(delta>0?Math.PI/2:-Math.PI/2):(delta>0?0:Math.PI);
    await aim(yaw);
    await walk(Math.round(Math.abs(delta)/.1775));
  }
  async function read(pattern) {
    assert.match((await state()).action,pattern);
    await action();
    assert.match(await page.locator('#game-toast').textContent(),pattern);
  }

  await chooseFrontage(page,'visit-aquarium');await step(2);
  const door=await state();
  assert.match(door.target,/海洋世界/);
  await action();
  const start=await state();assert.equal(start.room,'合肥海洋世界');
  assert.match(start.action,/出门/);
  await aim(Math.PI,.05);
  await shot('01-入口与海底隧道导视');
  const first=await audit(), names=first.objects;
  assert.equal(names['海底隧道 · 弧形亚克力'].length,1);
  assert.equal(names['海月水母'].length,24);
  assert.equal(names['珊瑚礁鱼群'].reduce((total,school)=>total+school.n,0),32);
  assert.equal(names['隧道银色鱼群'].reduce((total,school)=>total+school.n,0),46);
  assert.ok(names['随水面移动的光纹'].length>=5);
  assert.deepEqual(first.routes,[false,false,false,true,true,true]);
  assert.equal(first.visitors.length,6);
  assert.ok(first.visitors.every(person=>person.clear),JSON.stringify(first.visitors));

  await axis(1,11.72);await axis(0,3.65);await read(/珊瑚礁鱼群/);
  await aim(1.54,.20);await shot('02-珊瑚礁玻璃展窗');
  await axis(0,-4.91);await read(/海月水母/);
  await axis(0,-3.57);await aim(-1.47,.18);await shot('03-水母展缸');
  await axis(0,0);await axis(1,2.8);
  await aim(Math.PI,.15);await shot('04-步行进入海底隧道');
  await axis(1,-3.76);await read(/黑鳍礁鲨/);
  let second=await audit();
  for(let i=0;i<35&&Math.abs(second.objects['黑鳍礁鲨'][0].xyz[0])>3.4;i++){
    await step(20);
    second=await audit();
  }
  const [sx,sy,sz]=second.objects['黑鳍礁鲨'][0].xyz,[px,pz]=(await state()).position;
  assert.ok(Math.abs(sx)<=3.4);
  await aim(Math.atan2(sx-px,sz-pz),Math.atan2(sy-1.59,Math.hypot(sx-px,sz-pz)));
  await shot('05-仰视鲨鱼与水纹');
  for(const species of ['黑鳍礁鲨','绿海龟','蓝点魟','海月水母']) {
    assert.notDeepEqual(names[species].map(animal=>animal.xyz),second.objects[species].map(animal=>animal.xyz));
  }
  await axis(0,3.3);
  const wall=(await state()).position;
  assert.ok(wall[0]>2.1&&wall[0]<2.35,JSON.stringify(wall));
  await axis(0,0);await axis(1,-15.3);
  assert.match(await page.locator('#status').textContent(),/观察台/);
  await aim(0,.065);await shot('06-观察台回望隧道');
  await axis(1,17.75);
  assert.match((await state()).action,/出门/);
  await action();
  let outside=await state();
  assert.ok(!outside.inside&&Math.hypot(outside.world[0]-door.world[0],outside.world[1]-door.world[1])<.1);
  // Reopening the exhibition recreates the local scene after its first disposal.
  await action();assert.equal((await state()).room,start.room);await action();
  outside=await state();assert.equal(outside.inside,false);
  assert.deepEqual([...errors],[]);
  console.log('Aquarium walkthrough',JSON.stringify({touch,fish:78,jellies:24,visitors:6,
    exhibitReads:3,glassLimitsWalking:wall[0],draws:second.draws,returned:!outside.inside}));
}
