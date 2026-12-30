import {cell,offset,rand} from '../city/geom.js'
import {photoUV} from './blocks-materials.js'
import {contact} from './pavement.js'

const {sin,cos,PI}=Math
const leaf=Array.from({length:16},(_,i)=>cell(i,4,4,.002))
// Keep the branchlets in the crown. The lower, photographed trunk must
// never appear next to the tapered stem, including in the small mirrors.
const crown=leaf.map(([x,y,u,,,v])=>[x,y+.074,u,y+.074,u,v,x,v])
const grain=Array.from({length:9},(_,sides)=>Array.from({length:sides},(_,i)=>{
  const a=i/sides,z=(i+1)/sides
  return photoUV('bark',[a,0,z,0,z,1,a,1])
}))
const tones=[0x887c70,0x887363,0x766d64,0x978776]
const sunlit=[0xc6d2c2,0xd7e6e4,0xbecdd5,0xeee5c5]

function bed(b,p){
  const slab=(w,d,y,c,uv)=>b.quad('blockPhoto',offset(p,-w,y,-d),offset(p,w,y,-d),
    offset(p,w,y,d),offset(p,-w,y,d),c,uv)
  slab(.544,.717,.026,0xafa99a,photoUV('stone'))
  slab(.48,.648,.031,0x5b5143,photoUV('stone'))
  for(const sign of [-1,1]){
    const at=(x,u)=>offset(p,sign*x,.039,sign*u)
    b.quad('blockPhoto',at(.201,-.636),at(.46,-.636),at(.46,.636),at(.201,.636),
      0x8e9284,photoUV('kit',cell(1,3)))
  }
  contact(b,p,.432,.559,.042,.83)
}

// Fixed branch junctions and a continuous ring at the paint line. The
// branches kink out of the vertical at different heights and azimuths.
export function shadeTree(b,p,h,street=false,narrow=false,sloped=false){
  const seed=Math.round(p.x*31+p.z*193)
  const r=i=>rand(seed,i)
  const a=r(2)*2*PI,lean=(street?.13:.45)*(.6+r(20))
  const ink=tones[Math.floor(r(11)*4)]
  const rad=Math.min(street?.174:.294,h*(.016+.007*r(9)))
  const ring=([x,y,z],radius,n,rough=0)=>Array.from({length:n},(_,i)=>{
    const f=r(i+31),k=radius*(.89+.21*f),angle=a+i*PI*2/n
    return offset(p,x+cos(angle)*k,y+rough*(f-.5),z+sin(angle)*k)
  })
  const join=(lo,hi,tint,fade=1)=>{
    const n=lo.length
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      b.quad('blockPhoto',lo[i],lo[j],hi[j],hi[i],tint,grain[n][i])
      if(fade!==1){
        const {c}=b.parts.get('blockPhoto')
        for(let u=c.length-12;u<c.length-6;u++)c[u]*=fade
      }
    }
  }
  if(street)bed(b,p)
  else if(!sloped){
    contact(b,p,1.21,1.3,.081,.87)
    contact(b,p,Math.min(4.3,h*.44),h*.42,.076,.54)
  }
  const point=(d,y,t=a)=>[cos(t)*d,y,sin(t)*d]
  const neck=point(.32*lean,.84+r(5)*.29)
  const fork=point(lean,street?2.34+r(4)*.62:h*(.23+.057*r(4)))
  const n=street?8:6
  // The iron plates leave 201 mm either side of the centre. Allow the
  // 10% bark relief and the small lean between the roots and the waist.
  const base=street?Math.min(.174,rad*1.58):rad*1.58
  const lower=ring([0,-.038,0],base,n),waist=ring(neck,rad,n,.157)
  const joint=ring(fork,rad*.83,n),leader=point(.87*lean,h*.66,a+.87)
  join(lower,waist,street?0xfff9ec:ink,.34)
  join(waist,joint,ink,.85)
  join(joint,ring(leader,rad*.25,n),ink)
  const spray=(v,w,height,turn,slope,uv,tint,dark)=>{
    const tip=(i,j)=>offset(p,v[0]+w*i*cos(turn)-slope*j*sin(turn),v[1]+j*height,
      v[2]+w*i*sin(turn)+slope*j*cos(turn))
    b.quad('blockLeaf',tip(-.5,0),tip(.5,0),tip(.5,1),tip(-.5,1),tint,uv)
    const {c}=b.parts.get('blockLeaf')
    for(let j=c.length-12;j<c.length-6;j++)c[j]*=dark
  }
  const hue=sunlit[Math.floor(r(12)*4)],species=r(18)>.52?0:2
  const reach=h*(narrow?.22+r(7)*.06:.335+.116*r(14))
  const floor=street?Math.max(3.54,h*(.417+.047*r(34))):h*.307
  const rise=h-floor
  for(let j=0;j<4;j++){
    const turn=a+j*2.4+.56*(r(j+16)-.5)
    const d=reach*(.46+r(j+42)*.30)
    const end=point(d,floor+rise*(.074+j*.092),turn)
    const bend=fork[1]+(end[1]-fork[1])*(.37+r(j+73)*.38)
    const mid=point(street?Math.min(.386,d*.48):d*.48,street?Math.max(3.43,bend):bend,turn+.39)
    mid[0]+=fork[0]*.64;mid[2]+=fork[2]*.64
    const elbow=ring(mid,rad*.371,4)
    join(ring(fork,rad*.48,4),elbow,ink)
    join(elbow,ring(end,rad*.13,4),ink)
    const u=turn+PI*.5,foliage=r(j+67)>.42?4:12+Math.floor(3*r(j+83))
    if(j<2){
      const v=point(d*1.15,end[1]+h*.054,turn+.66)
      join(elbow,ring(v,rad*.082,4),ink)
      spray(v,reach*1.11,rise*.404,u+.46,reach*.24,leaf[4],hue,.38)
      const twig=[mid[0],mid[1]+.13,mid[2]]
      spray(twig,reach*.96,rise*.43,u+.41,-reach*.35,leaf[12],hue,.36)
    }
    spray(end,reach*(1.15+.24*r(50+j)),rise*(.55+.071*r(24+j)),u,-reach*.28,
      leaf[foliage],hue,.32)
    spray(end,reach*.97,rise*.42,turn+.23,reach*.27,leaf[j%2?4:13],hue,.44)
  }
  // The broad parts lie at different depths. A shallow top layer keeps
  // the crown continuous when seen from a coach or the parking camera.
  for(let i=0;i<3;i++){
    const t=a+2.094*i
    const v=point(reach*.19,floor+rise*(.17+i*.08),t)
    spray(v,reach*(1.89-i*.158),h-v[1],t+1.51,reach*(.36+i*.14),i===0?leaf[4]:crown[species],hue,.47)
  }
  spray(leader,reach*1.58,rise*.34,a,reach*1.22,leaf[4],hue,.69)
}

