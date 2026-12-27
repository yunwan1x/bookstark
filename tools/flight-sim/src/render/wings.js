import * as T from 'three'
import { group, mesh, unlit } from './primitives.js'
import { glow, lathe, mix, patch, strut, weld } from './airframe-geometry.js'
import { clamp, jet } from '../sim/aero.js'
import { rad } from '../sim/regions.js'

// Stations give the span coordinate, leading edge height, sweep, chord, thickness.
const tip=jet.span/2
const spars=[[1.9,-1.31,-8.6,17.12,2.12],[4,-1.21,-7.16,15.69,1.89],
  [7,-1.04,-5.08,13.63,1.59],[13,-.53,-.76,9.42,1.09],
  [24,.61,7.16,5.51,.61],[30,1.38,11.54,3.95,.396],
  [31.8,1.7,12.98,2.99,.298],[33,2.02,14.32,1.92,.197],[tip,2.54,16.04,.51,.082]]
// A long straight facet bends away from a deployed spoiler hinge. Subdivide
// the same loft at most every three metres without changing its unloaded shape.
const wing=[spars[0]]
for(let j=1;j<spars.length;j++){
  const a=spars[j-1],b=spars[j],n=Math.ceil((b[0]-a[0])/3)
  for(let k=1;k<n;k++)wing.push(a.map((v,i)=>mix(v,b[i],k/n)))
  wing.push(b)
}
const tail747=[[.45,1.67,24.1,10.9,1.22],[3.4,1.89,26.04,9.24,.98],
  [11,2.69,31.26,4.65,.51],[13.4,3.03,32.99,3.09,.29],[14,3.16,33.67,2.35,.14]]

export function section(stations,x,u,side=0) {
  const j=stations.findIndex(s=>s[0]>=x)
  const b=stations[j<0?stations.length-1:Math.max(j,1)]
  const a=stations[j<0?stations.length-2:Math.max(j-1,0)]
  const f=(x-a[0])/(b[0]-a[0])
  const chord=mix(a[3],b[3],f), thick=mix(a[4],b[4],f)
  // Rounded nose, cambered mean line, and finite trailing edge.
  const half=5*(.2969*Math.sqrt(u)-.126*u-.3516*u*u+.2843*u**3-.1015*u**4)
  const camber=.111*Math.sin(Math.PI*u)+.144*(.28-u)
  return [x,mix(a[1],b[1],f)+thick*(half*side+camber),mix(a[2],b[2],f)+u*chord,
    (x+.21)/6,(u*chord+.08*x)/5]
}

export function panel(parent,mat,stations,left,right,start,end,side,offset=0,n=4) {
  const xs=[left,...stations.map(s=>s[0]).filter(x=>x>left&&x<right),right]
  const geo=patch(n,xs.length-1,(u,v,i,j)=>{
    const t=mix(start,end,start===0?u*u:u)
    const point=section(stations,xs[j],t,side)
    point[1]+=offset
    return point
  },side<0)
  mesh(parent,geo,mat)
}

export function rib(parent,m,stations,x,start,end,tip=false) {
  mesh(parent,patch(10,1,(u,v)=>section(stations,x,mix(start,end,u*u),1-2*v),!tip),m.seam)
}

export function hinge(parent,m,stations,left,right,u,facingAft) {
  // Use the same breaks as the adjacent skins. Chords across the kink
  // otherwise poke through the closed flap when viewed from above.
  const xs=[left,...stations.map(s=>s[0]).filter(x=>x>left&&x<right),right]
  mesh(parent,patch(1,xs.length-1,(f,v,i,j)=>section(stations,xs[j],u,2*f-1),facingAft),m.seam)
}

// Deflections are relative to the unloaded wing. Apply the same curved bend to
// both sides of a hinge, and transport pods and position lights by the same law.
export function bending(x) {
  return Math.max(0,(x-3)/(tip-3))**2
}
// A fixed skin triangle interpolates the bend between its station rows.
// Sampling the quadratic directly at an intermediate joint buries the line
// on the upper surface and lifts it off the underside when the wing flexes.
function skinBend(x,wingProfile=wing,bend=bending) {
  const j=wingProfile.findIndex(row=>row[0]>=x)
  if(j<=0)return bend(x)
  const a=wingProfile[j-1][0],b=wingProfile[j][0]
  return mix(bend(a),bend(b),(x-a)/(b-a))
}
// The two halves are mirrored by their parent scale. Only share buffers
// when the local vertex stream, topology and bending law are identical.
function sameSurface(a,b){
  for(const key of ['index','position','normal','uv']){
    const x=(key==='index'?a.index:a.attributes[key]).array
    const y=(key==='index'?b.index:b.attributes[key]).array
    if(x.length!==y.length||x.constructor!==y.constructor)return false
    for(let i=0;i<x.length;i++)if(!Object.is(x[i],y[i]))return false
  }
  return true
}

