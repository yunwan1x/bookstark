import assert from 'node:assert/strict'
import {renderSample} from './weather-review.mjs'

// Follow the entire assisted flight offline. No position, altitude, wind or
// time writes. The replay skips display frames between measured checkpoints.
export async function routeSkyReview(page,id,records,snap,viewport){
  const phone=id.endsWith('-380'),model=phone?'a380':'b748',weather=phone?'sunset':'day'
  const prefs=await page.evaluate(()=>window.weatherDefaults())
  try{
    await page.setViewportSize(phone?{width:390,height:844}:viewport)
    await page.evaluate(async({model,weather,phone})=>{
      window.showHome()
      window.fleetReview(model,phone?'chinasouthernairlines':'cola')
      await window.flyCheck(model,weather,false,phone)
    },{model,weather,phone})
    let last
    const stages=[
      ['climb',{time:575,mode:'cockpit'}],
      ['wing',{time:800,mode:'wing'}],
      ['sea',{remaining:1900000,tilt:75}],
      ['cruise',{remaining:1850000,tilt:28}],
      ['coast',{remaining:540000,tilt:109}],
      ['before',{remaining:120080,tilt:67}],
      ['after',{remaining:119905,tilt:67}],
      ['breakout',{remaining:55000,tilt:10}],
      ['final',{remaining:3650,mode:'cockpit'}],
      ['arrival',{phase:'off',tilt:11}]
    ]
    for(const [name,check] of stages){
      const key=id+'-'+name
      const row=records[key]=await page.evaluate(opts=>window.flyUntil(opts),check)
      if(last)assert.ok(row.t>last.t&&row.distance>last.distance)
      assert.ok((row.auto||name==='arrival')&&!row.strike&&!row.tiles.online)
      if(name==='before')assert.equal(row.airport,'VHHH')
      if(name==='after'){
        assert.equal(row.airport,'RJTT')
        assert.ok(row.t-last.t<2)
        assert.ok(Math.abs(last.h-row.h)<10)
      }
      if(name==='arrival')assert.ok(row.atStand&&row.landing)
      await snap(key)
      if(name==='cruise'||name==='breakout'){
        row.performance=await renderSample(page)
        console.log(key,row.performance)
      }
      console.log(key,Math.round(row.t),Math.round(row.h),row.phase,row.airport,Math.round(row.rem))
      last=row
    }
  }finally{
    await page.evaluate(state=>{
      window.showHome()
      window.weatherDefaults(state)
    },prefs)
    await page.setViewportSize(viewport)
  }
}
