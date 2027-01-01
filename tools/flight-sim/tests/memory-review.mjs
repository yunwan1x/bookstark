import assert from 'node:assert/strict'

// The scene remains frozen through each pair. Compare the same camera after
// warm-up, since visiting another part of the aircraft can upload new meshes.
function verify(samples,model,other){
  for(const [name,s] of Object.entries(samples)){
    const {action,quality,buffer:[w,h]}=s
    assert.equal(s.error,0,name)
    assert.ok(!s.lost&&!s.externalTarget,name)
    assert.equal(s.model,name.startsWith('swap')?other:model,name)
    assert.equal(quality,name.startsWith('low')?.75:1,name)
    const indoor=action==='boarding'||action==='curb'
    const world=action==='earth'||action==='airport'
    const pane=action==='left'||action==='right'
    const photo=action==='engine'||action==='terminal'
    const hdr=s.hdr&&quality>=1&&(photo||indoor)
    const pilot=(action==='pilot'||action==='flight'&&name!=='start')&&s.rainFilm>.001
    const capture=(pane||pilot)&&quality>=1&&w*h<=4194304
    if(action==='home'){
      assert.equal(s.page,'home',name)
      assert.equal(s.passes,0,name)
    }else{
      assert.equal(s.page,'flight',name)
      assert.equal(s.camera,world?'world':photo?action:indoor||action==='gate'?'walk':'cockpit',name)
      if(name!=='start')assert.ok(s.passes>0&&s.calls>0,name)
    }
    if(indoor||action==='gate')assert.equal(s.zone,indoor?'terminal':'gate',name)
    if(pane){
      assert.equal(s.guest,action==='left'?5:6,name)
      assert.ok(s.water>.001,name)
    }
    assert.equal(s.globe,action==='earth',name)
    if(action!=='airport')assert.equal(s.orbit,action==='earth',name)
    if(action==='flight'&&capture){
      // An aircraft swap includes the first real flight draw plus the
      // explicit warm-up. At most one colour copy per cockpit draw.
      assert.ok(s.deckPasses>=1&&s.deckPasses<=s.passes,name)
      assert.equal(s.copies,s.deckPasses,name)
    }else assert.equal(s.copies,+capture,name)
    const kinds=hdr?(indoor?['hdr','ao','glare']:['hdr']):capture?[pilot?'windshield':'pane']:[]
    assert.deepEqual(s.targets.map(t=>t.kind),kinds,name)
    for(const t of s.targets){
      const scale=t.kind==='ao'?2:t.kind==='glare'?4:1
      assert.deepEqual([t.width,t.height],[Math.ceil(w/scale),Math.ceil(h/scale)],name)
      if(t.kind==='hdr')assert.equal(t.samples,Math.min(4,s.maxSamples),name)
    }
  }
  assert.equal(samples.left.targets[0]?.id,samples.right.targets[0]?.id,'same pane texture after swapping sides')
  if(samples.platform)assert.equal(samples.platform.targets[0]?.id,samples['earth-engine'].targets[0]?.id,'reuse HDR on viewing platform')
  // The program list is global to the renderer. Allow the first cockpit
  // draw after HDR to initialise its own shaders, never another switch.
  // A shader discarded and rebuilt under a new id must also be caught.
  const warm=new Set(samples['pilot-warm'].programIds)
  for(const name of ['engine','pilot','engine-repeat','pilot-repeat']){
    const s=samples[name]
    assert.equal(s.programIds.length,s.programs,name)
    assert.deepEqual(s.programIds.filter(id=>!warm.has(id)),[],name+' linked a new program after warm-up')
    for(const key of ['textures','geometries']){
      const cold=samples[s.action+'-warm']
      assert.ok(s[key]<=cold[key],name+' '+key+' grew from '+cold[key]+' to '+s[key])
    }
  }
  for(const name of ['engine','pilot','earth-return']){
    const first=samples[name],again=samples[name+'-repeat']
    if(!again)continue
    for(const key of ['textures','geometries','programs']){
      assert.ok(again[key]<=first[key],name+' '+key+' grew from '+first[key]+' to '+again[key])
    }
  }
}

