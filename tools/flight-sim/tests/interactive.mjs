import assert from 'node:assert/strict'

export async function interactions(page,id,base){
  const act=(seconds=0,paint=true)=>page.evaluate(([t,draw])=>window.simulate(t,draw),[seconds,paint])
  const status=()=>act(0,false)
  const photo=async name=>{
    await page.mouse.move(5,5)
    await page.screenshot({path:base+'/'+name+'.png',timeout:120000})
    console.log('captured',name)
  }
  const seat=async name=>{
    await page.locator('button[data-seat="'+name+'"]').click()
    assert.equal((await act()).mode,name)
  }
  const control=key=>page.locator('[data-control="'+key+'"]:visible').first()
  const button=async key=>{
    const rect=await control(key).boundingBox()
    assert.ok(rect?.width>0&&rect?.height>0,'Missing '+key)
    await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2)
  }
  const slide=async(key,dx,dy,duration=0)=>{
    const rect=await control(key).boundingBox()
    assert.ok(rect?.width>0&&rect?.height>0,'Missing '+key)
    const x=rect.x+rect.width/2,y=rect.y+rect.height/2
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+dx,y+dy,{steps:3})
    if(duration)await act(duration,false)
    await page.mouse.up()
  }
  const practice=id==='manual'||id==='mobile'
  await page.evaluate(([id,day,mobile])=>window.setup(id,day,mobile),[id==='practice-hk'?'inbound':'final',practice,id==='mobile'])
  if(id==='mobile'){
    for(const [w,h] of [[390,844],[844,390]]){
      await page.setViewportSize({width:w,height:h})
      await seat('pilot');await photo('mobile-landing-'+w)
      await seat('power');await photo('mobile-power-'+w)
      await seat('modes');await photo('mobile-modes-'+w)
    }
    return
  }
  if(id==='instruments'){
    await seat('modes')
    await slide('dial:speed',0,-25)
    assert.equal((await status()).ap.speed,155)
    await button('cmd');assert.ok((await status()).ap.cmd)
    await button('manual');assert.ok(!(await status()).ap.cmd)
    await button('app');assert.equal((await status()).ap.mode,'APP')
    await act(.1)
    await photo('controls-app')
    await seat('wide')
    await slide('yoke',37,32,.3)
    assert.ok(!(await status()).ap.cmd&&(await status()).system.yokeY>0)
    await seat('power')
    await button('linked')
    await slide('power:0',0,-58)
    const s=(await status()).system
    assert.ok(!s.linked&&s.levers[0]>s.levers[1])
    await button('flaps');assert.equal((await status()).flaps,20)
    await button('gear');await act(.25)
    assert.ok((await status()).gear<1)
    await photo('controls-power')
    await seat('ceiling')
    await button('battery');await button('gen')
    assert.equal((await status()).system.bus,false)
    await button('gen')
    await button('feed:0')
    assert.ok(!(await status()).system.feed[0])
    await button('feed:0')
    await seat('fmc')
    for(const k of ['PERF','1','5','2','L2','EXEC'])await button('fmc:'+k)
    assert.equal((await status()).ap.vref,152)
    await act()
    await photo('controls-fmc')
    console.log('3D cockpit hit testing and pointer input passed')
    return
  }
  await act()
  if(practice){
    await photo('day-landing')
    await act(40.1)
    const state=await status()
    assert.ok(state.h>11&&state.h<16)
    await photo('flare')
    await page.keyboard.down('s')
    await page.keyboard.down('ArrowDown')
    await act(.84,false)
    await page.keyboard.up('ArrowDown')
    await page.keyboard.up('s')
    await act(6.8)
    assert.ok((await status()).touch)
    await page.locator('#goAround').click()
    await page.locator('#assistLand').click()
    await act(3)
    const s=(await status()).system
    assert.ok(s.reverse&&s.manualBrake)
    await photo('braking')
  }else{
    await page.locator('#assistLand').click()
    assert.equal((await status()).ap.mode,'APP')
    await act(id==='practice-hk'?44:25)
    await photo(id+'-short-final')
  }
  const state=await act(130)
  assert.equal(state.ended,'着陆完成')
  assert.equal(state.touch.auto,!practice)
  await photo(id+'-complete')
  console.log(id,state.ended,'touch at',state.touch.s,'stop at',state.s)
}
