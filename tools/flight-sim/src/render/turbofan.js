import * as T from 'three'
import { mesh, unlit } from './primitives.js'
import { lathe, patch, tau, mix, strut, weld } from './airframe-geometry.js'

// Each swept blade twists from its hub toward the tip. A separate narrow strip
// follows the leading edge, so the polished edge catches light as the fan turns.
function rotor(m) {
  const fan=new T.Group()
  const count=18, step=tau/count
  function blade(u,v,angle) {
    const r=.358+v*1.023
    const sweep=.046*v-.104*Math.sin(v*3.95)+.031*Math.sin(6*v)
    const theta=angle+sweep+step*(1.13-.146*v)*u
    const z=-.118*Math.sin(v*3.9)+(.524-.235*v)*u-(.086+.033*v)*Math.sin(u*Math.PI)
    return [r*Math.cos(theta),r*Math.sin(theta),z,u,v]
  }
  for(let i=0;i<count;i++) {
    const edge=v=>.004+.009*Math.sin(Math.PI*v)
    mesh(fan,patch(8,16,(u,v)=>blade(mix(edge(v),1,u),v,i*step)),m.fan)
    mesh(fan,patch(1,16,(u,v)=>blade(u*edge(v),v,i*step)),m.fanEdge)
  }
  // Ogival spinner with a painted, tapering spiral following its surface.
  const cone=[]
  for(let i=0;i<=16;i++){
    const a=i*Math.PI/32
    cone.push([.018-.57*Math.cos(a),.378*Math.sin(a)])
  }
  cone.push([.11,.378])
  mesh(fan,lathe(cone,48),m.spin)
  mesh(fan,patch(3,64,(u,v)=>{
    const t=v*8.42+2.59
    const r=.012+.213*v**1.49+(.05-.041*v**6)*(u-.5)
    const z=.018-.57*Math.sqrt(1-(r/.378)**2)-.004
    return [r*Math.cos(t),r*Math.sin(t),z]
  },true),unlit(0xefece4))
  mesh(fan,lathe([[-.082,.374],[-.074,.378],[-.064,.378],[-.059,.375]],48),m.titanium)
  const bolt=new T.SphereGeometry(.006,5,4)
  for(let i=0;i<28;i++){
    const a=i*tau/28
    mesh(fan,bolt,m.steel,.364*Math.cos(a),.364*Math.sin(a),-.137)
  }
  return weld(fan)
}

// Scallops around the fan nozzle and core exhaust form a thin double-wall lip.
function chevrons(radius,z,depth,teeth,amplitude) {
  return patch(teeth*8,4,(u,v,i,j)=>{
    const tooth=(.5-.5*Math.cos(tau*u*teeth))**1.65
    const [r,d]=[[radius,0],[radius-.048,depth*.35],[radius-.096,depth+tooth*amplitude],
      [radius-.114,depth+tooth*amplitude],[radius-.104,0]][j]
    return [r*Math.cos(u*tau),r*Math.sin(u*tau),z+d,u,1-d]
  })
}

