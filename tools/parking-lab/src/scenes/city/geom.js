import * as T from 'three'
import {pose,clamp} from './route.js'
const {sin,cos,PI}=Math
export const rad=PI/180
export const flat=(k,r=0)=>typeof k==='function'?k(r):k
export const rand=(n,stream=0)=>{let k=Math.sin(n*873.13+stream*675.263)*13354.1231;return k-Math.floor(k)}
export function point(s,x=0,h=0){let a=pose(s,x,h);return [a.x,a.y,a.z]}
export function offset(p,x=0,h=0,d=0,turn=0){const a=p.yaw+turn;return [p.x+x*cos(a)+d*sin(a),p.y+h,p.z+x*sin(a)-d*cos(a)]}
const colorCache=new Map()
const color=c=>{if(!colorCache.has(c))colorCache.set(c,new T.Color(c).toArray());return colorCache.get(c)}
const standard=[0,0,1,0,1,1,0,1]
const W=0xffffff
// Distances to each kerb, in metres. Interpolation across the two triangles
// follows the actual parking recess, even on a taper. A zero pair denotes
// an unbounded surface (junction, bridge, slipway or second layer).
export function kerbDistances(part,start,end){
 const distances=part.sides??=[]
 while(distances.length<part.uv.length-8)distances.push(0)
 distances.push(0,start,start,0,end,0,0,end)
}
export class Batch{
 constructor(m){this.m=m;this.parts=new Map();this.root=new T.Group();this.live=[];this.built=new Set()}
 feature(key){this.built.add(key)}
 quad(id,a,b,c,d,tint=W,uv=standard){
  let u=this.parts.get(id)
  if(!u)this.parts.set(id,u={p:[],idx:[],uv:[],c:[]})
  let i=u.p.length/3
  u.p.push(...a,...b,...c,...d);u.idx.push(i,i+1,i+2,i,i+2,i+3)
  u.uv.push(...uv)
  const t=color(tint)
  u.c.push(...t,...t,...t,...t)
 }
 piece(id,s1,s2,l1,r1,l2,r2,h,tint=W,uv=standard){
  let a=flat(h,s1),b=flat(h,s2)
  this.quad(id,point(s1,l1,a),point(s1,r1,a),point(s2,r2,b),point(s2,l2,b),tint,uv)
 }
 strip(id,a,b,l,r,h=0,tint=W,step=1,scale=4,kerbs=false){
  if(b<=a)return
  for(let s=a;s<b-.0001;){
   const t=Math.min(s+step,b)
   let p=flat(l,s),q=flat(r,s),u=flat(l,t),v=flat(r,t)
   this.piece(id,s,t,p,q,u,v,h,tint,scale?[p/scale,s/scale,q/scale,s/scale,v/scale,t/scale,u/scale,t/scale]:standard)
   if(kerbs)kerbDistances(this.parts.get(id),q-p,v-u)
   s=t
  }
 }
 line(a,b,x,w=.145,tint=0xfffdf2,id='paint',h=.008,step=1){
  this.strip(id,a,b,s=>flat(x,s)-w/2,s=>flat(x,s)+w/2,h,tint,step)
 }
 slash(a,x,b,y,w=.16,tint=0xfffdf2,h=.009,id='paint'){
  const k=.5*w/Math.hypot(b-a,y-x),u=(b-a)*k,v=(x-y)*k
  this.quad(id,point(a-v,x-u,h),point(a+v,x+u,h),point(b+v,y+u,h),point(b-v,y-u,h),tint)
 }
 bar(s,x1,x2,w=.22,tint=0xfffdf2,h=.009,id='paint'){this.piece(id,s-w/2,s+w/2,x1,x2,x1,x2,h,tint)}
 wall(id,a,b,x,h,H,tint,step=2,scale=2){
  for(let s=a;s<b-.0001;){
   const t=Math.min(s+step,b),l=flat(x,s),r=flat(x,t),u=flat(h,s),v=flat(h,t),U=flat(H,s),V=flat(H,t)
   this.quad(id,point(s,l,u),point(t,r,v),point(t,r,V),point(s,l,U),tint,[s/scale,u/scale,t/scale,v/scale,t/scale,V/scale,s/scale,U/scale]);s=t
  }
 }
 curb(a,b,fn,w,h,c,mid='solid',step=2){
  this.strip(mid,a,b,s=>flat(fn,s)-w/2,s=>flat(fn,s)+w/2,h,c,step)
  for(let side of [-1,1])this.wall(mid,a,b,s=>flat(fn,s)+side*w/2,-.035,h,c,step)
 }
 box(s,x,y,w,h,l,c,mid='solid',rot=0){
  this.cuboid(pose(s,x,y),w,h,l,c,mid,rot)
 }
 cuboid(p,w,h,l,c,mid='solid',rot=0){
  const u=w*.5,d=l*.5,r=h*.5
  const A=offset(p,-u,-r,-d,rot),B=offset(p,u,-r,-d,rot),C=offset(p,u,-r,d,rot),D=offset(p,-u,-r,d,rot)
  const E=offset(p,-u,r,-d,rot),F=offset(p,u,r,-d,rot),G=offset(p,u,r,d,rot),H=offset(p,-u,r,d,rot)
  this.quad(mid,A,B,F,E,c);this.quad(mid,C,D,H,G,c);this.quad(mid,B,C,G,F,c);this.quad(mid,D,A,E,H,c)
  this.quad(mid,E,F,G,H,c);this.quad(mid,D,C,B,A,c)
 }
 face(id,s,x,y,w,h,c=W,rot=0,uv=standard){
  this.plane(id,pose(s,x,y),w,h,c,rot,uv)
 }
 plane(id,p,w,h,c=W,rot=0,uv=standard){
  const u=w*.5,r=h*.5
  this.quad(id,offset(p,-u,-r,0,rot),offset(p,u,-r,0,rot),offset(p,u,r,0,rot),offset(p,-u,r,0,rot),c,uv)
 }
 panel(mat,s,x,y,w,h,rot=0){
  let o=new T.Mesh(new T.PlaneGeometry(w,h),mat),p=pose(s,x,y)
  o.geometry.setAttribute('color',new T.Float32BufferAttribute(Array(12).fill(1),3))
  o.position.set(p.x,p.y,p.z);o.rotation.y=-p.yaw-rot
  this.root.add(o)
  return o
 }
 *bake(){
  let n=0
  for(let [id,b] of this.parts){
   const mat=this.m[id==='turnPaint'?'paint':id]
   if(!mat)throw Error('Unknown material '+id)
   const g=new T.BufferGeometry()
   for(const [key,k,n] of [['position','p',3],['color','c',3],['uv','uv',2]])g.setAttribute(key,new T.Float32BufferAttribute(b[k],n))
   if(b.level)g.setAttribute('level',new T.Float32BufferAttribute(b.level,1))
   if(id==='road'&&mat.userData?.rainFilm)
    g.setAttribute('roadRoof',new T.BufferAttribute(b.roof??new Float32Array(b.p.length/3),1))
   if(b.sides||id==='road'&&mat.userData?.gutter){
    const sides=new Float32Array(b.uv.length)
    if(b.sides)sides.set(b.sides)
    g.setAttribute('roadSides',new T.BufferAttribute(sides,2))
   }
   g.setIndex(b.idx);g.computeVertexNormals();g.computeBoundingSphere()
   let mesh=new T.Mesh(g,mat)
   mesh.name=id
   if(['solid','rail','slab','kerb','bark','hamlet','homestead','leaf','post','glass','wall','fence','trim'].includes(id))mesh.castShadow=true
   if(['solid','rail','slab','kerb','bark','hamlet','homestead','road','repair','grass','post','pave','paint','turnPaint','wall','blocks','shop','kit','fascia','trim'].includes(id))mesh.receiveShadow=true
   if(id==='paint'||id==='turnPaint'||id==='letters'||id==='curbLine')mesh.renderOrder=2
   this.root.add(mesh)
   this.parts.delete(id)
   if(++n%5===0)yield
  }
 }
 dispose(){
  this.root.removeFromParent()
  this.root.traverse(o=>o.geometry?.dispose())
 }
}
export function tex(img,repeat=false,an=4,srgb=true){
 const map=new T.Texture(img)
 if(srgb)map.colorSpace=T.SRGBColorSpace
 if(repeat)map.wrapS=map.wrapT=T.RepeatWrapping
 map.anisotropy=an;map.needsUpdate=true
 return map
}
export function sheet(w,h,draw){let c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);return c}
export const font='"Noto Sans CJK SC","Microsoft YaHei","PingFang SC",sans-serif'
export function stroke(c,x,y,w,h,r,fill,border=null,thick=3){
 c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill()}if(border){c.lineWidth=thick;c.strokeStyle=border;c.stroke()}
}
export function label(c,str,x,y,size,col='#fff',w=null,weight=700,align='center'){
 c.textAlign=align;c.textBaseline='middle';c.fillStyle=col;c.font=weight+' '+size+'px '+font
 if(w)c.fillText(str,x,y,w);else c.fillText(str,x,y)
}


export function cell(id,cols,rows=cols,border=.005){
 const x=(id%cols)/cols+border,y=1-(Math.floor(id/cols)+1)/rows+border
 const r=x+1/cols-2*border,t=y+1/rows-2*border
 return [x,y,r,y,r,t,x,t]
}

export function quadBatch(){
  const p=[],uv=[],idx=[]
  function quad(a,b,c,d,coords=[0,0,1,0,1,1,0,1]){
    const k=p.length/3
    p.push(...a,...b,...c,...d);idx.push(k,k+1,k+2,k,k+2,k+3)
    uv.push(...coords)
  }
  function geometry(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(idx);g.computeVertexNormals()
    return g
  }
  return {quad,geometry}
}
