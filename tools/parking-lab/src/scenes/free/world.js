import * as T from 'three'
import {buildGarage} from '../garage/garage.js'
import {elevator} from '../../walk/lift.js'
import {skyVault} from '../../rendering/sky-vault.js'
import {worldLight} from '../../rendering/world-light.js'
import {streetMaterials,buildSlice,buildNodes} from './street-model.js'
import {buildTraffic} from './traffic-view.js'
import {buildExpress} from './express-world.js'
import {tunnelMix} from './valley.js'
import {floorY} from './network.js'

function stream(root,net,materials){
  const chunks=[]
  for(const r of net.roads){
    if(!r.stretches)continue
    const block=r.kind==='highway'?240:100
    for(let a=0;a<r.length;a+=block){
      const z=Math.min(a+block,r.length)
      const segments=r.stretches.filter(seg=>seg.m>=a&&seg.m<z)
      chunks.push({r,a,z,segments,center:r.pose((a+z)/2),radius:block/2})
    }
  }
  let age=0
  const loaded=new Set(),todo=[]
  const closeOnly=new Set(['contact','entryGlass','repair','grate','pool'])
  function show(c,night){
    const root=c.batch.root
    root.visible=c.distance<0
    if(!root.visible)return
    // Keep the original silhouette and signage through the fog. At the
    // nearest boundary of a distant slice, details are already subpixel.
    const near=c.metres<(c.batch.near?95:82)
    const detail=c.metres<(c.batch.detail?169:152)-(night?32:0)
    if(near===c.batch.near&&detail===c.batch.detail)return
    c.batch.detail=detail
    c.batch.near=near
    for(const mesh of root.children){
      if(closeOnly.has(mesh.name))mesh.visible=near
      if(mesh.name==='finish'||mesh.name==='pavers'||mesh.name==='lamps')mesh.visible=detail
      if(mesh.name==='finish')mesh.material=near?materials.finish:materials.solid
      if(['finish','solid','blockPhoto','pavers'].includes(mesh.name))mesh.receiveShadow=near
      if(mesh.name==='finish'||mesh.name==='solid')mesh.castShadow=near
    }
  }
  function update(p,night){
    age++
    todo.length=0
    for(const c of chunks){
      const dx=c.center.x-p.x,dz=c.center.z-p.z
      const d=Math.hypot(dx,dz)-c.radius
      const far=c.r.kind==='highway'?800:night?193:244
      if(d>far+160){if(c.batch)c.batch.root.visible=false;continue}
      c.metres=d;c.distance=d-far
      if(c.batch){
        show(c,night)
        c.age=age
      }else todo.push(c)
    }
    todo.sort((a,b)=>a.distance-b.distance)
    const start=performance.now()
    for(const c of todo){
      if(c.distance> -90&&performance.now()-start>2.8&&age>1)break
      c.batch=buildSlice(materials,c.r,c)
      c.age=age
      // Positions in each baked street slice are already in world space.
      // Avoid re-composing them for every wing mirror and console camera.
      c.batch.root.matrixAutoUpdate=false
      for(const mesh of c.batch.root.children)mesh.matrixAutoUpdate=false
      root.add(c.batch.root)
      loaded.add(c)
      show(c,night)
    }
    // Keep recently passed blocks for a rear-view glance or a U-turn.
    if(loaded.size>40)for(const c of loaded){
      if(c.age>=age-6)continue
      c.batch.dispose();c.batch=null;loaded.delete(c)
      if(loaded.size<=40)break
    }
  }
  return {update,overlay(visible){
    // A compact mirror samples distant blocks at only a few pixels across.
    // Keep the road surface and the opaque street silhouette in those feeds.
    for(const c of loaded){
      if(!c.batch.root.visible||c.r.kind==='highway')continue
      for(const mesh of c.batch.root.children){
        if(mesh.name==='finish'||mesh.name==='lamps')mesh.visible=visible?c.batch.detail:c.batch.near
        if(mesh.name==='grate'||mesh.name==='pool')mesh.visible=visible&&c.batch.near
      }
    }
  },dispose(){
    for(const c of loaded)c.batch.dispose()
    loaded.clear()
  }}
}

