import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {createFlight,step,stepSize} from '../src/sim/flight.js'
import {movePanel} from '../src/sim/panel.js'
import {command} from '../src/sim/systems.js'
import {stepGlass} from '../src/sim/rain.js'
import {stepCabinRain} from '../src/sim/cabin-rain.js'
import {park} from '../src/sim/wipers.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export * from './src/render/wipers.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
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
    movePanel(a,'wiperL',2)
    movePanel(a,'wiperR',3)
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
    movePanel(a,'wiperL',1)
    movePanel(a,'wiperR',-1)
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
