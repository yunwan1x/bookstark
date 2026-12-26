import * as T from 'three'
import { glow } from './airframe-geometry.js'
import { group, mesh, unlit } from './primitives.js'
import { jet, clamp } from '../sim/aero.js'
import { trucks,suspension } from '../sim/runway.js'
import { aircraftMaterials } from './skin.js'
import { fuselage } from './fuselage.js'
import { makeTurbofan } from './turbofan.js'
import { makeGear } from './undercarriage.js'
import { makeWing, empennage, bending } from './wings.js'

export function airframe(lighting) {
  const root=new T.Group(),door={value:0},m=aircraftMaterials({...lighting,door})
  const hull=fuselage(root,m)
  const tail=empennage(root,m)
  const gear=makeGear(m), turbofan=makeTurbofan(m)
  const engines=[], bogies=[], wings=[], landing=[]
  for(const side of [-1,1]){
    wings.push(makeWing(root,m,side))
    // Flight model order is port outboard, port inboard, starboard inboard, starboard outboard.
    for(const [x,y,z,i] of [[11.4,-2.81,-5.1,side<0?1:2],[21.8,-1.78,2.78,side<0?0:3]]){
      engines[i]={...turbofan(root,side*x,y,z),x,y}
    }
    for(const x of [4.644,5.069]){
      const light=group(root,x*side,-1.113,-7.16+.69*(x-4))
      mesh(light,new T.SphereGeometry(.151,12,8),m.titanium).scale.set(1.17,.87,.681)
      mesh(light,new T.SphereGeometry(.109,12,8),unlit(0xfff3d9),0,0,-.069).scale.z=.54
      glow(light,m.warm,x<5?2.87:1.73,0,0,-.183)
      landing.push(light)
    }
  }
  for(const [x,z] of trucks)bogies.push(gear(root,x,z,!x))
  const beacon=mesh(root,new T.SphereGeometry(.114,12,8),unlit(0xff3922),0,3.456,-2)
  glow(beacon,m.red,1.76,0,.059,0)
  const lower=mesh(root,new T.SphereGeometry(.113,12,8),unlit(0xff3824),0,-3.49,1.74)
  glow(lower,m.red,2.38,0,-.072,.08)
  const aftLight=mesh(root,new T.SphereGeometry(.08,10,6),unlit(0xfff9e8),0,3.49,36.04)
  glow(aftLight,m.warm,.84)
  let previousTime=0
  const flow=group(root)
  const stream=new T.LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    toneMapped:false})
  // Sample the sweep, chord and thickness at the same stations as wings.js.
  // This illustrates flow over the section, not a computed pressure field.
  const stations=[[7,-1.04,-5.08,13.63,1.59],[13,-.53,-.76,9.42,1.09],
    [24,.61,7.16,5.51,.61],[30,1.38,11.54,3.95,.396],[31.8,1.7,12.98,2.99,.298]]
  for(const sign of [-1,1])for(let i=0;i<13;i++){
    const x=8+1.88*i
    const j=stations.findIndex(row=>row[0]>=x),a=stations[j-1],b=stations[j]
    const t=(x-a[0])/(b[0]-a[0])
    const [,y,z,chord,thick]=a.map((v,k)=>v+t*(b[k]-v))
    const points=[],colors=[]
    for(let k=-16;k<=96;k++){
      const u=clamp(k/48,0,1),tail=Math.max(0,k-48)/48
      const along=k<0?k*.54:u*chord+tail*32
      const arch=thick*(.85*Math.sin(Math.PI*u**.69)+.08-.16*u)
      const height=y+.29+arch-tail*(1.6+thick)
      const fade=k<0?((16+k)/16)**1.6:(1-tail)**1.5
      points.push(new T.Vector3(x*sign,height,z+along))
      colors.push(.33,.86,1,.96*fade)
    }
    const geometry=new T.BufferGeometry().setFromPoints(points)
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,4))
    const line=new T.Line(geometry,stream)
    line.userData.bend=bending(x)
    flow.add(line)
  }
  const arrows=group(root)
  const force=(direction,color)=>{
    const glyph=new T.ArrowHelper(new T.Vector3(...direction),new T.Vector3(),1,color)
    arrows.add(glyph)
    return glyph
  }
  const lift=force([0,1,0],0x16f9ff),weight=force([0,-1,0],0xffc54b)
  const thrust=force([0,0,-1],0x41ff9c),drag=force([0,0,1],0xff6654)
  for (const arrow of [thrust,drag])arrow.position.x=17
  const size=(arrow,n)=>{
    arrow.visible=Math.abs(n)>5e3
    arrow.setLength(6+15*Math.sqrt(Math.abs(n)/1e6),2.8,1.2)
  }
  const sight=new T.Vector3()
  return {root,door,hull,ready:m.ready,view(camera){
    root.worldToLocal(sight.copy(camera.position)).normalize()
    for(const update of wings)update.view(sight)
    aftLight.visible=aftLight.visible&&sight.z>.32
  },update(a,analysis,vectors) {
    const pose=suspension(a)
    root.position.set(a.x,pose.height,-a.s)
    root.rotation.set(a.pitch,-a.yaw,-a.bank,'YXZ')
    const elapsed=clamp(a.time-previousTime,0,.25)
    previousTime=a.time
    const load=clamp(a.air.lift/(a.mass*jet.g),-.42,1.65)*1.96
    bogies.forEach((update,i)=>update(a,i,pose.extension[i]))
    tail(a)
    aftLight.visible=a.system.bus&&a.system.nav
    for(const update of wings)update(a,load)
    for(const light of landing)light.visible=a.system.bus&&a.system.landing
    engines.forEach(({assembly,blades,blur,sleeve,x,y},i)=>{
      sleeve.position.z=.74*a.system.reversePower
      assembly.position.y=y+load*bending(x)
      blades.rotation.z=(blades.rotation.z+elapsed*(6*a.system.fanIdle[i]+a.spool[i]*209))%(2*Math.PI)
      blur.visible=a.spool[i]>.075
      blur.material.opacity=clamp((a.spool[i]-.075)*2,0,.864)
    })
    beacon.visible=a.system.bus&&a.system.beacon&&a.time%1.24<.24
    lower.visible=a.system.bus&&a.system.beacon&&a.time%1.24>1.01
    arrows.visible=vectors
    if(vectors) {
      weight.setDirection(new T.Vector3(0,-1,0).applyQuaternion(root.quaternion.clone().invert()))
      lift.setDirection(new T.Vector3(0,Math.cos(a.air.alpha),-Math.sin(a.air.alpha)).multiplyScalar(Math.sign(a.air.lift)||1))
      drag.setDirection(new T.Vector3(-Math.sin(a.air.beta),Math.sin(a.air.alpha)*Math.cos(a.air.beta),Math.cos(a.air.alpha)*Math.cos(a.air.beta)).normalize())
      thrust.setDirection(new T.Vector3(0,0,a.air.thrust<0?1:-1))
      size(lift,a.air.lift);size(drag,a.air.drag);size(thrust,a.air.thrust);size(weight,a.mass*jet.g)
    }
    flow.visible=analysis && a.air.airspeed>5
    if(flow.visible)for(const line of flow.children)line.position.y=load*line.userData.bend
  }}
}
