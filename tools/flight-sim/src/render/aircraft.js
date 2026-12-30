import {fanN1} from '../sim/fan.js'
import {beaconPulse} from '../sim/beacon.js'
import * as T from 'three'
import { glow, weld } from './airframe-geometry.js'
import { group, mesh, unlit } from './primitives.js'
import { jet, clamp } from '../sim/aero.js'
import {a380} from '../sim/models.js'
import { trucks,suspension } from '../sim/runway.js'
import { aircraftMaterials } from './skin.js'
import {doubleDeck} from './a380-body.js'
import {superWing,wing380,flex380} from './a380-wing.js'
import { fuselage } from './fuselage.js'
import { makeTurbofan } from './turbofan.js'
import { makeGear } from './undercarriage.js'
import { makeWing, empennage, bending } from './wings.js'

// The simulation indexes from the port outboard engine to starboard outboard.
export function engineInstallation(root,m,wide){
  const engines=[],turbofan=makeTurbofan(m,wide)
  for(const side of [-1,1]){
    const mounts=wide?[[a380.engineArms[1],-2.91,-6.45],[a380.engineArms[0],-1.64,2.64]]:
      [[11.4,-2.81,-5.1],[21.8,-1.78,2.78]]
    for(const [j,[x,y,z]] of mounts.entries()){
      const engine=turbofan(root,side*x,y,z)
      const reversible=!wide||j===0
      engines[side<0?1-j:2+j]={...engine,x,y,
        reverse(power){engine.sleeve.position.z=reversible?.74*power:0}}
    }
  }
  return engines
}

