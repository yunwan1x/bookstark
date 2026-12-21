import {pose} from './route.js'
import {footway} from './cycleway.js'
import {cell,rand,offset} from './geom.js'
import {tree,foliage} from './greenery.js'
import {base,rod} from './roadside.js'

const curb=(s,side)=>side*footway(s,side)

// Return frontages face the crossing road. A corner lot starts at the back
// of the footway and ends at the first main-street building on that block.
function frontage(b,s,x,dir,width,depth,levels,index){
  // Use the same tangent for all faces. Sampling each at its own station
  // could push the doors into the masonry on a bend.
  const corner=pose(s,x)
  function local(t,u,y){
    const [px,py,pz]=offset(corner,u-x,y,t-s)
    return {x:px,y:py,z:pz,yaw:corner.yaw}
  }
  const box=(t,u,y,...props)=>b.cuboid(local(t,u,y),...props)
  const face=(id,t,u,y,...props)=>b.plane(id,local(t,u,y),...props)
  const tint=0xe1e6e9,r=dir===1?0:Math.PI,mid=s+dir*depth*.5,h=3.88+levels*3.08
  box(mid,x,h*.5-.33,width,h+.66,depth,0xd3d3d1,'wall')
  box(mid,x,h+.15,width+.38,.36,depth+.4,0xbfc1c2,'slab')
  if(depth>6)box(mid,x+width*.15,h+1.08,width*.39,1.74,depth*.42,0x878984,'slab')
  for(const sign of [-1,1]){
    const a=x+sign*width*.25,i=(index+(sign<0?3:0))%8
    face('shop',s-dir*.051,a,1.59,width*.5-.21,2.88,tint,r,cell(i,2,4))
    face('fascia',s-dir*.171,a,3.48,width*.5-.17,.82,tint,r,cell(i+8*(index%3),4,10))
    const lip=x+sign*(width*.5+.042),angle=-sign*Math.PI*.5
    face('shop',mid,lip,1.58,depth-.18,2.82,0xe6e7e4,angle,cell((i+3)%8,2,4))
    face('fascia',mid,lip,3.45,depth-.13,.89,0xf4f2ec,angle,cell((i+3)%8,4,10))
    box(mid,lip,3.016,.21,.136,depth,0x787a75)
  }
  // Narrow piers, fascia returns and a shadow gap at the shopfront.
  for(const d of [-1,0,1])box(s-dir*.096,x+d*(width-.14)*.5,1.57,.175,3.04,.26,0x97958e,'slab')
  box(s-dir*.079,x,3.443,width,.94,.15,0x646a6c)
  box(s-dir*.205,x,2.997,width,.115,.53,0x545c57)
  const front=index%4
  for(let i=0;i<levels;i+=4){
    const n=Math.min(4,levels-i),y=3.88+3.08*(i+n*.5)
    const uv=cell(front,2)
    uv[7]=uv[5]=uv[1]+.49*n/4
    for(const d of [-1,1])face('blocks',s-dir*.035,x+d*width*.25,y,width*.5,n*3.08,0xf3f4f5,r,uv)
    for(const d of [-1,1])face('blocks',mid,x+d*(width*.5+.032),y,depth-.1,n*3.08,0xb9c1c3,-d*Math.PI*.5,uv)
    box(s-dir*.04,x,y+1.54*n,width+.24,.164,.28,0xb4c2ca,'slab')
  }
  box(s-dir*.324,x,.119,width,.232,.74,0x949997,'slab')
}

function fence(b,s,x,side,n){
 for(let j=0;j<=n;j++)b.box(s,x+j*side*2,.656,.068,.995,.076,0x3e5052,'post')
 const mid=x+side*n
 for(const y of [.387,1.032])b.box(s,mid,y,n*2,.046,.056,0x39474c,'post')
 for(let j=1;j<n*5;j++)if(j%5)b.box(s,x+j*side*.4,.7,.038,.66,.035,0x455757,'post')
}

export function sideStreet(b,j,side){
 const {s,half,r,key}=j
 if(s>4400&&s<5520)return
 for(const dir of [-1,1]){
   const t=s+dir*half
   let first=half+14
   while((s+dir*first+(side>0?0:4))%18)first++
   const mouth=curb(t+dir*r,side)
   const apron=mouth+5.94
   const seed=s+dir*51+side*37
   const depth=first-half-15.15
   const a=t+dir*r,z=s+dir*(first-8)
   const from=side*(mouth+5.69),to=side*(mouth+29)
   b.strip('pave',Math.min(a,z),Math.max(a,z),Math.min(from,to),Math.max(from,to),.143,0xd2d5d3,1,2.55)
   if(depth>5.4){
     frontage(b,t+dir*5.74,side*(apron+7.88),dir,15.68,Math.min(depth,11.2),2+(seed%3),seed%8)
   }else{
     const v=t+dir*(6+Math.max(.24,depth)*.36)
     b.box(v,side*(apron+8),.365,15.2,.458,1.53,0xbab8a5,'slab')
     for(let i=0;i<13;i++)foliage(b,v,side*(apron+1.27+i*1.11),.476,1.15+rand(seed,i)*.58,10,.7,0xe6e5d3)
     for(const dx of [2.4,9.8])tree(b,v,side*(apron+dx),.43,8.4+rand(seed,dx)*2,false)
   }
   for(let k=0;k<5;k++){
     const x=side*(apron+24.5+17.78*k),levels=2+Math.floor(rand(seed,k)*6)
     frontage(b,t+dir*5.83,x,dir,17.08,12,levels,(seed+3*k)%8)
   }
   for(let i=0;i<8;i++){
     const x=side*(mouth+(key?10.9:7.8)+i*10.1)
     tree(b,t+dir*.97,x,.151,8.22+rand(seed,i)*3.44)
     if(i%3===0){
       const p=base(t+dir*.61,x+side*3.55)
       rod(b,p,[0,.11,0],[0,7.37,0],.115,.062,0x818c91,6)
       rod(b,p,[0,7.24,0],[0,7.74,-dir*1.92],.057,.046,0x7e8a90,6)
       b.box(t-dir*1.56,x+side*3.55,7.744,.39,.137,.792,0x46555f,'post')
     }
     if(key&&i===1)fence(b,t+dir*.33,x+side*1.1,side,4)
   }
 }
}
