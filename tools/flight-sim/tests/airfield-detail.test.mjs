import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {regions} from '../src/sim/regions.js'
import {taxiLines,sideOf,countLinks,linkAt,noseArm,apronX,stands} from '../src/sim/taxiways.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export * from './src/render/airfield.js'
    export {markings,airfieldLights} from './src/render/airport.js'
    export {gateEquipment,apronShadow} from './src/render/apron.js'
    export {serviceLots} from './src/render/service-lots.js'
  `,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.bin':'empty'}
})
const scene=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
const {T}=scene
const near=(v,w)=>assert.ok(Math.abs(v-w)<.0005,v+' vs '+w)
test('turf world coordinates line up with both strips and a second sample breaks the 41 m repeat',()=>{
  for(const r of Object.values(regions)){
    const root=new T.Group(),map=new T.Texture()
    scene.turf(root,map,r,sideOf(r))
    const grass=root.children[0],shader={uniforms:{},fragmentShader:T.ShaderLib.lambert.fragmentShader}
    grass.material.onBeforeCompile(shader)
    assert.equal(shader.fragmentShader.match(/texture2D\(map,/g).length,2)
    const {position,uv}=grass.geometry.attributes
    for(let i=0;i<position.count;i+=11){
      const world=grass.localToWorld(new T.Vector3().fromBufferAttribute(position,i))
      const p=new T.Vector2().fromBufferAttribute(uv,i).multiply(map.repeat).multiplyScalar(41).add(shader.uniforms.turfOrigin.value)
      near(p.x,world.x);near(p.y,-world.z)
    }
    assert.equal(root.children.length,1)
  }
})

test('taxi lines have shared bend seams and finish on the nose wheel stop mark',()=>{
  for(const r of Object.values(regions)){
    const paths=taxiLines(r)
    for(const path of paths){
      const ribbon=scene.lineRibbon(path,.19)
      for(const [i,[a,b,c,d]] of ribbon.entries()){
        assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])>=.3799)
        if(i)assert.deepEqual([a,b],[ribbon[i-1][3],ribbon[i-1][2]])
        assert.ok([...a,...b,...c,...d].every(Number.isFinite))
      }
    }
    for(const [i,path] of paths.slice(-stands.length).entries()){
      const [,,a,b]=scene.lineRibbon(path,.19).at(-1)
      near((a[0]+b[0])/2,sideOf(r)*(apronX+noseArm))
      near((a[1]+b[1])/2,stands[i].s)
    }
  }
})

function canvasStub(t){
  const calls=[]
  const context=new Proxy({fill:()=>calls.push(1),createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})})
  const old=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>context})}
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  return calls
}

function instances(obj){
  return Array.from({length:obj.count},(_,i)=>{
    const m=new T.Matrix4()
    obj.getMatrixAt(i,m)
    return {p:new T.Vector3().setFromMatrixPosition(m),size:new T.Vector3().setFromMatrixScale(m),m}
  })
}

test('without an apron map the dry taxiway and contrast remain vertex coloured',t=>{
  canvasStub(t)
  const root=new T.Group()
  const floor=scene.taxiway(root,regions.tokyo,1,null,[],false)
  for(const m of [floor,...['Taxiway markings','Taxiway contrast'].map(key=>root.getObjectByName(key).material)]){
    assert.ok(!m.map&&m.vertexColors)
    const shader={...T.ShaderLib[m.isMeshStandardMaterial?'standard':'lambert'],uniforms:{}}
    const original=shader.fragmentShader
    m.onBeforeCompile(shader)
    assert.equal(shader.fragmentShader,original)
  }
})

test('exit signs have supported backplates, unobstructed fronts and matching blue lights',t=>{
  canvasStub(t)
  for(const r of Object.values(regions)){
    const root=new T.Group(),bulbs=[]
    scene.taxiway(root,r,sideOf(r),new T.Texture(),bulbs,false)
    const hardware=instances(root.getObjectByName('Taxiway signs and edge lights'))
    const cases=hardware.filter(({size})=>Math.abs(size.y-1.42)<.001)
    assert.equal(cases.length,8*countLinks(r)-4)
    for(const {p,m} of cases){
      const n=new T.Vector3(0,0,1).transformDirection(m)
      const local=hardware.filter(item=>item.p.distanceTo(p)<2.4)
      const cover=local.find(item=>Math.abs(item.size.y-1.24)<.001)
      near(cover.p.clone().sub(p).dot(n),-.226)
      assert.equal(local.filter(o=>o.p.y-o.size.y/2<-.115).length,2)
    }
    const lamps=bulbs.filter(b=>b[3]===0x546bff)
    assert.equal(lamps.length,12*countLinks(r))
    for(const [x,h,s] of lamps)assert.ok(hardware.some(o=>o.p.distanceTo(new T.Vector3(x,h,-s))<.05))
  }
})

test('threshold lights sit on housings and displaced-threshold arrows face the pilot',t=>{
  canvasStub(t)
  for(const r of Object.values(regions)){
    const root=new T.Group(),bulbs=[]
    scene.markings(root,r)
    scene.airfieldLights(root,r,false,bulbs)
    const {position,normal}=root.getObjectByName('Runway markings').geometry.attributes
    const far=r.id==='tokyo'?2520:3800
    let tips=0,reverseTips=0
    for(let i=0;i<position.count;i++){
      const s=-position.getZ(i)
      if((s<r.threshold||s>far)&&Math.abs(position.getX(i))<27){
        assert.ok(normal.getY(i)>.99)
        if(s===r.threshold-20)tips++
        if(s===far+20)reverseTips++
      }
    }
    assert.equal(tips,r.threshold?2:0)
    assert.equal(reverseTips,far<r.length?2:0)
    const fixtures=instances(root.getObjectByName('Runway light fixtures'))
    const lamps=bulbs.filter(([x,h,s])=>s<=r.threshold||s>=far)
    for(const [x,h,s] of lamps){
      if(s>=0&&s<=r.length&&Math.abs(x)<=30)assert.ok(h<.08)
      if(Math.abs(x)<=30)assert.ok(fixtures.some(({p})=>p.distanceTo(new T.Vector3(x,h,-s))<.05))
    }
    assert.equal(bulbs.filter(b=>b[3]===0x1de578).length,31)
  }
})

test('maintenance buildings and equipment bays leave stand leads and the service road clear',t=>{
  const calls=canvasStub(t)
  for(const r of Object.values(regions)){
    const side=sideOf(r),root=new T.Group(),lots=scene.serviceLots(r.length,side)
    for(const [i,a] of lots.entries()){
      assert.ok(Math.abs(a.x)-a.w/2>440&&Math.abs(a.x)+a.w/2<806)
      for(const b of lots.slice(i+1))
        assert.ok(Math.abs(b.x-a.x)>(a.w+b.w)/2+3||Math.abs(b.z-a.z)>(a.d+b.d)/2+3)
    }
    const shadow=scene.apronShadow(root,r,side,false)
    const before=calls.length
    shadow.objects(lots.map(({x,z,w,d,h})=>[x,h/2,z,w,h,d]))
    assert.equal(calls.length-before,lots.length*5)
    root.userData.barriers=[]
    const projected=[]
    const service=scene.gateEquipment(root,()=>.5,false,{objects:parts=>projected.push(...parts)},r,side,{airside:new T.Texture(),operations:new T.Texture(),tails:new T.Texture()})
    service.finish()
    const bays=root.userData.barriers.filter(([x])=>Math.abs(x)>380&&Math.abs(x)<415)
    assert.ok(bays.length>=13)
    for(const [x,z,w,d] of bays){
      assert.ok(Math.abs(x)-w>390&&Math.abs(x)+w<415)
      assert.ok(stands.every(p=>Math.abs(z+p.s)>41+d))
    }
    assert.ok(projected.some(([x])=>Math.abs(x)>390&&Math.abs(x)<415))
  }
})

test('jetway cuffs meet cabin facets and cargo tankers clear both outboard engines',t=>{
  canvasStub(t)
  for(const side of [-1,1])for(const rand of [0,.998]){
    const root=new T.Group()
    root.userData.barriers=[]
    const service=scene.gateEquipment(root,()=>rand,false,null,{length:0},side,
      {airside:new T.Texture(),operations:new T.Texture(),tails:new T.Texture()})
    for(let i=0;i<=14;i++)service.gate(0,-i*80,side===1?Math.PI:0,true)
    service.finish()
    const seals=root.getObjectByName('Bridge door seals').geometry.attributes.position
    // Of fifteen occupied gates, numbers 5 and 14 host freighters.
    assert.equal(seals.count,13*10*4)
    const scale=rand===0?.66:.91+.13*rand,span=rand===0?.89*scale:scale
    for(let i=0;i<40;i++){
      if(i%4<2)continue
      const v=-side*seals.getZ(i)
      near(Math.hypot((seals.getY(i)/scale-6.3),(v-.008)/span),2.97)
    }
    const cargo=.91+.13*rand
    const tanker=root.userData.barriers.find(([x,z,w])=>Math.abs(x+side*(27+32*cargo))<.02&&
      Math.abs(z+14*80+side*25*cargo)<.02&&w>4)
    assert.ok(tanker)
    const lateral=Math.abs(tanker[1]+14*80)
    assert.ok(lateral-tanker[3]>(19.72+1.84*.84)*cargo)
    assert.ok(lateral+tanker[3]<34)
    assert.ok(!root.userData.barriers.some(([x])=>Math.abs(x)>380))
  }
})

test('airport point lights take fog independently at each field',()=>{
  const first=new T.Group(),other=new T.Group()
  scene.airfieldLights(first,regions.hk,true,[])
  scene.airfieldLights(other,regions.tokyo,true,[])
  const source=first.children.find(o=>o.isPoints).material
  const destination=other.children.find(o=>o.isPoints).material
  assert.ok(source.fog&&destination.fog)
  assert.notEqual(source.uniforms.fogDensity,destination.uniforms.fogDensity)
  assert.match(source.vertexShader,/length\(v\.xyz\)/)
  assert.match(source.vertexShader,/range\*fogDensity/)
})
