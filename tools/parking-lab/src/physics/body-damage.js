// Cosmetic training model in metres, local +X right, -Z forward. Neither
// the body envelope nor the contact solver reads these visual estimates.
export const maxDents=6
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))

function add(state,car,x,z,nx,nz,closing,slide,other,mirror,part){
  if(![x,z,nx,nz,closing,slide].every(Number.isFinite)||closing<.035)return
  if(closing<.12&&Math.abs(slide)<.36)return
  const width=car.w/2,length=car.l/2
  const side=Math.abs(z)<length-.48
  const cap=other?.h??Infinity
  if(cap<.16)return
  // Contacts are solved in plan view. Approximate the painted bumper or
  // belt of the door, staying below the top of a short obstacle.
  const height=mirror?mirror.y:Math.min(cap-.035,(car.h??1.5)*(side?.423:.375),side?.73:.62)
  const contact=clamp((closing-.06)/2.35,0,1)
  const drag=clamp(slide*.36,-1,1)
  const wear=clamp(.13+Math.sqrt(contact)*.75+.32*Math.abs(drag),0,1)
  // The highway uses enclosing rectangles. Bring their corner witnesses
  // back to the rounded shoulder of the real bumper.
  if(!mirror){
    const r=.32,dx=Math.max(0,Math.abs(x)-width+r),dz=Math.max(0,Math.abs(z)-length+r)
    const span=Math.hypot(dx,dz)
    if(span>r){
      x-=Math.sign(x)*dx*(1-r/span)
      z-=Math.sign(z)*dz*(1-r/span)
    }
    if(span>.01){
      nx+=Math.sign(x)*dx/span
      nz+=Math.sign(z)*dz/span
    }
  }
  const scale=Math.hypot(nx,nz)
  if(!(scale>.001)||!Number.isFinite(height))return
  const mark={x,y:height,z,nx:nx/scale,nz:nz/scale,wear,drag,mirror:!!mirror,part,
    dent:mirror?0:clamp((closing-.38)*.032,0,.106),
    paint:Number.isInteger(other?.color)?other.color:null}
  const list=state.damage||[]
  const i=list.findIndex(d=>Math.hypot(x-d.x,height-d.y,z-d.z)<.21)
  // A stationary throttle against a wall must not deepen the same dent
  // every physics step. Old frames keep their own immutable array.
  if(i>=0){
    const old=list[i]
    if(old.wear+.035>=wear&&old.dent+.003>=mark.dent)return
    mark.wear=Math.max(old.wear,wear)
    mark.dent=Math.max(old.dent,mark.dent)
  }
  state.damage=[mark,...list.filter((d,j)=>i!==j)].slice(0,maxDents)
}

export function parkingDamage(state,car,other,closing,hit,frame,slide){
  if(!frame||!hit||other?.kind==='wheelStop'||/轮|底盘/.test(hit.part))return
  const {pose,a}=hit,mirror=hit.part?.includes('后视镜')?a:null
  const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
  const x=frame.x-pose.x,z=frame.z-pose.z
  add(state,car,x*c+z*s,z*c-x*s,-frame.n.x*c-frame.n.z*s,frame.n.x*s-frame.n.z*c,
    closing,slide,other,mirror,hit.part)
}

export function highwayDamage(state,car,e){
  const x=e.right*car.w/2,z=-e.forward*car.l/2
  const side=Math.abs(e.right)>Math.abs(e.forward)
  add(state,car,x,z,side?Math.sign(x):0,side?0:Math.sign(z),e.closingMps,e.slideMps||0)
}