function morphSurface(geo,axes,flexAt,spanTip){
  const {position,normal}=geo.attributes
  const attribute=()=>new T.BufferAttribute(new Float32Array(position.count*3),3)
  const points=axes.map(attribute),normals=axes.map(attribute)
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),bend=flexAt(x)
    const slope=2*Math.max(0,x-3)/(spanTip-3)**2
    for(let j=0;j<axes.length;j++){
      const axis=axes[j]
      points[j].setComponent(i,axis,bend)
      normals[j].setX(i,-slope*normal.getComponent(i,axis))
    }
  }
  geo.morphTargetsRelative=true
  geo.morphAttributes.position=points
  geo.morphAttributes.normal=normals
}

export function flexible(wing,seam,profile,bendFn=bending,spanTip=tip,mirror=[]) {
  const fixed=[],panels=new Map()
  let slot=0
  wing.traverse(part=>{
    if(!part.isMesh||part.userData.link)return
    const rigid=part.parent===wing,joint=rigid&&part.material===seam
    const geo=part.geometry,other=mirror[slot]
    if(other&&other.rigid===rigid&&other.joint===joint&&sameSurface(geo,other.geo)){
      part.geometry=other.geo
    }else{
      const flexAt=joint?x=>skinBend(x,profile,bendFn):bendFn
      morphSurface(geo,rigid?[1]:[0,1,2],flexAt,spanTip)
      mirror[slot]={geo,rigid,joint}
    }
    slot++
    part.updateMorphTargets()
    if(rigid)fixed.push(part.morphTargetInfluences)
    else{
      if(!panels.has(part.parent))panels.set(part.parent,[])
      panels.get(part.parent).push(part.morphTargetInfluences)
    }
  })
  // Express wing-up in each deployed panel's local coordinates. Rotating
  // the panel then restores the exact same bend as its stationary hinge.
  const inv=new T.Quaternion(),up=new T.Vector3(),hinges=[...panels]
  return deflection=>{
    for(const weights of fixed)weights[0]=deflection
    for(const [hinge,targets] of hinges){
      up.set(0,deflection,0).applyQuaternion(inv.copy(hinge.quaternion).invert())
      for(const weights of targets)up.toArray(weights)
    }
  }
}

const wing747=wing
export function control(wingRoot,m,left,right,aileron,wing=wing747,tracks=guides) {
  const f=group(wingRoot)
  const start=.738
  for(const s of [-1,1]){
    panel(f,m.wing,wing,left,right,start,1,s)
    panel(f,m.seam,wing,left,right,.738,.7405,s,s*.004,1)
    panel(f,m.seam,wing,left,right,.902,.904,s,s*.004,1)
  }
  hinge(f,m,wing,left,right,start,false)
  rib(f,m,wing,left,start,1)
  rib(f,m,wing,right,start,1,true)
  for(const x of tracks)if(x>left&&x<right)fairing(f,m,x,true,wing)
  weld(f)
  const pivot=new T.Vector3(...section(wing,left,start))
  const axis=new T.Vector3(...section(wing,right,start)).sub(pivot).normalize()
  return (a,side)=>{
    const angle=aileron?-side*a.system.aileron*.31:a.flaps*rad
    f.quaternion.setFromAxisAngle(axis,angle)
    f.position.copy(pivot).applyQuaternion(f.quaternion).negate().add(pivot)
    if(!aileron){
      f.position.z+=.88*angle
      f.position.y-=.31*angle
    }
  }
}

// The aft half of each flap track fairing travels with its flap.
const guides=[5.8,9.63,12.25,16.32,19.97,24.04]
export function fairing(parent,m,x,moving,wing=wing747) {
  const [,y,z]=section(wing,x,.738,-1)
  const size=x<14?.98:.73
  const profile=moving?
    [[-.004,0],[0,.308],[.77,.309],[1.72,.26],[2.46,.177],[2.88,.083],[2.99,0]]:
    [[-2.69,.014],[-2.23,.159],[-1.14,.292],[-.026,.312],[-.019,0]]
  const pod=lathe(profile,16)
  pod.scale(.85*size,1.08*size,size)
  pod.rotateX(.061)
  pod.translate(x,y-.173*size,z)
  mesh(parent,pod,m.pylon)
  if(!moving)strut(parent,m.titanium,[x,y+.128,z-.659],[x,y-.292,z+.526],.115,.076)
}

