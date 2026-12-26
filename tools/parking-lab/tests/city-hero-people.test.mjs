import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import {test} from 'node:test'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {GLTFLoader}=await import('../vendor-local/examples/jsm/loaders/GLTFLoader.js')
const {heroPeople}=await import('../src/scenes/city/hero-people.js')
const {bus}=await import('../src/scenes/city/people.js')
const {cityCrowd,castPassers,crossingLook}=await import('../src/scenes/city/city-crowd.js')
const {distantPeople}=await import('../src/scenes/city/distant-people.js')
const {cityVisibility}=await import('../src/scenes/city/visibility.js')
const {dogWalk,promenade}=await import('../src/scenes/city/dog-walk.js')
const {busStop}=await import('../src/scenes/city/street-life.js')
const {busBench}=await import('../src/scenes/city/building-plan.js')
const {edge,pose}=await import('../src/scenes/city/route.js')
const {cyclePeople}=await import('../src/scenes/city/cycle-people.js')
const {bicycle,scooter,links,legPose}=await import('../src/scenes/city/cycle-pose.js')
hooks.deregister()

// Exercise the shipped rigs and compressed vertex attributes. Skinning and
// bounds are independent of the pixel decoder, which is browser-only.
const keys=['mei','kenji','casual','elder','hiker','worker']
const models={}
const {self,createImageBitmap}=globalThis
try{
  globalThis.self=globalThis
  globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
  const loader=new GLTFLoader()
  for(const key of [...keys,'pupil','girl','mother','resident','visitor','builder','guard','crowd','beagle','riders']){
    const bytes=await readFile(new URL('../assets/city/'+key+'.glb',import.meta.url))
    models[key]=await loader.parseAsync(Uint8Array.from(bytes).buffer,'')
  }
}finally{Object.assign(globalThis,{self,createImageBitmap})}

const frame={x:1362,y:2.671,z:-4030,yaw:.41}
const center=m=>m.getWorldPosition(new T.Vector3())
const joint=(root,tevy,rocket)=>root.getObjectByName(tevy)||root.getObjectByName('mixamorig'+rocket)
function samples(root){
  const state=[]
  root.traverse(o=>{if(o.isBone)state.push(...o.matrixWorld.elements)})
  return state
}
function samePose(a,b){
  assert.equal(a.length,b.length)
  // Packed keyframes and interpolated quaternions can differ by a float ULP.
  assert.ok(a.every((value,i)=>Math.abs(value-b[i])<1e-6))
}
function limits(rig){
  const box=new T.Box3(),v=new T.Vector3()
  rig.traverse(o=>{
    if(!o.isSkinnedMesh)return
    for(let i=0;i<o.geometry.attributes.position.count;i++){
      box.expandByPoint(o.getVertexPosition(i,v).applyMatrix4(o.matrixWorld))
    }
  })
  return box
}

// Cast back from the centre of each front strap in the posed chest
// frame. A loose strap can miss a narrow torso entirely at arm swing.
function checkStraps(root,bag){
  const shirt=root.getObjectByProperty('isSkinnedMesh',true)
  const pos=bag.geometry.attributes.position
  for(const side of [-1,1]){
    const buckle=new T.Vector3(),p=new T.Vector3()
    let count=0
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i)
      if(p.x*side>0&&p.z>.1&&Math.abs(p.y)<.075){buckle.add(p);count++}
    }
    assert.ok(count)
    const out=new T.Vector3(0,0,1).transformDirection(bag.matrixWorld)
    const start=bag.localToWorld(buckle.divideScalar(count)).addScaledVector(out,.12)
    const hit=new T.Raycaster(start,out.negate(),0,.27).intersectObject(shirt,false)[0]
    assert.ok(hit&&hit.distance>=.118&&hit.distance<.14,root.name+' strap at '+hit?.distance)
  }
}

