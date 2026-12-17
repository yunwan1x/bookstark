import {blockLength} from './highway-route.js'

// The long hollows on the outside of the bends open on to fields. Keep the
// cut, bridge approaches and utility easement separate from the houses.
const {min,max,cos,sin}=Math
const smooth=(x,a,b)=>{
  const t=min(1,max(0,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
export function fields(s,side){
  const k=Math.floor(s/blockLength)
  const n=((k%9)+9)%9
  const u=s-k*blockLength
  if(side<0){
    if(![1,3,5,6,8].includes(n))return 0
    return smooth(u,4,91)*(1-smooth(u,219,312))
  }
  if([1,4,6,8].includes(n))return 0
  return smooth(u,552,659)*(1-smooth(u,n===2?837:947,1074))
}

function home(batch,point,rnd,style){
  // The local Z axis runs away from the front door. Four independently
  // textured walls support the tiled roof, eaves and raised ridge caps.
  const {settlement:wall,stone}=batch
  const w=3.71+rnd()*1.93,l=3.81+1.11*rnd()
  const h=rnd()>.77?3.42:6.13+rnd()*1.15
  const tiles=rnd()>.24?[.74,.793,.826]:[1.16,.627,.39]
  const wash=.65+.22*rnd(),c=[wash,wash*.976,wash*.926]
  const roof=h+1.17+rnd()*1.38
  const rect=(a,b)=>[.004+.25*a,.008+.5*b,.242,.484]
  const face=rect(style<2?style:2+style%2,style>=4?0:1)
  const flat=style===0&&h>5||style===3
  const side=rect(0,0)
  const tile=rect(1,0)
  if(h<5){face[3]*=.5;side[3]*=.5}
  stone.box(point,0,-1.15,0,w*2+.15,2.65,l*2+.15,0x7c7768)
  for(const dir of [-1,1]){
    const p=(x,y,z)=>point(dir*x,y,dir*z)
    const f=(x,z)=>p(x,h,z)
    wall.quad(p(-w,.14,-l),p(w,.14,-l),f(w,-l),f(-w,-l),c,dir>0?face:side)
    wall.quad(p(w,.14,-l),p(w,.14,l),f(w,l),f(w,-l),c,side)
    if(flat)continue
    const ridge=p(w,roof,0)
    wall.quad(f(w,-l),f(w,l),ridge,ridge,c,[.03,.371,.12,.109])
    wall.quad(p(-w-.35,h-.146,-l-.49),p(w+.35,h-.146,-l-.49),
      p(w+.35,roof,.01),p(-w-.35,roof,.01),tiles,tile)
    const edge=dir>0?0x464644:0x4d4e4f
    stone.box(p,0,h-.211,-l-.424,2*w+.69,.162,.146,edge)
    stone.box(p,0,h-.15,-l-.173,w*2+.064,.137,.301,0x4c4a46)
    stone.rod(p(w+.28,h-.179,-l-.51),p(w+.28,roof,0),.091,edge,4)
    stone.rod(p(w+.28,h-.179,l+.51),p(w+.28,roof,0),.091,edge,4)
  }
  if(flat){
    stone.box(point,0,h,0,2*w+.47,.176,2*l+.61,0xbdb7a8)
    for(const d of [-1,1]){
      stone.box(point,0,h+.28,d*l,w*2,.44,.17,0xafa898)
      stone.box(point,d*w,h+.28,0,.17,.44,l*2,0xa6a292)
    }
  }else stone.rod(point(-w-.41,roof,0),point(w+.41,roof,0),.157,0x464745,5)
  if(!flat&&rnd()<.32){
    // Narrow thermosiphon cylinder and collector on the south pitch.
    const x=rnd()*2-1
    stone.rod(point(x-1.17,roof+.32,-.76),point(x+1.17,roof+.32,-.76),.211,0xbfc0b9,6)
    stone.quad(point(x-1,roof+.27,-.73),point(x+1,roof+.27,-.73),
      point(x+1,roof-.74,-2.75),point(x-1,roof-.74,-2.75),0x314456)
  }
  const wallLength=w+1.89
  // Enclosed yards, a short entrance awning and thin eave lines.
  if(rnd()<.73){
    const fence=style===2?0xa67758:0xbbb3a4
    for(const dir of [-1,1]){
      stone.box(point,dir*wallLength,.104,-3.32,.195,2.06,9.02,fence)
      stone.box(point,dir*(wallLength+1.16)/2,.104,-7.8,wallLength-1.12,2.06,.173,fence)
      stone.box(point,dir*1.24,.51,-7.81,.34,2.05,.359,0x8b806d)
    }
    stone.box(point,0,1.55,-7.8,2.97,.15,.616,0x54534c)
  }
  if(style===1||style===3){
    stone.box(point,0,h*.482,-l-.405,w*1.946,.146,.902,0x938275)
    stone.box(point,0,h*.482+.74,-l-.807,w*1.946,.061,.067,0x757d7d)
    stone.box(point,0,h*.482-.19,-l-.224,w*1.845,.238,.409,0x554f47)
  }else if(style===4){
    stone.box(point,w*.388,2.693,-l-.65,w*.981,.115,1.324,0x6d746d)
  }
}

export function village(batches,at,place,start,span,side,rnd,plant,lots){
  const {land,steel}=batches
  if(fields(start+span/2,side)<.18)return
  // Clusters are set back from the road on the upper edge of the fields.
  // Windows, roof, corners and utility lines move with independent parallax.
  const boundary=side>0?41:65
  const grove=(s,d,h)=>{if(s>start&&s<start+span&&fields(s,side)>.57)plant(s,d,h)}
  // Plant orchards and bamboo before the taller woodland behind each farm.
  for(let i=0;i<64;i++){
    const s=start+rnd()*span,d=boundary+56+38*rnd()
    grove(s,d,8+rnd()*13)
    if(i%2===1)grove(s,9+rnd()*(boundary-21),.75+rnd()*1.56)
    if(i%4===0)grove(s,27+5*rnd(),3.51+rnd()*4.12)
  }
  const block=Math.floor(start/span)
  if((block+5)%7===1)return
  for(let row=0;row<2;row++){
    const setback=boundary+row*29+7*rnd()
    const heading=1.14+(rnd()-.5)*.81
    const group=27+70*rnd()
    const count=2+Math.floor(rnd()*3)
    for(let i=0;i<count;i++){
      const s=start+group+i*21.5+rnd()*2.2
      if(s>start+span-12||fields(s,side)<.92)continue
      const d=setback+7*rnd()
      lots.push([s,d])
      const a=heading+(rnd()-.5)*.568,t=sin(a),b=cos(a)
      const base=place(s,d,-.142)
      const frame=at(s,side)
      const y=base[1]-frame(0)[1]
      const point=(x,y1,z)=>frame(9.35+d+b*x+t*z,y+y1,b*z-t*x)
      home(batches,point,rnd,((block+row*3+i+Math.floor(rnd()*2))%6+6)%6)
      land.plants.push([s,side*d,6.7,8.9])
      grove(s-9.88,d-5,5.8+rnd()*4.5)
      if(i!==0)grove(s+8.9,d-10,3.8+rnd()*3.1)
      for(let j=-2;j<=2;j++)grove(s+j*3.6,d-11-1.5*rnd(),1.34+1.57*rnd())
    }
  }
  // A farm lane and verge run behind the plots, following the ground mesh.
  const d=side>0?26:39
  for(let s=start;s<start+span;s+=6){
    if(fields(s,side)<.67)continue
    const strip=(x,l,c)=>batches.stone.quad(place(s,x,.048),place(s,l,.048),
      place(s+6,l,.048),place(s+6,x,.048),c)
    strip(d-.18,d,0x8c7b5f);strip(d,d+3.8,0xb6ab95);strip(d+3.8,d+4.1,0x8f886f)
    if(rnd()<.48)grove(s,d+5.9,1.18+1.77*rnd())
  }
  // Short distribution spans at the edge of a settlement.
  let last
  for(let s=start+12;s<start+span-5;s+=38){
    if(fields(s,side)<.77)continue
    const d=side>0?30.9:57
    const q=at(s,side),h=place(s,d)[1]-q(0)[1]
    const f=(dx,y)=>q(9.35+d+dx,y+h)
    steel.rod(f(0,-.36),f(0,8.02),.112,0x969087,5,.067)
    steel.rod(f(-.81,7.72),f(.81,7.72),.055,0x666254,4)
    if(last)for(const a of [-.62,.62]){
      const p=last(a,7.81),r=f(a,7.81)
      const mid=r.map((n,i)=>(n+p[i])/2-(i===1?.68:0))
      steel.rod(p,mid,.027,0x565856,3)
      steel.rod(mid,r,.027,0x565856,3)
    }
    last=f
  }
}