export async function memoryReview(page,id,records,snap,viewport){
  const phone=id.endsWith('-380'),model=phone?'a380':'b748',other=phone?'b748':'a380'
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  const cdp=await page.context().newCDPSession(page)
  const samples={}
  async function sample(name,action=name,shot=false,options){
    const key=id+'-'+name
    const s=await page.evaluate(args=>window.memoryReplay(...args),[action,options])
    // Heap figures are diagnostic only. Three's resource counts are GPU
    // objects, not byte estimates. Home retains the reusable flight deck.
    if(action==='home')await cdp.send('HeapProfiler.collectGarbage')
    s.heapMiB=Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576)
    records[key]=samples[name]=s
    if(shot)await snap(key)
    console.log(key,s.camera??s.page,s.textures,s.geometries,s.programs,s.targets.map(t=>t.kind),s.heapMiB)
  }
  try{
    await page.setViewportSize(phone?{width:390,height:844}:viewport)
    await sample('start','flight',false,{model,phone,quality:1})
    // Keep the cold HDR and cockpit samples in the report. Both are needed
    // before comparing renderer-wide program counts in like-for-like frames.
    const audit={auditPrograms:true}
    await sample('engine-warm','engine',false,audit)
    await sample('pilot-warm','pilot',false,{...audit,traceReturn:true})
    console.log(id+' first return',JSON.stringify(samples['pilot-warm'].linked))
    await sample('engine','engine',true,audit)
    await sample('pilot','pilot',true,audit)
    await sample('engine-repeat','engine',false,audit)
    await sample('pilot-repeat','pilot',false,audit)
    await sample('left','left',true)
    await sample('right')
    // Exercise both exits into the globe's early return. On mobile go
    // straight from a wet pane, on desktop go in with the HDR lens active.
    if(!phone){
      await sample('pane-return','pilot')
      await sample('earth-engine','engine')
      await sample('platform','terminal')
    }
    await sample('earth','earth',true)
    if(!phone)await sample('airport')
    await sample('earth-return','pilot')
    if(!phone){
      await sample('earth-engine-repeat','engine')
      await sample('earth-repeat','earth')
      await sample('airport-repeat','airport')
      await sample('earth-return-repeat','pilot')
    }
    await sample('home')
    await sample('swap','flight',false,{model:other,phone,quality:1})
    await sample('swap-engine','engine')
    await sample('swap-home','home')
    if(!phone){
      await sample('terminal','boarding',false,{model})
      await sample('gate')
      await sample('terminal-repeat','curb',true)
      await sample('terminal-home','home')
    }
    await sample('low','flight',false,{model,phone,quality:.75})
    await sample('low-engine','engine',true)
    await sample('low-pilot','pilot')
    await sample('low-left','left')
    await sample('low-home','home')
    if(process.env.MEMORY_CHECK&&process.env.MEMORY_CHECK!=='0')verify(samples,model,other)
  }finally{
    await cdp.detach()
    await page.evaluate(async state=>{
      await window.memoryReplay('finish')
      window.weatherDefaults(state)
    },prefs)
    await page.setViewportSize(viewport)
  }
}