export function groundCover(b,p,h,kind,seed){
  const w=h*(kind===11?1.72:1.28)
  const a=PI*rand(seed,21)
  for(let j=0;j<3;j++){
    const t=a+2.094*j,d=w*.137
    const pt=(u,v)=>offset(p,cos(t)*u-sin(t)*(d+.12*v),.025+v,sin(t)*u+cos(t)*(d+.12*v))
    const y=h*(.79+rand(seed,j)*.27)
    b.quad('blockLeaf',pt(-w*.5,0),pt(w*.5,0),pt(w*.5,y),pt(-w*.5,y),
      j===0?0xacae91:0xcad0b2,leaf[kind])
  }
}

// Low planters beside the residential ramp and under the windows.
// Leave a continuous coping around the dark soil. Each crown crosses
// the soil, so a sideways view never looks under a row of cutouts.
export function lowPlanter(b,p,length,seed){
  // Trace the actual section from the foot to the soil. Three stacked
  // boxes would also draw six full, overlapping horizontal surfaces.
  const ring=(x,inset,y)=>{
    const s=length/2-inset
    return [offset(p,-x,y,-s),offset(p,x,y,-s),offset(p,x,y,s),offset(p,-x,y,s)]
  }
  let lower=ring(.395,.07,-.011)
  b.quad('solidStone',lower[3],lower[2],lower[1],lower[0],0x575c59)
  const course=(x,inset,y,colour)=>{
    const upper=ring(x,inset,y)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      b.quad('solidStone',lower[i],lower[j],upper[j],upper[i],colour)
    }
    lower=upper
  }
  course(.395,.07,.123,0x575c59)
  course(.438,.031,.137,0x696862)
  course(.438,.031,.421,0xb4b2a2)
  course(.46,0,.436,0x64635c)
  course(.46,0,.482,0x868476)
  course(.45,.01,.493,0xb9b6a7)
  course(.385,.085,.493,0xa09d8e)
  course(.385,.085,.442,0x686356)
  const v=.385/(length-.17)
  b.quad('blockPhoto',...lower,0x5b513d,photoUV('stone',[0,.5-v,1,.5-v,1,.5+v,0,.5+v]))
  const n=Math.ceil(length/.59)
  for(let i=0;i<n;i++){
    const u=((i+.5)/n-.5)*length
    const [x,y,z]=offset(p,(rand(seed,i)-.5)*.25,.399,u)
    const h=.48+.165*rand(seed,i+15)
    groundCover(b,{...p,x,y,z},h,i%3===1?10:6,seed+i*.81)
  }
  contact(b,p,.86,length*.66,.008,.65)
}