test('seated travellers touch the bench slats and keep their shins clear of the front edge',()=>{
  const scene=new T.Group(),people=heroPeople(scene,models)
  const {x,centre,depth,height}=busBench
  const p=new T.Vector3()
  for(const id of [9420,9421]){
    for(const t of [1.36,2.828,6,7.438,11.58]){
      people.begin()
      let bench,model
      busStop({s:1005,busS:950,t,starts:{}},{add(who,s,l,h,yaw,t,walk,wave,glance,frame,options){
        if(who!==id)return
        assert.equal(options.sit,1)
        model=options.model
        bench=x-l
        assert.ok(people.add(model,id,{x:0,y:0,z:0,yaw:Math.PI},0,t,walk,wave,glance,options))
      }})
      people.end()
      scene.updateMatrixWorld(true)
      let seat=Infinity,ground=Infinity
      scene.traverseVisible(o=>{
        if(!o.isSkinnedMesh)return
        for(let i=0;i<o.geometry.attributes.position.count;i++){
          o.getVertexPosition(i,p).applyMatrix4(o.matrixWorld)
          ground=Math.min(ground,p.y)
          if(p.y>.216&&Math.abs(p.x)<.228&&Math.abs(bench+p.z-centre)<depth*.5)seat=Math.min(seat,p.y)
        }
      })
      assert.ok(Math.abs(ground)<.008,model+' shoe height '+ground)
      assert.ok(Math.abs(seat-height)<.011,model+' seat contact '+(seat-height))
    }
  }
  people.dispose()
})

test('both rigs face along the road and stay grounded across a cycle and a sit-to-stand',()=>{
  const scene=new T.Group(),people=heroPeople(scene,models)
  for(let i=0;i<=16;i++){
    const sit=i<10?0:(i-10)/6
    people.begin()
    for(const key of keys){
      assert.ok(people.add(key,key,frame,.31,.24*i,i<10?1:0,false,0,{sit,phase:i*.15,scale:1}))
    }
    people.end()
    scene.updateMatrixWorld()
    for(const root of scene.children){
      const box=limits(root)
      assert.ok(Math.abs(box.min.y-frame.y)<.008,root.name+' sole at '+(box.min.y-frame.y))
      const h=box.max.y-box.min.y
      if(i<10)assert.ok(h>1.52&&h<1.9,root.name+' walking height '+h)
      if(sit===1){
        assert.ok(h>1.24&&h<1.57,root.name+' seated height '+h)
        const knee=center(joint(root,'calf_R','RightLeg'))
        const hip=center(joint(root,'thigh_R','RightUpLeg'))
        assert.ok(knee.sub(hip).dot(new T.Vector3(Math.sin(.72),0,-Math.cos(.72)))>.32)
      }
    }
  }
  people.dispose()
})

test('absolute distance drives footfall, and redrawing, rewinding and switching props are deterministic',()=>{
  const scene=new T.Group(),people=heroPeople(scene,models)
  function draw(t,options={},walk=0){
    people.begin()
    for(const [i,key] of keys.entries())people.add(key,41+i,frame,0,t,walk,false,.27,options)
    people.end()
    scene.updateMatrixWorld()
    return samples(scene)
  }
  const walking=draw(2,{phase:4},1)
  samePose(walking,draw(90,{phase:4},1))
  assert.notDeepEqual(walking,draw(2,{phase:4.5},1))
  const paused=draw(3,{phone:1,sit:.73,delivery:true})
  samePose(paused,draw(3,{phone:1,sit:.73,delivery:true}))
  for(const root of scene.children){
    const phone=root.getObjectByName('Pedestrian phone')
    const wrist=joint(root,'hand_R','RightHand')
    assert.ok(phone.visible)
    assert.ok(center(phone).distanceTo(center(wrist))<.13)
    assert.ok(!root.name.endsWith('casual')||root.getObjectByName('Pedestrian helmet').visible)
  }
  draw(5,{meal:1,delivery:true},1)
  for(const root of scene.children){
    const sack=root.getObjectByName('Pedestrian meal')
    const wrist=joint(root,'hand_R','RightHand')
    assert.ok(sack.visible&&!root.getObjectByName('Pedestrian phone').visible)
    assert.ok(center(sack).distanceTo(center(wrist))<.09)
    assert.ok(new T.Box3().setFromObject(sack,true).min.y>frame.y+.24)
  }
  draw(-3,{bag:true,scale:.78})
  const pupil=scene.getObjectByName('Near pedestrian casual')
  assert.ok(pupil.getObjectByName('Pedestrian bag').visible)
  assert.ok(!pupil.getObjectByName('Pedestrian phone').visible)
  assert.ok(!pupil.getObjectByName('Pedestrian helmet').visible)
  assert.ok(!pupil.getObjectByName('Pedestrian meal').visible)
  samePose(walking,draw(2,{phase:4},1))
  people.dispose()
})

