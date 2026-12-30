import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {regions,rad} from '../src/sim/regions.js'
import {onPavement} from '../src/sim/taxiways.js'
import {createFlight,step} from '../src/sim/flight.js'
import {suspension} from '../src/sim/runway.js'
import {seatHeight} from '../src/sim/seat-motion.js'
import {rainHaze} from '../src/sim/rain.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {papiUnits,papiSignal} from './src/render/papi.js'
    export {airfieldLights} from './src/render/airport.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.bin':'empty'}
})
const {T,papiUnits,papiSignal,airfieldLights}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
const signal=(lamp,eye,night=false,density=0)=>papiSignal(lamp,eye,night,density,new T.Vector3())
const colour=v=>v.x<.0001?'-':v.y>.5*v.x?'W':'R'
const pattern=(units,eye)=>units.map(u=>colour(signal(u,eye))).join('')
function at(lamp,angle,distance=1500,azimuth=0){
  return new T.Vector3(lamp.x+distance*Math.tan(azimuth*rad),
    lamp.height+distance*Math.tan(angle*rad),distance-lamp.s)
}

for(const r of Object.values(regions)){
  test(r.airport+' aligns the bars with the landing threshold, off pavement and facing the approach',()=>{
    const units=papiUnits(r)
    assert.equal(units.length,r.id==='hk'?8:4)
    const bars=units.length/4
    for(const [i,lamp] of units.entries()){
      assert.equal(lamp.s,r.threshold+495)
      assert.equal(lamp.x,(i<4?-1:1)*(r.width/2+15.5+9*(i%4)))
      for(const dx of [-.56,.56])for(const ds of [-.33,1.15])assert.ok(!onPavement(r,lamp.x+dx,lamp.s+ds))
      near((lamp.aim/rad-3)*60,[35,15,-15,-35][i%4])
      const below=signal(lamp,at(lamp,lamp.aim/rad-.026))
      const above=signal(lamp,at(lamp,lamp.aim/rad+.026))
      near(below.y/below.x,.012)
      near(above.y/above.x,.945)
      const middle=signal(lamp,at(lamp,lamp.aim/rad))
      near(middle.y/middle.x,.4785)
    }
    for(const [angle,expected] of [[2.2,'RRRR'],[2.6,'RRRW'],[3,'RRWW'],[3.4,'RWWW'],[3.8,'WWWW']]){
      const eye=at(units[0],angle)
      eye.x=0
      assert.equal(pattern(units,eye),expected.repeat(bars))
    }
  })
}

test('side, rear and extreme elevation views cannot show an on-slope indication',()=>{
  const u=papiUnits(regions.hk)[0],centre=at(u,3)
  const rear=centre.clone()
  rear.z=-u.s-20
  for(const pos of [rear,at(u,3,600,11),at(u,3,600,-11),at(u,9),at(u,-3)]){
    assert.equal(signal(u,pos).length(),0)
  }
  assert.ok(signal(u,at(u,3,1500,9)).x<signal(u,centre).x)
  const far=at(u,3,3300)
  const clear=signal(u,far,true,.000185)
  const haze=signal(u,far,true,rainHaze(.000185,{wet:true},far.y))
  assert.ok(haze.x>0&&haze.x<clear.x&&clear.x<signal(u,centre,true).x)
  assert.ok(signal(u,centre,true).x>signal(u,centre,false).x)
  near(haze.y/haze.x,clear.y/clear.x)
})

function pilot(a){
  const m=a.seatMotion
  const seat=new T.Vector3(m.right,(a.model==='a380'?1.68:4.08)+seatHeight(m,-32.3),-32.3-m.forward)
  return seat.applyEuler(new T.Euler(a.pitch,-a.yaw,-a.bank,'YXZ')).add(new T.Vector3(a.x,suspension(a).height,-a.s))
}

for(const model of ['b748','a380'])for(const id of ['inbound','final']){
  test(model+' '+id+' sees two red and two white on the actual managed approach before flare',t=>{
    const a=createFlight(id,{model,auto:true})
    const units=papiUnits(a.region)
    let samples=0,low=Infinity,high=-Infinity
    for(let i=0;i<10000&&!a.ended&&a.s<a.region.threshold-90;i++){
      if(i%60===0){
        const eye=pilot(a)
        const angle=Math.atan2(eye.y-units[0].height,eye.z+units[0].s)/rad
        low=Math.min(low,angle)
        high=Math.max(high,angle)
        assert.equal(pattern(units,eye),'RRWW'.repeat(units.length/4),
          's='+a.s+' m, eye='+eye.y+' m, pitch='+a.pitch/rad+'°')
        samples++
      }
      step(a)
    }
    assert.ok(samples>60&&a.s>=a.region.threshold-90)
    assert.ok(a.ap.gs&&!a.ap.flare)
    t.diagnostic('PAPI '+model+' '+a.region.airport+' '+samples+' samples, '+low.toFixed(3)+'–'+high.toFixed(3)+' degrees')
  })
}

test('the existing fixture and point draws carry pitched optics and recompute the signal for each pass',()=>{
  const field=new T.Scene(),bulbs=[]
  field.fog=new T.FogExp2(0x263446,.000185)
  airfieldLights(field,regions.hk,true,bulbs)
  assert.equal(field.children.length,2)
  const fixtures=field.getObjectByName('Runway light fixtures')
  const lights=field.children.find(o=>o.isPoints)
  const units=papiUnits(regions.hk)
  const {position,indicator}=lights.geometry.attributes
  assert.equal(position.count,bulbs.length+3*units.length)
  assert.equal(indicator.count,position.count)
  const axes=units.map(()=>[])
  const m=new T.Matrix4(),size=new T.Vector3(),point=new T.Vector3()
  for(let i=0;i<fixtures.count;i++){
    fixtures.getMatrixAt(i,m)
    size.setFromMatrixScale(m)
    if(Math.abs(size.x-.121)>.0001||Math.abs(size.y-.11)>.0001)continue
    point.setFromMatrixPosition(m)
    const j=units.findIndex(u=>Math.abs(u.x-point.x)<.2&&Math.abs(u.s+point.z)<.01)
    assert.ok(j>=0)
    const v=new T.Vector3(0,0,1).transformDirection(m)
    near(Math.atan2(v.y,v.z),units[j].aim)
    axes[j].push(point.clone())
  }
  for(const [i,centres] of axes.entries()){
    assert.equal(centres.length,3)
    for(const [j,p] of centres.entries()){
      const index=bulbs.length+i*3+j
      assert.equal(indicator.getX(index),i+1)
      assert.ok(p.distanceTo(new T.Vector3().fromBufferAttribute(position,index))<.012)
    }
  }
  const view=new T.PerspectiveCamera(),beams=lights.material.uniforms.beams.value
  const read=eye=>{
    view.position.copy(eye)
    view.updateMatrixWorld()
    lights.onBeforeRender(null,field,view)
    return beams.map(colour).join('')
  }
  const direct=at(units[0],3)
  direct.x=0
  assert.equal(read(direct),'RRWWRRWW')
  const mirror=direct.clone()
  mirror.y*=-1
  assert.equal(read(mirror),'--------')
  assert.equal(read(direct),'RRWWRRWW')
  const strength=beams[0].x
  field.fog.density=.0007
  view.rotation.y=.3
  assert.equal(read(direct),'RRWWRRWW')
  assert.ok(beams[0].x<strength)
})
