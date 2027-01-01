import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'

export async function panelInteractions(p,snap,id,base){
  const before=id==='panel-before',images=id!=='panel'
  const flight=()=>p.evaluate(()=>window.simulate(0,false))
  const state=async()=>(await flight()).system.instruments
  const open=name=>p.evaluate(s=>window.review('seat-'+s),name)
  const results=[]
  async function press(code,action='click'){
    const pt=await p.evaluate(code=>{
      for(const button of document.querySelectorAll('#deckHits button:not([hidden])')){
        if(button.dataset.control!==code)continue
        const r=button.getBoundingClientRect()
        for(const [sx,sy] of [[.5,.5],[.67,.5],[.32,.5],[.5,.78],[.5,.22]]){
          const x=r.x+sx*r.width,y=r.y+sy*r.height
          if(document.elementFromPoint(x,y)===button)return [x,y]
        }
      }
    },code)
    assert.ok(pt,code+' not reachable from '+(await flight()).mode)
    await p.mouse.move(...pt)
    const tip=await p.locator('#deckTip').innerText()
    assert.match(tip,/[一-龥]/)
    assert.doesNotMatch(tip,/undefined|NaN/)
    if(action==='pedal'){
      const right=code==='pedal:1'
      await p.mouse.down()
      const brake=await p.evaluate(()=>window.reviewAxes())
      assert.equal(brake[right?'rightBrake':'leftBrake'],1)
      await p.mouse.move(pt[0],pt[1]-32,{steps:3})
      const axes=await p.evaluate(()=>window.reviewAxes())
      assert.equal(Math.sign(axes.rudder),right?1:-1)
      assert.ok(!axes.leftBrake&&!axes.rightBrake)
      await p.mouse.up()
      assert.ok(!(await p.evaluate(()=>window.reviewAxes()))?.rudder)
      results.push({code,pt,tip,action,brake,axes})
      return
    }
    if(action==='wheel'){
      await p.mouse.wheel(0,-82)
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    }else if(action==='drag'){
      await p.mouse.down()
      await p.mouse.move(pt[0]+20,pt[1],{steps:4})
      await p.mouse.up()
    }else await p.mouse.click(...pt)
    results.push({code,pt,tip,action})
  }
  for(const model of (process.env.PANEL_MODELS||'b748,a380').split(',')){
    results.length=0
    if(id==='panel-baro'){
      await p.evaluate(model=>{window.fleetReview(model);return window.setup(model==='a380'?'final':'takeoff',model==='b748')},model)
      await open('left')
      await press('rot:baro','wheel')
      assert.equal((await state()).baro,1014)
      await press('aux:std')
      await press('rot:baro','wheel')
      const d=await state()
      assert.ok(d.std&&d.baro===1013&&d.preset===1015)
      await snap(model+'-preset','seat-pfd','clean')
      await open('left')
      await press('aux:std')
      assert.equal((await state()).baro,1015)
      await snap(model+'-local','seat-pfd','clean')
      continue
    }
    if(id==='panel-rain'){
      await p.evaluate(model=>{window.fleetReview(model);return window.setup('final')},model)
      await open('left')
      await press('rot:wiperL','wheel')
      if(model==='b748')await press('rot:wiperL','wheel')
      await press('rot:mapL','drag')
      assert.equal((await state()).wiperL,2)
      await p.evaluate(()=>window.simulate(.34,false))
      await snap(model+'-rain','seat-pilot','clean')
      continue
    }
    await p.evaluate(model=>{window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola');return window.setup('takeoff',true)},model)
    if(images){
      const standard='wide,pilot,modes,power,fmc,ceiling'
      const angles=before?standard:standard+',left,radios,status,pfd,right'
      for(const seat of (process.env.PANEL_VIEWS||angles).split(','))await snap(model+'-'+seat,'seat-'+seat,'clean')
      if(!before)await snap(model+'-console','seat-radios')
      if(id==='panel-images'&&process.env.PANEL_FUEL){
        await open('status')
        await press('aux:sysPage')
        assert.equal((await state()).sysPage,1)
        await snap(model+'-fuel','seat-status','clean')
      }
      if(id!=='panel-audit')continue
    }
    assert.equal((await flight()).model,model)
    await open('left')
    const assisted=!(await flight()).direct
    if(assisted)await press('control')
    const trim=(await flight()).trim
    await press('rot:trim','wheel')
    assert.ok(Math.abs((await flight()).trim-trim-Math.PI/1800)<1e-6)
    if(assisted)await press('control')
    await press('rot:baro','wheel')
    assert.equal((await state()).baro,1014)
    await press('aux:std')
    assert.equal((await state()).baro,1013)
    await press('rot:nd','wheel')
    await press('rot:range','wheel')
    assert.equal((await state()).nd,1)
    assert.equal((await state()).range,1)
    await press('rot:wiperL','wheel')
    await press('rot:shoulderL','drag')
    assert.equal((await state()).wiperL,model==='a380'?2:1)
    assert.equal((await state()).shoulderL,.2)
    await press('screen:pfd')
    assert.equal((await flight()).mode,'pfd')
    await p.evaluate(()=>{window.simulate();return window.finishReviewSeat()})
    await press('screen:pfd')
    assert.equal((await flight()).mode,'left')
    await open('radios')
    await press('rot:radio1KHz','wheel')
    assert.equal((await state()).radio[0].standby,123475)
    await press('aux:monitor')
    assert.equal((await state()).monitor,true)
    await press('aux:radio1Swap')
    assert.equal((await state()).radio[0].active,123475)
    await press('rot:source','wheel')
    assert.equal((await state()).source,1)
    await press('aux:check')
    assert.ok((await state()).receive>=3)
    await open('ceiling')
    await press('aux:taskLampL')
    assert.equal((await state()).readL,.8)
    await press('aux:taskLampL')
    assert.equal((await state()).readL,0)
    await press('aux:defog')
    await press('aux:windowHeat')
    await press('aux:clock')
    assert.equal((await state()).windowHeat,true)
    assert.equal((await state()).defog,true)
    await p.evaluate(()=>window.simulate(1,false))
    assert.ok((await state()).chronometer>.98)
    await press('aux:reset')
    assert.equal((await state()).chronometer,0)
    await open('status')
    await press('aux:sysPage')
    await press('aux:n1Page')
    assert.equal((await state()).sysPage,1)
    assert.equal((await state()).n1Page,1)
    await press('rot:dimSys','drag')
    assert.equal((await state()).dimSys,1.2)
    await p.locator('#inspectDeck').click()
    await press('aux:n1Page')
    assert.equal((await state()).n1Page,1)
    await p.locator('#inspectDeck').click()
    await open('wide')
    await press('pedal:0','pedal')
    await press('pedal:1','pedal')
    if(model==='a380'){
      await press('aux:trayL')
      assert.equal((await state()).trayL,true)
    }
    await press('aux:handset')
    assert.equal((await state()).source,2)
    assert.equal((await state()).monitor,true)
    await press('aux:handset')
    assert.equal((await state()).monitor,false)
    await press('aux:warning')
    assert.ok((await state()).testUntil>1||(await state()).acknowledged)
    await p.mouse.move(0,0)
    await snap(model+'-fuel','seat-status','clean')
    await snap(model+'-instruments','seat-wide','clean')
    await writeFile(base+'/'+model+'-commands.json',JSON.stringify(results,null,2))
    console.log(model,results.length,'pointer events checked, including inspection lock and focus')
  }
}
