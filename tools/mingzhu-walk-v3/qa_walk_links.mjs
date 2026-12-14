import assert from 'node:assert/strict';

export async function reviewWalkLinks({page,cdp,step,snap,chooseFrontage,touch,errors}){
  const payload=await page.evaluate(()=>testWorld.walkLinkAudit());
  const {links,blocked,byKind,journeys}=payload;
  console.log('Walk connections',JSON.stringify({byKind,journeys,blocked,
    pins:links.filter(link=>link.pin).map(({key,d,points,street,sign,bench})=>({key,d,points,street,sign,bench})),
    total:links.length,mapped:links.filter(link=>link.real).length,signs:links.filter(link=>link.sign).length,
    benches:links.filter(link=>link.bench).length}));
  assert.deepEqual(blocked,[]);
  assert.ok(links.length>=24&&journeys>=8&&Object.keys(byKind).length>=4,JSON.stringify(byKind));
  assert.ok(links.every(link=>link.sections>=4&&link.upwards&&['outdoorPavers','concrete'].includes(link.finish)));
  assert.ok(links.every(link=>link.real||link.landing>=2.28));
  assert.ok(links.some(link=>link.sign)&&links.some(link=>link.bench));
  const use=async()=>{
    if(touch)await page.locator('#touch-ride').tap();else await page.keyboard.press('KeyF');
    await step(3);
  };
  const region=links.filter(link=>link.pin),prefix=touch?'手机-':'';
  const visual=touch?['transit','shop']:['home','shop','park','transit','works','civic'];
  for(const kind of visual){
    const link=region.filter(l=>l.kind===kind).sort((a,b)=>Number(b.sign)-Number(a.sign)||
      Number(b.bench)-Number(a.bench)||b.d-a.d)[0];
    if(!link)continue;
    await chooseFrontage(page,'walk-link-'+link.key);
    await step(3);
    const state=await page.evaluate(key=>testWorld.walkLinkLook(key),link.key);
    assert.ok(state.visible&&state.compilation,JSON.stringify({key:link.key,state}));
    await snap(prefix+kind+'-'+link.key);
  }
  const bench=await page.evaluate(()=>testWorld.walkLinkBench(true));
  assert.ok(bench.ready,JSON.stringify(bench));
  await use();
  assert.ok((await page.evaluate(()=>testWorld.walkLinkBench())).seated);
  await use();
  const stood=await page.evaluate(()=>testWorld.walkLinkBench());
  assert.ok(!stood.seated&&stood.clear&&Math.hypot(stood.position[0]-bench.position[0],stood.position[1]-bench.position[1])<.35,JSON.stringify(stood));

  const choices=region.filter(link=>link.d>=5.8&&link.d<=19).sort((a,b)=>
    Number(b.key.startsWith('visit-'))-Number(a.key.startsWith('visit-'))||Number(b.sign)-Number(a.sign));
  assert.ok(choices.length>=2);
  const route=choices[0],view=()=>page.evaluate(key=>testWorld.walkLinkState(key),route.key);
  await chooseFrontage(page,'walk-link-'+route.key);
  await step(4);
  const initial=await view();
  assert.ok(initial.toward>route.d-.85,JSON.stringify({route,initial}));
  let moved=false,seen=initial.onPath[0];
  for(let i=0;i<10&&!moved;i++){
    await step(39);
    const now=(await view()).onPath[0];
    if(now&&seen)moved=Math.hypot(now[0]-seen[0],now[1]-seen[1])>.32;
    seen=now;
  }
  assert.ok(moved,'no pedestrian moved along '+route.key);
  const button=page.locator('.touch-pad [data-key="KeyW"]').first();
  const move=async down=>{
    if(!touch)return down?page.keyboard.down('KeyW'):page.keyboard.up('KeyW');
    const b=await button.boundingBox();
    return cdp.send('Input.dispatchTouchEvent',{type:down?'touchStart':'touchEnd',
      touchPoints:down?[{x:b.x+b.width/2,y:b.y+b.height/2}]:[]});
  };
  for(const [x,z] of route.points.slice(0,-1).reverse()){
    await page.evaluate(([x,z])=>testWorld.walkLinkAim(x,z),[x,z]);
    await move(true);
    try{
      for(let i=0;i<35;i++){
        const now=await view(),gap=Math.hypot(now.position[0]-x,now.position[1]-z);
        if(gap<.70)break;
        await step(Math.min(9,Math.max(1,Math.floor(gap*4))));
      }
    }finally{await move(false);}
    const next=await view();
    assert.ok(Math.hypot(next.position[0]-x,next.position[1]-z)<.93,JSON.stringify({route,next}));
  }
  const reached=await view();
  assert.ok(reached.toward!==null&&reached.toward<1.1,JSON.stringify({route,reached}));
  if(route.key.startsWith('visit-')){
    assert.match(reached.prompt,/^进入/);
    await use();
    const entered=await view();
    assert.ok(!entered.outside,JSON.stringify({route,entered}));
  }
  assert.deepEqual([...errors],[]);
  console.log('Walked full approach from its map destination',JSON.stringify({touch,key:route.key,d:route.d,entered:route.key.startsWith('visit-')}));
}
