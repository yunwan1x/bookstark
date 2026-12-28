import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {trafficModel} from '../src/scenes/highway/highway-sim.js'
import {credits} from '../src/vehicles/fleet.js'
import {roadsideFleet} from '../src/vehicles/road-fleet.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {Raycaster,Mesh,MeshBasicMaterial,Vector3,DoubleSide,BufferGeometry,Float32BufferAttribute}=await import('three')
const {makeHighwayTraffic}=await import('../src/scenes/highway/highway-traffic.js')
const {makeCar}=await import('../src/vehicles/cars.js')
const {streetBody}=await import('../src/scenes/city/vehicle-lod.js')
const {registerMesh}=await import('../src/vehicles/mod-mesh.js')
hooks.deregister()
for(const id of Object.keys(credits)){
  const bytes=readFileSync(new URL('../mods/'+id+'.bin',import.meta.url))
  registerMesh(id,Uint8Array.from(bytes).buffer)
}

const car=id=>({...trafficModel(id),id,type:'car',x:0,z:0,yaw:0,s:0,v:0,brake:true})
function fleet(t,traffic,city=true){
  const group=makeHighwayTraffic(null,0,{},null,undefined,undefined,city?(v,day)=>day:undefined)
  const sim={traffic,city,time:0,day:.08,ego:{x:0,z:0,s:0}}
  t.after(()=>group.userData.dispose())
  return {sim,obj:name=>group.getObjectByName(name),view:z=>group.userData.update(sim,{x:0,z})}
}

test('跟车看高位制动灯，十二款车的车窗或扰流板都露出完整灯带，三档简模位置相同',t=>{
  const entries=Array.from(new Set(roadsideFleet),spec=>{
    const id=Array.from({length:28},(_,i)=>i).find(i=>trafficModel(i)===spec)
    assert.notEqual(id,undefined,spec.id)
    return {spec,v:car(id)}
  })
  const {sim,view,obj}=fleet(t,entries.map(e=>e.v))
  const ray=new Raycaster(),eye=new Vector3(),aim=new Vector3(),forward=new Vector3(0,0,-1)
  const material=new MeshBasicMaterial({side:DoubleSide})
  t.after(()=>material.dispose())
  for(const [dist,prefix] of [[7,''],[35,'City '],[100,'Car LOD 1 '],[220,'Car LOD 0 ']]){
    sim.city=dist<76
    view(dist)
    for(const e of entries){
      const {spec,v}=e
      const mesh=prefix?obj(prefix+spec.id):obj('Highway car '+v.id).children[0]
      const mount=mesh.material.uniforms.stopMount.value
      const spoiler=['yuanplus','songplus','seagull','xtrail'].includes(spec.id)
      assert.equal(mount.w,spoiler?15:2)
      assert.ok(mount.x>.72&&mount.x<.96&&mount.z*spec.w>.13&&mount.z*spec.w<.25)
      if(!prefix){
        e.mount=mount.clone()
        const stock=makeCar(spec,{stockTraffic:true})
        assert.equal(mesh.geometry.index.count,stock.children[0].geometry.index.count,spec.id)
        stock.children[0].material.dispose()
      }else assert.deepEqual(mount,e.mount)
      const body=new Mesh(mesh.geometry,material)
      // Trace from both the centre and the ends of the strip. A following
      // eye must see this patch without a roof or boot lid in front.
      for(const u of [-.94,-.45,.003,.45,.94]){
        const x=mount.z*u,bow=spoiler?x*x:0
        const label=spec.id+' '+dist+' m '+u
        ray.set(eye.set(x*spec.w,(mount.x-.234*bow)*spec.h,8),forward)
        const hit=ray.intersectObject(body,false)[0]
        assert.ok(hit,label)
        assert.equal(mesh.geometry.attributes.surface.getX(hit.face.a),mount.w,label)
        assert.ok(Math.abs(hit.point.z/spec.l-mount.y+.214*bow)<(spoiler?.004:.052),label)
        eye.set(u*2.5,1.23,10)
        ray.set(eye,aim.subVectors(hit.point,eye).normalize())
        const seen=ray.intersectObject(body,false)[0]
        assert.ok(seen&&seen.point.distanceTo(hit.point)<.002,label)
      }
    }
  }
})

