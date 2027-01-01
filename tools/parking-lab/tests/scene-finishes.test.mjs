import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {pose} from '../src/scenes/city/route.js'
import {nextStop,practiceStart} from '../src/scenes/highway/highway-stops.js'
import {junctionNetwork} from '../src/scenes/highway/highway-junction.js'
import {roadPose} from '../src/scenes/highway/highway-sim.js'
import {channels} from '../src/scenes/highway/toll-layout.js'
import {makeNetwork} from '../src/scenes/free/network.js'
import {addExpress} from '../src/scenes/free/express.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {Raycaster,Vector3,Scene,MeshLambertMaterial,Texture,HalfFloatType}=await import('three')
const {worldLight}=await import('../src/rendering/world-light.js')
const {coverReflection}=await import('../src/rendering/cover-reflection.js')
const {Batch}=await import('../src/scenes/city/geom.js')
const {streetLot}=await import('../src/scenes/city/building-plan.js')
const {tree}=await import('../src/scenes/city/greenery.js')
const {address}=await import('../src/scenes/city/neighbourhood.js')
const {stopModel}=await import('../src/scenes/highway/stop-model.js')
const {tube}=await import('../src/scenes/highway/stop-metal.js')
const {courtMaterials}=await import('../src/scenes/highway/stop-materials.js')
const {serviceCourt}=await import('../src/scenes/highway/stop-buildings.js')
const {expressCourts}=await import('../src/scenes/free/express-courts.js')
const {tollCourt}=await import('../src/scenes/highway/toll-court.js')
const {buildHighway}=await import('../src/scenes/highway/highway-world.js')
hooks.deregister()

function canvas(t){
  const draw=new Proxy({createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{})})
  const original=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>draw})}
  t.after(()=>{if(original===undefined)delete globalThis.document;else globalThis.document=original})
}
function court(t,kind){
  canvas(t)
  const model=stopModel(practiceStart(kind).place,{})
  model.textures={}
  t.after(courtMaterials(model,{},model.textures))
  return model
}

test('最初和下一处服务区的黄色网格跨路段均按实际里程拼接',t=>{
  canvas(t)
  const root=buildHighway(new Scene(),{})
  t.after(()=>root.userData.dispose())
  let site=practiceStart('service').place
  for(let i=0;i<2;i++){
    const network=junctionNetwork(roadPose,site.s)
    network.stops={}
    root.userData.update(site.s,network)
    const covered=new Set()
    for(const section of root.children){
      if(section.name!=='Road section'||section.userData.site!==site)continue
      const {uv,rock}=section.getObjectByName('pavement').geometry.attributes
      for(let j=0;j<uv.count;j+=2){
        const z=uv.getY(j)*4,d=section.userData.index*180+z-site.s
        if(d< -24||d>23)continue
        assert.equal(z+32-Math.floor(rock.getY(j)+.0005),d)
        covered.add(d)
      }
    }
    assert.equal(covered.size,48)
    do{site=nextStop(site.s+1)}while(site.kind!=='service')
  }
})

test('服务区油站、室内铺砖与坡道的材质坐标沿道路弯曲，横坡不破坏贴图',t=>{
  const model=court(t,'service')
  serviceCourt(model,{})
  // The pool shares the reflective facade batch. Only its horizontal
  // faces should be at the very same elevation on this banked site.
  const front=model.b.parts.get('front').p,water=[]
  for(let i=0;i<front.length;i+=12){
    if(front[i+1]===front[i+4]&&front[i+1]===front[i+7])water.push(front[i+1],front[i+10])
  }
  assert.ok(water.length>=4)
  assert.equal(new Set(water).size,1)
  for(const key of ['paving','apron','tile','paint']){
    const {p,uv}=model.b.parts.get(key)
    assert.equal(uv.length,p.length*2/3,key)
    assert.ok(uv.every(Number.isFinite),key)
    if(key==='paint')continue
    let samples=0
    for(let i=0;i<uv.length;i+=2){
      const x=uv[i],d=uv[i+1]
      if(key==='paving'&&x!==45.27&&x!==46.23)continue
      const h=key==='apron'?.019:key==='tile'?.141:x===45.27?.012:.133
      assert.deepEqual(p.slice(i*1.5,i*1.5+3),model.point(x,h,d))
      samples++
    }
    assert.ok(samples>=4,key)
  }
})

test('收费车道两侧从入口到出口可见连续警示带，混凝土不会穿过条纹',t=>{
  const model=court(t,'toll'),{b}=model
  tollCourt(model)
  for(const _ of b.bake()){}
  b.root.updateMatrixWorld(true)
  const parts=['solid','masonry'].map(id=>b.root.getObjectByName(id))
  for(const x of channels)for(const d of [-16,-8,-3,3,8,16])for(const k of [-1,1]){
    const {c,s}=model.basis(d)
    const ray=new Raycaster(new Vector3(...model.point(x,.19,d)),new Vector3(k*c,0,k*s))
    const [hit]=ray.intersectObjects(parts)
    assert.equal(hit?.object.name,'solid')
    assert.ok(Math.abs(hit.distance-2.07)<.005)
  }
})