test('independent actors share source buffers, cap at six and release their own resources',()=>{
  const scene=new T.Group(),people=heroPeople(scene,models)
  const source=models.casual.scene.children.find(n=>n.isSkinnedMesh)
  let released=0,sourceDisposed=false
  source.geometry.addEventListener('dispose',()=>{sourceDisposed=true})
  source.material.addEventListener('dispose',()=>{sourceDisposed=true})
  source.material.map.addEventListener('dispose',()=>{sourceDisposed=true})
  people.begin()
  assert.equal(people.add('missing',4,frame),false)
  for(let i=0;i<6;i++)assert.ok(people.add('casual',i,frame,0,i,1))
  assert.equal(people.add('casual',7,frame),false)
  people.end()
  const actors=scene.children.map(root=>root.getObjectByName(source.name))
  assert.equal(new Set(actors.map(a=>a.skeleton.bones[0])).size,6)
  for(const mesh of actors){
    assert.equal(mesh.geometry.attributes.position,source.geometry.attributes.position)
    assert.equal(mesh.material.map,source.material.map)
    mesh.material.addEventListener('dispose',()=>released++)
  }
  assert.equal(source.geometry.attributes.color,undefined)
  people.begin();people.end()
  assert.ok(!scene.children.some(o=>o.visible))
  people.begin();people.add('casual',55,frame);people.end()
  assert.ok(actors.includes(scene.getObjectByName(source.name)))
  people.dispose();people.dispose()
  assert.equal(released,6)
  assert.equal(scene.children.length,0)
  assert.equal(sourceDisposed,false)
  assert.equal(people.add('casual',0,frame),false)
})

test('native pupils and uniformed characters reuse gait clips at their own height and leg length',()=>{
  const scene=new T.Group(),people=heroPeople(scene,models)
  const props=['pupil','girl','mother','resident','builder','guard']
  const pose=(i,walk)=>{
    people.begin()
    for(const key of props){
      const student=key==='pupil'||key==='girl'
      assert.ok(people.add(key,key,frame,.3,i*.16,walk,!walk&&student,.32,
        {scale:1,phase:i*.099,bag:student,delivery:key==='resident',nod:student?-.18:.24}))
    }
    people.end()
    scene.updateMatrixWorld()
  }
  for(let i=0;i<=16;i++){
    pose(i,i===16?0:1)
    for(const root of scene.children){
      const box=limits(root),student=/pupil|girl/.test(root.name)
      assert.ok(Math.abs(box.min.y-frame.y)<.008,root.name+' at '+(box.min.y-frame.y))
      const h=box.max.y-box.min.y
      if(i!==16)assert.ok(student?h>1.26&&h<1.52:h>1.51&&h<1.97,root.name+' at height '+h)
      const bag=root.getObjectByName('Pedestrian bag')
      assert.equal(bag.visible,student)
      if(student){
        assert.ok(center(bag).distanceTo(center(joint(root,'chest','Spine2')))<.07)
        assert.ok(new T.Box3().setFromObject(bag,true).min.y>frame.y+.5)
        checkStraps(root,bag)
      }
      const shadow=root.getObjectByName('Pedestrian contact')
      assert.equal(shadow.count,3)
      const mat=new T.Matrix4()
      for(let foot=1;foot<=2;foot++){
        shadow.getMatrixAt(foot,mat)
        const mark=new T.Vector3().setFromMatrixPosition(mat).applyMatrix4(shadow.matrixWorld)
        assert.ok(Math.abs(mark.y-frame.y)<.005)
        const point=center(joint(root,'foot',foot===1?'RightFoot':'LeftFoot'))
        assert.ok(Math.hypot(point.x-mark.x,point.z-mark.z)<.126)
      }
    }
  }
  pose(1,1)
  const first=samples(scene)
  pose(8,0);pose(1,1)
  samePose(first,samples(scene))
  people.dispose()
})

test('a missing motion source only disables the roles that depend on that rig',()=>{
  const scene=new T.Group(),people=heroPeople(scene,{girl:models.girl,visitor:models.visitor,
    pupil:models.pupil,kenji:models.kenji})
  people.begin()
  assert.equal(people.add('girl',1,frame),false)
  assert.equal(people.add('visitor',2,frame),false)
  assert.ok(people.add('pupil',3,frame))
  people.end()
  people.dispose()
})

