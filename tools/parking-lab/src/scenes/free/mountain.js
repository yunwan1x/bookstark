import {cell,offset,rand} from '../city/geom.js'
import {foliageAt} from '../city/greenery.js'

const {sin,cos,abs,max,min}=Math
const ramp=(t,a,b)=>{
  t=min(1,max(0,(t-a)/(b-a)))
  return t*t*(3-2*t)
}
// The two brows are parts of the same landform. Sample the ridge in
// world space so it bends across the carriageway, independent of road grade.
const widths=[0,4,8,11,13.6,16.4,20,25,31,38,46,56,69,85,106,132,162,198,237]
const wingWidth=d=>13.56+d*.228
const wingHeight=d=>11.35*Math.pow(max(0,1-d/30),1.44)
function crossSection(road,s,start,end,side){
  const p=road.pose(s),d=min(s-start,end-s)
  const front=s<start?-1:1
  const mouth=d<0&&d> -54?road.pose(front<0?start:end):null
  const rockSeed=road.id==='G3'?641:179
  return widths.map((u,i)=>{
    const l=side*u
    const grain=rand(s+rockSeed,l)
    let [x,,z]=offset(p,l,0,(grain-.5)*min(3.8,abs(d))*(i>4?1:0))
    // The first terrain row sits inside the stone coping, even on a grade.
    if(d===0&&i<=4)return [x,p.y+11.53,z]
    const out=ramp(u,13.6,96)
    const spur=sin(x*.023+z*.017)+cos(z*.051-x*.013)
    const notch=sin(.082*x-.045*z)+.6*cos(.17*z+x*.094)
    const rise=ramp(d+out*(53+22*spur),-6,84+24*cos(z*.037+x*.021))
    const hill=33+14*spur+4*notch+3*grain
    const contour=hill+16*cos(x*.015+z*.009)+5*sin(.09*z+.047*x)
    const cover=max(9,11.48+rise*(hill*.7+13)+ramp(d,0,10)*notch)
    const high=cover+(contour+9-cover)*out+min(u,12)*.076*notch*rise
    const edge=1-ramp(u,119+17*spur,235)
    const approach=ramp(d+u*(1.84+.26*spur),-29,20)*ramp(d,-150,-19)
    let y=-1+(p.y+high+1)*edge*(d>=0?1:approach)
    if(mouth&&i>=4){
      // The cut follows the straight wing wall before it blends back
      // into the curved ridge. Keep the inner edge just under the cap.
      const k=min(-d,30),f=1-ramp(-d,30,54)
      const weight=f*(1-ramp(u,widths[4],46))
      const [X,,Z]=offset(mouth,side*(u+wingWidth(k)+.38-widths[4]),0,-front*d)
      x+=(X-x)*weight;z+=(Z-z)*weight
      if(i===4)y+=(mouth.y+wingHeight(k)-.14-y)*f
    }
    return [x,y,z]
  })
}

const canopy=[0x92a77a,0xabb889,0x91a187,0x9fb484,0x8d9d6c]
function fillSlope(b,a,c,s,t,side,apron){
  if(apron){
    // Exposed rock closes the underside on the elevated approach.
    const l=a[4],r=c[4]
    if(l[1]>-.99||r[1]>-.99)b.quad('cut',l,r,[r[0],-1,r[2]],[l[0],-1,l[2]],
      0x8e8574,[s/9,l[1]/9,t/9,r[1]/9,t/9,-1/9,s/9,-1/9])
  }
  for(let i=apron?4:0;i<widths.length-1;i++){
    const lower=a[i],upper=a[i+1],l=widths[i]*side,r=widths[i+1]*side
    const seed=s+side*i*7.31
    const steep=abs(upper[1]-lower[1])>abs(l-r)*1.12||abs(c[i][1]-lower[1])>1.21*(t-s)
    const scale=17.5
    const uv=(v,x,p)=>[(v+.29*x)/scale,(x+p[1]*.23)/scale]
    b.quad(steep?'cut':'woodland',lower,c[i],c[i+1],upper,
      steep?0xa39887:0x8b9a74,[...uv(s,l,lower),...uv(t,l,c[i]),...uv(t,r,c[i+1]),...uv(s,r,upper)])
    // Keep every plant rooted in a terrain vertex. Cluster low shrubs
    // around the cuts and vary the upper canopy with depth and exposure.
    if(steep&&apron&&i>=4&&i<=8&&lower[1]>.1){
      const [x,y,z]=lower
      const shrub=2.1+rand(seed,17)*3.48
      foliageAt(b,{x,y:y+shrub*.26,z,yaw:0},shrub,rand(seed,5)<.47?10:6,seed,.5>rand(seed)?0x72874f:0x9eb87c)
    }
    if(i===0&&side<0||i>14||apron&&i<=4||lower[1]<.4||steep&&rand(seed,8)<.58)continue
    if(rand(seed,6)<(i<9?.14:.41))continue
    const [x,y,z]=lower
    const h=(steep?3.8:7.4)+rand(seed,9)*(i<6?5:9)
    const kind=[0,1,2,3,8,9][Math.floor(rand(seed,11)*6)]
    const tint=canopy[Math.floor(rand(seed,12)*canopy.length)]
    foliageAt(b,{x,y:y+h*.39,z,yaw:0},h,kind,seed,tint)
    if(i<9)foliageAt(b,{x,y:y+1,z,yaw:0},3.4,10,seed*.36,0x99ad75)
  }
}

