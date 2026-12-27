import * as T from 'three'
import { jet,clamp } from '../sim/aero.js'
import { mesh, group } from './primitives.js'
import { lathe,mix,patch,strut,tau,weld } from './airframe-geometry.js'

// The upper-deck crown and the lower, almost circular cabin use different
// vertical radii. Rows give Z, beam/2, crown, keel and widest point height.
const stations=[
  [-jet.length/2,.001,-.49,-.492,-.491],[-38.08,.46,-.039,-.932,-.488],
  [-37.87,.976,.416,-1.359,-.471],[-37.46,1.516,.935,-1.836,-.432],
  [-36.71,2.014,1.544,-2.246,-.35],[-35.74,2.438,2.152,-2.617,-.26],
  [-34.54,2.784,2.988,-2.864,-.131],[-33.58,2.959,3.947,-2.999,-.061],
  [-32.23,3.105,4.694,-3.11,.015],[-30.46,3.195,5.011,-3.167,.046],
  [-27.27,3.246,5.14,-3.186,.055],[-15.34,3.246,5.14,-3.186,.055],
  [-12.98,3.246,5.057,-3.186,.055],[-10.14,3.246,4.585,-3.186,.055],
  [-6.42,3.246,3.741,-3.186,.055],[-3.37,3.246,3.397,-3.186,.055],
  [1,3.246,3.302,-3.186,.055],[17.3,3.246,3.302,-3.186,.055],
  [21.4,3.218,3.291,-2.934,.18],[25.3,3.058,3.23,-2.331,.45],
  [29.9,2.572,3.118,-1.284,.912],[34,1.736,2.936,-.031,1.441],
  [36.6,.962,2.614,1.02,1.802],[37.89,.44,2.351,1.546,1.948],
  [jet.length/2,.342,2.285,1.61,1.948]
]

export function loftStation(z,stations) {
  let j=1
  while(j<stations.length-1&&z>stations[j][0])j++
  const a=stations[Math.max(0,j-2)],b=stations[j-1],c=stations[j],d=stations[Math.min(j+1,stations.length-1)]
  const dz=c[0]-b[0], f=(z-b[0])/dz
  return [1,2,3,4].map(i=>{
    const rate=(left,right)=>(right[i]-left[i])/(right[0]-left[0])
    const mid=rate(b,c)
    const slope=(l,r)=>l*r>0?2*l*r/(l+r):0
    const from=a===b?mid:slope(rate(a,b),mid)
    const to=c===d?mid:slope(mid,rate(c,d))
    return mix(b[i],c[i],f*f*(3-2*f))+dz*f*(1-f)*mix(from,-to,f)
  })
}

const station=z=>loftStation(z,stations)

function hull(z,angle,section=station(z)) {
  const [w,top,low,mid]=section
  const c=Math.cos(angle)
  const y=mid+c*(c>0?top-mid:mid-low)
  const taper=.118*clamp((top-3.31)/1.81,0,1)*Math.max(0,c)**2
  return [w*Math.sin(angle)*(1-taper),y,z,z/jet.length+.5,1-(5.5-y)/9.5]
}

// Use actual panes over the curved crown. Side projection alone stretches the
// front windows across the centreline and leaves a triangular gap above them.
function windshield(parent,m,side) {
  // Posts are defined by their glass heights and angles from the crown.
  // Invert the forward loft at each sample to keep both sills straight.
  const posts=[
    [[2.967,.012],[3.816,.012]],
    [[2.991,.459],[3.816,.415]],
    [[2.918,.79],[3.72,.64]],
    [[2.89,.915],[3.65,.724]]
  ]
  function windowPoint(y,angle,offset) {
    let lo=-35.54, hi=-29.48
    for(let k=0;k<15;k++){
      const z=(lo+hi)*.5
      if(hull(z,angle)[1]<y)lo=z
      else hi=z
    }
    const [x,,z]=hull((lo+hi)*.5,angle)
    return [x+Math.sin(angle)*offset,y+Math.cos(angle)*offset,z-offset*.66]
  }
  // Windshield latch caps and the wiper arm pivot sit outside the gasket.
  if(side>0)strut(parent,m.frame,windowPoint(2.945,0,.034),windowPoint(3.82,0,.041),.038)
  const pivot=windowPoint(2.921,side*.362,.049)
  mesh(parent,new T.SphereGeometry(.043,8,5),m.titanium,...pivot)
  strut(parent,m.carbon,windowPoint(2.933,side*.062,.026),windowPoint(3.036,side*.447,.057),.017)
  strut(parent,m.carbon,windowPoint(2.926,side*.362,.029),windowPoint(3.059,side*.24,.066),.019)
  for(let j=1;j<posts.length;j++){
    const [lo1,hi1]=posts[j-1], [lo2,hi2]=posts[j]
    const corners=[lo1,hi1,lo2,hi2].map(([h,a])=>windowPoint(h,a,0)[2])
    const pane=(material,inset,offset)=>{
      mesh(parent,patch(6,4,(u,v)=>{
        const s=mix(inset,1-inset,u), t=mix(inset,1-inset,v)
        const interp=i=>mix(mix(lo1[i],lo2[i],s),mix(hi1[i],hi2[i],s),t)
        const y=interp(0)
        let z=mix(mix(corners[0],corners[2],s),mix(corners[1],corners[3],s),t)
        if(j===1)z=mix(windowPoint(y,interp(1),0)[2],z,s*s)
        const section=station(z)
        const a=side*Math.acos(clamp((y-section[3])/(section[1]-section[3]),0,1))
        const x=hull(z,a,section)[0]
        return [x+Math.sin(a)*offset,y+Math.cos(a)*offset,z-offset*.66]
      },side>0),material)
    }
    pane(m.frame,0,.023)
    pane(m.carbon,.047,.033)
    pane(m.glass,.083,.044)
  }
  for(const [z,h] of [[-34.94,.16],[-34.35,.42]]){
    const [x,y]=hull(z,Math.PI/2+h)
    strut(parent,m.steel,[side*(x-.03),y,z],[side*(x+.096),y-.01,z-.24],.044,.023)
  }
}