test('the actual taxi passenger catches the handle with the right hand and ducks before sliding into the seat',async()=>{
  const {taxiBoarding,taxiAngle,hingeX,hingeZ}=await import('../src/scenes/city/taxi-boarding.js')
  const scene=new T.Group(),people=heroPeople(scene,models)
  let previous
  for(let i=0;i<=98;i++){
    const t=i/20,p=taxiBoarding(t),a=taxiAngle(t)
    if(previous)assert.ok(Math.hypot(p.s-previous.s,p.x-previous.x)<.085)
    previous=p
    if(t<=1.56)assert.equal(a,0)
    if(p.options.sit>0&&p.options.sit<1)assert.ok(a>1)
    people.begin()
    const frame={x:p.x-3.51,y:p.h,z:6240-p.s,yaw:0}
    people.add('kenji',9440,frame,p.yaw,713.55+t,p.walk,false,0,p.options)
    people.end()
    scene.updateMatrixWorld()
    if(t>=1.5&&t<=2){
      const finger=center(scene.getObjectByName('mixamorigRightHandMiddle2'))
      const latch=new T.Vector3(hingeX+.049*Math.cos(a)+.728*Math.sin(a),.86,hingeZ+.728*Math.cos(a)-.049*Math.sin(a))
      assert.ok(finger.distanceTo(latch)<.035)
    }
    if(t>=3.23){
      const box=new T.Box3(),v=new T.Vector3()
      scene.traverse(o=>{
        if(!o.isSkinnedMesh)return
        for(let k=0;k<o.geometry.attributes.position.count;k++){
          o.getVertexPosition(k,v).applyMatrix4(o.matrixWorld)
          box.expandByPoint(v)
          if(v.x<.70)assert.ok(v.y>.24,'shoe in floor at '+t)
          else if(v.x<.827)assert.ok(v.y>.31,'shoe in sill at '+t)
        }
      })
      if(t<3.6)assert.ok(box.min.y<.01,'outer shoe must support the passenger')
      if(t>=3.88)assert.ok(box.max.y<1.421)
      if(t>=4.25)assert.ok(Math.abs(box.min.y-.251)<.005)
    }
  }
  people.dispose()
})

test('far pedestrians share one atlas and keep a head and planted foot through all poses',()=>{
  const crowd=models.crowd.scene
  assert.equal(new Set(crowd.children.map(o=>o.material.map)).size,1)
  const roles=['casual','elder','hiker','kenji','mei','visitor','mother','pupil','girl','resident','builder','guard','courier','rider']
  assert.deepEqual(crowd.children.map(o=>o.name).sort(),roles.sort())
  for(const mesh of crowd.children){
    const {geometry,morphTargetInfluences:weights}=mesh
    assert.equal(weights.length,11)
    assert.equal(geometry.attributes._cloth.count,geometry.attributes.position.count)
    assert.ok(geometry.attributes._cloth.normalized)
    assert.ok(geometry.index.count<=3*1650)
    assert.ok(mesh.userData.stride>.9&&mesh.userData.stride<1.6)
    const child=['pupil','girl'].includes(mesh.name)
    for(let i=-1;i<11;i++){
      weights.fill(0)
      if(i>=0)weights[i]=1
      const box=new T.Box3().setFromObject(mesh,true)
      assert.ok(Math.abs(box.min.y)<.017,mesh.name+' ground '+i)
      const h=box.max.y
      assert.ok(h>(child?1.33:1.61)-(i===9?.31:0)&&h<(child?1.59:2.01),mesh.name+' height '+i)
    }
    weights.fill(0)
  }
})