test('成对合并栏杆端盖三角形后仍完整覆盖锥台两端，且法线向外',()=>{
  for(const n of [8,9,12]){
    const b=new Batch({})
    tube(b,[0,0,0],[0,2,0],1,0xffffff,n,.6)
    const {p,idx}=b.parts.get('solid')
    assert.equal(idx.length/3,2*n+4*Math.ceil((n-2)/2))
    const area=[0,0]
    for(let i=0;i<idx.length;i+=3){
      const [a,c,f]=idx.slice(i,i+3).map(j=>new Vector3().fromArray(p,j*3))
      if(c.y===a.y&&f.y===a.y)area[a.y/2]+=c.sub(a).cross(f.sub(a)).y/2
    }
    const target=n*Math.sin(2*Math.PI/n)/2
    assert.ok(Math.abs(area[0]+target)<1e-8)
    assert.ok(Math.abs(area[1]-.36*target)<1e-8)
  }
})

test('沿街门扇退入橱窗，门框转角与照片纹理拼接连续',()=>{
  const b=new Batch({}),site=streetLot(36,1)
  address(b,site)
  const {p,uv}=b.parts.get('shop')
  const {yaw}=pose(site.s)
  const depth=(p[24]-p[0])*Math.cos(yaw)+(p[26]-p[2])*Math.sin(yaw)
  assert.ok(depth>.1&&depth<.14)
  for(let i=1;i<5;i++){
    const j=12*i,u=8*i
    assert.deepEqual(p.slice(j-9,j-6),p.slice(j,j+3))
    assert.deepEqual(uv.slice(u-6,u-4),uv.slice(u,u+2))
  }
})

test('行道树涂白处和树皮共用不规则截面，树穴周围有渐暗过渡',()=>{
  const b=new Batch({})
  tree(b,34,10,.15,6)
  const {p,c}=b.parts.get('slab'),upper=b.parts.get('bark').p
  const heights=[]
  for(let j=0;j<96;j+=12){
    const i=p.length-96+j
    heights.push(p[i+7])
    assert.deepEqual(p.slice(i+6,i+9),upper.slice(j+3,j+6))
    assert.deepEqual(p.slice(i+9,i+12),upper.slice(j,j+3))
    assert.ok(c[i]<c[i+9])
  }
  assert.ok(Math.max(...heights)-Math.min(...heights)>.02)
})


test('西郊和云栖加油站的罩棚照明独立于大厅，充电桩和泵岛的标识有各自的可见范围',t=>{
  canvas(t)
  for(const fuelOnly of [true,false]){
    const model=stopModel({kind:'service',s:0,levelCourt:true,fuelOnly},{})
    model.textures={}
    t.after(courtMaterials(model,{},model.textures))
    serviceCourt(model,{})
    const {materials,b}=model
    assert.notEqual(materials.canopyLight,materials.lit)
    const lamps=b.parts.get('canopyLight'),pumps=b.parts.get('readings')
    for(const d of [81,86,92,97,103]){
      assert.ok(lamps.p.some((z,i)=>i%3===2&&Math.abs(z+d)<.85&&lamps.p[i-1]>6))
    }
    assert.equal(lamps.p.some((z,i)=>i%3===2&&z>20),!fuelOnly)
    assert.equal(lamps.p.some((v,i)=>i%3===1&&v>7.25&&v<7.32),!fuelOnly)
    assert.ok(pumps.p.some((z,i)=>i%3===2&&z< -80))
    for(const [name,part] of b.parts){
      assert.ok(materials[name]||name==='leaf',name)
      assert.ok(part.p.every(Number.isFinite)&&part.c.every(Number.isFinite),name)
      assert.ok(part.c.every(c=>c>=0),name)
    }
  }
})

test('绕过西郊最外侧泵岛时仪表与接地阴影连续可见，雨棚灯壳贴顶',t=>{
  canvas(t)
  const site=makeNetwork(addExpress).pumps
  const court=expressCourts(new Scene(),{},{},[site])
  t.after(()=>court.dispose())
  const root=court.groups[0],mesh=name=>root.getObjectByName(name)
  const [cover]=mesh('alloy').parent.userData.reflectionCovers
  const p=site.world(57,92)
  assert.ok(cover.getCenter(new Vector3()).distanceTo(new Vector3(p.x,p.y+6.891,p.z))<1e-6)
  assert.ok(cover.getSize(new Vector3()).distanceTo(new Vector3(27.676,1.053,24.24))<1e-6)
  for(const d of [95.49,99,100.8,102.5,110,150,103]){
    court.update(site.world(67.4,d))
    for(const name of ['readings','shade'])assert.equal(mesh(name).visible,d!==150,name+' '+d)
    for(const name of ['canopyLight','letters'])assert.ok(mesh(name).visible,name+' '+d)
  }
  const ray=new Raycaster()
  for(const x of [49,54.265,59.53,64.8])for(const d of [81.2,86.6,92,97.4,102.8]){
    ray.set(new Vector3(x+2.16,5.5,-d),new Vector3(0,1,0))
    const lamp=ray.intersectObject(mesh('canopyLight'))[0]
    const [bottom,top]=ray.intersectObject(mesh('solid'))
    const roof=ray.intersectObject(mesh('alloy'))[0]
    assert.ok(Math.abs(roof.point.y+p.y-cover.min.y)<1e-5)
    assert.ok(lamp.distance<bottom.distance&&bottom.distance<roof.distance)
    assert.ok(top.distance>=roof.distance)
  }
})

