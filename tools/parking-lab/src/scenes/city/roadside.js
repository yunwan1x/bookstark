import {plates} from './signs.js'
import {pose,center,edge,median} from './route.js'
import {offset} from './geom.js'
import {expressZone,west} from './pavement.js'

// Posts, housings and brackets all share the tile's existing metal batch.
// Local +x points right as seen from the approach, +d goes behind the face.
const {sin,cos,PI}=Math
export const zinc=0xb3babe,steel=0x727c81,frame=0x394246
export function base(s,x,y=0,turn=0){
  const p=pose(s,x,y)
  p.yaw+=turn
  return p
}
export function part(b,p,x,y,d,w,h,t,color){
  const [X,Y,Z]=offset(p,x,y,d)
  b.cuboid({x:X,y:Y,z:Z,yaw:p.yaw},w,h,t,color,'post')
}
export function rod(b,p,A,B,r,R=r,color=zinc,n=8){
  // Keep a broad front facet on the shaft. A U offset of two distinguishes
  // its unrolled metre coordinates from ordinary 0..1 box UVs.
  const [x,y,z]=A,dx=B[0]-x,dy=B[1]-y,dz=B[2]-z,l=Math.hypot(dx,dz)||1
  const a=dx||dz?-dz/l:1,c=dx/l,h=Math.hypot(dx,dy,dz)
  const u=dy*c/h,v=(dz*a-dx*c)/h,w=-dy*a/h
  const pitch=PI*(r+R)/n,start=dy>2?4:2
  let prev,end
  for(let i=0;i<=n;i++){
    const angle=(i+.5)*2*PI/n,m=cos(angle),t=sin(angle)
    const X=a*m+u*t,Y=v*t,Z=c*m+w*t
    const P=offset(p,x+X*r,y+Y*r,z+Z*r)
    const Q=offset(p,B[0]+X*R,B[1]+Y*R,B[2]+Z*R)
    if(i){
      const s=start+pitch*(i-1),t=s+pitch
      b.quad('post',prev,end,Q,P,color,[s,0,s,h,t,h,t,0])
    }
    prev=P;end=Q
  }
}
export function pole(b,s,x,h,w=.111){
  const central=s<3930&&x<center(s)&&x>center(s)-median(s)
  const foot=central?(expressZone(s)?.93:.257):0
  const p=base(s,x,foot),big=w>.17,t=w*.5
  const collar=big?1.53:1.32
  h-=foot
  // A sign on an elevated road needs a real support outside the crash
  // barrier. On the rural approach the verge is below the asphalt crown.
  if(expressZone(s)&&!central){
    const d=(x<0?west(s):edge(s))-x
    const span=Math.abs(d)+w*2.64
    part(b,p,d*.5,-.145,0,span,.343,w*2.96,steel)
    for(const z of [-.081,.081])rod(b,p,[d,-.93,z],[0,-.225,z],.078,.061,steel,6)
  }else if(s>4400&&s<5540){
    part(b,p,0,-.146,0,w*2.72,.287,w*2.72,0x787c79)
  }
  rod(b,p,[0,.18,0],[0,h,0],t*collar,t,zinc,big?14:10)
  part(b,p,0,.078,0,w*2.62,.22,w*2.62,0x8a8e8d)
  part(b,p,0,.207,0,w*2.28,.049,w*2.28,steel)
  const cap=big?.68:.43
  rod(b,p,[0,.225,0],[0,cap,0],t*1.83,t*1.362,steel)
  rod(b,p,[0,cap-.036,0],[0,cap+.014,0],t*1.452,t*1.452,0x535e63)
  rod(b,p,[0,h-.061,0],[0,h+.016,0],t*1.09,t*1.09,steel)
  part(b,p,0,h+.014,0,w*.88,.021,w*.88,steel)
  for(const i of [-1,1])for(const j of [-1,1])
    part(b,p,i*w*.862,.246,j*w*.862,w*.237,.04,w*.237,0x555e61)
  if(big){
    // Gasket and service hatch below the first cable joint.
    part(b,p,0,1.02,-t*1.44,.134,.411,.029,frame)
    part(b,p,0,1.02,-t*1.50,.118,.385,.031,0x9eaaae)
    for(const d of [-1,1])part(b,p,0,1.02+d*.154,-t*1.64,.015,.015,.016,frame)
    rod(b,p,[0,.696,0],[0,.739,0],t*1.59,t*1.59,0x536065)
  }
  return p
}
export function gantry(b,s,l,r,h=6.5){
  const p=base(s,0)
  for(const x of [l,r]){
    pole(b,s,x,h+.46,.233)
    for(const d of [-1,1])rod(b,p,[x,h+.242*d-.135,0],[x,h+.242*d+.135,0],.178,.178,steel)
  }
  for(const y of [h-.247,h+.247])rod(b,p,[l,y,0],[r,y,0],.093,.093,zinc)
  const n=2*Math.round((r-l)/2.12)
  for(let i=0;i<n;i++){
    const y=i%2?.208:-.208
    rod(b,p,[l+(r-l)*i/n,h+y,0],[l+(r-l)*(i+1)/n,h-y,0],.042,.042,0x8d999e,5)
  }
}