test('late crowd downloads keep person, clothing and morph rows together in each mirror and shadow',()=>{
  const street=new T.Group(),camera=new T.PerspectiveCamera(60,1,.1,90)
  street.userData.cityBatches=new Set()
  const visibility=cityVisibility(street,[]),far=distantPeople(street,models.crowd)
  far.begin()
  for(const [i,z] of [24,18,-15].entries()){
    far.add('mother',i,{x:0,y:0,z,yaw:0},0,1,i===1?1:0,false,{sit:i===0?1:0,phone:i===2?1:0})
  }
  far.end()
  const batch=street.getObjectByName('Distant pedestrian mother')
  const source=batch.morphTexture.image.data.slice()
  const passes=[]
  for(let i=0;i<6;i++){
    const back=i%2
    camera.rotation.y=back*Math.PI
    visibility.begin(camera,back,!back)
    const draw=street.getObjectByName(batch.name+' (view)')
    const active=draw.parent.children.find(o=>o.name===draw.name&&o.visible)
    const indices=back?[0,1]:[2,1,0]
    assert.equal(active.count,indices.length)
    assert.notEqual(active.morphTexture.image.data,batch.morphTexture.image.data)
    for(const [slot,id] of indices.entries()){
      assert.deepEqual(active.morphTexture.image.data.slice(slot*12,slot*12+12),source.slice(id*12,id*12+12))
      assert.equal(active.instanceColor.getX(slot),batch.instanceColor.getX(id))
      assert.equal(active.instanceMatrix.array[slot*16+14],batch.instanceMatrix.array[id*16+14])
    }
    active.onBeforeRender()
    assert.equal(active.count,back?2:1)
    passes[back]=active.morphTexture
    visibility.end()
    assert.deepEqual(batch.morphTexture.image.data,source)
  }
  assert.notEqual(passes[0],passes[1])
  visibility.dispose();far.dispose()
  assert.equal(street.userData.cityBatches.size,0)
  assert.equal(street.children.length,0)
})

test('neighbours keep their appearance, and the near pool does not flicker at its boundary',()=>{
  const sites=Array.from({length:73},(_,i)=>[274+Math.floor(i/2)*26,i%2?1:-1])
  const cast=castPassers(sites)
  assert.deepEqual(cast,castPassers(sites))
  assert.ok(cast.some(p=>p.partner))
  for(const p of cast)assert.notEqual(p.model,p.partner)
  assert.equal(new Set([-1,1].flatMap(d=>[0,1,2,3].map(i=>crossingLook(808,d,i).model))).size,8)
  const scene=new T.Group()
  const crowd=cityCrowd(scene,{begin(){},end(){},add(){assert.fail('unexpected fallback')}})
  crowd.attach(models)
  for(const [distance,close] of [[33,false],[27,true],[29,true],[32,false],[29,false],[26,true]]){
    crowd.begin({s:400-distance,off:0})
    crowd.add(7,400,0,.156,0,4,1,false,0,null,{model:'girl',bag:true})
    crowd.end()
    const near=scene.getObjectByName('Near pedestrian girl')
    const far=scene.getObjectByName('Distant pedestrian girl')
    assert.equal(Boolean(near?.visible),close)
    assert.equal(far.count,close?0:1)
  }
  crowd.dispose()
})

test('the dog turns inside the footway, sniffs, and never pulls free of the actual hand or collar',()=>{
  const street=new T.Group(),q={s:304,off:2,t:0}
  const crowd=cityCrowd(street,{begin(){},end(){},add(){}})
  crowd.attach(models)
  const walk=dogWalk(street,models.beagle)
  const root=street.getObjectByName('牵犬散步')
  const leash=root.children.find(o=>o.isInstancedMesh)
  const collar=root.children[0].children.find(o=>o.geometry?.type==='TorusGeometry')
  const segment=new T.Matrix4()
  function end(i,y){
    leash.getMatrixAt(i,segment)
    return new T.Vector3(0,y,0).applyMatrix4(segment).applyMatrix4(leash.matrixWorld)
  }
  let previous=promenade(0),standing=0,sniffing=1
  for(let i=1;i<=2400;i++){
    q.t=i/60
    const p=promenade(q.t)
    assert.ok(p.dogX-edge(p.dogS)>1.52&&p.dogX-edge(p.dogS)<3.47)
    assert.ok(Math.hypot(p.dogS-previous.dogS,p.dogX-previous.dogX)<.032)
    previous=p
    if(i%20)continue
    street.position.copy(pose(q.s)).negate()
    crowd.begin(q);walk.begin(q,crowd);crowd.end();walk.end(q)
    street.updateMatrixWorld(true)
    assert.ok(root.visible)
    const finger=center(street.getObjectByName('mixamorigRightHandMiddle2'))
    assert.ok(end(0,-.5).distanceTo(finger)<.004)
    const clip=end(leash.count-1,.5)
    const hook=collar.worldToLocal(clip.clone())
    assert.ok(Math.abs(hook.length()-.099)<.004&&Math.abs(hook.z)<.004)
    assert.ok(end(4,0).y<(finger.y+clip.y)/2)
    const muzzle=center(root.getObjectByName('Xtra_Mouth')).y-center(root).y
    if(p.sniff>.96)sniffing=Math.min(muzzle,sniffing)
    if(!p.sniff)standing=Math.max(muzzle,standing)
  }
  assert.ok(sniffing<standing-.144)
  q.s=450
  crowd.begin(q);walk.begin(q,crowd);crowd.end();walk.end(q)
  assert.ok(!root.visible)
  walk.dispose();crowd.dispose()
  assert.equal(street.children.length,0)
})

