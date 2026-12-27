import * as T from 'three'
import {StreetBatch as Batch,physicalTrim} from './finishes.js'
import {sheet} from '../city/geom.js'
import {asphalt} from '../city/asphalt.js'
import {canopyAtlas,leafMaterial,photo} from '../highway/highway-texture.js'
import {expressCourts,expressMaterials} from './express-courts.js'
import {expressRoad,guideMaterial} from './express-road.js'
import {cityBelt} from './city-belt.js'
import {landscape} from './landscape.js'
import {liningMap} from './express-tunnel.js'
import {expressTerrain,horizon} from './express-terrain.js'

// The topology and collision data stay resident. Meshes are baked in
// compact world cells, with a preload ring beyond the visible scenery.
function stream(root,net,m){
  const side=256,half=side/2,cells=new Map(),active=new Set(),todo=[]
  const put=(p,fn)=>{
    const i=Math.floor(p.x/side),j=Math.floor(p.z/side),id=i*8192+j
    let c=cells.get(id)
    if(!c)cells.set(id,c={x:i*side+half,z:j*side+half,work:[],batch:null,age:0})
    c.work.push(fn)
  }
  expressRoad(net,put)
  expressTerrain(net,put)
  landscape(net,put)
  if(m.blockPhoto)cityBelt(net,put)
  let age=0,previous=null
  function show(c,range){
    const root=c.batch.root
    root.visible=c.d<range
    if(!root.visible)return
    // A cell corner can be 181 m closer than the centre.
    const near=c.d<(c.batch.near?337:304)
    if(near===c.batch.near)return
    c.batch.near=near
    for(const mesh of root.children){
      if(mesh.name==='finish')mesh.material=near?m.finish:m.solid
      if(mesh.name==='repair'||mesh.name==='shade')mesh.visible=near
    }
  }
  function visit(p,highway){
    const range=highway?990:636
    if(!todo.length&&previous?.range===range&&Math.abs(p.x-previous.x)+Math.abs(p.z-previous.z)<20)return
    previous={x:p.x,z:p.z,range}
    age++
    todo.length=0
    for(const c of cells.values()){
      c.d=Math.hypot(p.x-c.x,p.z-c.z)
      if(c.batch){
        if(c.d>1350){
          c.batch.dispose()
          c.batch=null
          active.delete(c)
        }else show(c,range)
      }else if(c.d<1130)todo.push(c)
    }
    todo.sort((a,b)=>a.d-b.d)
    const start=performance.now()
    for(const c of todo){
      if(c.d>550&&performance.now()-start>2.25&&age>1)return
      const b=c.batch=new Batch(m)
      for(const fn of c.work)fn(b)
      for(const _ of b.bake()){}
      show(c,range)
      b.root.name='高速地景'
      b.freeze()
      for(const child of b.root.children){
        child.castShadow=false
        if(['cement','turf','cut'].includes(child.name))child.receiveShadow=true
      }
      root.add(b.root);active.add(c)
    }
    todo.length=0
  }
  return {update:visit,dispose(){for(const c of active)c.batch.dispose();active.clear();cells.clear()}}
}

