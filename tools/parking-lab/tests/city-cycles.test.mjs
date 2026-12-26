import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {start} from '../src/scenes/city/drive.js'
import {pose,edge,signals,speedPlates} from '../src/scenes/city/route.js'
import {cycleSignals,lightTime,throughTime} from '../src/scenes/city/platoon.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {cycles}=await import('../src/scenes/city/cycles.js')
const {cycleModel}=await import('../src/scenes/city/cycle-models.js')
const {pedestrians}=await import('../src/scenes/city/pedestrians.js')
const {scooter,bicycle,links,legPose,armPose,fitLink,sprocket}=await import('../src/scenes/city/cycle-pose.js')
hooks.deregister()

test('walkers and riders share four self-contained cartoon heads',()=>{
  const root=new T.Group(),crowd=pedestrians(root)
  const heads=[0,1,2,3].map(i=>root.getObjectByName('Cartoon head '+i))
  crowd.begin()
  for(let i=0;i<4;i++)crowd.add(i,123,i,.154,0,2)
  crowd.end()
  for(const m of heads){
    assert.equal(m.count,1)
    assert.equal(m.material.map,null)
    assert.ok(m.material.vertexColors)
    assert.ok(!m.geometry.attributes.uv)
    const {color}=m.geometry.attributes
    const tones=new Set()
    for(let i=0;i<color.count;i++)tones.add(new T.Color().fromBufferAttribute(color,i).getHex())
    assert.ok(tones.size>=6)
  }
  crowd.begin()
  for(let i=0;i<24;i++)crowd.rider(i,new T.Matrix4(),i%2?scooter:bicycle,false,2,5,.5,true)
  crowd.end()
  assert.ok(heads.every(m=>m.count>0))
  assert.equal(heads.reduce((n,m)=>n+m.count,0),24)
  crowd.begin()
  crowd.rider(7,new T.Matrix4(),bicycle,false,2,5,.5,false)
  crowd.end()
  const far=root.getObjectByName('Distant cartoon head')
  assert.equal(far.count,1)
  assert.equal(far.material.map,null)
  const {position,color}=far.geometry.attributes
  const eyes=new Set()
  for(let i=0;i<position.count;i++){
    if(position.getZ(i)<-.119&&position.getY(i)>1.53&&position.getY(i)<1.59&&color.getX(i)<.07){
      eyes.add(Math.sign(position.getX(i)))
    }
  }
  assert.deepEqual([...eyes].sort(),[-1,1])
  assert.ok(far.geometry.index.count/3<=228)
})

test('distant cycle variants retain the mudguards and separate lamp and frame silhouettes',()=>{
  for(const model of [scooter,bicycle]){
    const simple=cycleModel(0x327688,model,{far:true})
    const alternate=cycleModel(0x327688,model,{far:true,sport:true,shared:true})
    assert.notDeepEqual(simple.attributes.position.array,alternate.attributes.position.array)
    if(model.powered){
      const lamp=new T.Mesh(simple),ray=new T.Raycaster()
      for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
        if(i*i+j*j>20)continue
        ray.set(new T.Vector3(i*.013,model.gripY+j*.013,-1),new T.Vector3(0,0,1))
        const [hit]=ray.intersectObject(lamp)
        assert.ok(hit&&Math.abs(hit.point.z+.525)<.0001,'open lens at '+[i,j])
      }
      lamp.material.dispose()
    }
    for(const geo of [simple,alternate]){
      const {position}=geo.attributes
      assert.ok(geo.index.count/3<900)
      for(const z of [model.front,model.rear]){
        let guard=0
        for(let i=0;i<position.count;i++){
          if(Math.abs(position.getZ(i)-z)<.115&&position.getY(i)>2*model.radius&&
             position.getY(i)<2*model.radius+.04&&Math.abs(position.getX(i))<.08)guard++
        }
        assert.ok(guard>=3,'guard at '+z)
      }
    }
  }
})