test('the four compressed cyclist meshes grab the bars, follow the pedals and set down the left shoe',()=>{
  const root=new T.Group(),riders=cyclePeople(root,models.riders)
  const matrix=new T.Matrix4(),frame=new T.Matrix4(),p=new T.Vector3(),leg=links()
  const used=new Set()
  for(const vehicle of [bicycle,scooter])for(const id of [0,1])for(const speed of [0,4.5]){
    for(let i=-1;i<24;i++){
      const angle=i*Math.PI/12,roll=speed?0:.041
      riders.begin()
      assert.ok(riders.add(id,frame,vehicle,false,.3,speed,angle))
      riders.end()
      const batch=root.children[0].children.find(o=>o.count)
      const body=models.riders.scene.children.find(o=>batch.geometry===o.geometry)
      used.add(body)
      batch.getMatrixAt(0,matrix)
      batch.getMorphAt(0,body)
      for(const d of [-1,1]){
        legPose(leg,vehicle,d,angle,speed,roll)
        let hand=Infinity,sole=Infinity,shoe=Infinity
        const grip=new T.Vector3(d*vehicle.gripX,vehicle.gripY,vehicle.gripZ)
        for(let n=0;n<body.geometry.attributes.position.count;n++){
          body.getVertexPosition(n,p).applyMatrix4(matrix)
          if(d*p.x<=.04)continue
          hand=Math.min(hand,p.distanceTo(grip))
          sole=Math.min(sole,p.y*Math.cos(roll)+p.x*Math.sin(roll))
          if(Math.abs(p.z-leg.pedal.z)<.1&&Math.abs(p.x-leg.pedal.x)<.1)shoe=Math.min(shoe,p.y)
        }
        assert.ok(hand<.026,body.name+' hand '+d)
        if(speed||d>0)assert.ok(Math.abs(shoe-leg.pedal.y)<.024,body.name+' pedal '+i)
        else assert.ok(Math.abs(sole)<.011,body.name+' support foot')
      }
    }
  }
  assert.equal(used.size,4)
  for(const body of used){
    assert.ok(body.geometry.attributes._cloth.normalized&&body.geometry.attributes._shell.normalized)
    assert.ok(body.geometry.index.count<1800*3)
    body.morphTargetInfluences.fill(0)
  }
  riders.dispose()
  assert.equal(root.children.length,0)
})

test('a city coach uses the street rigs, clears the aisle and animates near passengers',t=>{
  const old=globalThis.document
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  const photo=new T.Texture(),coach=bus(12,photo,11,{})
  const riders=coach.getObjectByName('车上乘员')
  const move=(distance,time,steerCurve=0)=>{
    coach.userData.board(models,distance,time,{steerCurve,door:0})
    coach.updateMatrixWorld(true)
  }
  move(100,1)
  assert.equal(riders.children.length,0)
  move(5,2)
  assert.equal(riders.children.length,6)
  const driver=coach.getObjectByName('Near pedestrian kenji')
  const phone=coach.getObjectByName('Near pedestrian visitor')
  assert.ok(phone.getObjectByName('Pedestrian phone').visible)
  const before=samples(driver)
  for(const person of riders.children){
    const bounds=limits(person)
    assert.ok(bounds.min.y>.45&&bounds.max.y<2.614)
    assert.ok(bounds.min.x>-1.245&&bounds.max.x<1.245)
    assert.ok(bounds.min.x>.3||bounds.max.x<-.24)
  }
  move(4,2.5,.046)
  assert.ok(samples(driver).some((n,i)=>Math.abs(n-before[i])>.04))
  const leaves=coach.children.filter(o=>o.children[0]?.material?.transparent&&o.position.x>1)
  assert.equal(leaves.length,4)
  coach.userData.drive(0,false,1,0,1,0,0,0)
  assert.ok(leaves.slice(0,2).every(o=>Math.abs(o.rotation.y)>1))
  assert.ok(leaves.slice(2).every(o=>!o.rotation.y))
  move(55,3)
  assert.equal(riders.visible,false)
  coach.userData.clearRiders()
  assert.equal(riders.children.length,0)
})
