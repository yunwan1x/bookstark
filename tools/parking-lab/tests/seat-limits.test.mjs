import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {seatLimits} from '../src/controls/seat-limits.js'
import {fleet} from '../src/vehicles/fleet.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const out=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)out.format='module'
  return out
}})
const {PerspectiveCamera,Vector3,Raycaster}=await import('three')
const {mirrorGeometry,mirrorCamera,driver}=await import('../src/mirrors/optics.js')
const {sphereRay}=await import('../src/mirrors/convex.js')
const {makeVision}=await import('../src/mirrors/visibility.js')
const {makeCabin}=await import('../src/cockpit/cabin3d.js')
hook.deregister()

const pose={x:0,z:0,yaw:0}
const base={height:0,side:0,seat:0,look:0,fov:96,convex:true,radius:120,mirror:[[0,0],[0,0],[0,0]],displayAspect:16/9}
const rad=180/Math.PI
function direction(g){
  const incident=g.center.clone().sub(g.eye).normalize()
  // Reflect the incident vector explicitly about the local normal.
  const d=incident.clone().addScaledVector(g.n,-2*incident.dot(g.n))
  return {az:Math.atan2(d.x,d.z)*rad,el:Math.asin(d.y)*rad,d}
}

test('seat stops leave the camera inside the glass, clear of the dashboard, including custom heights',t=>{
  for(const car of fleet)assert.deepEqual(seatLimits(car),{min:-10,max:12})
  assert.deepEqual(seatLimits({...fleet[0],eye:.94}),{min:-1,max:12})
  assert.ok(seatLimits({...fleet[0],eye:1.32}).max<0)
  let checked=0
  for(const l of [3,3.6,4.296,4.997,5.5])for(const h of [1.1,1.44,1.735,2.35]){
    for(let i=80;i<=210;i++){
      const eye=i/100,{min,max}=seatLimits({l,h,eye})
      for(let y=min;y<=max;y++)for(const seat of [-14,14]){
        const py=eye+y/100,pz=-.08-seat/100
        const z0=-.192*l,z1=-.052*l,y0=.61*h,y1=.96*h
        const separation=((pz-z0)*(y1-y0)-(py-y0)*(z1-z0))/Math.hypot(y1-y0,z1-z0)
        assert.ok(separation>=.045-1e-10)
        assert.ok(py<=.946*h-.045+1e-10 && py>=y0+.045-1e-10)
        assert.ok(py+(.56*h-py)*(z0-pz)/(-.5*l-pz)>=y0-1e-10)
        checked++
      }
    }
  }
  t.diagnostic(JSON.stringify({customPositions:checked}))
})

test('mirror horizontal and vertical commands move the sampled view right and up across both stops',t=>{
  let steps=0,lowestYaw=Infinity,lowestPitch=Infinity
  for(const car of fleet)for(const index of [0,1,2])for(const convex of index===1?[false]:[false,true]){
    for(const seat of [-14,0,14])for(const height of [-10,0,12])for(const side of [-10,0,10]){
      const cfg={...base,seat,height,side,convex}
      for(const axis of [0,1])for(const other of [-12,0,12]){
        let prev
        for(let angle=-12;angle<=12;angle+=.5){
          const mirror=base.mirror.slice()
          mirror[index]=axis?[other,angle]:[angle,other]
          const g=mirrorGeometry(pose,car,{...cfg,mirror},index)
          const result=direction(g),value=axis?result.el:result.az
          assert.ok(g.distance>0)
          if(prev!=null){
            assert.ok(value>prev,JSON.stringify({car:car.id,index,seat,height,side,axis,other,angle,prev,value}))
            if(axis)lowestPitch=Math.min(lowestPitch,value-prev)
            else lowestYaw=Math.min(lowestYaw,value-prev)
            steps++
          }
          prev=value
        }
      }
    }
  }
  t.diagnostic(JSON.stringify({steps,lowestYaw,lowestPitch}))
})