// Extend a rocky approach beyond both bores, leaving the approach lane,
// centre divider, outside rail and the full rectangular portal unobstructed.
export function mountain(road,start,end,put){
  const stations=[]
  for(let d=150;d>0;d-=6)stations.push(start-d)
  for(let s=start;s<end;s+=6)stations.push(s)
  for(let d=0;d<=150;d+=6)stations.push(end+d)
  for(const side of [-1,1]){
    let a=crossSection(road,stations[0],start,end,side)
    for(let j=1;j<stations.length;j++){
      const s=stations[j-1],t=stations[j],first=a
      const last=a=crossSection(road,t,start,end,side)
      put(road.pose(s),b=>fillSlope(b,first,last,s,t,side,s<start||s>=end))
    }
  }
}

export function portal(b,road,p,front,side){
  const at=(x,h,d=0)=>offset(p,side*x,h,front*d)
  const block=(x,y,d,w,h,l,col,mat='stone')=>{
    const [X,Y,Z]=at(x,y,d)
    b.cuboid({x:X,y:Y,z:Z,yaw:p.yaw},w,h,l,col,mat)
  }
  const arch=(i,extra=0)=>{
    const a=i*Math.PI/12
    return [4.865-(4.555+extra)*cos(a),4.4+(2.58+extra)*sin(a)]
  }
  const isNorth=road.id==='G3south'
  const stone=isNorth?0x9b9e96:0xada798
  for(let i=0;i<12;i++){
    const a=arch(i),z=arch(i+1),u=arch(i,.26),v=arch(i+1,.26)
    b.quad('stone',at(...a),at(...z),at(z[0],11.51),at(a[0],11.51),stone)
    b.quad('stone',at(...a,.65),at(...z,.65),at(...v,.65),at(...u,.65),0xc1bdb0)
    b.quad('stone',at(...a,.66),at(...a),at(...z),at(...z,.66),0x464f4f)
    b.quad('stone',at(...u,.65),at(...u),at(...v),at(...v,.65),0x737870)
  }
  block(11.57,5.56,0,4.31,11.92,1.12,stone)
  block(.155,5.56,0,.31,11.92,1.12,stone)
  block(6.86,11.52,.14,13.72,.35,1.47,0x545e59)
  block(6.86,11.17,.18,13.72,.22,1.22,0x797d76)
  for(const x of [9.63,13.28]){
    block(x,5.56,.57,.35,11.16,.4,0x787b74)
    block(x+.23,6,.71,.087,10.28,.09,0x383e3c,'metal')
  }
  // Weathered voussoirs, delineators, drainage slots and lane control.
  for(let j=0;j<10;j++)block(9.93,.19+j*.381,.79,.86,.38,.09,j%2?0x232a2d:0xf0ab24,'enamel')
  for(let j=0;j<6;j++)block(10.65+j*.38,8.68,.58,.24,.88,.094,0x424744)
  for(const x of [2.84,6.91]){
    block(x,7.53,.33,.84,.66,.17,0x182424,'metal')
    if(side===-front)for(const sign of [-1,1]){
      const pos=(u,v)=>at(x+u*sign,7.48+v,.43)
      b.quad('light',pos(0,-.23),pos(.28,.08),pos(.28,.24),pos(0,-.048),0x2eef82)
    }
  }
  const [x,y,z]=at(4.86,9.41,.35)
  b.plane('boards',{x,y,z,yaw:p.yaw},5.92,2.96,0xffffff,front<0?0:Math.PI,cell(isNorth?25:24,4,7,.002))
  // A wing wall turns into the cutting, with weep holes and a cap.
  for(let j=0;j<10;j++){
    const a=j*3,d=a+3
    const wall=(s,u,v)=>at(wingWidth(s)+u,v,s)
    const pt=(s,v)=>wall(s,0,wingHeight(s)+v)
    b.quad('stone',wall(a,0,-1),wall(d,0,-1),pt(d,0),pt(a,0),0x827f72)
    b.quad('stone',pt(a,0),pt(d,0),wall(d,1,wingHeight(d)),wall(a,1,wingHeight(a)),0x656b60)
    for(let u=1;u<wingHeight(d)-.45;u+=2.1)
      b.quad('stone',wall(a+1,-.04,u),wall(a+1.17,-.04,u),wall(a+1.17,-.04,u+.14),wall(a+1,-.04,u+.14),0x31332e)
  }
}