test('仰视投影只准备覆盖屋顶的批次，两个充电棚、油站与收费站保留各自的灯具和钢材',t=>{
  canvas(t)
  const net=makeNetwork(addExpress),scene=new Scene()
  const steel={map:new Texture(),roughnessMap:new Texture()},foliage=new MeshLambertMaterial()
  const sites=[net.pumps,...net.express.sites.filter(s=>!s.refuge)]
  const courts=expressCourts(scene,{},{steel,foliage},sites)
  t.after(()=>{
    courts.dispose()
    for(const item of [steel.map,steel.roughnessMap,foliage])item.dispose()
  })
  scene.environment=steel.map
  const roofs=[]
  for(const site of courts.groups){
    const root=site.getObjectByName('alloy').parent
    for(const box of root.userData.reflectionCovers)roofs.push({root,box})
  }
  const cover=coverReflection(roofs,{},HalfFloatType)
  t.after(()=>cover.dispose())
  let captured=0
  for(const {root,box} of roofs){
    const p=box.getCenter(new Vector3())
    p.y=0
    courts.update(p)
    const originals=root.children.map(o=>[o,o.geometry,o.material,o.layers.mask,o.visible])
    const renderer={autoClear:false,xr:{enabled:false},shadowMap:{},
      getRenderTarget(){},getActiveCubeFace(){},getActiveMipmapLevel(){},setRenderTarget(){},
      render(s,eye){
        const visible=root.children.filter(o=>o.layers.test(eye.layers)).map(o=>o.name)
        const toll=!!root.getObjectByName('led')
        assert.ok(visible.includes(toll?'led':'canopyLight'))
        if(toll){
          assert.equal(visible.includes('收费栏杆'),false)
          assert.equal(visible.includes('放行灯'),false)
          assert.equal(visible.includes(root.name),false)
        }
        for(const name of ['solid','alloy'])assert.ok(visible.includes(name))
        for(const name of ['paint','paving','masonry','letters','shop','tile'])assert.ok(!visible.includes(name))
        const metal=root.getObjectByName('alloy').material
        assert.ok(metal.isShaderMaterial)
        assert.equal(metal.uniforms.sampleTone.value,steel.map)
        assert.ok(metal.uniforms.fill.value.r>0)
        captured++
      }}
    cover.update(p)
    cover.capture(renderer,scene,{day:1,dusk:0,weather:'clear'})
    for(const [o,g,m,mask,visible] of originals){
      assert.equal(o.geometry,g)
      assert.equal(o.material,m)
      assert.equal(o.layers.mask,mask)
      assert.equal(o.visible,visible)
    }
  }
  assert.equal(captured,6)
})

test('西郊油岛的钢棚遮挡直射光，随车驶离恢复，投影不因越过站点绘制半径而提前消失',t=>{
  canvas(t)
  const site=makeNetwork(addExpress).pumps
  const court=expressCourts(new Scene(),{},{},[site])
  t.after(()=>court.dispose())
  const root=court.groups[0],steel=root.getObjectByName('alloy')
  const ray=new Raycaster(new Vector3(),worldLight.sunDirW.value,0,18)
  for(const [d,shaded] of [[100,true],[100.9,true],[103.4,false],[111,false],[100,true]]){
    const p=site.world(56.9,d)
    court.update(p)
    root.updateMatrixWorld(true)
    assert.ok(root.visible&&steel.visible&&steel.castShadow)
    assert.equal(root.getObjectByName('solid').castShadow,false)
    ray.ray.origin.set(p.x,p.y+1.42,p.z)
    steel.onBeforeShadow()
    const g=steel.geometry
    assert.ok(g.drawRange.count>0&&g.drawRange.count<g.index.count/2)
    assert.equal(ray.intersectObject(steel,false).length>0,shaded)
    steel.onAfterShadow()
    assert.deepEqual(g.drawRange,{start:0,count:Infinity})
    assert.equal(ray.intersectObject(steel,false).length>0,shaded)
  }
  court.update(site.world(56.9,199))
  assert.equal(steel.castShadow,false)
})