// All four nacelles share the same geometry, but each fan has its own transform.
export function makeTurbofan(m) {
  const pod=new T.Group(),cowl=new T.Group()
  const shell=[[-2.23,1.638],[-2.04,1.675],[-1.66,1.7],[-1.08,1.709],[-.57,1.7],
    [.19,1.655],[.77,1.59],[1.15,1.535],[1.48,1.483]].map(([z,r])=>[z,r,(z+2.23)/3.71])
  const split=[.032,1.665,2.262/3.71]
  mesh(pod,lathe([...shell.slice(0,5),split],96),m.nacelle)
  mesh(cowl,lathe([split,...shell.slice(5)],96),m.nacelle)
  // The translating sleeve uncovers the stationary cascade vanes.
  mesh(pod,lathe([[.032,1.615],[.79,1.535]],80),m.dark)
  for(let j=0;j<11;j++){
    const z=.048+.069*j,r=1.639-.111*z
    mesh(pod,lathe([[z,r-.031],[z+.018,r],[z+.027,r-.008]],80),m.titanium)
  }
  for(let j=0;j<52;j++){
    const theta=j*tau/52
    const point=(r,z)=>[r*Math.cos(theta),r*Math.sin(theta),z]
    strut(pod,m.steel,point(1.649,.04),point(1.557,.78),j%4?.009:.021)
  }
  // Rebated joints at the cowl and thrust reverser, with a rolled inlet lip.
  for(const [z,r,slope] of [[-2.226,1.641,.211],[-1.55,1.705,.012],[.032,1.67,-.06],[1.43,1.495,-.159]]){
    mesh(z>1?cowl:pod,lathe([[-.011,r-.011*slope],[-.004,r+.004],[.004,r+.004],[.011,r+.011*slope]],72),m.titanium,0,0,z)
  }
  mesh(pod,lathe([[-2.23,1.638,1],[-2.32,1.615,.95],[-2.425,1.57,.855],
    [-2.495,1.515,.747],[-2.514,1.489,.71],[-2.52,1.465,.674],[-2.515,1.436,.635],[-2.49,1.407,.58],
    [-2.437,1.388,.5],[-2.36,1.379,.44],[-2.13,1.378,.31],[-1.87,1.38,.14],[-1.645,1.383,0]],128,true),m.intake)
  mesh(pod,lathe([[-1.65,1.384],[-1.64,1.398],[-.96,1.4],[-.95,0]],64,true),m.dark)
  mesh(pod,lathe([[-2.259,1.377],[-2.254,1.375],[-2.247,1.377]],96,true),m.titanium)
  mesh(pod,lathe([[-1.69,1.383],[-1.673,1.368],[-1.653,1.372]],72,true),m.titanium)
  mesh(cowl,chevrons(1.483,1.48,.19,18,.22),m.nacelle)
  mesh(cowl,lathe([[1.5,1.379],[1.14,1.344],[1.09,1.02],[1.1,.9]],56),m.dark)
  mesh(pod,lathe([[1.09,.977],[1.33,.978],[1.99,.927],[2.14,.866],[2.24,.827],
    [2.28,.833],[2.31,.838],[2.39,.81],[2.72,.72]],56),m.titanium)
  mesh(pod,lathe([[2.35,.837],[2.43,.829],[2.59,.799],[2.72,.757]],56),m.steel)
  mesh(pod,chevrons(.757,2.72,.12,12,.13),m.titanium)
  mesh(pod,lathe([[2.75,.65],[2.51,.68],[2.49,0]],48),m.dark)
  mesh(pod,lathe([[2.47,.418],[2.94,.366],[3.25,.277],[3.47,.119],[3.58,.006]],32),m.titanium)
  // Closed pylon saddle, faired into the casing at the front and into the spar aft.
  const rail=[[-1.22,.025,1.68,1.64],[-.88,.16,1.78,1.62],[-.16,.238,1.88,1.42],
    [.68,.292,1.945,1.22],[1.32,.32,2,1.05],[2.7,.36,2.095,.83],[3.39,.38,2.29,.814],
    [4.32,.332,2.31,1.08],[5.62,.202,2.25,1.495],[6.69,.04,2.2,1.946]]
  const profile=[[0,1],[-.72,.966],[-.978,.86],[-1,.34],[-.92,.1],[-.62,.026],[0,0],
    [.62,.026],[.92,.1],[1,.34],[.978,.86],[.72,.966],[0,1]]
  mesh(pod,patch(profile.length-1,rail.length-1,(u,v,i,j)=>{
    const [z,b,top,bottom]=rail[j]
    const [x,h]=profile[i]
    return [b*x,mix(bottom,top,h),z,u,z/5]
  }),m.pylon)
  for(const side of [-1,1]){
    // Serrated aft pylon fairing and the access panel on its forward cheek.
    mesh(pod,patch(7,2,(u,v)=>{
      const x=side*(.317+.059*u+.011*v)
      const z=1.67+1.65*u
      return [x,1.034-.156*u+.147*v*(1-u),z]
    },side>0),m.titanium)
    const fasteners=[[.35,1.39,2],[.379,1.39,2.94],[.372,1.74,2.94],[.326,1.75,2],[.35,1.39,2]]
    for(let i=1;i<fasteners.length;i++){
      const pt=j=>[fasteners[j][0]*side,...fasteners[j].slice(1)]
      strut(pod,m.titanium,pt(i-1),pt(i),.007,.007,5)
    }
  }
  weld(pod)
  weld(cowl)
  const fan=rotor(m)
  const disk=new T.RingGeometry(.368,1.385,64)
  return (parent,x,y,z)=>{
    const assembly=pod.clone()
    const blades=fan.clone(),sleeve=cowl.clone()
    assembly.add(sleeve)
    parent.add(assembly)
    assembly.add(blades)
    assembly.position.set(x,y,z)
    blades.position.z=-1.52
    const blur=mesh(assembly,disk,m.blur.clone(),0,0,-1.651)
    blur.rotation.y=Math.PI
    return {assembly,blades,blur,sleeve}
  }
}
