import {park,travel,samples,recovery,dryTime,sweepBefore} from '../sim/wipers.js'

// A sliding bead cannot reappear at the edge of the fan. Intersect the
// path travelled since *this* attachment with each active blade, including
// the interval between rendered frames. No camera-local death flags are
// required after a pause, load, or skipped frame.
const pitch=travel/samples
const cosine=Float64Array.from({length:samples},(_,i)=>Math.cos(park+(i+.5)*pitch))
const sine=Float64Array.from({length:samples},(_,i)=>Math.sin(park+(i+.5)*pitch))

// On either side of the hub the bearing of a line segment is monotone.
// Check just the azimuth cells traversed by the bead in that interval.
function interval(track,m,drive,q,delay,x,y,vx,vy,lo,hi,pad){
  if(lo>hi)return 1
  const ax=x+lo*vx,ay=y+lo*vy,bx=x+hi*vx,by=y+hi*vy
  const a=Math.atan2(ay,ax),b=Math.atan2(by,bx)
  const da=pad/Math.sqrt(ax*ax+ay*ay),db=pad/Math.sqrt(bx*bx+by*by)
  const first=Math.max(0,Math.floor((Math.min(a-da,b-db)-park)/pitch))
  const last=Math.min(samples-1,Math.floor((Math.max(a+da,b+db)-park)/pitch))
  const born=drive.time-track.age*track.period
  let alpha=1
  for(let n=first;n<=last;n++){
    let wiped=m.wiped[n]
    if(wiped<0||wiped<=drive.dryAt)continue
    if(wiped>=born&&track.age>0){
      // Find the earlier of the radial exit and the trailing angular
      // boundary. Invert the track's quadratic slide at that point.
      const sign=b>=a?1:-1,c=cosine[n],s=sine[n]
      const nx=-sign*s-pitch*.5*c,ny=sign*c-pitch*.5*s
      const slope=nx*vx+ny*vy
      const exit=slope>0?Math.min(hi,(pad-nx*x-ny*y)/slope):hi
      if(exit<lo)continue
      const slide=track.age*(.28+.72*track.age)
      let u=(wiped-born)/track.period
      if(u*(.28+.72*u)>exit*slide){
        const until=born+track.period*(Math.sqrt(.0784+2.88*exit*slide)-.28)/1.44
        wiped=sweepBefore(m,n,until)
        if(wiped<0||wiped<=drive.dryAt)continue
        if(wiped>=drive.noRain)return 0
        if(wiped<born)continue
        u=(wiped-born)/track.period
      }
      // A physical strike destroys this generation even when the fine
      // film later recovers. A sweep after the bead left is irrelevant.
      const f=u*(.28+.72*u)/slide
      if(f>=lo-1e-9){
        const px=x+f*vx,py=y+f*vy
        if(Math.abs(py*c-px*s)<=pad+.5*pitch*(px*c+py*s)+1e-8)return 0
      }
      if(wiped!==m.wiped[n])continue
    }
    alpha=Math.min(alpha,recovery(m,n,drive,q,delay))
    if(!alpha)return 0
  }
  return alpha
}

export function streakMask(track,view,drive,q,scale,delay){
  let mask=1
  for(let i=0;i<2;i++){
    const m=drive.motors[i]
    if(m.lastSweep<0||m.lastSweep<=drive.dryAt)continue
    if(drive.rainDose-m.lastDose>=dryTime&&drive.time-m.lastSweep>track.period*track.age)continue
    const pane=view[i],side=i?1:-1
    const x=(836-pane[0]+track.x/scale)*side,y=(pane[1]-470.5+(track.y+215)/scale)/pane[4]
    const vx=side*track.dx/scale,vy=track.dy/(scale*pane[4])
    // The 1.7 px contact band covers the lateral meander of the bead
    // around its mean line. Both blade angles are in the first quadrant.
    const pad=1.7/scale,inner=pane[2]-pad,outer=pane[3]+pad
    if(Math.max(x,x+vx)<0||Math.max(y,y+vy)<0||Math.min(x,x+vx)>outer||Math.min(y,y+vy)>outer)continue
    const vv=vx*vx+vy*vy
    let lo=0,hi=1
    if(x<0)lo=-x/vx
    else if(x+vx<0)hi=-x/vx
    if(y<0)lo=Math.max(lo,-y/vy)
    else if(y+vy<0)hi=Math.min(hi,-y/vy)
    if(lo>hi)continue
    const closest=vv?-(x*vx+y*vy)/vv:0
    const u=x+closest*vx,v=y+closest*vy,d2=u*u+v*v
    if(d2>outer*outer)continue
    if(vv){
      const span=Math.sqrt((outer*outer-d2)/vv)
      lo=Math.max(lo,closest-span)
      hi=Math.min(hi,closest+span)
      if(lo>hi)continue
    }
    if(d2<inner*inner){
      if(!vv)continue
      const span=Math.sqrt((inner*inner-d2)/vv)
      // A chord through the unswept hub leaves two separate sections.
      if(lo<closest-span)mask=Math.min(mask,interval(track,m,drive,q,delay,x,y,vx,vy,lo,Math.min(hi,closest-span),pad))
      lo=Math.max(lo,closest+span)
    }
    if(lo<=hi)mask=Math.min(mask,interval(track,m,drive,q,delay,x,y,vx,vy,lo,hi,pad))
    if(!mask)break
  }
  return mask
}
