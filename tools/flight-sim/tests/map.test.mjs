import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {scenarios} from '../src/sim/flight.js'
import {projection,rad} from '../src/sim/regions.js'
import {stands} from '../src/sim/taxiways.js'

const result=await build({
  entryPoints:['src/ui/map.js'],bundle:true,write:false,format:'esm',
  banner:{js:'const window={devicePixelRatio:2},ResizeObserver=class {observe(){}}'},
  plugins:[{name:'mock-satellite',setup(build){
    build.onLoad({filter:/terrain\.js$/},()=>({contents:'export async function readTiles(){return {photo:{}}}'}))
  }}]
})
const {planner}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))

// The chart uses uniform scaling, so track one angle and a scale per state.
function chart(clientWidth,clientHeight){
  const events={},stack=[],labels=new Map()
  let state,photo
  const point=(x,y)=>{
    const {u,v,angle,k}=state,c=k*Math.cos(angle),s=k*Math.sin(angle)
    return {u:u+x*c-y*s,v:v+x*s+y*c,angle,k}
  }
  const c=new Proxy({
    save(){stack.push(state)},restore(){state=stack.pop()},
    scale(n){state={...state,k:state.k*n}},
    translate(x,y){state=point(x,y)},rotate(n){state={...state,angle:state.angle+n}},
    measureText(){return {width:140}},
    drawImage(_,x,y){photo=point(x,y)},
    fillText(text,x,y){labels.set(text,point(x,y))}
  },{get:(target,key)=>target[key]??(()=>{})})
  const show=planner({clientWidth,clientHeight,setAttribute(){},
    addEventListener(key,fn){events[key]=fn},
    getContext(){state={u:0,v:0,k:.5,angle:0};labels.clear();return c}
  })
  return {show,press:key=>events.keydown({key}),labels,photo:()=>photo}
}

test('airport charts keep labels upright and aircraft aligned with imagery across zoom and stand changes',async()=>{
  for(const [width,height] of [[640,840],[970,420]]){
    const map=chart(width,height)
    for(const scenario of Object.values(scenarios))for(const {s} of scenario.full?stands:[scenario]){
      const {region:r,x,yaw=0}=scenario,proj=projection(r)
      const [u,v]=proj.uv(x,s)
      await map.show({...scenario,s})
      for(const key of ['0','-','+','+','+','+','+','0']){
        map.press(key)
        const photo=map.photo(),plane=map.labels.get('✈︎')
        const heading=(r.bearing-90+yaw)*rad
        assert.ok(Math.abs(plane.angle-heading)<1e-8)
        const px=plane.u+11*Math.sin(heading),py=plane.v-11*Math.cos(heading)
        assert.ok(Math.abs(px-photo.u-u*proj.width*photo.k)<1e-6)
        assert.ok(Math.abs(py-photo.v-v*proj.height*photo.k)<1e-6)
        const label=map.labels.get(scenario.h?scenario.name:r.airport+' · '+r.runway)
        for(const item of [label,map.labels.get('P1'),map.labels.get('P2')])assert.ok(Math.abs(item.angle)<1e-8)
        assert.ok(label.u>=81&&label.u<=width-81&&label.v>18&&py<height-12,scenario.name)
      }
    }
  }
})