export function airframe(lighting) {
  const root=new T.Group(),door={value:0},hold={value:0},m=aircraftMaterials({...lighting,door,hold})
  const wide=lighting?.model==='a380'
  const bend=wide?flex380:bending
  const hull=wide?doubleDeck(root,m):fuselage(root,m)
  const tail=empennage(root,m,wide)
  const gear=makeGear(m,wide)
  const engines=engineInstallation(root,m,wide), bogies=[], wings=[], landing=[], mirror=[]
  // All four fixed wing-root lights share the same circuit. Bake the
  // housings and lenses in two batches, retaining the unpowered hardware.
  const lamps=group(root)
  lamps.name='Wing root landing lights'
  const lens=new T.MeshStandardMaterial({color:0x495763,roughness:.21,metalness:.24,emissive:0xfff3d9})
  for(const side of [-1,1]){
    wings.push(wide?superWing(root,m,side,mirror):makeWing(root,m,side,mirror))
    for(const x of [4.644,5.069]){
      const edge=wide?-10.97+.692*(x-4.63):-7.16+.69*(x-4)
      const y=wide?-1.09:-1.113
      mesh(lamps,new T.SphereGeometry(.151,12,8),m.titanium,x*side,y,edge).scale.set(1.17,.87,.681)
      mesh(lamps,new T.SphereGeometry(.109,12,8),lens,x*side,y,edge-.069).scale.z=.54
      landing.push(glow(lamps,m.warm,x<5?2.87:1.73,x*side,y,edge-.183,'landing'))
    }
  }
  weld(lamps)
  for(const [x,z] of wide?a380.trucks:trucks)bogies.push(gear(root,x,z,!x))
  const beacon=mesh(root,new T.SphereGeometry(.114,12,8),unlit(0xff3922),0,wide?5.22:3.456,-2)
  glow(beacon,m.red,1.76,0,.059,0,'beacon')
  const lower=mesh(root,new T.SphereGeometry(.113,12,8),unlit(0xff3824),0,wide?-3.64:-3.49,1.74)
  glow(lower,m.red,2.38,0,-.072,.08,'beacon')
  const aftLight=mesh(root,new T.SphereGeometry(.08,10,6),unlit(0xfff9e8),0,wide?3.642:2.645,wide?35.69:36.63)
  // The white rear lens sits above the curved tailcone. Keep its core in
  // front of the bezel so a low following camera can see the whole lamp.
  const bezel=mesh(root,new T.CylinderGeometry(.095,.145,.081,24),m.titanium,0,
    aftLight.position.y-.037,aftLight.position.z-.029)
  bezel.rotation.x=.51
  const core=mesh(aftLight,new T.SphereGeometry(.049,20,10),unlit(0xffffff),0,.011,.078)
  core.scale.set(1.41,.89,.592)
  glow(aftLight,m.flash,1.39,0,.039,.13,'tail')
  glow(aftLight,m.warm,.44,0,.044,.136)
  // The fixed skins ride on animated groups. Their local transforms never
  // change, but their world matrices and morph weights still update every
  // frame. Scissors, slat links and the 747 tip lens move independently.
  root.traverse(part=>{
    if(!part.isMesh&&!part.isSprite)return
    if(part.userData.link||part.userData.moving||part.parent.userData.movingLinks)return
    part.updateMatrix()
    part.matrixAutoUpdate=false
  })
  let aftPowered=false
  const flow=group(root)
  const stream=new T.LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    toneMapped:false})
  // Sample the sweep, chord and thickness at the same stations as wings.js.
  // This illustrates flow over the section, not a computed pressure field.
  const stations=wide?wing380:[[7,-1.04,-5.08,13.63,1.59],[13,-.53,-.76,9.42,1.09],
    [24,.61,7.16,5.51,.61],[30,1.38,11.54,3.95,.396],[31.8,1.7,12.98,2.99,.298]]
  for(const sign of [-1,1])for(let i=0;i<13;i++){
    const x=8+(wide?2.53:1.88)*i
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
    line.userData.bend=bend(x)
    line.userData.wing=sign<0?0:1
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
  const sight=new T.Vector3(),direction=new T.Vector3(),inverse=new T.Quaternion()
  return {root,door,hold,hull,bellyLight:lower,bodyPaint:m.body,outerEngine:engines[3].assembly,ready:m.ready,repaint:m.repaint,view(camera){
    root.worldToLocal(sight.copy(camera.position)).normalize()
    for(const update of wings)update.view(sight)
    aftLight.visible=aftPowered&&sight.z>.32
  },update(a,analysis,vectors) {
    m.syncWindshield?.(a)
    hull.userData.wipers(a)
    const pose=suspension(a)
    root.position.set(a.x,pose.height,-a.s)
    root.rotation.set(a.pitch,-a.yaw,-a.bank,'YXZ')
    m.syncAirframeWet?.(a,root)
    const {tip}=a.wings
    bogies.forEach((update,i)=>update(a,i,pose.extension[i]))
    tail(a)
    aftLight.visible=aftPowered=a.system.bus&&a.system.nav
    for(let i=0;i<2;i++)wings[i](a,tip[i])
    const powered=!!(a.system.bus&&a.system.landing)
    lens.emissiveIntensity=powered?1:0
    for(const light of landing)light.visible=powered
    engines.forEach(({assembly,expose,reverse,x,y},i)=>{
      reverse(a.system.reversePower)
      assembly.position.y=y+tip[i<2?0:1]*bend(x)
      expose(a.system.fanAngle[i],fanN1(a,i))
    })
    beacon.visible=beaconPulse(a)
    lower.visible=beaconPulse(a,true)
    arrows.visible=vectors
    if(vectors) {
      weight.setDirection(direction.set(0,-1,0).applyQuaternion(inverse.copy(root.quaternion).invert()))
      const ca=Math.cos(a.air.alpha),sa=Math.sin(a.air.alpha),cb=Math.cos(a.air.beta)
      lift.setDirection(direction.set(0,ca,-sa).multiplyScalar(Math.sign(a.air.lift)||1))
      drag.setDirection(direction.set(-Math.sin(a.air.beta),sa*cb,ca*cb).normalize())
      thrust.setDirection(direction.set(0,0,a.air.thrust<0?1:-1))
      size(lift,a.air.lift);size(drag,a.air.drag);size(thrust,a.air.thrust);size(weight,a.mass*jet.g)
    }
    flow.visible=analysis && a.air.airspeed>5
    if(flow.visible)for(const line of flow.children)line.position.y=tip[line.userData.wing]*line.userData.bend
  }}
}