export function spoiler(wingRoot,m,left,right,wing=wing747) {
  const leaf=group(wingRoot),start=.521
  // A tapered sandwich panel has a thick hinge and thin trailing edge.
  // Close both end ribs and weld the faces into the original moving batch.
  const span=[left,...wing.map(s=>s[0]).filter(x=>x>left&&x<right),right]
  const point=(x,u,v)=>{
    const p=section(wing,x,mix(start,.722,u),1)
    p[1]+=.019-v*mix(.053,.014,u)
    return p
  }
  for(const side of [0,1]){
    mesh(leaf,patch(4,span.length-1,(u,v,i,j)=>point(span[j],u,side),!!side),m.spoiler)
    mesh(leaf,patch(1,span.length-1,(u,v,i,j)=>point(span[j],side,u),!side),m.spoiler)
    mesh(leaf,patch(4,1,(u,v)=>point(side?right:left,u,v),!side),m.spoiler)
  }
  weld(leaf)
  const pivot=new T.Vector3(...section(wing,left,start,1))
  const axis=new T.Vector3(...section(wing,right,start,1)).sub(pivot).normalize()
  return (a,side)=>{
    const deployed=Math.max(a.system.spoiler,left>10?.34*Math.max(0,side*a.system.aileron):0)
    leaf.visible=deployed>0
    if(!leaf.visible)return
    leaf.quaternion.setFromAxisAngle(axis,-.77*deployed)
    leaf.position.copy(pivot).applyQuaternion(leaf.quaternion).negate().add(pivot)
  }
}

export function slat(half,m,x0,x1,wing=wing747,bend=bending){
  const leaf=group(half)
  panel(leaf,m.leading,wing,x0,x1,0,.104,-1,-.016,7)
  panel(leaf,m.pylon,wing,x0,x1,0,.104,1,-.016,7)
  for(const x of [x0,x1])rib(leaf,m,wing,x,0,.104,x===x1)
  hinge(leaf,m,wing,x0,x1,.104,true)
  weld(leaf)
  const arms=[]
  for(const x of [x0+.24,x1-.24]){
    const pin=new T.Vector3(...section(wing,x,.08,-1))
    const mount=new T.Vector3(...section(wing,x,.11,-1))
    const arm=mesh(leaf,new T.CylinderGeometry(.047,.056,1,8),m.titanium)
    // The actuator moves as a rigid link, outside the deformed skin.
    arm.userData.link=true
    arms.push({pin,mount,arm,x})
  }
  const pivot=new T.Vector3(...section(wing,x0,.082,-1))
  const axis=new T.Vector3(...section(wing,x1,.082,-1)).sub(pivot).normalize()
  const shift=new T.Vector3(),joint=new T.Vector3(),inv=new T.Quaternion(),up=new T.Vector3(0,1,0)
  return (a,side,load)=>{
    const amt=clamp(a.flaps/10,0,1)
    leaf.visible=amt>.005
    leaf.quaternion.setFromAxisAngle(axis,-.38*amt)
    leaf.position.copy(pivot).applyQuaternion(leaf.quaternion).negate().add(pivot)
    leaf.position.y-=.195*amt
    leaf.position.z-=.476*amt
    if(!leaf.visible)return
    inv.copy(leaf.quaternion).invert()
    for(const {pin,mount,arm,x} of arms){
      shift.set(0,load*bend(x),0).applyQuaternion(inv)
      joint.copy(mount).sub(leaf.position).applyQuaternion(inv).sub(pin)
      arm.position.copy(pin).add(shift).addScaledVector(joint,.5)
      arm.scale.y=joint.length()
      arm.quaternion.setFromUnitVectors(up,joint.normalize())
    }
  }
}

