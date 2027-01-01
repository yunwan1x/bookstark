import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createFlight,step,stepSize} from '../src/sim/flight.js'
import {movePanel,panelInfo} from '../src/sim/panel.js'
import {command} from '../src/sim/systems.js'
import {stepGlass} from '../src/sim/rain.js'
import {stepCabinRain} from '../src/sim/cabin-rain.js'
import {park} from '../src/sim/wipers.js'

// Resolve the renderer beside the simulation being tested, including when
// launching an isolated candidate by absolute path from the main checkout.
const root=fileURLToPath(new URL('..',import.meta.url))
const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export * from './src/render/wipers.js'`,resolveDir:root},
  alias:{three:resolve(root,'../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.glb':'empty'}
})
const {T,wipers,sweepRain,rainSweepFilm,clearParkedWipers}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
function rig(wide=false){
  const root=new T.Group()
  const draw=wipers(root,wide)
  const a={time:0,system:{bus:true,instruments:{wiperL:0,wiperR:0}}}
  const pose=time=>{
    a.time=time
    draw(a,1)
    root.updateMatrixWorld(true)
    return root.children.map(o=>o.children[0].rotation.z)
  }
  pose(0)
  return {a,root,draw,pose,d:a.system.instruments}
}

test('both crews have independent wipers with intermittent, slow, fast and return cams',()=>{
  for(const wide of [false,true]){
    const {pose,d,a}=rig(wide),park=pose(0)[0]
    d.wiperL=1
    const [left,right]=pose(.5)
    assert.ok(left>park+1&&right===park)
    assert.equal(pose(2)[0],park)
    assert.equal(pose(4)[0],park)
    assert.ok(pose(5.1)[0]>park)
    d.wiperL=2;d.wiperR=3
    const paused=pose(5.3)
    assert.deepEqual(pose(5.3),paused)
    a.system.bus=false
    assert.deepEqual(pose(12),paused)
    d.wiperL=d.wiperR=0
    assert.deepEqual(pose(13),paused)
    a.system.bus=true
    assert.deepEqual(pose(15),[park,park])
    d.wiperL=2;d.wiperR=3
    const both=pose(15.415)
    assert.ok(both[1]>both[0]&&both[0]>park)
    assert.ok(pose(9999).every(n=>n>=park&&n<=park+1.411))
  }
})
test('moving beads on a projected blade and fine rain on the same side clear together',()=>{
  for(const wide of [false,true])for(const side of [0,1]){
    const {pose,d,root,a}=rig(wide)
    const material=new T.MeshBasicMaterial({map:new T.Texture()})
    const film=rainSweepFilm(material)
    const shader={...T.ShaderLib.basic,uniforms:{}}
    material.onBeforeCompile(shader)
    const data=shader.uniforms.sweepMask.value.image.data
    d[side?'wiperR':'wiperL']=2
    pose(.36)
    const position=i=>{
      const world=root.children[i].children[0].localToWorld(new T.Vector3(287,0,0))
      const factor=1270/(1150-world.z)
      return [world.x*factor,world.y*factor-215,3,1]
    }
    const paths={beads:new Float32Array([...position(0),...position(1),0,-500,3,1])}
    sweepRain(a,wide,paths);film(a,wide)
    assert.equal(paths.beads[side*4+3],0)
    assert.equal(paths.beads[(1-side)*4+3],1)
    assert.equal(paths.beads[11],1)
    assert.equal(data[side*160+78],0)
    assert.equal(data[(1-side)*160+78],255)
    assert.equal(sweepRain(a,wide,paths),false)
    a.system.landing=true
    paths.beads[side*4+3]=.875
    assert.equal(sweepRain(a,wide,paths),true)
    assert.equal(paths.beads[side*4+3],0)
    a.system.bus=false
    pose(3)
    paths.beads[side*4+3]=1
    sweepRain(a,wide,paths);film(a,wide)
    assert.equal(paths.beads[side*4+3],1)
    assert.ok(data.every(n=>n===255))
  }
})
test('only the pilot photo has parked blade pixels to trim',()=>{
  for(const wide of [true,false]){
    const shell=new T.MeshBasicMaterial()
    clearParkedWipers(shell,wide)
    const shader={...T.ShaderLib.basic}
    shell.onBeforeCompile(shader)
    assert.equal(shader.fragmentShader.includes('panePx'),!wide)
  }
})

test('water returns at the same rate after a long gap as during continuous viewing',()=>{
  function trail(step){
    const {pose,d,a}=rig()
    d.wiperL=1;d.wiperR=3
    for(let t=step;t<10.87;t+=step)pose(t)
    pose(10.87)
    const material=new T.MeshBasicMaterial({map:new T.Texture()})
    const film=rainSweepFilm(material)
    const shader={...T.ShaderLib.basic,uniforms:{}}
    material.onBeforeCompile(shader)
    film(a,false)
    return shader.uniforms.sweepMask.value.image.data
  }
  assert.deepEqual(trail(20),trail(1/60))
})

test('a new cockpit material and moving beads see the same saved trail after exiting rain',()=>{
  const a=createFlight('takeoff',{wet:true}),s=a.system
  s.instruments.wiperL=2
  stepGlass(a,.73)
  a.h=4200
  s.bus=false
  stepGlass(a,3)
  assert.ok(s.instruments.rainFilm>.001)
  const saved=structuredClone(s.wiperDrive)
  s.wiperDrive=JSON.parse(JSON.stringify(saved))
  for(const wide of [false,true]){
    const material=new T.MeshBasicMaterial(),film=rainSweepFilm(material)
    const shader={...T.ShaderLib.basic,uniforms:{}}
    material.onBeforeCompile(shader)
    const mask=shader.uniforms.sweepMask.value
    film(a,wide)
    assert.equal(mask.image.data[159],0)
    assert.equal(mask.image.data[319],255)
    const [x,y,slope]=wide?[750,384,.444]:[930,506,.794]
    const angle=saved.motors[0].angle,scale=1270/1150
    const paths={beads:new Float32Array([(x-287*Math.cos(angle)-836)*scale,
      (470.5-y+287*slope*Math.sin(angle))*scale-215,3,1])}
    sweepRain(a,wide,paths)
    assert.equal(paths.beads[3],0)
    const version=mask.version
    film(a,wide)
    assert.equal(mask.version,version)
    mask.dispose()
    material.dispose()
  }
  assert.deepEqual(s.wiperDrive,saved)
})

test('both moving blade tips and roots wipe in either view through the full return stroke',()=>{
  for(const wide of [false,true]){
    const {pose,d,root,a}=rig(wide)
    d.wiperL=2;d.wiperR=2
    const material=new T.MeshBasicMaterial({map:new T.Texture()})
    const film=rainSweepFilm(material)
    const shader={...T.ShaderLib.basic,uniforms:{}}
    material.onBeforeCompile(shader)
    for(const t of [.02,.21,.54,.73,.94,1.21,1.46]){
      const [angle]=pose(t)
      const samples=[]
      for(const post of root.children){
        const arm=post.children[0]
        const strip=arm.children.find(child=>child.material.color.getHex()===0x12151a)
        const p=strip.geometry.attributes.position
        let reach=0
        for(let j=0;j<p.count;j++)reach=Math.max(reach,p.getX(j))
        for(const x of [156,reach-4,reach+22]){
          const world=arm.localToWorld(new T.Vector3(x,0,0))
          const factor=1270/(1150-world.z)
          samples.push(world.x*factor,world.y*factor-215,3,1)
        }
      }
      const paths={beads:new Float32Array(samples)}
      sweepRain(a,wide,paths);film(a,wide)
      const alpha=paths.beads.filter((_,j)=>j%4===3)
      assert.deepEqual([...alpha],[0,0,1,0,0,1])
      const n=Math.min(159,Math.floor(160*(angle-.036)/1.41))
      const field=shader.uniforms.sweepMask.value.image.data
      assert.equal(field[n]+field[160+n],0)
    }
  }
})

test('water accumulates gradually after each pass and earlier under approach airflow',()=>{
  function history(pressure){
    const {pose,d,a}=rig()
    a.air={q:pressure}
    d.wiperL=1
    const material=new T.MeshBasicMaterial({map:new T.Texture()})
    const film=rainSweepFilm(material)
    const shader={...T.ShaderLib.basic,uniforms:{}}
    material.onBeforeCompile(shader)
    return [1.38,1.5,1.92,2.6,3.81].map(t=>{
      pose(t);film(a,false)
      return shader.uniforms.sweepMask.value.image.data[0]
    })
  }
  const stopped=history(0),approach=history(3600)
  assert.equal(stopped[0],0)
  assert.ok(stopped[1]<5&&stopped[2]>stopped[1]&&stopped[3]>stopped[2])
  assert.ok(approach[2]>stopped[2]&&approach[3]>stopped[3])
  assert.equal(stopped[4],255)
})

for(const model of ['b748','a380'])test(model+' preserves shaft angles and sweep histories when changing speed and losing power off camera',()=>{
  const wide=model==='a380'
  function flight(renderEachTick){
    const a=createFlight('takeoff',{model,wet:true}),s=a.system
    const root=new T.Group(),draw=wipers(root,wide)
    const material=new T.MeshBasicMaterial(),film=rainSweepFilm(material)
    const shader={...T.ShaderLib.basic,uniforms:{}}
    material.onBeforeCompile(shader)
    const trail=shader.uniforms.sweepMask.value
    const paint=()=>{draw(a);film(a,wide)}
    const ticks=n=>{
      for(let i=0;i<n;i++){
        step(a,{brake:true})
        if(renderEachTick)paint()
      }
      assert.equal(a.ended,'')
    }
    if(renderEachTick)paint()
    ticks(9)
    assert.equal(s.wiperDrive,null)
    movePanel(a,'wiperL',wide?1:2)
    movePanel(a,'wiperR',wide?2:3)
    ticks(30)
    const [left,right]=s.wiperDrive.motors
    assert.ok(right.angle>left.angle&&left.angle>park)
    const history=left.wiped
    movePanel(a,'wiperL',1)
    movePanel(a,'wiperR',-1)
    ticks(15)
    const stopped=structuredClone(s.wiperDrive.motors)
    command(a,'gen')
    command(a,'battery')
    assert.equal(s.bus,false)
    ticks(330)
    assert.deepEqual(s.wiperDrive.motors,stopped)
    if(renderEachTick)assert.ok(trail.image.data.every(n=>n===255))
    command(a,'battery')
    assert.equal(s.bus,true)
    movePanel(a,'wiperL',wide?-2:-3)
    movePanel(a,'wiperR',wide?1:-1)
    ticks(24)
    assert.equal(s.instruments.wiperL,0)
    assert.ok(left.angle>park,'the return cam is still engaged')
    assert.equal(left.wiped,history)
    assert.equal(s.wiperDrive.time,a.time)
    const saved=structuredClone(s.wiperDrive)
    paint()
    const version=trail.version
    paint()
    assert.equal(trail.version,version)
    assert.deepEqual(s.wiperDrive,saved)
    const angles=root.children.map(post=>post.children[0].rotation.z)
    assert.deepEqual(angles,[left.angle,right.angle])
    const pixels=trail.image.data.slice()
    assert.ok(pixels.some(n=>n<20)&&pixels.some(n=>n===255))
    ticks(48)
    assert.equal(left.angle,park)
    assert.ok(right.angle>park)
    trail.dispose()
    material.dispose()
    return {angles,pixels,saved,side:s.cabin.windowWater}
  }
  assert.deepEqual(flight(true),flight(false))
})

for(const wet of [false,true])test((wet?'wet':'dry')+' glass restores the motor phase after saving and leaves the side windows untouched',()=>{
  const a=createFlight('takeoff',{wet}),s=a.system
  delete s.wiperDrive
  movePanel(a,'wiperL',2)
  stepGlass(a,0)
  assert.equal(s.wiperDrive,undefined)
  stepCabinRain(a,0)
  if(wet)assert.ok(s.cabin.windowWater.left>0&&s.cabin.windowWater.right>0)
  const cabin=structuredClone(s.cabin)
  stepGlass(a,stepSize)
  const drive=s.wiperDrive
  assert.ok(drive.motors[0].angle>park)
  assert.equal(drive.motors[1].angle,park)
  assert.equal(s.instruments.rainFilm,+wet)
  const restored=JSON.parse(JSON.stringify(drive))
  assert.deepEqual(restored,drive)
  stepGlass(a,.2)
  s.wiperDrive=restored
  stepGlass(a,.2)
  assert.deepEqual(restored,drive)
  assert.deepEqual(s.cabin,cabin)
})

for(const model of ['b748','a380'])test(model+' both engraved wiper scales have hard stops and report true park state',()=>{
  const a=createFlight('takeoff',{model,wet:true}),s=a.system,d=s.instruments
  const wide=model==='a380',modes=wide?[0,2,3]:[0,1,2,3]
  for(const [i,key] of ['wiperL','wiperR'].entries()){
    const other=i?'wiperL':'wiperR',read=()=>panelInfo(a,key)
    assert.match(read()[1],wide?/OFF · SLOW · FAST/:/OFF · INT · LO · HI/)
    for(const mode of modes){
      assert.equal(d[key],mode)
      assert.equal(read()[2],['停止','间歇','低速','高速'][mode])
      movePanel(a,key)
      assert.equal(d[other],0)
    }
    assert.equal(d[key],3)
    movePanel(a,key,5)
    assert.equal(d[key],3)
    stepGlass(a,.31)
    const m=s.wiperDrive.motors[i],angle=m.angle
    assert.ok(angle>park)
    for(const mode of modes.slice(0,-1).reverse()){
      movePanel(a,key,-1)
      assert.equal(d[key],mode)
    }
    movePanel(a,key,-5)
    assert.equal(d[key],0)
    assert.equal(read()[2],'回位中')
    s.bus=false
    stepGlass(a,2)
    assert.equal(read()[2],'失电停转')
    assert.match(read()[1],/选定 OFF/)
    assert.equal(m.angle,angle)
    s.bus=true
    stepGlass(a,1.5)
    assert.equal(m.angle,park)
    assert.equal(read()[2],'停止')
  }
})

test('A380 legacy INT saves keep both motors independent until their next detent',()=>{
  const a=createFlight('takeoff',{model:'a380'}),d=a.system.instruments
  d.wiperL=d.wiperR=1
  stepGlass(a,.49)
  const drive=a.system.wiperDrive
  assert.ok(drive.motors.every(m=>m.mode===1&&m.angle>park))
  const angle=drive.motors[0].angle
  movePanel(a,'wiperL',1)
  assert.equal(d.wiperL,2)
  assert.equal(d.wiperR,1)
  movePanel(a,'wiperR',-1)
  assert.equal(d.wiperR,0)
  assert.ok(drive.motors.every(m=>m.angle===angle))
  stepGlass(a,1.11)
  assert.ok(drive.motors[0].angle>park)
  assert.equal(drive.motors[1].angle,park)
})

// Lower edge of the visible openings in cabin.js and the captain's
// forward reference. Check transformed vertices, independently of the
// blade's projected pivot and of texture-mask uniforms.
test('each model parks both mechanisms below the sill and sweeps back into the glass on a hot switch',()=>{
  function sill(wide,i,x){
    if(!wide)return i?433:x<306?482:x<365?476:448
    const edge=i?[[851,318],[1087,322],[1127,349],[1372,355],[1449,405]]:
      [[194,410],[251,371],[271,361],[305,356],[533,348],[585,323],[799,318]]
    for(let j=1;j<edge.length;j++){
      const [x0,h]=edge[j-1],[x1,k]=edge[j]
      if(x<=x1)return h+Math.max(0,(x-x0)/(x1-x0))*(k-h)
    }
    return edge.at(-1)[1]
  }
  for(const wide of [false,true]){
    const root=new T.Group(),draw=wipers(root,wide)
    const span=[]
    for(const model of ['b748','a380','b748']){
      const a=createFlight('takeoff',{model,wet:true})
      const sample=()=>{
        draw(a)
        root.updateMatrixWorld(true)
        return root.children.map((post,i)=>{
          let clear=Infinity
          const point=new T.Vector3()
          post.traverse(node=>{
            const p=node.geometry?.attributes.position
            if(!p)return
            for(let j=0;j<p.count;j++){
              point.fromBufferAttribute(p,j).applyMatrix4(node.matrixWorld)
              const k=1150/(1150-point.z)
              const x=836+point.x*k,y=470.5-point.y*k
              clear=Math.min(clear,y-sill(wide,i,x))
            }
          })
          return clear
        })
      }
      const off=sample()
      span.push(off)
      assert.ok(off.every(x=>x>0),model+' parked at '+off+' wide='+wide)
      a.system.instruments.wiperL=a.system.instruments.wiperR=2
      stepGlass(a,.73)
      assert.ok(sample().every(x=>x< -140))
      a.system.instruments.wiperL=a.system.instruments.wiperR=0
      stepGlass(a,.8)
      assert.deepEqual(sample(),off)
    }
    assert.deepEqual(span[0],span[2])
    assert.notDeepEqual(span[0],span[1])
  }
})

test('captain blade clears the runway sightline, while the opposite window stays wet',()=>{
  for(const model of ['b748','a380']){
    const a=createFlight('takeoff',{model,wet:true})
    const material=new T.MeshBasicMaterial(),film=rainSweepFilm(material)
    const shader={...T.ShaderLib.basic,uniforms:{}}
    material.onBeforeCompile(shader)
    a.system.instruments.wiperL=2
    // Normal captain plate. The threshold lights and distant centreline
    // lie on the same axis at 960 × 540 and 390 × 844 after projection.
    const points=[]
    for(const x of [816,836,856])for(const y of [224,273,315,366])points.push([x,y])
    points.push([1510,290])
    const paths={beads:new Float32Array(points.flatMap(([x,y])=>
      [(x-836)*1270/1150,(470.5-y)*1270/1150-215,3,1]))}
    stepGlass(a,.73)
    film(a,false)
    sweepRain(a,false,paths)
    const {wiperPivots,wiperSlope,sweepMask}=shader.uniforms
    const pivot=wiperPivots.value[0],slope=wiperSlope.value.x
    for(const [n,[x,y]] of points.slice(0,-1).entries()){
      const dy=(pivot.y-y)/slope,dx=pivot.x-x
      const ray=(Math.atan2(dy,dx)-.036)/1.41
      assert.ok(ray>0&&ray<1&&Math.hypot(dx,dy)>pivot.z&&Math.hypot(dx,dy)<pivot.w)
      assert.ok(sweepMask.value.image.data[Math.floor(160*ray)]<21)
      assert.ok(paths.beads[4*n+3]<.08,model+' missed '+x+','+y)
    }
    assert.equal(paths.beads.at(-1),1)
    sweepMask.value.dispose()
    material.dispose()
  }
})

test('each sector changes its bead pattern only when crossed, including power interruption and reload',()=>{
  const a=createFlight('takeoff',{model:'a380',wet:true}),s=a.system,d=s.instruments
  const material=new T.MeshBasicMaterial(),film=rainSweepFilm(material)
  const shader={...T.ShaderLib.basic,uniforms:{}}
  material.onBeforeCompile(shader)
  const passes=shader.uniforms.wiperPasses.value
  assert.match(shader.fragmentShader,/held\*diffuseColor\.rgb\+fresh\*diffuse\*bead\.rgb/)
  assert.match(shader.fragmentShader,/float footprint=bead\.a\+remnant\*\(1\.-bead\.a\)/)
  assert.match(shader.fragmentShader,/float growth=smoothstep\(.+onset,film\);/)
  assert.match(shader.fragmentShader,/adhesion=.+smoothstep\(.+,site\)\*ribs/)
  function sample(dt,wide=false){
    stepGlass(a,dt)
    film(a,wide)
    const [{x,y,z},other]=passes
    assert.equal(z,x%2)
    assert.equal(other.x,0)
    assert.equal(other.y,0)
    return [.2,.8].map(u=>x+Number(z?u>y:u<y))
  }
  assert.deepEqual(sample(.1),[0,0])
  d.wiperL=2
  assert.deepEqual(sample(.365),[1,0])
  s.bus=false
  assert.deepEqual(sample(5,true),[1,0])
  s.wiperDrive=JSON.parse(JSON.stringify(s.wiperDrive))
  assert.deepEqual(sample(0),[1,0])
  s.bus=true
  assert.deepEqual(sample(.365),[1,1])
  d.wiperL=0
  assert.deepEqual(sample(.365),[1,2])
  assert.deepEqual(sample(.365),[2,2])
  assert.deepEqual(sample(6,true),[2,2])
  d.wiperL=3
  // The earlier slow round trip survives the speed change. A long replay
  // step and 1,025 ordinary ticks must show identical parts of the pass.
  const start=structuredClone(s.wiperDrive)
  assert.equal(start.motors[0].cycles,1)
  const fast=sample(10*.83+.2075)
  assert.deepEqual(fast,[23,22])
  const m=s.wiperDrive.motors[0]
  assert.equal(m.cycles,11)
  s.wiperDrive=start
  for(let i=0;i<1025;i++)stepGlass(a,.0083)
  assert.deepEqual(sample(0,true),fast)
  const replay=s.wiperDrive.motors[0]
  assert.equal(replay.cycles,m.cycles)
  assert.ok(Math.abs(m.angle-replay.angle)<1e-9)
  for(const key of ['wiped','doseAtWipe'])for(let i=0;i<m[key].length;i++)
    assert.ok(Math.abs(replay[key][i]-m[key][i])<1e-8,key+' sector '+i)
  delete s.wiperDrive.motors[0].cycles
  assert.deepEqual(sample(.6225),[2,2])
  assert.equal(s.wiperDrive.motors[0].cycles,1)
  // On both sides of the former wrap point the water left behind the
  // blade must become the untraversed field for its next stroke.
  d.wiperR=3
  const advance=dt=>{stepGlass(a,dt);film(a,false)}
  const shifts=shader.uniforms.wiperShift.value
  for(const cycle of [4095,8191,2**25]){
    for(const motor of s.wiperDrive.motors)motor.cycles=cycle
    advance(.62)
    const depositing=shifts.map(v=>[v.z,v.w])
    advance(.21)
    for(const [i,field] of shifts.entries()){
      assert.equal(passes[i].x,2*(cycle+1))
      assert.equal(passes[i].z,0)
      assert.deepEqual([field.x,field.y],depositing[i])
      assert.notDeepEqual([field.z,field.w],depositing[i])
    }
    assert.notDeepEqual(depositing[0],depositing[1])
  }
  shader.uniforms.sweepMask.value.dispose()
  material.dispose()
})