// A cantilever carries both the arm and its cables. Keep the sleeve, flange
// and diagonal brace above the vehicle clearance, including on the side roads.
export function arm(b,s,x,w,h,turn=0){
  const p=base(s,x,0,turn),r=Math.abs(w)>6?.134:.106,k=Math.sign(w)
  pole(b,s,x,h+.32,r*2)
  rod(b,p,[0,h,0],[w,h,0],r,.073,zinc,12)
  part(b,p,w,h,0,.047,.145,.143,steel)
  // Separate the two flanges and expose the end of each through bolt.
  part(b,p,k*.215,h,0,.086,r*3.27,r*3.27,frame)
  for(const side of [-1,1]){
    const at=k*.215+side*.025
    part(b,p,at,h,0,.037,r*3.43,r*3.43,steel)
    for(const d of [-1,1])part(b,p,at+side*.028,h+d*r*1.31,-r*1.33,.026,.036,.037,zinc)
  }
  rod(b,p,[0,h-.51,0],[k*Math.min(1.39,Math.abs(w)*.47),h,0],.071,.067,0x949fa6)
  for(const y of [h,h-.51])rod(b,p,[0,y-.095,0],[0,y+.095,0],1.18*r,1.18*r,steel)
}

function shape(key){
  if(key==='S0')return Array.from({length:8},(_,j)=>[(cos((j+.5)*PI/4)/cos(PI/8)),sin((j+.5)*PI/4)/cos(PI/8)])
  if(plates[key]?.shape==='triangle'){
    const d=key==='S1'?-1:1
    return [[-1,-d*.84],[-.925,-d*.98],[.925,-d*.98],[1,-d*.84],[.085,d*.91],[0,d*.97],[-.085,d*.91]]
  }
  if(plates[key]?.shape==='rect')return [[-1,-1],[1,-1],[1,1],[-1,1]]
  return Array.from({length:28},(_,i)=>[cos(PI*i/14),sin(PI*i/14)])
}

// Back the atlas silhouette, not its transparent bounding box. Brackets and
// rails remain visible from the return direction and through the mirrors.
export function signPlate(b,key,s,x,y,w,h,turn=0){
  const p=base(s,x,y,turn),poly=shape(key),a=offset(p,0,0,.054)
  const ring=(i,d)=>offset(p,poly[i][0]*w*.503,poly[i][1]*h*.503,d)
  for(let i=0;i<poly.length;i++){
    const j=(i+1)%poly.length
    const u=ring(i,.054),v=ring(j,.054)
    b.quad('post',u,v,ring(j,.005),ring(i,.005),steel)
    b.quad('post',a,u,v,a,0x919998)
  }
  for(const d of [-1,1]){
    const dy=d*h*.19
    const span=plates[key]?.shape==='triangle'?.35:.70
    part(b,p,0,dy,.076,w*span,.047,.045,steel)
    part(b,p,0,dy,.16,.173,.084,.202,0x8e9595)
    if(w>1.5)part(b,p,0,dy+.053,.269,.156,.197,.13,steel)
  }
  const plate=plates[key]
  b.face(plate?'signs':key,s,x,y,w,h,0xf5f6f7,turn,plate?.uv)
}

export function panel(b,key,s,x,y,w,h,choose=null){
  const p=base(s,x,y),led=key.startsWith('led')||key==='courtesy'
  const border=led?.056:.031
  part(b,p,0,0,.049,w+border,h+border,.105,led?frame:steel)
  for(const d of [-1,1])part(b,p,0,d*h*.30,.136,w*.93,.051,.079,steel)
  if(led){
    part(b,p,0,h*.5,-.069,w+.053,.031,.165,0x20282a)
    for(const d of [-1,1])part(b,p,d*w*.38,0,.159,.056,h*.91,.095,steel)
  }else if(w>1.5){
    part(b,p,0,h*.5+.008,-.011,w+.032,.017,.054,0xbdc4c5)
    part(b,p,0,-h*.5-.008,-.011,w+.032,.017,.054,0x596468)
  }
  if(!choose)b.face(key,s-.022,x,y,w,h)
  else{
    const face=b.panel(b.m[key],s-.022,x,y,w,h)
    b.live.push(q=>{face.material=b.m[choose(q)]})
  }
}
