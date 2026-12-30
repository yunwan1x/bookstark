// Dimensions in metres. The small drawing offset keeps the end facets
// above the asphalt and must not enter the suspension or impact energy.
export const hump=Object.freeze({width:3.16,length:.49,height:.043,blocks:11,halfSegments:4,lift:.002})
const half=hump.blocks/2,n=hump.halfSegments
export function crown(t){
  const x=Math.min(1,Math.abs(t))
  return (1-x*x)**2
}

// Grid coordinates on the rubber modules. The two outer blocks taper.
// Each quad is split from its low u,v corner to its high u,v corner.
function height(u,v){
  const lip=Math.min(1,half-Math.abs(u))
  if(lip<=0||Math.abs(v)>=n)return 0
  const k=Math.floor(v),t=v-k
  const a=crown(k/n),b=crown((k+1)/n)
  const weight=u>0?Math.max(0,t+lip-1):Math.min(t,lip)
  return a*lip+(b-a)*weight
}

// A circle rolling on a planar face is supported at the tangent point,
// or at an endpoint when that tangent lies outside the face. Intersect
// the wheel's rolling line with each change of slope, in either direction.
export function humpLift(f,x,d,radius,width,along,across){
  const unit=hump.blocks/f.w,step=2*n/f.l
  const du=across*unit,dv=along*step
  const reach=Math.sqrt(f.h*(2*radius-f.h))
  let best=0
  for(const side of [-.32,0,.32]){
    const u=(x+side*width*along)*unit,v=(d-side*width*across)*step
    if(Math.abs(v)>n+Math.abs(dv)*reach||Math.abs(u)>half+Math.abs(du)*reach)continue
    const cuts=[-reach,reach]
    function cut(p){
      if(p>-reach&&p<reach)cuts.push(p)
    }
    if(dv)for(let k=-n;k<=n;k++)cut((k-v)/dv)
    if(Math.abs(u)+Math.abs(du)*reach>half-1){
      for(const edge of [-half,half-1]){
        if(du){
          cut((edge-u)/du)
          cut((edge+1-u)/du)
        }
        if(du!==dv)for(let k=-n;k<n;k++){
          const p=(edge-u+v-k)/(du-dv),s=v+p*dv-k
          if(s>0&&s<1)cut(p)
        }
      }
    }
    cuts.sort((a,b)=>a-b)
    let lo=-reach,a=f.h*height(u+du*lo,v+dv*lo)
    for(let i=1;i<cuts.length;i++){
      const hi=cuts[i],b=f.h*height(u+du*hi,v+dv*hi)
      if(hi>lo&&Math.max(a,b)>best){
        const slope=(b-a)/(hi-lo)
        const p=Math.min(hi,Math.max(lo,radius*slope/Math.hypot(1,slope)))
        best=Math.max(best,a+(p-lo)*slope-p*p/(radius+Math.sqrt(radius*radius-p*p)))
      }
      a=b;lo=hi
    }
  }
  return best
}
