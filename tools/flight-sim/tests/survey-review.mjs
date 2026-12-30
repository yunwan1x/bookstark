import assert from 'node:assert/strict'

function verify(s,phone){
  const {tug,external,away,local,pan,warm,pause,idle,reload,steady,finish}=s
  for(const [name,v] of Object.entries(s)){
    assert.equal(v.error,0,name)
    assert.ok(!v.lost,name)
    if(name==='finish')continue
    assert.equal(v.model,phone?'a380':'b748',name)
    assert.equal(v.region,phone?'tokyo':'hk',name)
    assert.equal(v.time,tug.time,name)
    assert.equal(v.turn,tug.turn,name)
    assert.equal(v.map,tug.map,name)
    assert.equal(v.terrainDisposed,0,name)
    assert.ok(v.stands>0&&v.stands===tug.stands,name)
    if(v.pose!==undefined){
      assert.equal(v.camera,v.survey?'world':'external',name)
      assert.ok(v.lastPassCalls>0,name)
      assert.ok(v.readbackMs>=v.submitMs,name)
    }
  }
  for(const v of [tug,external,away]){
    assert.equal(v.created,0)
    assert.equal(v.sheet,null)
  }
  assert.deepEqual(external.pose,local.pose)
  assert.equal(external.blend,0)
  assert.ok(away.blend>0&&away.blend===local.blend)
  assert.equal(local.created,1)
  assert.equal(local.uploads,1)
  assert.ok(local.sheet.visible&&!pan.sheet.visible)
  for(const v of [pan,warm,pause]){
    assert.equal(v.sheet.id,local.sheet.id)
    assert.equal(v.uploads,1)
    assert.equal(v.disposed,0)
  }
  assert.ok(pause.paused&&!pause.survey&&!pause.sheet.visible)
  assert.equal(pause.blend,0)
  assert.ok(idle.paused&&idle.elapsedMs>=6000)
  assert.equal(idle.frame,pause.frame,'no render required to release a paused survey')
  assert.equal(idle.sheet,null)
  assert.equal(idle.released,1)
  assert.equal(idle.disposed,1)
  assert.equal(idle.textures,pause.textures-1)
  assert.notEqual(reload.sheet.id,local.sheet.id)
  for(const v of [warm,reload,steady]){
    assert.ok(v.sheet.visible)
    assert.equal(v.blend,local.blend)
    assert.deepEqual(v.pose,local.pose)
    assert.ok(v.stripContrast>3,'blank survey')
    assert.ok(v.stripMeanError<2,'visible change after restoring the same survey pose')
  }
  assert.equal(steady.sheet.id,reload.sheet.id)
  assert.equal(steady.textures,reload.textures)
  assert.equal(s.return.blend,0)
  assert.equal(s.return.created,2)
  assert.equal(s.return.uploads,2)
  assert.equal(finish.released,2)
  assert.equal(finish.disposed,2)
}

export async function surveyReview(page,id,records,snap,viewport){
  const phone=id==='survey-cache-380',prefs=await page.evaluate(()=>window.weatherDefaults())
  const samples={}
  async function record(name,state,shot=false){
    const key=id+'-'+name
    records[key]=samples[name]=state
    if(shot){
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
      await snap(key)
    }
    console.log(key,state.created,state.released,state.uploads,state.textures,state.submitMs,state.readbackMs)
  }
  const sample=async(name,shot)=>record(name,await page.evaluate(([n,p])=>window.surveyReplay(n,p),[name,phone]),shot)
  try{
    await page.setViewportSize(phone?{width:390,height:844}:viewport)
    await sample('tug',true)
    await sample('external',true)
    await sample('away',true)
    await sample('local',true)
    // Use the same pan as the initial photo. Do not let slow screenshots
    // or the Playwright round trip consume the six-second retention period.
    const [pan,warm]=await page.evaluate(async()=>[await window.surveyReplay('pan'),await window.surveyReplay('warm')])
    await record('pan',pan)
    await record('warm',warm,true)
    await sample('pause')
    const idle=await page.evaluate(async()=>{
      const start=performance.now()
      await new Promise(resolve=>setTimeout(resolve,6300))
      return {...await window.surveyReplay('idle'),elapsedMs:Math.round(performance.now()-start)}
    })
    await record('idle',idle)
    await sample('reload',true)
    await sample('steady')
    await sample('return',true)
    await sample('finish')
    if(process.env.CHECK_SURVEY&&process.env.CHECK_SURVEY!=='0')verify(samples,phone)
  }finally{
    await page.evaluate(async prefs=>{
      await window.surveyReplay('finish')
      window.weatherDefaults(prefs)
    },prefs)
    await page.setViewportSize(viewport)
  }
}
