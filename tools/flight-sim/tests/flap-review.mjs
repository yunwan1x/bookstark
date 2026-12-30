import assert from 'node:assert/strict'
import {renderSample} from './weather-review.mjs'

// Metres in the player aircraft's frame. The upper camera looks across
// the port inboard flap towards the next run. From the opposite side,
// inspect the gap between the fixed and moving fairings under the wing.
const views={
  b748:{
    upper:{eye:[-6.14,1.03,10.25],target:[-11.09,-1.03,6.91]},
    track:{eye:[9.36,-3.12,7.72],target:[11.77,-1.23,6.15]}
  },
  a380:{
    upper:{eye:[-6.47,1.38,10.34],target:[-11.93,-1.22,6.21]},
    track:{eye:[11.17,-3.67,6.91],target:[13.68,-1.65,5.46]}
  }
}

export async function flapReview(page,id,records,snap,viewport){
  const wide=id==='trailing-380',model=wide?'a380':'b748'
  const {upper,track}=views[model]
  await page.setViewportSize(viewport)
  await page.evaluate(async model=>{
    window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
    await window.setup('takeoff',false,false,'day')
    await window.review('external')
  },model)
  // Freeze attitude, strut loading, sun, time and focal length. Only set
  // the two existing controls. Neither version needs model-specific hooks.
  let instant
  async function inspect(name,pose,angle,spoilers=0){
    const key=id+'-'+name,options={...pose,angle,spoilers}
    const state=await page.evaluate(options=>window.flapView(options),options)
    assert.equal(state.model,model)
    assert.equal(state.angle,angle)
    assert.equal(state.spoilers,spoilers)
    instant??=state.time
    assert.equal(state.time,instant)
    const shot=records[key]={...state,...pose,weather:'day'}
    await snap(key)
    if(spoilers)shot.performance=await renderSample(page,false,['flap',options])
  }
  for(const angle of [0,10,20,30])await inspect('upper-'+angle,upper,angle)
  await inspect('spoilers',upper,30,1)
  await inspect('track',track,30)

  // Reset the scene so the passenger view uses the real flap detent and
  // touchdown logic. Match the left window in pane-shower / pane-shower-380.
  await page.evaluate(async wide=>{
    await window.setup(wide?'final':'takeoff',false,false,'night')
    await window.review('seat-pilot',wide?'impact':'')
  },wide)
  await page.locator('[data-seat="passenger"]').click()
  await page.waitForSelector('#servicePanel')
  const seat=page.locator('[data-zone="5"]')
  await seat.click()
  await page.mouse.move(5,5)
  assert.equal(await seat.getAttribute('aria-pressed'),'true')
  const state=await page.evaluate(dt=>{
    const s=window.simulate(dt)
    return {model:s.model,mode:s.mode,time:s.time,detent:s.flaps,spoilers:s.system.spoiler,ended:s.ended}
  },wide?1.5:0)
  assert.equal(state.model,model)
  assert.equal(state.mode,'passenger')
  assert.ok(!state.ended)
  assert.equal(state.detent,wide?30:20)
  if(wide)assert.ok(state.spoilers>0)
  const key=id+'-cabin'
  records[key]={...state,weather:'night',zone:5}
  await snap(key)
}