test('hands land on the grips, feet follow the crank and a stopped rider braces on the left',()=>{
  const link=links(),body=new T.Matrix4(),m=new T.Matrix4(),v=new T.Vector3()
  const fitted=(a,b,length)=>{
    fitLink(m,a,b,length)
    assert.ok(m.determinant()>0)
    assert.ok(v.set(0,0,0).applyMatrix4(m).distanceTo(a)<1e-8)
    assert.ok(v.set(0,-length,0).applyMatrix4(m).distanceTo(b)<1e-8)
  }
  for(const model of [scooter,bicycle])for(const side of [-1,1]){
    const tilt=model.powered?.21:.423
    body.makeRotationX(-tilt).setPosition(0,model.hipY-.849*Math.cos(tilt),model.hipZ+.849*Math.sin(tilt))
    armPose(link,model,side,body)
    fitted(link.root,link.joint,.294)
    fitted(link.joint,link.end,.271)
    assert.deepEqual(link.end.toArray(),[side*model.gripX,model.gripY,model.gripZ])
    for(let i=0;i<72;i++)for(const speed of [0,.3,.85,1.3,4.9]){
      const roll=.041,angle=i*Math.PI/36
      legPose(link,model,side,angle,speed,roll)
      const {root,joint,end,pedal,pitch}=link
      fitted(root,joint,.41)
      fitted(joint,end,.41)
      if(!model.powered)assert.ok(Math.abs(Math.hypot(pedal.y-.012-sprocket.y,pedal.z-sprocket.z)-sprocket.r)<1e-8)
      else assert.equal(pedal.y,model.deck)
      if(speed===0&&side===-1){
        assert.ok(Math.abs(Math.cos(roll)*end.y+Math.sin(roll)*end.x-.09)<1e-6)
        assert.ok(end.x<=-.24)
      }
      if(speed>=1.45||side===1){
        v.set(0,-.09,-.078).applyAxisAngle(new T.Vector3(1,0,0),pitch).add(end)
        assert.ok(v.distanceTo(pedal)<1e-7)
      }
    }
  }
})

test('rolling tyres have clearance at the fork crown, mudguards and battery housing',()=>{
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),p=new T.Vector3()
  const variants=[[bicycle,{}],[bicycle,{shared:true}],[scooter,{}],[scooter,{sport:true}],[scooter,{sport:true,delivery:true}]]
  for(const [model,style] of variants)for(const far of [false,true]){
    const g=cycleModel(0x418890,model,{...style,far})
    const positions=g.attributes.position,index=g.index.array
    const r=model.radius,tyre=model.powered?.043:.024
    for(const z of [model.front,model.rear]){
      let gap=Infinity
      for(let i=0;i<index.length;i+=3){
        a.fromBufferAttribute(positions,index[i])
        b.fromBufferAttribute(positions,index[i+1])
        c.fromBufferAttribute(positions,index[i+2])
        if(Math.min(a.y,b.y,c.y)>2*r+.04||Math.min(a.x,b.x,c.x)>tyre+.04||
          Math.max(a.x,b.x,c.x)<-tyre-.04||Math.min(a.z,b.z,c.z)>z+r+.04||
          Math.max(a.z,b.z,c.z)<z-r-.04)continue
        b.sub(a);c.sub(a)
        const n=Math.max(2,Math.ceil(Math.max(b.length(),c.length())/.014))
        for(let j=0;j<=n;j++)for(let k=0;k<=n-j;k++){
          p.copy(a).addScaledVector(b,j/n).addScaledVector(c,k/n)
          gap=Math.min(gap,Math.hypot(p.x,Math.hypot(p.y-r,p.z-z)-(r-tyre))-tyre)
        }
      }
      assert.ok(Number.isFinite(gap)&&gap>.003,'tyre at '+z+' clearance '+gap)
    }
  }
})