// Entering the cabin lazily uploads its fittings and passengers. Exercise
// both linings and an actual wet pane, return to the flight deck, then
// close and reopen the flight. Keep only numbers in the browser probe.
export async function cabinMemoryReview(page,id,records,snap,viewport){
  const phone=id.endsWith('-380'),model=phone?'a380':'b748'
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  const cdp=await page.context().newCDPSession(page)
  async function sample(name,action,options){
    const s=await page.evaluate(args=>window.memoryReplay(...args),[action,options])
    assert.equal(s.model,model)
    assert.equal(s.error,0)
    assert.ok(!s.lost&&!s.externalTarget)
    if(action==='cabin'){
      assert.equal(s.guest,options.zone)
      assert.ok(s.calls>0)
    }
    if(action==='home'){
      assert.equal(s.page,'home')
      assert.equal(s.targets.length,0)
    }
    await cdp.send('HeapProfiler.collectGarbage')
    const usage=await cdp.send('Runtime.getHeapUsage')
    s.heapMiB=+(usage.usedSize/1048576).toFixed(2)
    s.backingMiB=+(usage.backingStorageSize/1048576).toFixed(2)
    records[id+'-'+name]=s
    console.log(id,name,s.geometries,s.textures,s.programs,s.heapMiB,s.backingMiB)
    return s
  }
  const stable=(before,after)=>{
    for(const k of ['textures','geometries','programs'])
      assert.ok(after[k]<=before[k],id+' '+k+' '+before[k]+' -> '+after[k])
  }
  try{
    await page.setViewportSize(phone?{width:390,height:844}:viewport)
    let closed
    for(let j=0;j<2;j++){
      await sample('start-'+j,'flight',{model,phone,quality:phone?.75:1})
      let warm
      for(let i=0;i<(j?1:2);i++){
        const tag=j+'-'+i
        await sample('main-'+tag,'cabin',{zone:2})
        await sample('upper-'+tag,'cabin',{zone:3})
        if(!i&&!j)await snap(id+'-upper')
        const windowSeat=await sample('window-'+tag,'left')
        assert.equal(windowSeat.copies,phone?0:1)
        const pilot=await sample('pilot-'+tag,'pilot')
        assert.equal(pilot.copies,phone?0:1)
        assert.deepEqual(pilot.targets.map(t=>t.kind),phone?[]:['windshield'])
        if(!phone)assert.notEqual(windowSeat.targets[0].id,pilot.targets[0].id)
        if(warm)stable(warm,pilot)
        warm=pilot
      }
      const home=await sample('home-'+j,'home')
      if(closed)stable(closed,home)
      closed=home
    }
  }finally{
    await cdp.detach()
    await page.evaluate(async state=>{
      await window.memoryReplay('finish')
      window.weatherDefaults(state)
    },prefs)
    await page.setViewportSize(viewport)
  }
}

// Compare JS objects after collection, backing stores and GPU resources.
export async function cloudMemoryReview(page,id,records,snap,viewport){
  const phone=id.endsWith('phone'),model=phone?'a380':'b748',quality=phone?.75:1
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  const cdp=await page.context().newCDPSession(page)
  const measure=async(key,action,params)=>{
    const s=await page.evaluate(args=>window.memoryReplay(...args),[action,params])
    assert.equal(s.error,0)
    assert.equal(s.lost,false)
    assert.equal(s.model,model)
    await cdp.send('HeapProfiler.collectGarbage')
    const usage=await cdp.send('Runtime.getHeapUsage')
    s.heapMiB=+(usage.usedSize/1048576).toFixed(2)
    s.backingMiB=+(usage.backingStorageSize/1048576).toFixed(2)
    records[id+'-'+key]=s
    console.log(key,s.geometries,s.textures,s.programs,s.heapMiB,s.backingMiB)
    return s
  }
  try{
    await page.setViewportSize(phone?{width:390,height:844}:viewport)
    const closed=[]
    for(let j=0;j<2;j++){
      await measure('start-'+j,'flight',{model,phone,quality,cloud:true})
      let warm
      for(let k=0;k<(j?1:3);k++){
        await measure('wing-'+j+'-'+k,'cloud',{view:'wing',h:3800})
        const key='inside-'+j+'-'+k
        const state=await measure(key,'cloud',{view:'external',h:1575})
        if(!k)await snap(id+'-'+key)
        if(warm)for(const m of ['geometries','textures','programs'])assert.ok(state[m]<=warm[m],m)
        warm=state
      }
      closed.push(await measure('closed-'+j,'home'))
    }
    for(const m of ['geometries','textures','programs'])assert.ok(closed[1][m]<=closed[0][m],m)
  }finally{
    await cdp.detach()
    await page.evaluate(async state=>{
      await window.memoryReplay('finish')
      window.weatherDefaults(state)
    },prefs)
    await page.setViewportSize(viewport)
  }
}