export function makeWing(parent,m,side,mirror) {
  const half=group(parent)
  half.scale.x=side
  const breaks=[2.4,4.11,6.14,8.43,10.91,11.89,14.33,16.74,19.29,21.37,
    22.22,24.45,26.71,28.87,30.76,31.8,33]
  for(const s of [-1,1]){
    panel(half,m.leading,wing,1.9,tip,0,.043,s,0,7)
    panel(half,m.pylon,wing,1.9,tip,.043,.145,s,0,4)
    panel(half,m.wing,wing,1.9,tip,.145,.738,s,0,16)
    for(const u of [.043,.144,.19,.51])
      panel(half,m.seam,wing,2.4,33,u,u+.0025,s,s*.006,1)
    for(const x of breaks){
      // Trace the same curved nose and flatter aft skin as the two
      // leading-edge materials so the joint stays above both surfaces.
      panel(half,m.seam,wing,x,x+.019,0,.043,s,s*.003,7)
      panel(half,m.seam,wing,x,x+.019,.043,.145,s,s*.003,4)
      panel(half,m.seam,wing,x,x+.014,.511,.736,s,s*.005,2)
    }
    for(const [x1,x2] of [[1.9,4.13],[30.77,tip]])
      panel(half,m.wing,wing,x1,x2,.738,1,s)
  }
  hinge(half,m,wing,4.13,30.77,.738,true)
  rib(half,m,wing,tip,0,1,true)
  for(const x of guides)fairing(half,m,x,false)
  // Underside service covers and small slat actuators.
  for(const x of [8.42,10.9,14.29,16.75,19.26,24.44,26.7,28.84]){
    const [,y,z]=section(wing,x,.147,-1)
    strut(half,m.titanium,[x,y+.012,z-.183],[x,y-.031,z+.26],.044,.069,8)
    const cover=lathe([[-.021,.086],[-.013,.138],[0,.141],[.01,.091],[.011,0]],16)
    cover.rotateX(Math.PI/2)
    const [cx,cy,cz]=section(wing,x+.328,.147,-1)
    cover.translate(cx,cy-.007,cz)
    mesh(half,cover,m.steel)
  }
  // Small vortex generators along the upper wing.
  for(let x=7.6;x<26;x+=.71){
    const [,y,z]=section(wing,x,.213,1)
    mesh(half,patch(1,1,(u,v)=>[x+u*.035,y+v*.067*(1-.5*u),z+u*.17]),m.steel)
  }
  // Recess the lamp base in the tip cap. The lens extends past the rib,
  // and the mount follows the same two flex stations as the outer skin.
  const [lightX,lightY,lightZ]=section(wing,tip-.031,.15)
  mesh(half,new T.SphereGeometry(1,10,6),m.titanium,lightX-.055,lightY,lightZ+.119)
    .scale.set(.114,.073,.23)
  weld(half)
  const controls=[[4.13,8.55],[8.576,12.56],[12.589,15.34,true],[15.365,20.26],
    [20.287,24.79],[24.815,30.77,true]].map(s=>control(half,m,...s))
  for(const [left,right] of [[5,8.12],[8.14,10.17],[10.19,12.55],[15.55,18.39],[18.42,21.36],[21.38,24.49]])
    controls.push(spoiler(half,m,left,right))
  // Hinged leading-edge panels deploy from beneath the leading edge.
  for(const [x0,x1] of [[4.36,8.4],[8.44,10.78],[12.1,14.25],[14.3,16.7],[16.76,19.23],
    [19.28,21.19],[22.35,24.42],[24.47,26.67],[26.72,28.83],[28.88,30.62]]){
    controls.push(slat(half,m,x0,x1))
  }
  const flex=flexible(half,m.seam,wing,bending,tip,mirror)
  const lights=group(half,lightX,lightY,lightZ)
  const lightBend=skinBend(lightX)
  const nav=group(lights)
  mesh(nav,new T.SphereGeometry(.087,10,6),unlit(side>0?0x15ffa0:0xff1923)).scale.set(1,.72,1.76)
  const strobe=mesh(lights,new T.SphereGeometry(.066,16,8),unlit(0xf8ffff),0,0,.227)
  const emitter=mesh(nav,new T.SphereGeometry(.047,18,10),unlit(side>0?0xc4ffdc:0xffbea4),.048,.006,-.076)
  emitter.scale.set(.76,.93,1.46)
  glow(nav,side>0?m.green:m.red,1.39,.086,.019,-.112)
  glow(strobe,m.flash,.94,.033,.011,0)
  // The dyed cover and anodised rear ring remain visible without power.
  const cover=mesh(half,new T.SphereGeometry(1,24,12),
    new T.MeshPhysicalMaterial({color:side>0?0x277f5d:0x9d2321,roughness:.128,clearcoat:.92,
      transparent:true,opacity:.44,depthWrite:false}),lightX,lightY,lightZ)
  cover.scale.set(.117,.084,.188)
  cover.userData.moving=true
  const updateWing=(a,load)=>{
    for(const update of controls)update(a,side,load)
    flex(load)
    cover.position.y=lights.position.y=lightY+load*lightBend
    lights.visible=a.system.bus&&a.system.nav
    strobe.visible=a.time%1.22<.065||Math.abs(a.time%1.22-.175)<.026
  }
  updateWing.view=direction=>{nav.visible=direction.z<.342&&direction.x*side>-.04}
  return updateWing
}