test('both wheel sets stay on their axles and roll by actual travel at both detail levels',()=>{
  const root=new T.Group(),seen=new Set(),q=start(0,true)
  const inverse=new T.Matrix4(),wheel=new T.Matrix4()
  const update=cycles(root,{rider(id,frame,model,bag,t,speed,phase,close){
    const name=close?(model.powered?'Scooter':'Bicycle'):(model.powered?'Distant scooter':'Distant bicycle')
    const mesh=root.getObjectByName(name+' wheel')
    seen.add(name)
    inverse.copy(frame).invert()
    const angle=-phase/(1.42*model.radius)
    for(const [i,z] of [model.front,model.rear].entries()){
      mesh.getMatrixAt(mesh.count-2+i,wheel)
      const m=wheel.premultiply(inverse).elements
      assert.ok(Math.hypot(m[12],m[13]-model.radius,m[14]-z)<.0005)
      assert.ok(Math.hypot(m[5]-Math.cos(angle),m[6]-Math.sin(angle))<1e-5)
    }
  }})
  q.off=7.2;q.starts.centre=217
  for(const s of [1412,1734,1832,1844,2282]){
    q.s=s
    for(q.t=219;q.t<282;q.t+=5.7)update(q)
  }
  assert.equal(seen.size,4)
})

test('waiting riders keep their identity, pose and pedals as a side street reopens',()=>{
  const group=new T.Group(),rows=new Map()
  const update=cycles(group,{rider(id,frame,model,box,t,v,angle){
    if(id>=5000&&v===0)rows.set(id,[box,angle,...frame.elements])
  }})
  for(const j of signals){
    const q=start(0)
    q.s=j.s-21;q.starts[j.key]=123
    for(let k=0;k<3;k++){
      q.t=(q.rounds[j.key]?.at??123)+lightTime(q,j.key)+throughTime(q,j.key)+.001
      rows.clear()
      update(q)
      const old=new Map(rows)
      assert.equal(old.size,4)
      cycleSignals(q)
      assert.equal(q.rounds[j.key].n,k+1)
      rows.clear()
      update(q)
      for(const [id,pose] of old)assert.deepEqual(rows.get(id),pose)
    }
  }
})

test('parked two-wheelers leave the repeated speed sign poles clear',()=>{
  const root=new T.Group(),q=start(),p=new T.Vector3(),m=new T.Matrix4()
  const update=cycles(root,{rider(){}})
  let checked=0
  for(const [s] of speedPlates){
    const post=pose(s+.164,edge(s)+.75)
    q.s=s
    update(q)
    const parking=root.children.filter(o=>o.name==='Cycle parking')
    assert.equal(root.getObjectByName('Cycle parking contact').count,parking.reduce((n,o)=>n+o.count,0))
    for(const o of parking){
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,m)
        const a=o.geometry.attributes.position
        for(let j=0;j<a.count;j++){
          p.fromBufferAttribute(a,j).applyMatrix4(m)
          assert.ok(Math.hypot(p.x-post.x,p.z-post.z)>.08,'parked vehicle against post at '+s)
        }
        checked++
      }
    }
  }
  assert.ok(checked>0)
})

test('plate, paint and stance follow the same rider through a change of detail',()=>{
  const root=new T.Group(),q=start(0),counts=new Map(),rows=new Map()
  const update=cycles(root,{rider(id,frame,model,delivery,t,v,angle,close){
    const name=close?'Cycle lane':'Distant riders'
    const o=root.children.find(m=>m.name===name&&m.count>(counts.get(m)||0))
    assert.ok(o)
    counts.set(o,o.count)
    const state=o.geometry.attributes.trafficState
    const i=o.count-1
    assert.ok(state.getX(i)>=0&&state.getX(i)<48)
    const paint=Array.from(state.array.slice(i*4,i*4+4))
    assert.ok(paint.slice(1).every(v=>v>0&&Number.isFinite(v)))
    rows.set(id,{close,identity:[model,delivery,v,angle,...frame.elements,...paint]})
  }})
  q.s=1734;q.off=7.2;q.t=225;q.starts.centre=216
  update(q)
  const before=new Map(rows)
  rows.clear();counts.clear()
  q.s+=55
  update(q)
  let changed=0
  for(const [id,row] of rows){
    const old=before.get(id)
    if(!old||old.close===row.close)continue
    assert.deepEqual(row.identity,old.identity)
    changed++
  }
  assert.ok(changed>6)
})