export function fuselage(root,m) {
  const body=group(root)
  const rows=[]
  for(let i=1;i<stations.length;i++){
    const start=stations[i-1][0],end=stations[i][0]
    const n=Math.max(2,Math.ceil((end-start)/(start< -28?.22:1.42)))
    for(let k=0;k<n;k++){
      const z=mix(start,end,k/n)
      rows.push([z,station(z)])
    }
  }
  rows.push([jet.length/2,station(jet.length/2)])
  mesh(body,patch(96,rows.length-1,(u,v,i,j)=>{
    const [z,section]=rows[j]
    return hull(z,(u-.5)*tau,section)
  },true),m.body)
  for(const side of [-1,1])windshield(body,m,side)
  // Broader, flatter belly fairing around the wheel wells, with a separate
  // upper shoulder to blend the wing's thick centre section into the cabin.
  const saddle=[[-11.8,2.21,-1.49,.45,.72],[-10.4,2.87,-1.47,.65,1.22],
    [-9.34,3.31,-1.47,.89,1.41],[-7.56,3.81,-1.43,1.155,1.67],
    [-5.52,4.08,-1.41,1.337,1.82],[-2.65,4.22,-1.39,1.432,1.94],
    [.32,4.32,-1.39,1.447,1.993],[4.9,4.31,-1.412,1.355,1.984],
    [6.84,4.18,-1.439,1.268,1.941],[8.57,3.952,-1.48,1.132,1.823],
    [10.51,3.646,-1.54,1.067,1.614],[12.45,3.156,-1.48,.817,1.406],
    [14.25,2.36,-1.47,.438,.89]]
  for(const side of [-1,1]){
    function fairing(j,angle,gap=0) {
      const [z,w,base,top,bottom]=saddle[j]
      const y=base+(angle<0?bottom:top)*Math.sin(angle)
      const x=(w+gap)*Math.max(0,Math.cos(angle))**(angle<0?.757:.72)
      return [side*x,y,z,z/jet.length+.5,1-(5.5-y)/9.5]
    }
    mesh(body,patch(36,saddle.length-1,(u,v,i,j)=>fairing(j,(u-.5)*Math.PI),side<0),m.body)
    // Longitudinal access-panel splits and the pack outlet grille.
    for(const a of [-.717,-.293,.396])
      mesh(body,patch(1,8,(u,v,i,j)=>fairing(j+2,a+u*.012,.009),side<0),m.seam)
    // Transverse joints wrap around the fairing to the keel.
    for(const k of [3,5,7,9]){
      mesh(body,patch(24,1,(u,v)=>{
        const a=-1.57+u*2.3
        const [x,y,z]=fairing(k,a,.014)
        return [x,y+.015*Math.sin(a),z+.025*v]
      },side<0),m.seam)
    }
    for(let i=0;i<10;i++){
      const z=-4.76+.139*i
      const x=side*(3.819+.011*i)
      strut(body,m.carbon,[x,-2.23,z],[x-side*.296,-2.512,z+.088],.052,.052,6)
      strut(body,m.titanium,[x,-2.224,z-.039],[x-side*.306,-2.521,z+.048],.018,.022,6)
    }
  }
  mesh(body,lathe([[37.9,.31],[38.12,.334],[38.23,.327],[38.24,.281],[38.13,.27]],32),m.titanium,0,1.948)
  mesh(body,new T.CircleGeometry(.278,28),m.dark,0,1.948,38.158)
  for(const z of [-21,-5.4,4.44,11.27]){
    const h=station(z)[1]
    mesh(body,patch(1,1,(u,v)=>[-.034,h-.08+v*.36,z+.145*v+.326*u*(1-.61*v)]),m.white)
    mesh(body,patch(1,1,(u,v)=>[.034,h-.08+v*.36,z+.145*v+.326*u*(1-.61*v)],true),m.white)
  }
  weld(body)
  return body
}