export function empennage(parent,m,wide=false) {
  const tail=wide?[[.45,2.57,20.88,11.41,1.294],[3.45,2.91,23.34,9.67,1.087],
    [11.5,4.072,29.95,5.133,.534],[14.75,4.63,32.65,3.22,.29],
    [15.185,4.758,33.26,2.53,.148]]:tail747
  const end=tail.at(-1)[0]
  const base=wide?new T.Vector3(0,4.25,26.2722):new T.Vector3(0,3.37,31.65)
  const rudderAxis=new T.Vector3(0,1,wide?.4556:.384).normalize()
  const moving=[]
  for(const side of [-1,1]){
    const half=group(parent)
    half.scale.x=side
    const elevator=group(half),rudder=group(half)
    const pivot=new T.Vector3(...section(tail,.45,.71))
    const axis=new T.Vector3(...section(tail,end,.71)).sub(pivot).normalize()
    moving.push(a=>{
      elevator.quaternion.setFromAxisAngle(axis,-a.system.elevator*.37)
      elevator.position.copy(pivot).applyQuaternion(elevator.quaternion).negate().add(pivot)
      rudder.quaternion.setFromAxisAngle(rudderAxis,side*a.system.rudder*.4)
      rudder.position.copy(base).applyQuaternion(rudder.quaternion).negate().add(base)
    })
    for(const s of [-1,1]){
      panel(half,m.leading,tail,.45,end,0,.09,s,0,7)
      panel(half,m.wing,tail,.45,end,.09,.71,s,0,9)
      panel(elevator,m.wing,tail,.45,end,.71,1,s,0,5)
      for(const u of [.092,.71,.917])
        panel(u>.7?elevator:half,m.seam,tail,.8,end,u,u+.004,s,s*.009,1)
      for(const x of [5,9.6,12.36])
        panel(elevator,m.seam,tail,x,x+.023,.71,1,s,s*.007,2)
    }
    rib(half,m,tail,end,0,.71,true)
    rib(elevator,m,tail,end,.71,1,true)
    hinge(half,m,tail,.45,end,.71,true)
    weld(elevator)
    // Fair the dorsal fillet, raked fin and rudder into one tapered section.
    const fin=wide?[[3.25,13.55,30.6,.73],[4.25,13.8,30.7,.78],
      [5.5,18.2,30.95,.69],[6.7,20.4,31.3,.595],[17.97,28.87,33.98,.215],
      [18.59,29.34,34.035,.105]]:[[2.49,16.88,35.54,.56],[3.37,20.36,35.66,.53],
      [4.56,23.84,35.8,.5],[5.25,24.84,35.91,.467],[13.64,32.23,36.18,.173],
      [13.9,32.62,36.16,.114]]
    const breadth=t=>(Math.sin(Math.PI*t)**.61+.028)*(1.21-.57*t)
    function skin(mat,start,end,raise=0) {
      mesh(start>=.738?rudder:half,patch(10,fin.length-1,(u,v,i,j)=>{
        const [y,z1,z2,w]=fin[j],t=mix(start,end,start===0?u*u:u)
        return [w*breadth(t)+raise,y,mix(z1,z2,t),t,y/9]
      },true),mat)
    }
    skin(m.leading,0,.016)
    skin(m.fin,.016,.738)
    skin(m.fin,.738,.988)
    skin(m.seam,.988,1)
    skin(m.seam,.738,.745,.008)
    if(wide){
      const [y,z1,z2,w]=fin.at(-1)
      for(const [part,start,stop] of [[half,0,.738],[rudder,.738,1]])
        mesh(part,patch(12,1,(u,v)=>{
          const t=mix(start,stop,u)
          return [v*w*breadth(t),y,mix(z1,z2,t)]
        }),m.leading)
    }
    weld(half)
    weld(rudder)
  }
  return a=>{for(const update of moving)update(a)}
}