test('同款车制动、转向、停泊和松刹车在交接带内独立，车灯复用原有材质和实例批次',t=>{
  const traffic=[8,36,64,92].map(car)
  traffic[0].brake=false
  traffic[0].signal=1
  traffic[2].parked=true
  traffic[3].signal=-1
  const {sim,view,obj}=fleet(t,traffic)
  const detail=id=>obj('Highway car '+id).children[0].material
  const proxy=()=>obj('City '+trafficModel(8).id)
  view(26)
  const batch=proxy(),finish=detail(8)
  assert.equal(batch.count,4)
  for(const m of [finish,batch.material]){
    const shader=m.fragmentShader
    assert.match(shader,/float brakeLamp=occupied>\.5\?signalState\.y:0\.;/)
    assert.match(shader,/if\(brakeLamp>\.5\)\{\s*vec2 mask=/)
    assert.match(shader,/eyeLocal\.z>0\./)
    assert.equal(shader.match(/uniform vec4 stopMount;/g)?.length,1)
  }
  function check(){
    assert.equal(proxy(),batch)
    assert.equal(detail(8),finish)
    for(const [i,v] of traffic.entries()){
      const near=detail(v.id).uniforms,state=batch.geometry.attributes.trafficState
      const on=!v.parked&&v.brake
      assert.equal(near.occupied.value>.5&&near.signalState.value.y>.5,on)
      assert.equal(state.getZ(i)<64&&state.getY(i)>.5,on)
      assert.equal(near.trafficBlink.value,state.getX(i))
      assert.ok(near.trafficMix.value>0&&near.trafficMix.value<1)
    }
  }
  check()
  for(const v of traffic)v.brake=!v.brake
  sim.day=1
  sim.time=.34
  view(26)
  check()
})

test('简模只采样主车身，近景小件共享顶点时也不会拉歪灯带所在的面',t=>{
  const spec=trafficModel(8),stock=makeCar(spec,{stockTraffic:true})
  t.after(()=>stock.children[0].material.dispose())
  const skin=[[0,.78,.3],[.45,.78,.3],[0,1.13,.3]]
  // The extra point falls in the first point's cell. An unfiltered
  // position pass would move the corner even if its triangle were skipped.
  const extra=[skin[2],[.012,.785,.302],[.44,1.14,.3]]
  function proxy(vertices,index){
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(vertices.flat(),3))
    geometry.setAttribute('normal',new Float32BufferAttribute(vertices.flatMap(()=>[0,0,1]),3))
    geometry.setAttribute('surface',new Float32BufferAttribute(vertices.map(()=>1),1))
    if(index)geometry.setIndex(index)
    if(vertices.length>3)geometry.userData.detailStart=3
    const g=streetBody({userData:stock.userData,children:[{geometry},...stock.children.slice(1)]},spec)
    t.after(()=>{geometry.dispose();g.dispose()})
    return g
  }
  const ref=proxy(skin)
  for(const g of [proxy([...skin,...extra]),proxy([...skin,...extra.slice(1)],[0,1,2,2,3,4])]){
    assert.deepEqual(g.index.array,ref.index.array)
    assert.deepEqual(g.attributes.position.array,ref.attributes.position.array)
  }
})

test('雨夜投射灯中心随车型匹配，近中远四档照亮可见灯罩并保留白色倒车片',t=>{
  const entries=Array.from(new Set(roadsideFleet),spec=>{
    const id=Array.from({length:28},(_,i)=>i).find(i=>trafficModel(i)===spec)
    return {spec,v:car(id)}
  })
  const {sim,obj,view}=fleet(t,entries.map(e=>e.v))
  sim.weather='rain'
  const surface=new MeshBasicMaterial({side:DoubleSide})
  t.after(()=>surface.dispose())
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,1))
  for(const [dist,prefix] of [[7,''],[35,'City '],[100,'Car LOD 1 '],[220,'Car LOD 0 ']]){
    sim.city=dist<76
    view(dist)
    for(const e of entries){
      const {spec,v}=e
      const mesh=prefix?obj(prefix+spec.id):obj('Highway car '+v.id).children[0]
      const {x,y,z:w,w:h}=mesh.material.uniforms.trafficProjector.value
      assert.ok(x>.27&&x<.46&&y>.31&&y<.56)
      const shader=mesh.material.fragmentShader
      assert.ok(shader.includes('occupied>.5&&night>0.'))
      assert.ok(shader.includes('frontGuide=abs(kind-4.)<.5&&pos.z<-.33'))
      assert.ok(shader.includes('occupied>.5&&trafficBlink*pos.x'))
      const body=new Mesh(mesh.geometry,surface)
      for(const sign of [-1,1]){
        let hits=0
        for(const [du,dv] of [[0,0],[.45,0],[-.45,0],[0,.45],[0,-.45]]){
          ray.ray.origin.set(sign*(x+w*du)*spec.w,(y+h*dv)*spec.h,-5)
          const hit=ray.intersectObject(body,false)[0]
          if(!hit||hit.point.z>-.33*spec.l)continue
          const kind=mesh.geometry.attributes.surface.getX(hit.face.a)
          if(kind>=10&&kind<=12)hits++
        }
        assert.ok(hits>=1,spec.id+' '+dist+'m '+sign+' lamp blocked')
      }
    }
  }
})