// Project the same physical target into the displayed, horizontally flipped
// mirror. For a sphere, invert its forward rays on a fixed rear test plane
// by a two-dimensional secant solve, independent of visibility.js.
function pixel(g,radius,target){
  if(!radius){
    const ndc=target.clone().project(mirrorCamera(new PerspectiveCamera(),g))
    return [(1-ndc.x)/2,(1-ndc.y)/2]
  }
  function error(u,v){
    const {origin,ray}=sphereRay(g,radius,u,v)
    const p=origin.addScaledVector(ray,(target.z-origin.z)/ray.z)
    return [p.x-target.x,p.y-target.y]
  }
  const step=1e-5
  let u=.5,v=.5
  for(let k=0;k<6;k++){
    const [x,y]=error(u,v),[xu,yu]=error(u+step,v),[xv,yv]=error(u,v+step)
    const a=(xu-x)/step,b=(xv-x)/step,c=(yu-y)/step,d=(yv-y)/step
    u-=(d*x-b*y)/(a*d-b*c)
    v-=(-c*x+a*y)/(a*d-b*c)
  }
  assert.ok(Math.hypot(...error(u,v))<1e-7)
  return [u,v]
}

test('a fixed rear target drifts opposite each command in the displayed mirror, leaving the other mirrors alone',t=>{
  let samples=0
  for(const car of fleet)for(const index of [0,1,2])for(const radius of index===1?[0]:[0,1,1.2,2]){
    const cfg={...base,convex:radius>0,radius:100*radius}
    const g=mirrorGeometry(pose,car,cfg,index)
    const target=g.center.clone().addScaledVector(direction(g).d,4.5)
    for(const [yaw,pitch] of [[.5,0],[-.5,0],[0,.5],[0,-.5],[1,0],[-1,0],[0,1],[0,-1]]){
      const mirror=base.mirror.slice()
      mirror[index]=[yaw,pitch]
      const next={...cfg,mirror}
      const [u,v]=pixel(mirrorGeometry(pose,car,next,index),radius,target)
      assert.ok(yaw?(u-.5)*yaw<0:(v-.5)*pitch>0)
      assert.ok(u>0&&u<1&&v>0&&v<1)
      assert.equal(makeVision({},car,pose,next).mirror(target.x,target.z,target.y),index)
      for(const j of [0,1,2])if(j!==index)assert.deepEqual(mirrorGeometry(pose,car,next,j),mirrorGeometry(pose,car,cfg,j))
      samples++
    }
  }
  t.diagnostic(JSON.stringify({samples}))
})

test('moving forward or up reveals a real foreground target, and shifts exterior reflection angles',t=>{
  const rows=[]
  for(const car of fleet){
    const cabin=makeCabin(car),ray=new Raycaster()
    cabin.updateMatrixWorld(true)
    const row={vehicle:car.id}
    for(const change of ['seat','height']){
      const states=(change==='seat'?[-14,0,14]:[-10,0,12]).map(n=>{
        const cfg={...base,[change]:n},eye=driver(car,cfg)
        // Independently intersect the actual exterior section, including the
        // rounded shoulders. There is no single nose height for all cars.
        const hood=cabin.getObjectByName('Bonnet')
        let low=0,edge=80
        for(let j=0;j<26;j++){
          const d=(edge+low)/2
          ray.set(eye,new Vector3(0,-eye.y,-car.l/2-d-eye.z).normalize())
          if(ray.intersectObject(hood).length)low=d
          else edge=d
        }
        const angles=[0,2].map(i=>direction(mirrorGeometry(pose,car,cfg,i)))
        return {eye,edge,angles,see:makeVision({},car,pose,cfg)}
      })
      row[change]=states.map(o=>+o.edge.toFixed(3))
      for(let i=1;i<3;i++){
        const a=states[i-1],b=states[i]
        assert.ok(a.edge>b.edge)
        const target=new Vector3(a.eye.x,0,-car.l/2-(a.edge+b.edge)/2)
        for(const state of [a,b]){
          ray.set(state.eye,target.clone().sub(state.eye).normalize())
          assert.equal(ray.intersectObject(cabin,true).length===0,state===b)
          assert.equal(state.see.direct(target.x,target.z,0),state===b)
        }
        if(change==='seat'){
          assert.ok(a.angles[0].az>b.angles[0].az&&a.angles[1].az<b.angles[1].az)
        }else for(const j of [0,1])assert.ok(a.angles[j].el>b.angles[j].el)
      }
    }
    rows.push(row)
  }
  t.diagnostic(JSON.stringify({groundBlindLengthM:rows}))
})