// Project onto the dominant faces of a cut. The same rock strata
// continue across both sides of a fold without stretching at a cliff.
function rockMaterial(map){
  const mat=new T.MeshLambertMaterial({map,vertexColors:true,side:T.DoubleSide})
  mat.onBeforeCompile=s=>{
    const vary='varying vec3 cliffPoint; varying vec3 cliffN;\n'
    s.vertexShader=vary+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      cliffPoint=position;
      cliffN=abs(normal);
    `)
    s.fragmentShader=vary+s.fragmentShader.replace('#include <map_fragment>',`
      vec3 f=cliffN*cliffN;
      f*=f;
      f/=max(.0001,dot(f,vec3(1.)));
      vec3 q=cliffPoint/vec3(8.8,6.4,8.8);
      vec3 strata=texture2D(map,q.zy).rgb*f.x+texture2D(map,q.xz).rgb*f.y+texture2D(map,q.xy).rgb*f.z;
      float speckle=texture2D(map,(q.xz+q.y*.53)*.42).g;
      diffuseColor.rgb*=strata*(.85+.51*speckle);
    `)
  }
  return mat
}
function texShadow(){
  return photo(sheet(64,64,c=>{
    const g=c.createRadialGradient(32,32,0,32,32,32)
    g.addColorStop(0,'#172720b8');g.addColorStop(.33,'#16212077');g.addColorStop(1,'#17272000')
    c.fillStyle=g;c.fillRect(0,0,64,64)
  }),1,false)
}
// Use the same linear render target and light setup as the windshield.
// The garage and city approach provide time to start just one link or
// upload per frame. Delay uniform queries until the driver has had time
// to finish linking. No temporary scene, render target or geometry.
export function preloadJourney(root,groups,finishes,feed){
  const pending=[],linked=[],textures=new Set()
  const queue=map=>{
    if(!map||textures.has(map))return
    textures.add(map)
    pending.push({map})
  }
  const seen=new Map()
  const enqueue=group=>group.traverse(mesh=>{
    const m=mesh.material
    if(!mesh.isMesh||!m||Array.isArray(m))return
    // Bicycle and scooter poses share a material but use different
    // morph target counts, which are part of the GL program key.
    const poses=mesh.geometry.morphAttributes.position?.length||0
    let variants=seen.get(m)
    if(!variants)seen.set(m,variants=new Set())
    if(variants.has(poses))return
    variants.add(poses)
    queue(m.map)
    pending.push({mesh,poses})
  })
  for(const group of groups)enqueue(group)
  for(const m of [...Object.values(finishes),feed.stone,feed.steel]){
    queue(m?.map)
    queue(m?.roughnessMap)
  }
  // Upload canvas atlases ahead of linking. Reading the first canvas
  // can otherwise flush a backlog of shader compilations on the GPU.
  pending.sort((a,b)=>Number(!!a.mesh)-Number(!!b.mesh))
  let index=0
  // Decoded road photographs still need a driver-side colour conversion.
  // Finish the large ones while the scene is being built. Canvas atlases,
  // late arrivals and the smaller photos keep the one-per-frame queue.
  root.userData.preparePhotos=renderer=>{
    delete root.userData.preparePhotos
    let keep=index
    for(let i=index;i<pending.length;i++){
      const task=pending[i],image=task.map?.image
      if(image&&image.naturalWidth*image.naturalHeight>=1e6)renderer.initTexture(task.map)
      else pending[keep++]=task
    }
    pending.length=keep
  }
  const prepare=(renderer,eye,target)=>{
    if(index<pending.length){
      const {map,mesh,poses}=pending[index++]
      if(map){
        renderer.initTexture(map)
        return
      }
      const scene=root.parent,old=renderer.getRenderTarget(),fog=scene.fog
      if(!poses&&renderer.properties.get(mesh.material).currentProgram)return
      try{
        scene.fog=root.userData.fog
        renderer.setRenderTarget(target)
        renderer.compile(mesh,eye,scene)
        const props=renderer.properties.get(mesh.material)
        queue(props.uniforms?.sampleTone?.value)
        queue(props.uniforms?.sampleSurface?.value)
        queue(props.uniforms?.polymer?.value)
        linked.push(props.currentProgram)
      }finally{
        scene.fog=fog
        renderer.setRenderTarget(old)
      }
    }else if(linked.length){
      const program=linked.shift()
      if(program&&!program.isReady())linked.push(program)
      else program?.getUniforms()
    }else delete root.userData.prepareExpress
  }
  root.userData.prepareExpress=prepare
  // The GLB skins may finish parsing after the last court in the queue.
  // Resume the same one-item-per-frame budget, without a second render.
  return (group,{maps=[],priority=false}={})=>{
    const first=pending.length
    for(const map of maps)queue(map)
    enqueue(group)
    // Restoring on the road can bring traffic into view in seconds.
    // Leave completed work untouched and keep the one-operation budget.
    if(priority&&first>index)pending.splice(index,0,...pending.splice(first))
    root.userData.prepareExpress=prepare
  }
}

// Slab joints run across the entire fan. The wheel paths line up with
// the ten passages between islands in either plaza, even facing south.
function tollSurface(mat){
  mat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec2 q=vMapUv;
      vec2 slab=q/vec2(3.25,4.5);
      vec2 gap=abs(fract(slab+.5)-.5);
      vec2 split=1.-smoothstep(vec2(.0017),fwidth(slab)+.003,gap);
      float seam=max(split.x,split.y);
      vec3 stone=texture2D(map,q/5.9).rgb;
      float dirt=texture2D(map,q*vec2(.31,.051)).g;
      float centre=abs(mod(q.x-11.5,6.5)-3.25);
      if(q.x>70.)centre=abs(q.x-74.);
      float lane=1.-smoothstep(.085,.32+.35*dirt,abs(centre-.844));
      float stop=1.-smoothstep(.4,7.8,abs(abs(q.y)-3.6));
      float tyres=lane*(1.-smoothstep(37.,86.,abs(q.y)))*(.16+.29*stop+.13*dirt);
      float panel=fract(dot(floor(slab),vec2(.513,.719)));
      diffuseColor.rgb*=stone*(.97+.075*panel-.38*seam-tyres-.095*stop);
    `)
  }
  return mat
}
export function buildExpress(root,textures,net,shared,sky){
  const lam=opts=>new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,...opts})
  let canopy
  if(!shared?.blockLeaf){
    canopy=canopyAtlas(textures)
    if(canopy.image?.getContext){
      const image=canopy.image
      canopy.image=sheet(1024,1024,c=>c.drawImage(image,0,0,1024,1024))
      canopy.needsUpdate=true
    }
  }
  const m={
    finish:shared?.finish??physicalTrim(textures),
    repair:shared?.repair??lam({map:photo(textures.city_repair)}),
    blockPhoto:shared?.blockPhoto,
    leaf:shared?.blockLeaf??leafMaterial(canopy),
    road:shared?.road??asphalt(textures),
    paint:shared?.paint??lam({polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1}),
    cement:tollSurface(lam({map:photo(textures.pier)})),solid:shared?.solid??lam({}),boards:guideMaterial(),
    water:shared?.water,woodland:lam({map:photo(textures.hillside||textures.hill)}),turf:shared?.turf??lam({map:photo(textures.verge)}),
    shade:new T.MeshBasicMaterial({map:texShadow(),side:T.DoubleSide,depthWrite:false,transparent:true}),
    lining:lam({map:liningMap(textures.pier)}),
    cut:rockMaterial(photo(textures.cut)),light:new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  }
  const backdrop=horizon(root,textures)
  const feed=expressMaterials(textures,m.leaf,m.road,m.finish.userData,sky,backdrop.forest)
  const courts=expressCourts(root,textures,feed,net.pumps?[...net.express.sites,net.pumps]:net.express.sites)
  const surroundings=stream(root,net,m)
  const prepareTraffic=preloadJourney(root,courts.groups,m,feed)
  return {prepareTraffic,update(p,dt,state){
    const highway=state?.info?.road.kind==='highway'
    backdrop.update(p,highway)
    courts.update(p)
    surroundings.update(p,highway)
  },dispose(){
    delete root.userData.preparePhotos
    delete root.userData.prepareExpress
    backdrop.dispose();courts.dispose();feed.dispose()
    surroundings.dispose()
    const inherited=new Set(Object.values(shared||{}))
    for(const mat of Object.values(m)){
      if(!mat||inherited.has(mat))continue
      mat.map?.dispose();mat.roughnessMap?.dispose();mat.dispose()
    }
  }}
}
