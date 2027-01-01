import assert from 'node:assert/strict'

export async function interactions(page,id,base){
  const act=(seconds=0,paint=true)=>page.evaluate(async ([t,draw])=>{
    const result=window.simulate(t,draw)
    if(draw)await window.finishReviewSeat()
    return result
  },[seconds,paint])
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
  if(id==='service'||id==='service-small'){
    const capture=name=>page.screenshot({path:base+'/'+name+'.png',timeout:90000})
    const cabin=code=>page.locator('[data-cabin="'+code+'"]').click()
    const hover=async (item,expected)=>{
      await item.hover()
      const tip=page.locator('#deckTip')
      assert.ok(await tip.isVisible())
      assert.match(await tip.innerText(),expected)
      const rect=await tip.boundingBox(),size=page.viewportSize()
      assert.ok(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=size.width&&rect.y+rect.height<=size.height)
    }
    const guest=async()=>{
      await page.locator('[data-seat="passenger"]').click()
      await page.locator('#servicePanel').waitFor({state:'visible'})
      assert.equal((await act()).mode,'passenger')
      assert.equal(await page.locator('#deckHits button:visible').count(),0)
    }
    const crew=async()=>{
      const open=page.locator('[data-station="crew"]')
      if(await open.getAttribute('aria-expanded')!=='true')await open.click()
      assert.ok(await page.locator('.crewService').isVisible())
    }
    await page.evaluate(()=>window.setup('takeoff',true))
    if(id==='service-small'){
      for(const [width,height] of [[390,844],[844,390]]){
        await page.setViewportSize({width,height})
        await seat('ceiling')
        await hover(control('call:2'),/呼叫后舱/)
        await capture('ceiling-'+width)
        const blocked=await page.evaluate(()=>{
          const $=id=>document.getElementById(id)
          const switches=['call:2','nav','rot:wiperL','rot:wiperR']
          const keys=[...document.querySelectorAll('#controls button:not([hidden]),#actions button:not([hidden])'),
            $('inspectDeck'),$('seatChoices').querySelector('.current'),
            ...switches.map(id=>$('deckHits').querySelector('[data-control="'+id+'"]:not([hidden])'))]
          return keys.filter(button=>{
            if(!button)return true
            const {x,y,width,height}=button.getBoundingClientRect()
            return document.elementFromPoint(x+width/2,y+height/2)!==button
          }).map(button=>button?.id||button?.dataset.control||button?.dataset.seat||'missing')
        })
        assert.deepEqual(blocked,[],'overhead controls unreachable at '+width+': '+blocked)
        await guest();await crew()
        const fits=()=>page.locator('#servicePanel').evaluate(el=>{
          const r=el.getBoundingClientRect()
          return [...el.querySelectorAll('.crewService button')].every(button=>{
            const b=button.getBoundingClientRect()
            return b.top>=r.top&&b.bottom<=r.bottom&&b.left>=r.left&&b.right<=r.right&&button.scrollWidth<=button.clientWidth
          })
        })
        assert.ok(await fits(),'all lighting, call and emergency controls should fit at '+width)
        await hover(page.locator('[data-cabin="lighting:11"]'),/后舱照明/)
        await capture('passenger-'+width)
        await cabin('crewEmergency')
        await page.locator('#foldService').click()
        await act()
        await photo('passenger-folded-'+width)
        await page.locator('#foldService').click()
        await cabin('crewEmergency')
      }
      return
    }
    await seat('modes')
    await hover(control('app'),/进近模式/)
    assert.notEqual((await status()).ap.mode,'APP')
    await capture('explain-app')
    await seat('ceiling')
    await hover(control('belts'),/系好安全带/)
    assert.equal((await status()).system.cabin.belts,1)
    await page.locator('#inspectDeck').click()
    await button('belts')
    assert.equal((await status()).system.cabin.belts,1)
    await page.locator('#inspectDeck').click()
    await button('belts')
    await button('call:1')
    let c=(await act()).system.cabin
    assert.equal(c.belts,2)
    assert.deepEqual(c.calls,[false,true,false])
    await hover(control('call:1'),/等待应答/)
    await capture('explain-overhead')
    await guest()
    await page.locator('[data-zone="1"]').click()
    await act()
    await photo('passenger-pilot')
    const pilot=page.locator('[data-station="pilot"]')
    assert.equal(await pilot.getAttribute('aria-expanded'),'false')
    assert.ok(await page.locator('.pilotService').isHidden())
    await pilot.click()
    assert.equal(await pilot.getAttribute('aria-expanded'),'true')
    await page.locator('[data-cabin="belts"]').focus()
    await page.keyboard.press('p')
    assert.ok(await page.locator('#overlay').isVisible())
    await page.keyboard.press('Enter')
    assert.equal((await status()).system.cabin.belts,2)
    await page.keyboard.press('p')
    await page.evaluate(()=>window.stopClock())
    await crew()
    await cabin('lighting:5')
    await cabin('crewEmergency')
    c=(await act()).system.cabin
    assert.deepEqual(c.levels,[3,1,3])
    assert.ok(c.crewEmergency)
    await photo('passenger-crew')
    await page.locator('#foldService').click()
    await page.mouse.move(640,360)
    await page.mouse.down()
    await page.mouse.move(922,368,{steps:4})
    await page.mouse.up()
    await act()
    await photo('passenger-window')
    await page.locator('#foldService').click()
    await cabin('ack:1')
    await cabin('crewEmergency')
    await cabin('lighting:6')
    await page.locator('[data-zone="2"]').click()
    await page.locator('[data-station="pilot"]').click()
    await cabin('pa:1')
    c=(await act()).system.cabin
    assert.equal(c.message,1)
    assert.ok(c.calls.every(v=>!v)&&!c.crewEmergency)
    assert.match(await page.locator('#paCaption').innerText(),/颠簸/)
    await photo('passenger-pa')
    // The ground inhibit is displayed while the announcement continues.
    // In the cabin both used to be anchored to the same bottom edge.
    await page.keyboard.press('l')
    const messages=await page.evaluate(()=>{
      const box=id=>document.getElementById(id).getBoundingClientRect()
      const a=box('paCaption'),b=box('notice')
      return {visible:a.height>0&&b.height>0,
        separate:a.bottom<=b.top||b.bottom<=a.top||a.right<=b.left||b.right<=a.left}
    })
    assert.deepEqual(messages,{visible:true,separate:true})
    await capture('passenger-pa-inhibit')
    await seat('pilot')
    assert.equal((await status()).system.cabin.levels[1],2)
    const size=page.viewportSize()
    await page.mouse.move(size.width*.406,size.height*.757)
    assert.match(await page.locator('#deckTip').innerText(),/主飞行显示器/)
    const blocked=await page.evaluate(()=>{
      const r=document.getElementById('paCaption').getBoundingClientRect()
      if(!r.width||!r.height)return ['caption missing']
      return [...document.querySelectorAll('#deckHits [data-control="screen:pfd"],#deckHits [data-control="screen:nd"]')]
        .filter(node=>{
          const d=node.getBoundingClientRect()
          return Math.min(d.right,r.right)>Math.max(d.left,r.left)&&Math.min(d.bottom,r.bottom)>Math.max(d.top,r.top)
        }).map(node=>node.dataset.control)
    })
    assert.deepEqual(blocked,[],'PA caption overlaps a flight display')
    await capture('explain-pfd')
    for(const [x,y,title] of [[611,635,'飞行模式'],[602,730,'指示空速'],[757,720,'海拔高度'],[1214,726,'1 号发动机'],[1544,792,'飞机总质量']]){
      await page.mouse.move(size.width*x/1672,size.height*y/941)
      assert.ok((await page.locator('#deckTip').innerText()).includes(title),title)
    }
    await page.mouse.move(2,size.height*.48)
    assert.ok(await page.locator('#deckTip').isHidden())
    await seat('fmc')
    await hover(control('fmc:L1'),/行选键/)
    await capture('explain-fmc')
    await act(13)
    assert.ok(await page.locator('#paCaption').isHidden())
    return
  }
  if(id==='departure'||id==='reject'){
    const ground=name=>page.locator('[data-ground="'+name+'"]').click()
    await page.evaluate(()=>window.setup('start',true))
    await act()
    if(id==='departure'){
      await photo('startup')
      await ground('battery')
      await ground('apu')
      await act(11)
      for(const n of [3,2,1,0]){
        await ground('engine:'+n)
        await act(7,n===2||n===0)
        if(n===2)await photo('starting')
      }
      await ground('apu')
      await page.keyboard.press('f')
      await page.keyboard.press('f')
      await act(7)
    }else{
      await ground('startup')
      await act(43)
    }
    assert.deepEqual((await status()).system.idle,[1,1,1,1])
    await ground('taxi')
    await act(39,id==='departure')
    if(id==='departure')await photo('taxi-turn')
    const aligned=await act(27)
    assert.ok(Math.abs(aligned.x)<.4&&aligned.s>190&&aligned.system.parking)
    await ground('parking')
    if(id==='departure')await ground('rto')
    assert.ok((await status()).system.rto)
    await ground('at')
    await ground('ga')
    const accelerating=await act(22)
    assert.equal(accelerating.ap.thrust,'HOLD')
    if(id==='reject'){
      await ground('idle')
      await act(.25)
      await ground('reverse')
      await act(3)
      await photo('rto')
      const stopped=await act(50)
      assert.equal(stopped.ended,'中断起飞已停稳')
      await page.locator('#continueTaxi').click()
      const parked=await status()
      assert.ok(parked.system.parking&&!parked.ended)
      console.log('RTO stopped at',stopped.s)
    }else{
      await act(5)
      await photo('rotation-speed')
      await act(.65,false)
      await page.keyboard.down('ArrowDown')
      await act(2.02,false)
      await page.keyboard.up('ArrowDown')
      const climb=await act(7)
      assert.ok(climb.h>5)
      await page.keyboard.press('g')
      await act(7)
      assert.equal((await status()).gear,0)
      await photo('climb')
      console.log('A1 to 07R, takeoff and gear retraction',climb.s,climb.h)
    }
    return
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
    assert.ok(!(await status()).ap.cmd&&!(await status()).ap.at)
    await act(.1)
    assert.ok((await status()).ap.gs)
    await button('cmd')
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
    await act(39,false)
    // The flare is a radio-height cue. Do not assume a fixed arrival time.
    for(let i=0;i<50&&(await status()).h>15.5;i++)await act(.1,false)
    await act()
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
