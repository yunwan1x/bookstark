import {Batch} from '../city/geom.js'
import {entrance,entryHalf,entryPlane,facade,hallStart,hallEnd,hallBack} from './service-plan.js'
import {indoorFinishes} from './service-finishes.js'
import {furnish} from './service-furniture.js'
import {backwall} from './service-backwall.js'

const steel=0x75858c,oak=0x9f6740,walnut=0x63432e,bronze=0xb98a52
const ceiling=0xeee6d3,led=0xffe4b3,ink=0x19252a,clay=0xddc9aa
function slidingDoors(t){
  const {materials,point}=t
  const doors=[]
  for(const k of [-1,1]){
    const leaf=new Batch(materials),o=leaf.root
    const p=(z,y,a=0)=>point(entryPlane+a,y,entrance+z*k)
    const panel=(l,r,h,H,c,id='solid',a=0)=>leaf.quad(id,p(l,h,a),p(r,h,a),p(r,H,a),p(l,H,a),c)
    const [left,right]=k>0?[.031,entryHalf-.017]:[entryHalf-.017,.031]
    // Both outer normals face the same way, independent of travel.
    panel(left,right,.162,3.072,0xcde8ea,'front')
    for(const a of [-.016,.016]){
      panel(.001,.043,.149,3.071,steel,'solid',a)
      panel(entryHalf-.035,entryHalf,.149,3.071,steel,'solid',a)
      panel(0,entryHalf,.149,.238,steel,'solid',a)
      panel(0,entryHalf,2.971,3.081,steel,'solid',a)
      panel(0,entryHalf,1.171,1.256,0xe8e0c3,'solid',a)
      for(let j=0;j<5;j++)panel(.081+j*.319,.252+j*.319,1.29,1.338,0xe8ce88,'solid',a)
    }
    for(const _ of leaf.bake()){/* sliding pane and aluminium trim */}
    o.name='sliding'
    t.b.root.add(o)
    const a=p(0,0),b=p(entryHalf,0)
    doors.push(u=>o.position.set((b[0]-a[0])*u,(b[1]-a[1])*u,(b[2]-a[2])*u))
  }
  t.drawDoors=(amount=0)=>{for(const move of doors)move(amount)}
}
function floor(t){
  const {surface,box}=t
  // Cut a dark inlay around the main passage, with light stone to both
  // sides. Subdivide along the bank so every shoe meets the same surface.
  const rows=[-4,-3.763,-3.59,-2,0,2,4,6.393,6.537,8,10,12,13.463,13.607,16,18,20,22,23.59,23.763,24]
  const xs=[facade,58.07,58.239,62,66,70.21,70.379,hallBack]
  for(let i=1;i<rows.length;i++)for(let j=1;j<xs.length;j++){
    const d=rows[i-1],z=rows[i],u=xs[j-1],x=xs[j]
    const p=(x,s)=>[x,.141,s]
    const stripe=x-u<.201||z-d<.201
    surface('tile',stripe?0x4b4b48:0xe0d9c8,p(u,d),p(x,d),p(x,z),p(u,z))
  }
  box(57.382,.15,entrance,1.234,.015,3.687,0x503c34,'indoor')
  for(let i=-10;i<=10;i++)box(57.39,.16,entrance+i*.164,1.167,.008,.021,0x6c5143,'indoor')
}
// The timber baffles draw the eye from the street to the information
// desk. Downlights and timber sit above the hanging signs, not inside them.
function ceilingGrid(t){
  const {box,rod,room}=t
  room(64.68,4.613,10,16.133,.285,28.202,ceiling)
  room(64.68,4.418,10,16.09,.126,7.014,ink)
  for(const k of [-1,1]){
    room(64.615,4.358,10+k*3.551,16.07,.292,.236,clay)
    box(64.611,4.239,10+k*3.316,15.861,.066,.145,led,'lit')
  }
  for(let j=-11;j<=11;j++)box(64.62,4.274,10+j*.276,15.933,.293,.11,
    j%3?oak:0x86502e,'timber')
  for(const x of [59,63,67,71])for(let d=-2;d<=22;d+=4){
    const y=d===10?4.128:4.46
    rod([x,y,d],[x,y-.049,d],.196,ink,9,.196,'indoor')
    rod([x,y-.048,d],[x,y-.067,d],.146,led,10,.144,'lit')
  }
  for(const d of [2,18])for(const x of [58.726,65.757]){
    room(x,2.26,d,.504,4.344,.564,walnut)
    box(x,2.457,d,.524,3.87,.581,oak,'timber')
    room(x,.377,d,.598,.443,.634,steel)
    box(x,.661,d,.541,.048,.6,bronze,'lit')
    t.shade(x,.149,d,1.633,1.6)
  }
  const x=59.925
  for(const k of [-1,1])room(x,3.839,entrance+k*.907,.021,.748,.021,ink)
  room(x,3.136,entrance,.131,.772,2.595,ink)
  t.detail('way',x-.074,3.128,entrance,2.566,.739)
  t.detail('exit',x+.074,3.128,entrance,2.566,.739,-1)
}
function walls(t){
  const {box,room,detail}=t
  for(const k of [-1,1]){
    const d=k===1?hallEnd:hallStart
    room(64.671,2.363,d,16.02,4.652,.156,ceiling)
    room(64.63,.293,d-k*.12,16,.27,.117,walnut)
    for(let j=0;j<23;j++)box(59+j*.162,2.283,d-k*.134,.084,4.278,.107,oak,'timber')
    room(66.421,2.139,d-k*.163,6.361,3.589,.192,walnut)
    // An illuminated photo band runs above the upholstered bench.
    const u=d-k*.269
    const p=(x,h)=>t.point(k>0?x:132.829-x,h,u)
    t.b.quad('mural',p(63.46,.574),p(69.369,.574),p(69.369,3.716),p(63.46,3.716))
    box(66.424,3.873,u,6.308,.032,.1,led,'lit')
  }
  room(hallBack,2.364,10,.298,4.536,28.124,ceiling)
  box(72.348,2.153,10.5,.32,4.184,7.09,0xe0d6c6,'counter')
  for(const k of [-1,1]){
    for(let j=0;j<9;j++)box(72.103,2.298,10.5+k*(2.251+j*.154),.191,4.28,.081,oak,'timber')
    room(71.988,2.259,10.5+k*3.713,.263,4.31,.234,bronze)
    box(71.835,2.274,10.5+k*2.074,.033,3.886,.043,led,'lit')
  }
  box(72.004,2.514,10.5,.21,1.703,3.38,oak,'timber')
  detail('lobby',71.892,2.513,10.5,3.32,1.65)
  backwall(t)
}
export function concourse(t){
  indoorFinishes(t)
  t.room=(...args)=>t.box(...args,'indoor')
  slidingDoors(t)
  floor(t)
  ceilingGrid(t)
  walls(t)
  furnish(t)
}
