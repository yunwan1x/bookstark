import {junctionPaint} from './junction-paint.js'
import {StreetBatch as Batch} from './finishes.js'
import {offset,rand} from '../city/geom.js'
import {planted,grass,house,courtWall,skyline} from './blocks.js'
import {photoUV} from './blocks-materials.js'

const sides=[-1,1],pi=Math.PI
function corner(b,p,i,old){
  const h=p.half,seed=p.x+.473*p.z+i
  // Fill the quadrant outside the two perpendicular pavements. Each
  // straight section stops exactly at the matching end of its footpath.
  const a=p.arms.get(i)??h,c=p.arms.get((i+1)%4)??h
  const origin={...p,yaw:i*pi/2}
  const at=(x,z,y=.119)=>offset(origin,x,y,z)
  const frame=(x,z,y=0)=>{
    const [u,v,t]=at(x,z,y)
    return {x:u,y:v,z:t,yaw:origin.yaw}
  }
  const pad=(x,z,w,l,y,id,color)=>{
    const u=x/4,v=z/4,r=(x+w)/4,t=(z+l)/4
    b.quad(id,at(x,z,y),at(x+w,z,y),at(x+w,z+l,y),at(x,z+l,y),color,[u,v,r,v,r,t,u,t])
  }
  pad(h,h,35,35,.006,'pave',0x828b6b)
  pad(h,h,4.5,4.5,.118,'pave',0xc4c1b7)
  if(h>a)pad(a,h,h-a,4.5,.117,'pave',0xcac7bc)
  if(h>c)pad(h,c,4.5,h-c,.117,'pave',0xcac7bc)
  const path=p.kerbs[i]
  if(path){
    const arc=(k,y)=>[path[k].x,y,path[k].z]
    const centre=at(h,h)
    for(let k=1;k<path.length;k++){
      const A=arc(k-1,.119),B=arc(k,.119)
      b.quad('solid',arc(k-1,0),arc(k,0),B,A,0xb7b6ae)
      const uv=[A,B,centre,centre].flatMap(([x,,z])=>[x/4,z/4])
      b.quad('pave',A,B,centre,centre,0xb7b4ab,uv)
    }
  }
  // Keep the first sight triangle empty at the two vehicle gates.
  if(p.id==='gate'&&i>=2)return
  const u=h+4.18
  const stone=(k,y)=>at(u-3.6+k,u+3.6-k,y)
  b.quad('blockPhoto',stone(0,0),stone(7.2,0),stone(7.2,.46),stone(0,.46),0xd5cebf,photoUV('stone'))
  for(let j=0;j<5;j++){
    const f=frame(u-2.69+j*1.53,u+3.47-j*1.53,.24)
    grass(b,f,0,0,1.12+rand(seed,j)*.75,10)
  }
  planted(b,frame(u+1.91,u+1.81),Math.floor(rand(seed,13)*8))
  const rear=frame(u+8.57,u+8.57)
  if(old){
    house(b,rear,Math.floor(rand(seed,41)*10))
    const gate=(d,x,y)=>at(u-2.7+d+x,u+5.4-d+x,y)
    courtWall(b,gate,8.1,seed)
  }else{
    // A second, recessed row is visible between shopfronts. Leave the
    // foreground open to the signals and the bus turning envelope.
    const r={id:p.id==='ave'||p.id==='split'?'avenue':'village',pose:()=>frame(u+20,u+20)}
    skyline(b,r,0,1,seed)
    for(const sign of sides)grass(b,rear,sign*6,sign*5,10+rand(seed,sign)*4,2)
  }
}
function boundary(b,p,i,old){
  const frame={...p,yaw:i*pi/2-pi/2}
  const h=p.half,at=(d,x,y)=>offset(frame,h+x,y,d)
  const pos=(d,x)=>{
    const [u,y,z]=at(d,x,0)
    return {x:u,y,z,yaw:frame.yaw}
  }
  const pad=(start,w,a,end,y,id,c)=>b.quad(id,at(start,a,y),at(start+w,a,y),at(start+w,end,y),at(start,end,y),c,
    [0,0,w/4,0,w/4,end/4,0,end/4])
  pad(-h,2*h,0,4.5,.119,'pave',0xc6c3b9)
  pad(-17,34,3.9,50,.02,'pave',0x89906d)
  const k=p.x*.39+p.z
  if(old){
    for(let j=-2;j<2;j++)courtWall(b,(d,x,y)=>at(j*9+d,3.77+x,y),9,k+j)
    for(let j=-1;j<=1;j++)house(b,pos(j*12,10.5),Math.floor(rand(k,j)*10))
  }else{
    for(let j=-3;j<=3;j++){
      const f=pos(j*4.3,3.7)
      b.cuboid({...f,y:.33},1.84,.652,4.3,0x878679,'pave')
      for(const u of [-1,1])grass(b,f,u,0,1.61+rand(k,j)*.8,10)
    }
    for(let j=-1;j<=1;j++){
      const r={id:'village',pose:()=>pos(j*32,35+rand(j,k)*15)}
      skyline(b,r,0,1,k+j)
    }
  }
  for(let j=-1;j<=1;j++){
    const f=pos(j*9,old?2.73:5.36)
    planted(b,f,Math.floor(rand(k,j)*8))
    grass(b,pos(j*13,18),0,0,11+rand(k,j)*6,2)
  }
}
export function crossroads(parent,p,materials){
  const old=p.id==='curb'||p.id==='stop',b=new Batch(materials)
  for(let i=0;i<4;i++){
    corner(b,p,i,old)
    if(!p.arms.has(i))boundary(b,p,i,old)
  }
  junctionPaint(b,p)
  for(const _ of b.bake()){}
  b.freeze()
  b.root.name='路口街景 · '+p.id
  parent.add(b.root)
  return point=>{
    b.root.visible=Math.hypot(point.x-p.x,point.z-p.z)<216
  }
}
