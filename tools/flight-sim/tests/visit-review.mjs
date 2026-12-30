import assert from 'node:assert/strict'

function check(samples,model,integrate){
  const first=samples['hk-gate'],arrival=samples['tokyo-gate']
  assert.ok(first.departureNodes>0)
  assert.notDeepEqual(first.halls,arrival.halls)
  assert.notDeepEqual(first.queues,arrival.queues)
  assert.ok(samples.handoff.remaining<2000)
  assert.equal(samples.handoff.phase,'off')
  if(integrate)assert.ok(samples.handoff.landing)
  for(const [stage,s] of Object.entries(samples)){
    assert.equal(s.model,model,stage)
    assert.equal(s.error,0,stage)
    assert.ok(!s.lost&&s.sameFlight&&s.sameScene,stage)
    const home=stage==='home'
    const before=stage.startsWith('hk-')||stage==='handoff'
    // During the handoff, the departing passengers still travel in the
    // cabin even though the airport under the aircraft has already changed.
    const field=stage.startsWith('hk-')?'hk':'tokyo'
    assert.equal(s.region,field,stage)
    for(const [kind,row] of Object.entries(s.resources)){
      assert.ok(row.total>0,stage+' missing '+kind)
      const freed=home||!before&&kind==='exclusive'
      assert.equal(row.disposed,freed?row.total:0,stage+' '+kind)
    }
    if(home){
      assert.equal(s.page,'home')
      assert.equal(s.nodes,1,'scene cleared')
      continue
    }
    assert.ok(s.stand&&s.sameWorld&&s.passes>0,stage)
    assert.equal(s.airport,field==='hk'?'VHHH':'RJTT',stage)
    assert.deepEqual(s.facilities,['Passenger facilities · '+(before?'hk':'tokyo')],stage)
    assert.equal(s.departureNodes>0,before,stage)
    assert.deepEqual(s.waiting,[before?-331:331],stage)
    for(const kind of ['halls','terminals','queues']){
      assert.equal(s[kind].length,1,stage+' '+kind)
      assert.deepEqual(s[kind],(before?first:arrival)[kind],stage+' '+kind)
    }
    assert.equal(s.activeQueues,1,stage)
    assert.equal(s.riders,first.riders,stage)
    assert.deepEqual(s.riderShapes,first.riderShapes,stage)
    assert.deepEqual(s.riderMaterials,first.riderMaterials,stage)
    if(stage.endsWith('-gate')||stage==='repeat'){
      assert.equal(s.zone,'gate',stage)
      assert.equal(s.activeHalls,1,stage)
      assert.ok(s.skinDraws>0,stage)
    }else{
      if(stage==='tokyo-cabin')assert.equal(s.zone,'cabin')
      else{
        assert.equal(s.guest,1,stage)
        assert.equal(s.activeHalls,0,stage)
      }
      assert.ok(s.cabin&&s.seatedDraws>0,stage)
    }
  }
}

export async function visitReview(page,id,records,snap,viewport){
  const phone=id.endsWith('-380'),model=phone?'a380':'b748'
  const integrate=process.env.VISIT_FLIGHT==='1'
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  const samples={}
  try{
    await page.setViewportSize(phone?{width:390,height:844}:viewport)
    for(const stage of ['hk-gate','hk-cabin','handoff','tokyo-gate','tokyo-cabin','repeat','home']){
      const key=id+'-'+stage
      const state=await page.evaluate(args=>window.visitReplay(...args),[stage,{model,phone,integrate}])
      records[key]=samples[stage]=state
      console.log(key,state.mode,state.airport,state.halls.length,state.queues.length,state.departureNodes,
        state.textures,state.geometries,state.seatedDraws)
      if(stage!=='repeat'&&stage!=='home')await snap(key)
    }
    if(process.env.VISIT_CHECK==='1')check(samples,model,integrate)
  }finally{
    await page.evaluate(state=>window.visitReplay('finish',state),prefs)
    await page.setViewportSize(viewport)
  }
}