export function buildJourney(scene,layout,textures,hdr){
  const root=new T.Group(),net=layout.net
  const deck=buildGarage(scene,layout.deck,textures,hdr)
  deck.position.y=floorY
  for(const child of deck.children.slice())if(child.isLight)child.removeFromParent()
  elevator(deck,layout.deck)
  root.add(deck)
  scene.add(root)
  const materials=streetMaterials(textures),gates=buildNodes(root,net,materials)
  // Extend the cutaway past the orbit camera. Hiding the ceiling from
  // an overhead parking view must not reveal open sky under the floor.
  const concrete=materials.pave.map.clone()
  concrete.repeat.set(10,8)
  const rim=new T.Mesh(new T.PlaneGeometry(58,44),new T.MeshBasicMaterial({color:0x767679,map:concrete,side:T.DoubleSide}))
  rim.rotation.x=Math.PI/2;rim.position.set(-6,3.46,0)
  deck.getObjectByName('ceiling').add(rim)
  const slab=new T.Mesh(new T.PlaneGeometry(170,76),new T.MeshBasicMaterial({color:0x242e31,side:T.DoubleSide}))
  slab.position.set(22,-5.05,0);slab.rotation.x=-Math.PI/2
  root.add(slab)
  const parts=stream(root,net,materials)
  const sun=new T.DirectionalLight(0xffe7c8,2.1)
  const hemi=new T.HemisphereLight(0xe5f0ff,0xc3b19a,1.65)
  root.add(hemi,sun,sun.target)
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  Object.assign(sun.shadow.camera,{left:-32,right:32,top:28,bottom:-28,near:2,far:128})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.00055;sun.shadow.normalBias=.027
  const dir=worldLight.sunDirW.value
  const fog=new T.FogExp2(0xc4d5e2,.0078)
  const vault=skyVault(textures.sky,Math.atan2(dir.x,-dir.z),fog.color)
  const skyMat=vault.sky.material,skyColor=new T.Color()
  skyMat.uniforms.skyColor={value:skyColor}
  skyMat.fragmentShader='uniform vec3 skyColor;\n'+skyMat.fragmentShader.replace('return col;','return col*skyColor;')
  root.add(vault.sky)
  const service=buildExpress(root,textures,net,materials,vault.map)
  const actors=buildTraffic(root,textures,net,layout.session.traffic,service.prepareCoach)
  let lastTime
  const pale=new T.Color(0xc4d5e2),amber=new T.Color(0xeab782)
  const data=root.userData
  data.freeSun=sun
  // These transparent overlays contain no vehicle, pedestrian or signal
  // geometry. A small reflection feed still gets the original window photo,
  // cabinet or railing behind them, with the same opaque silhouettes.
  const overlays=[materials.contact,materials.entryGlass,materials.repair]
  data.streetOverlays=visible=>{
    parts.overlay(visible)
    for(const m of overlays)m.visible=visible
  }
  data.cover=materials.cover
  data.fog=fog
  data.sky=vault.map
  data.drive=(p,state)=>{
    const dt=lastTime==null?0:state.time-lastTime
    lastTime=state.time
    const x=p.x,y=p.y||0,z=p.z
    const underground=Math.min(1,Math.max(0,(-y-1.4)/2.8))
    const tunnel=tunnelMix(state.info)
    const open=1-underground,d=state.day-Math.max(0,state.day-.56)*tunnel,t=state.dusk
    // Ramp up the viewing distance continuously on the approach to the
    // toll plaza. The service lane shares the same air as the mainline.
    const valley=Math.min(1,Math.max(0,(-z-1660)/340))
    const skyLevel=Math.max(.025,d*d)
    materials.entryGlass.userData.daylight.value=d
    materials.entryShade.opacity=.61+.22*d
    materials.entryPrint.emissiveIntensity=.27+.36*(1-d)
    materials.blockPhoto.userData.shopLight.value=.74*Math.max(0,.77-d)
    materials.pool.visible=d<.72
    materials.pool.opacity=.62*Math.max(0,.72-d)
    materials.lamps.color.setScalar(1+(1-d)*1.2)
    materials.signs.emissiveIntensity=.32+(1-d)*.84
    skyColor.setRGB(skyLevel*(1+t*.58),skyLevel*(1-t*.18),skyLevel*(1-t*.5)+.035)
    fog.color.copy(pale).lerp(amber,t*.65).multiplyScalar(Math.max(.042,skyLevel))
    fog.density=.0055-.00362*valley
    data.range=355+745*valley
    materials.water.userData.phase.value=state.time
    materials.water.color.setScalar(.083+.917*d)
    vault.skyDrift.value.x=state.time*.0004
    deck.visible=x<89&&x> -80&&Math.abs(z)<35
    sun.position.copy(dir).multiplyScalar(61)
    sun.target.position.set(Math.round(x/4)*4,y,Math.round(z/4)*4)
    sun.position.add(sun.target.position)
    sun.intensity=(1.05*underground+2.54*d*open)*(1-tunnel)+.17*tunnel
    sun.color.setRGB(1,.94-.31*t,.84-.39*t)
    hemi.intensity=(underground*2.4+open*(.26+1.20*d))*(1-tunnel)+1.54*tunnel
    hemi.color.setRGB(.57+.28*d,.73+.2*d,1)
    // Preserve lit windows and traffic signals as the street darkens.
    const light=underground+open*d
    for(const m of [materials.pavers,materials.court,materials.repair,materials.grate,materials.finish,materials.solid,materials.pave,materials.blockLeaf,materials.blockPhoto,materials.paint,materials.yardDoor,materials.streetInk,materials.road]){
      m.color.setRGB(.105+.895*light,.14+.86*light,.21+.79*light)
    }
    // The night sky and exponential fog obscure the far street beyond
    // 190 m. Keep highway sight lines and all moving traffic independent.
    parts.update(p,d<.34&&valley===0)
    gates(state,p)
    service.update(p,dt,state)
    actors.update(p,dt,state)
  }
  for(const name of ['headlamps','updateSensors','pauseHeadlamps','elevator'])data[name]=deck.userData[name]
  data.dispose=()=>{
    service.dispose();actors.dispose()
    deck.userData.dispose?.()
    parts.dispose();sun.shadow.dispose();vault.map.dispose()
    for(const mat of new Set(Object.values(materials))){
      mat.map?.dispose();mat.roughnessMap?.dispose();mat.dispose()
    }
  }
  return root
}
