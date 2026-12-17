// OpenCV intrinsics are for the raw, unmirrored 600 x 330 feed, in pixel
// centre coordinates. The composited image flips horizontal exactly once.
// Car frame: +X driver's right, +Y up, +Z aft. Public pose inputs use metres
// and degrees, with back measured from the aft end of the body envelope.
const rad = Math.PI / 180, half = Math.PI / 2
const W = 600, H = 330
export function defaultRearLens(car,model='pinhole'){
  const height=car.h*.54,f=model==='fisheye'?300/(75*rad):300/Math.tan(58*rad)
  return {model,height,offset:0,back:.02,pitch:Math.atan((height-.04)/1.67)/rad,
    yaw:0,roll:0,fx:f,fy:f,cx:299.5,cy:164.5,k1:0,k2:0,k3:0,k4:0}
}

// Lower-bound the fisheye radial derivative on the entire forward
// hemisphere, not just the calibration samples. The quartic in squared
// incidence angle lies in the convex hull of its Bernstein coefficients.
// Subdivide if the bound is loose. Reject folds and near-singular inverses.
function monotone(a,b,c,d,e,n=0){
  if(Math.min(a,b,c,d,e)>=.08)return true
  if(a<.08||e<.08||n>=8)return false
  const p=(a+b)/2,q=(b+c)/2,r=(c+d)/2,s=(d+e)/2
  const i=(p+q)/2,j=(q+r)/2,k=(r+s)/2
  const l=(i+j)/2,h=(j+k)/2,m=(l+h)/2
  return monotone(a,p,i,l,m,n+1)&&monotone(m,h,k,s,e,n+1)
}
export function validateRearLens(car,lens){
  if(!lens||!['pinhole','fisheye'].includes(lens.model))return '请选择校正针孔或鱼眼镜头'
  const ranges=[
    ['height',.3,car.h,'离地高度'],['offset',-car.w*.45,car.w*.45,'右移量'],['back',0,.3,'车尾伸出量'],
    ['pitch',0,65,'俯角'],['yaw',-20,20,'偏航角'],['roll',-15,15,'滚转角'],
    ['fx',130,900,'fx'],['fy',130,900,'fy'],['cx',239.5,359.5,'cx'],['cy',131.5,197.5,'cy'],
    ...['k1','k2','k3','k4'].map(k=>[k,-1,1,k])
  ]
  for(const [key,lo,hi,name] of ranges){
    if(!Number.isFinite(lens[key])||!(lens[key]>=lo&&lens[key]<=hi)){
      return name+' 应在 '+(+lo.toFixed(6))+' 至 '+(+hi.toFixed(6))+' 之间'
    }
  }
  const {model,k1,k2,k3,k4}=lens
  if(model==='pinhole'){
    return k1||k2||k3||k4?'已校正针孔镜头的 k1 至 k4 必须全部为 0':''
  }
  const s=half*half,b=3*k1*s,c=5*k2*s*s,d=7*k3*s**3,e=9*k4*s**4
  if(!monotone(1,1+b/4,1+b/2+c/6,1+3*b/4+c/2+d/4,1+b+c+d+e)){
    return '鱼眼畸变无法稳定反算，请检查系数和标定模型'
  }
  return ''
}
function distort(k,theta){
  const t=theta*theta
  return theta*(1+t*(k.k1+t*(k.k2+t*(k.k3+t*k.k4))))
}
function incidence(s,radius){
  if(s.model!=='fisheye')return Math.atan(radius)
  if(radius<=0)return 0
  if(radius>=s.maxRadius)return half
  let a=0,b=half
  for(let i=0;i<48;i++){
    const angle=(a+b)/2
    if(distort(s,angle)<radius)a=angle
    else b=angle
  }
  return (a+b)/2
}

// Right, down, forward unit axes of the unmirrored imager in car space.
// Positive roll rotates the camera's right axis toward its down axis.
export function rearSpec(car){
  const lens=car.rearLens&&!validateRearLens(car,car.rearLens)?car.rearLens:defaultRearLens(car)
  const pitch=lens.pitch*rad,yaw=lens.yaw*rad,roll=lens.roll*rad
  const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),d=Math.sin(pitch)
  const e=Math.cos(roll),f=Math.sin(roll)
  const right=[-a*e-b*d*f,-c*f,b*e-a*d*f]
  const down=[a*f-b*d*e,-c*e,-b*f-a*d*e]
  const forward=[b*c,-d,a*c]
  const s={...lens,back:car.l/2+lens.back,pitch,yaw,roll,right,down,forward,
    aspect:W/H,maxRadius:distort(lens,half)}
  s.hfov=incidence(s,(s.cx+.5)/s.fx)+incidence(s,(599.5-s.cx)/s.fx)
  // Tilted wide lenses can look back through the host car. Restrict them
  // to the aft half-space, identically in the UV pass and the CPU queries.
  s.multi=s.model==='fisheye'||[0,W].some(u=>[0,H].some(v=>
    forward[2]+right[2]*(u-s.cx-.5)/s.fx+down[2]*(v-s.cy-.5)/s.fy<=0))
  return s
}

// Keep off-frame values for clipping. Depth is the optical axis coordinate.
// For multi-face rendering, clipDepth is relative to the selected cube face.
export function projectRear(s,x,y,z,out={}){
  x-=s.offset;y-=s.height;z-=s.back
  const r=s.right,d=s.down,f=s.forward
  const Z=x*f[0]+y*f[1]+z*f[2]
  out.depth=Z
  out.clipDepth=s.multi?Math.max(Math.abs(x),Math.abs(y),z):Z
  if(!(Z>0&&z>0)){
    out.u=out.v=NaN
    return out
  }
  const X=x*r[0]+y*r[1]+z*r[2],Y=x*d[0]+y*d[1]+z*d[2]
  let scale=1/Z
  if(s.model==='fisheye'){
    const radial=Math.sqrt(X*X+Y*Y)
    if(radial>0)scale=distort(s,Math.atan2(radial,Z))/radial
  }
  out.u=1-(s.cx+.5+s.fx*X*scale)/W
  out.v=(s.cy+.5+s.fy*Y*scale)/H
  return out
}
export function rearPixel(car,{x,y=0,z}){
  return projectRear(rearSpec(car),x,y,z)
}

// Unproject a point in the *displayed* feed. Out-of-aperture pixels are
// black, not clickable scenery. Intersect against actual 3D objects or use
// rearGround only when the target is known to lie on the floor.
export function rearRay(car,u,v){
  if(!(u>=0&&u<=1&&v>=0&&v<=1))return null
  const s=rearSpec(car)
  const a=(W*(1-u)-.5-s.cx)/s.fx,b=(H*v-.5-s.cy)/s.fy
  const radius=Math.hypot(a,b),theta=incidence(s,radius)
  if(theta>=half)return null
  const scale=radius?Math.sin(theta)/radius:1,c=Math.cos(theta)
  const axis=i=>s.forward[i]*c+(s.right[i]*a+s.down[i]*b)*scale
  const x=axis(0),y=axis(1),z=axis(2)
  if(!(z>1e-12))return null
  const depth=s.multi?Math.max(Math.abs(x),Math.abs(y),z):c
  return {origin:{x:s.offset,y:s.height,z:s.back},direction:{x,y,z},near:.045/depth,far:80/depth}
}
export function rearGround(car,u,v){
  const ray=rearRay(car,u,v)
  if(!ray||ray.direction.y>=0)return null
  const {origin:o,direction:d}=ray,t=-o.y/d.y
  if(t<ray.near||t>ray.far)return null
  return {x:o.x+t*d.x,y:0,z:o.z+t*d.z}
}
