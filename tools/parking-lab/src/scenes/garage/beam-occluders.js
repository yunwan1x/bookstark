// Immutable broad phase over the actual rectangular columns and walls and
// the parked shell envelopes. Each static object in the indoor layouts is
// axis-aligned after rotation (not necessarily with its long side on Z).
export function garageBeamBoxes(layout){
  const box=(b,h)=>{
    const c=Math.abs(Math.cos(b.yaw??0)),s=Math.abs(Math.sin(b.yaw??0))
    const x=.5*(c*b.w+s*b.l),z=.5*(s*b.w+c*b.l)
    return {lo:[b.x-x,0,b.z-z],hi:[b.x+x,h,b.z+z]}
  }
  return [
    ...(layout.pillars??[]).map(b=>box(b,3.6)),
    ...(layout.walls??[]).map(b=>box(b,b.h??3.6)),
    ...(layout.parked??[]).map(b=>box(b,b.h??1.45)),
    ...(layout.obstacles??[]).filter(b=>b.kind==='perimeter').map(b=>box(b,3.6))
  ]
}
// Two float texels per node. Depth-first order with a stackless escape
// link: [.lo, skip], [.hi, leaf]. The light doesn't need a shadow render
// and doesn't take evenly spaced samples which can skip a thin corner.
export function packGarageBeams(boxes){
  const data=[]
  function node(boxes){
    const a=data.length,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
    for(const b of boxes)for(let k=0;k<3;k++){
      lo[k]=Math.min(lo[k],b.lo[k]);hi[k]=Math.max(hi[k],b.hi[k])
    }
    const leaf=boxes.length===1
    data.push(...lo,0,...hi,+leaf)
    if(!leaf){
      const axis=hi[0]-lo[0]>=hi[2]-lo[2]?0:2
      const split=boxes.slice().sort((a,b)=>a.lo[axis]+a.hi[axis]-b.lo[axis]-b.hi[axis])
      const middle=split.length>>1
      node(split.slice(0,middle));node(split.slice(middle))
    }
    data[a+3]=data.length/8
  }
  if(boxes.length)node(boxes)
  return new Float32Array(data)
}

// A physical bias, not a fraction of the world length: the receiving front
// surface must light up while the segment past it must be blocked.
const bias=.004
export function garageBeamVisible(data,o,p){
  const d=p.map((x,i)=>x-o[i]),r=Math.hypot(...d)
  if(r<2*bias)return true
  const margin=bias/r
  let i=0
  while(i<data.length/8){
    const n=i*8
    let enter=margin,exit=1-margin
    for(let k=0;k<3;k++){
      const v=d[k],a=data[n+k]-o[k],b=data[n+4+k]-o[k]
      if(Math.abs(v)<1e-6){
        if(a>0||b<0){enter=1;exit=0;break}
      }else{
        enter=Math.max(enter,Math.min(a/v,b/v))
        exit=Math.min(exit,Math.max(a/v,b/v))
      }
    }
    if(enter<exit){
      if(data[n+7])return false
      i++
    }else i=data[n+3]
  }
  return true
}
// Keep floating-point wall bounds above the receiver bias at garage scale.
// Explicit precision also holds when reused without the Three.js prefix.
export const garageBeamOcclusionGLSL=`
uniform highp sampler2D su7Obstacles;
uniform int su7ObstacleCount;
float su7Occlusion(vec3 o,vec3 d,float r2){
  if(su7ObstacleCount==0)return 1.;
  float margin=${bias.toFixed(3)}*inversesqrt(r2);
  vec3 inverse=mix(vec3(-1.),vec3(1.),greaterThanEqual(d,vec3(0.)))/max(abs(d),vec3(1e-6));
  bvec3 parallel=lessThan(abs(d),vec3(1e-6));
  int node=0;
  for(int i=0;i<su7ObstacleCount;i++){
    if(node>=su7ObstacleCount)break;
    vec4 lo=texelFetch(su7Obstacles,ivec2(node*2,0),0),hi=texelFetch(su7Obstacles,ivec2(node*2+1,0),0);
    vec3 x=lo.xyz-o,y=hi.xyz-o;
    vec3 a=x*inverse,b=y*inverse;
    vec3 enter=mix(min(a,b),vec3(-1.),parallel),exit=mix(max(a,b),vec3(2.),parallel);
    vec3 outside=mix(vec3(0.),max(x,-y),parallel);
    float start=max(margin,max(enter.x,max(enter.y,enter.z)));
    float end=min(1.-margin,min(exit.x,min(exit.y,exit.z)));
    if(start<end && max(outside.x,max(outside.y,outside.z))<=0.){
      if(hi.w>.5)return 0.;
      node++;
    }else node=int(lo.w+.5);
  }
  return 1.;
}
`
