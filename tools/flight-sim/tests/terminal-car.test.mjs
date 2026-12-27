import test from 'node:test'
import assert from 'node:assert/strict'
import {car,roadHeight} from '../src/render/terminal-traffic.js'
const make=(hk=true,cab=true,level=1,index=0)=>car({car(){},hk},7,105,Math.PI/2,index,cab,level)
test('R01 • the two forecourts share one vehicle plan, with tyres on each road',()=>{
  const a=make(),b=make(true,true,2)
  assert.equal(a.yaw,0)
  assert.equal(a.y,.0186)
  assert.equal(b.y,-.0039)
  assert.deepEqual({...a,y:b.y,level:2},b)
  assert.equal(new Set(Array.from({length:6},(_,i)=>make(true,true,1,i).color)).size,6)
  assert.ok(make(false).wagon)
  assert.ok(!make(false,true,1,1).wagon)
})
import {motion,passing,rollingRadius} from '../src/render/terminal-traffic.js'
test('R02 • moving traffic is separated from the queue, at least 17 m apart and out of sight when recycled',()=>{
  for(const level of [1,2]){
    const cars=[]
    passing({car:c=>cars.push(c)},level)
    assert.equal(cars.length,5)
    let jumps=0
    for(let frame=0;frame<=3600;frame++){
      const t=frame/30
      const points=cars.map(c=>{
        assert.ok(c.d-105.105>2.8)
        const p=motion(c,t),q=motion(c,t+1/30)
        if(q.u<p.u){assert.ok(Math.max(p.y,q.y)<-4);jumps++}
        else assert.ok(Math.abs((p.roll-q.roll)*rollingRadius-(q.u-p.u))<1e-10)
        return p.u
      }).sort((a,b)=>a-b)
      points.push(points[0]+160)
      for(let j=1;j<points.length;j++)assert.ok(points[j]-points[j-1]>16.99)
    }
    assert.ok(jumps>16)
  }
})
import {build} from 'esbuild'
import {resolve} from 'node:path'
const bundled=await build({entryPoints:['src/render/road-car.js'],bundle:true,platform:'node',format:'esm',write:false,
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')}})
const model=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].text).toString('base64'))
function parts(...methods){
  const g=model.panels()
  for(const m of methods)model[m](g,make())
  return g.layers
}
const coords=(layer,axis)=>layer.p.filter((_,i)=>i%3===axis)
test('R03 • outer steel curves and clears both wheel openings',()=>{
  const body=parts('body').get('paint')
  const xs=coords(body,0),ys=coords(body,1),zs=coords(body,2)
  assert.ok(body.p.every(Number.isFinite))
  assert.ok(new Set(zs).size>220)
  for(const x of [-1.325,1.367]){
    assert.ok(Math.min(...ys.filter((_,i)=>Math.abs(xs[i]-x)<.05))>.655)
  }
  assert.ok(Math.max(...zs)<.89)
})
test('R04 • four 634 mm tyres touch the plane, with separate spinning hub UVs inside the texture',()=>{
  const data=parts('wheels')
  const y=coords(data.get('rubber'),1)
  assert.equal(Math.min(...y),0)
  assert.equal(Math.max(...y),.634)
  assert.equal(y.filter(z=>z===0).length,24)
  const {p,uv}=data.get('wheels')
  assert.equal(p.length/3,uv.length/2)
  assert.ok(uv.every(v=>v>0&&v<.5))
})
test('R05 • floor shadow is alpha feathered, raised less than 4 mm, underbody is not a board on the road',()=>{
  const data=parts('underside')
  assert.ok(coords(data.get('shadow'),1).every(y=>y>0&&y<.004))
  assert.ok(Math.min(...coords(data.get('trim'),1))>.1)
  assert.match(model.shadowSource,/smoothstep.*length\(hub\)/)
})
test('R06 • roof has longitudinal and transverse crown, Japanese tall wagon has a distinct profile',()=>{
  const a=parts('roof').get('silver')
  const b=model.panels()
  model.roof(b,make(false))
  const height=l=>Math.max(...coords(l,1))
  assert.ok(new Set(coords(a,1)).size>60)
  assert.ok(height(b.layers.get('paint'))>height(a)+.09)
  assert.ok(Math.min(...coords(b.layers.get('paint'),0))< -1.72)
})
test('R07 • four doors, front and rear glass have true rake and camber, independent of instant rotation hacks',()=>{
  const layer=parts('glass').get('glass')
  const xs=coords(layer,0),zs=coords(layer,2)
  for(const s of [-1,1]){
    assert.ok(xs.filter(x=>s*x>.75).length>50)
    assert.ok(new Set(zs.filter(x=>s*x>.69)).size>35)
  }
  assert.ok(Math.min(...coords(layer,1))>.83)
})
test('R08 • cabin has two rows and covered headrests below the ceiling',()=>{
  const layer=parts('cockpit').get('trim')
  const ys=coords(layer,1),xs=coords(layer,0),zs=coords(layer,2)
  for(const x of [-1.034,-.04])for(const s of [-1,1]){
    assert.ok(xs.some((v,i)=>Math.abs(v-x)<.09&&ys[i]>1.195&&s*zs[i]>.32))
  }
  assert.ok(Math.max(...ys)<1.45)
})
test('R09 • headlights and rear lamps wrap the corners and map amber to the outside',()=>{
  const l=parts('lamps').get('optics')
  assert.equal(l.p.length/3,l.uv.length/2)
  const x=coords(l,0),z=coords(l,2)
  for(const sign of [-1,1])for(const side of [-1,1]){
    const i=x.findIndex((v,i)=>sign*v>1.95&&side*z[i]>.815)
    assert.ok(i>=0&&l.uv[i*2]<.02)
    assert.equal(Math.floor(l.uv[2*i+1]*4),sign===1?3:2)
  }
})
test('R10 • valance and bumper surfaces remain within garage bay limits',()=>{
  const l=parts('valance').get('trim')
  assert.ok(Math.max(...coords(l,0))>2.3)
  assert.ok(Math.max(...coords(l,0).map(Math.abs))<2.323)
  assert.ok(Math.max(...coords(l,2))<.9)
  assert.ok(Math.min(...coords(l,1))>.2)
})
test('R11 • both mirrors clear the adjacent pedestrian strip and all 4 handles have rebates',()=>{
  const l=parts('doors').get('trim')
  const z=coords(l,2)
  assert.ok(Math.max(...z)<=1.03201&&Math.min(...z)>=-1.03201)
  for(const s of [-1,1])assert.ok(z.some(v=>s*v>1.02))
  assert.ok(coords(l,1).filter(y=>y>.735&&y<.81).length>=4*24)
})
test('R12 • divided plate cells, four roof faces, rear door text and seat badge are located on body',()=>{
  const l=parts('markings')
  assert.equal(l.get('plate').ix.length,12)
  assert.ok(l.get('label').uv.every(n=>n>0&&n<1))
  const x=coords(l.get('label'),0)
  assert.ok(x.filter(v=>v<-.39).length>=120)
  assert.equal(x.filter(v=>v>2.29).length,4)
  const calls=[]
  const g=new Proxy({fillText(...v){calls.push(v[0])}},{get:(o,n)=>o[n]||(()=>{})})
  model.tagSheet(true,{getContext:()=>g})
  assert.equal(new Set(calls.slice(0,24)).size,12)
})
test('R13 • clear coat has distinct roughness and directional reflections do not affect tyre rubber',()=>{
  const mat=id=>model.finish(id,false,2)
  const paint=mat('paint'),tyre=mat('rubber')
  assert.ok(paint.roughness<.28&&tyre.roughness>.8)
  const code=m=>{
    const state={fragmentShader:'#include <opaque_fragment>'}
    m.onBeforeCompile(state)
    return state.fragmentShader
  }
  assert.match(code(paint),/fresnel/)
  assert.doesNotMatch(code(tyre),/fresnel/)
})
test('R14 • glass keeps its depth test and reflects the street more strongly at grazing incidence',()=>{
  const glass=model.finish('glass',true,1)
  assert.equal(glass.depthWrite,false)
  assert.equal(glass.transparent,true)
  assert.equal(glass.depthTest,true)
  const shader={fragmentShader:'#include <opaque_fragment>'}
  glass.onBeforeCompile(shader)
  assert.match(shader.fragmentShader,/diffuseColor.a=clamp.*fresnel/)
  assert.ok(glass.opacity>.5&&glass.opacity<.8)
})
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js'
test('R15 • live traffic changes matrices and shares angular phase, parked cabs stay fixed',()=>{
  const cars=[make()]
  passing({car:c=>cars.push(c)},1)
  const root=new T.Group(),tick=model.motorPool(root,cars,new T.Texture(),false,new T.Texture())
  const cab=root.getObjectByName('Taxi paint'),wheels=root.getObjectByName('Traffic wheels')
  const shader={uniforms:{},vertexShader:'#include <beginnormal_vertex>\n#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'}
  wheels.material.onBeforeCompile(shader)
  const v=cab.instanceMatrix.version,x=wheels.instanceMatrix.array[12]
  tick(1.33)
  assert.equal(cab.instanceMatrix.version,v)
  assert.notEqual(wheels.instanceMatrix.array[12],x)
  assert.ok(Math.abs(shader.uniforms.turn.value)>.3)
  assert.match(shader.vertexShader,/transformed.xy=roll/)
  for(const m of root.children){
    for(const a of Object.values(m.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
    assert.ok(m.geometry.index.array.every(i=>i<m.geometry.attributes.position.count))
  }
})
test('R16 • turn signals and bumper corners project past the front and rear fenders',()=>{
  const a=parts('lamps').get('optics'),b=parts('valance').get('trim')
  for(const s of [-1,1])for(const d of [-1,1]){
    const angular=(layer,outer)=>{
      const z=coords(layer,2)
      return coords(layer,0).some((x,i)=>x*s>2&&x*s<2.23&&d*z[i]>outer)
    }
    assert.ok(angular(a,.845))
    assert.ok(angular(b,.853))
  }
})
import {roadPolish} from '../src/render/terminal-curb.js'
test('R20 • live reflections use the existing floor texture without a feedback loop, headlamps only project outside at night',()=>{
  const a=make(),b=make(true,false,0)
  assert.ok(model.prototype(a,true).has('beam'))
  assert.ok(!model.prototype(b,true).has('beam'))
  assert.ok(!model.prototype(a,false).has('beam'))
  const road=new T.Mesh()
  road.layers.enable(4);road.layers.enable(5)
  const pass={image:{value:{}},on:{value:1},size:{value:new T.Vector2(1080,608)}}
  roadPolish(road,pass,true)
  assert.ok(!road.layers.isEnabled(4)&&road.layers.isEnabled(5))
  const s={uniforms:{},fragmentShader:'#include <opaque_fragment>'}
  road.material.onBeforeCompile(s)
  assert.equal(s.uniforms.lanes,pass.image)
  assert.match(s.fragmentShader,/textureLod\(lanes/)
})

test('R20 review • indicator edges return into the body instead of leaving a slot at both rear corners',()=>{
  const trim=parts('lamps').get('trim')
  const x=coords(trim,0),y=coords(trim,1),z=coords(trim,2)
  for(const side of [-1,1])for(const sign of [-1,1]){
    const i=z.findIndex((v,j)=>v*side>.86&&x[j]*sign>1.93)
    assert.ok(i>=0)
    assert.ok(z.some((v,j)=>Math.abs(v-z[i]+side*.092)<1e-6&&Math.abs(y[j]-y[i])<1e-6&&Math.abs(x[j]-x[i]+sign*.057)<1e-6))
  }
})
