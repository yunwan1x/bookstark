import assert from 'node:assert/strict';

export async function reviewTrees({page,step,snap,chooseFrontage,touch,errors,newTrees=false,unified=false}){
  const suffix=touch?'-手机':'';
  const info=()=>page.evaluate(()=>testWorld.treeInfo());
  const go=async key=>{
    await chooseFrontage(page,key);
    await step(3);
    assert.equal(await page.evaluate(()=>testWorld.state.positionKey),key);
  };
  const samples=[
    ['oldTownPavilion','01-逍遥津',{names:['香樟','悬铃木','垂柳'],minimum:3}],
    ['dashuRidge','02-大蜀山',{names:newTrees?['马尾松','麻栎','枫香']:['马尾松','雪松'],minimum:3}],
    ['botanic-plum','03-植物园',{names:['红梅','银杏','桂花'],minimum:4}],
    ['zoo-panda','04-野生动物园',{names:newTrees?['毛竹','马尾松']:['马尾松','香樟'],minimum:3}],
    ['feicuiLakeBridge','05-翡翠湖',{names:['垂柳','水杉'],minimum:2}],
    ['leijiePark','06-罍街',{names:newTrees?['香樟','广玉兰']:['香樟','悬铃木'],minimum:3}],
  ];
  if(newTrees)samples.push(
    ['mingzhuNortheastApron','17-明珠广场',{names:['香樟','悬铃木'],minimum:3}],
    ['oufengWestPlaza','18-欧风街',{names:['香樟'],minimum:3}],
    ['runyuanPavilion','19-华地润园',{names:['桂花','银杏'],minimum:3}],
    ['swanNorthStreet','11-天鹅湖路林荫道',{names:['悬铃木','香樟','银杏'],minimum:3}],
    ['botanic-magnolia','12-植物园木兰花径',{names:['广玉兰','桂花','毛竹'],minimum:4}],
    ['qingyuanLibrarySquare','13-磬苑校区',{names:['黄山栾树'],minimum:1}],
    ['luogangBegonia','14-骆岗海棠湾',{names:['垂柳','水杉'],minimum:2}],
    ['southSouthSquare','15-合肥南站',{names:['广玉兰','黄山栾树','银杏'],minimum:3}],
  );
  if(unified)samples.push(['botanic-bonsai','20-罗汉松盆景',{names:['罗汉松'],minimum:2}]);
  await page.evaluate(()=>testWorld.setWeather('sunny'));
  const all=new Set(),stages=[];
  for(const [key,frame,{names,minimum}] of samples){
    if(touch&&!['oldTownPavilion','dashuRidge','botanic-plum','feicuiLakeBridge','swanNorthStreet','botanic-magnolia','zoo-panda','mingzhuNortheastApron','runyuanPavilion','botanic-bonsai'].includes(key))continue;
    await go(key);
    const result=await info();
    const nearby=result.rows.filter(r=>Math.hypot(r.x-result.x,r.z-result.z)<160||r.detail===0);
    const kinds=[...new Set(nearby.map(r=>r.name))];
    assert.ok(result.ready&&result.shaders>0,key);
    if(newTrees)assert.equal(result.oldTrees,0,key+' legacy trees');
    assert.ok(kinds.length>=minimum,JSON.stringify({key,kinds}));
    assert.ok(names.every(n=>result.rows.some(row=>row.name===n)),JSON.stringify({key,expected:names,kinds}));
    assert.ok(result.rows.some(r=>r.detail===0&&r.triangles>200&&r.shadow),key);
    assert.ok(result.rows.some(r=>r.detail>0&&r.triangles<(newTrees?340:200)&&!r.shadow),key);
    if(newTrees&&['dashuRidge','oldTownPavilion','botanic-plum'].includes(key))assert.ok(result.litter>0,key+' ground litter');
    if(newTrees&&key==='swanNorthStreet'){
      const streetTrees=result.rows.filter(r=>r.detail===0&&r.height>5.5);
      assert.ok(streetTrees.length>=6&&new Set(streetTrees.map(r=>r.name)).size>=3,key);
    }
    for(const r of result.rows)all.add(r.name);
    stages.push({key,kinds,calls:result.calls,instances:result.instances});
    if(!touch||['feicuiLakeBridge','oldTownPavilion','swanNorthStreet','botanic-magnolia'].includes(key))await snap(frame+suffix);
    if(!touch&&key==='oldTownPavilion'){
      const sample=await page.evaluate(()=>testWorld.focusTree('悬铃木',5.8));
      assert.ok(sample,'portrait of a mature plane tree');
      await step(3);await snap('07-悬铃木近景');
    }
    if(key==='feicuiLakeBridge'){
      const sample=await page.evaluate(()=>testWorld.focusTree('垂柳'));
      assert.ok(sample,'portrait of a weeping willow');
      assert.ok(sample.plantingDepth>.46&&sample.plantingDepth<.54,'willow trunk reaches the visible lake-bank soil');
      await step(3);await snap('10-垂柳近景'+suffix);
    }
    if(newTrees&&!touch&&key==='botanic-magnolia'){
      assert.ok(await page.evaluate(()=>testWorld.focusTree('广玉兰',7.3)));
      await step(3);await snap('16-广玉兰近景');
    }
    if(!touch&&key==='dashuRidge'){
      const sample=await page.evaluate(()=>testWorld.focusTree('马尾松'));
      assert.ok(sample,'portrait of a pine');
      await step(3);await snap('08-马尾松林');
    }
  }
  await go('feicuiLakeBridge');
  let result=await info();
  const earlier=result.wind;
  await page.evaluate(()=>testWorld.setWeather('rain'));await step(6);
  result=await info();
  assert.ok(result.wind>earlier,'rain must change wind amplitude');
  await snap('09-翡翠湖雨中枝叶'+suffix);
  await page.evaluate(()=>testWorld.overviewTrees());await step(3);
  result=await info();
  assert.ok(result.instances>0&&result.rows.every(r=>r.detail===2&&!r.shadow),'overview uses low-detail trees');
  assert.equal(all.size,unified?18:newTrees?17:10,JSON.stringify([...all]));
  assert.deepEqual([...errors],[]);
  console.log(JSON.stringify({touch,stages,species:[...all]}));
}
