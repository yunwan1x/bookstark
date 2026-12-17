import {dmiRailSamples} from './sealdmi.js'
// Local coordinates in metres, Z positive towards the occupants. The centre of
// the lower lamination is farther from the occupants than the two corners.
// These proportions are estimates from the design and cabin photographs, not
// OEM glass radii. Keep the top edge and mirror mounts at their known datums.
export const sideWidth=(car,y)=>car.w*(.45-.08*(y/car.h-.61)/.35)
const nominalDepth=(car,y)=>{
  const t=(y/car.h-.61)/.336
  return car.l*(-.192+.1344*t+.0058*(1-t)**2)
}
// Horizontal sections of the upper windscreen opening. Coordinates are
// fractions of width and length, sampled from the exterior paint edge.
// Rows below the glass joint and above the roof rail are faired into trim.
// The L6 has no separate painted post in its low-detail exterior.
const rails={
  su7:[[.61,.418,-.204],[.66,.405,-.184],[.70,.397,-.166],[.74,.388,-.147],
    [.78,.378,-.127],[.82,.368,-.107],[.86,.358,-.084],[.90,.346,-.059],[.946,.328,-.024]],
  golf:[[.61,.425,-.232],[.66,.412,-.216],[.70,.402,-.193],[.74,.390,-.169],
    [.78,.378,-.145],[.82,.364,-.119],[.86,.351,-.091],[.90,.336,-.061],[.946,.316,-.022]],
  sealdmi:dmiRailSamples,
  seal:[[.61,.414,-.207],[.66,.403,-.180],[.70,.394,-.159],[.74,.386,-.138],
    [.78,.377,-.116],[.82,.369,-.095],[.86,.360,-.074],[.90,.352,-.052],[.946,.342,-.026]]
}
const fit=(a,b,c,d,t)=>{
  const u=t*t,v=u*t
  return (2*v-3*u+1)*b+(-2*v+3*u)*c+(v-2*u+t)*.5*(c-a)+(v-u)*.5*(d-b)
}
function railPoint(car,y){
  const path=rails[car.id]
  if(!path)return null
  const v=Math.max(.61,Math.min(.946,y/car.h))
  let i=1
  while(i<path.length-1&&path[i][0]<v)i++
  const b=path[i-1],c=path[i],t=(v-b[0])/(c[0]-b[0])
  const a=path[i-2]??b,d=path[i+1]??c
  return {x:fit(a[1],b[1],c[1],d[1],t)*car.w,z:fit(a[2],b[2],c[2],d[2],t)*car.l,
    centre:b.length===4?fit(a[3],b[3],c[3],d[3],t)*car.l:null}
}
export const pillarDepth=(car,y)=>railPoint(car,y)?.z??nominalDepth(car,y)
export const bow=(car,y)=>{
  const t=(y/car.h-.61)/.336
  const amount=car.suv?.020:car.id==='golf'?.023:.029
  return car.l*amount*(1-.64*t)
}
export function windscreenDepth(car,x,y){
  const edge=railPoint(car,y)
  const u=Math.min(1.12,Math.abs(x/(edge?.x??sideWidth(car,y))))
  const z=edge?.z??nominalDepth(car,y)
  // Retain the clearance over the projector and the neutral sight line.
  // The leading lip of each pillar lies directly on this curved surface.
  const centre=edge?.centre??nominalDepth(car,y)-.92*bow(car,y)
  return z-Math.max(.018,z-centre)*(1-u*u)*(1+.467*u*u)
}
// Used by the laminated pane and its contact sampler.
export const windscreenGrid={nx:56,ny:12}
export function windscreenPoint(car,u,t){
  const y=car.h*(.61+.336*t)
  const x=u*sideWidth(car,y)
  return [x,y,windscreenDepth(car,x,y)]
}
// The pillar fairs out at the scuttle. A rounded inner reveal joins the
// return of the instrument panel, and a separate sail fills the door corner.
export function pillarProfile(car,t){
  const y=car.h*(.61+.336*t)
  const foot=Math.max(0,1-t/.155)**2.18
  const head=Math.max(0,1-(1-t)/.107)**2.2
  const edge=railPoint(car,y)
  const boot=.058*foot+.038*head
  const outer=edge?edge.x+(car.id==='seal'?.068:car.id==='sealdmi'?.056:.034):sideWidth(car,y)
  const span=car.id==='su7'?.075+.014*t:car.id==='golf'?.087+.014*t:
    car.id==='seal'?.055+.068*Math.max(0,t-.54):car.id==='sealdmi'?.064+.022*t:.055
  const x=outer+(sideWidth(car,y)-outer)*foot
  return {x,z:pillarDepth(car,y),y,foot,head,boot,span,inner:edge?edge.x-.004:x-.055}
}
// The sunlight shader intersects this sampled opening in the same
// coordinates as the laminated glass. Store millimetre-scale details of
// the pillar foot analytically to keep the table small.
export function glazingSections(car){
  return Array.from({length:9},(_,i)=>{
    const p=pillarProfile(car,i/8)
    const x=railPoint(car,p.y)?.x??sideWidth(car,p.y)
    return [x,p.z,p.z-windscreenDepth(car,0,p.y),p.span]
  })
}
export function dashboardSurface(car){
  const {w,h,l}=car
  const base=.61*h,datum=-.192*l
  const half=.45*w
  const corner=half-.05
  const radius=Math.min(.173,.094*w)
  const organic=car.id==='su7'?1:car.id==='golf'?.67:.82
  const smooth=v=>{const s=Math.max(0,Math.min(v,1));return s*s*(3-2*s)}
  function wrap(x){
    const u=Math.abs(x)/half
    const d=Math.min(1,Math.max(0,(Math.abs(x)-corner+radius)/radius))
    return organic*(.088*u*u-.016+radius*(1-Math.sqrt(1-d*d)))
  }
  function crest(x){
    const c=(x+.21*w)/(.132*w)
    if(car.id==='sealdmi'){
      // Leather cowl rises over the inset instruments and rolls back into
      // both air outlets. Its curved front edge is shared by the trim.
      return .045*Math.exp(-1.32*c**6)-.003*Math.exp(-((x/.22)**2))
    }
    return .022*organic*Math.exp(-.83*c**4)
  }
  // A high shoulder over the left vent, followed by the shallow saddle
  // beside the instrument cover. It dies out before the door shut, glass
  // pocket, and windscreen flange. The leading edge overhangs the vent.
  function returnLip(x){
    if(car.id!=='su7'||x>=-.25*w)return 0
    const s=-x/w
    const arch=Math.exp(-(((s-.348)/.035)**2))
    const saddle=Math.exp(-(((s-.304)/.021)**2))
    return (arch-.817*saddle)*smooth((s-.25)/.024)*(1.-smooth((s-.366)/.033))
  }
  function deck(x,z,d){
    const t=Math.min(1,Math.max(0,z/.298))
    const rim=windscreenDepth(car,x,base)-datum
    const r=Math.abs(x/half)
    const relief=crest(x)*smooth(t*1.27)*(1.-smooth((d-.028)/.056))+
      .012*r**6*(1.-smooth(d/.08))+.006*Math.sin(Math.PI*t)*(1-smooth(d/.085))
    const glassPocket=car.id==='su7'?projector(x,z,w):0
    const turn=returnLip(x)*smooth((z-.19)/.105)
    const rise=.019*turn*(1.-smooth((d-.036)/.065))
    const depth=.021*turn*(1.-smooth((d-.026)/.023))+
      (car.id==='sealdmi'?.044*Math.exp(-.68*((x+.21*w)/.219)**6)*smooth((z-.17)/.114)*(1-smooth((d-.033)/.055)):0)
    return [x,base-d+relief-.026*glassPocket+rise,datum+z+(1-t)*rim+t*wrap(x)+depth]
  }
  return {deck,wrap,crest}
}

// Recess for the near-black protective lens below the virtual speed image.
export function projector(x,z,w){
  const dx=Math.abs(x+.21*w)-.093*w+.027,dz=Math.abs(z-.145)-.042+.027
  const sdf=Math.hypot(Math.max(0,dx),Math.max(0,dz))+Math.min(0,Math.max(dx,dz))-.027
  const t=Math.max(0,Math.min(1,(.006-sdf)/.013))
  return t*t*(3-2*t)
}
