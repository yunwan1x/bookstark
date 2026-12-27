// All additional fittings share the road slice's existing material batches.
// The mast centre is the actual walk collision registered by configureStreets.
import {cell,label,offset} from '../city/geom.js'
import {plates} from '../city/signs.js'
import {lampType,postedSpeeds} from './streets.js'

export const guideUV=i=>cell(i,4,12,.003)
export function roadSigns(c,art){
  // Last two rows on the directional sheet. Leave a transparent gutter
  // around the roundels and use the original school/crossing symbols.
  for(const [i,speed] of postedSpeeds.entries()){
    const x=i*256+128
    c.fillStyle='#b52225';c.beginPath();c.arc(x,2688,123,0,2*Math.PI);c.fill()
    c.fillStyle='#f4f2e9';c.beginPath();c.arc(x,2688,101,0,2*Math.PI);c.fill()
    label(c,String(speed),x,2693,133,'#222528',174,800)
  }
  const icon=(id,x,y,w,h)=>{
    const {x:u,y:v}=plates[id],a=art.width/8,b=art.height/8
    c.drawImage(art,u*a+1,v*b+1,a-2,b-2,x,y,w,h)
  }
  for(const [i,[name,sub]] of [
    ['学校区域','减速慢行'],['人行横道','注意礼让'],['前方公交站','注意进出车辆'],['前方路口','注意信号灯']
  ].entries()){
    c.save();c.translate(i*512,2816)
    c.fillStyle=i<2?'#eace44':'#145389';c.fillRect(0,0,512,256)
    const ink=i<2?'#252b2e':'#f3f5f1'
    c.lineWidth=6;c.strokeStyle=ink;c.beginPath();c.roundRect(9,9,494,238,17);c.stroke()
    const x=i===2?256:358
    if(i!==2)icon(['S117','S116',null,'S123'][i],26,43,190,169)
    label(c,name,x,94,i===2?77:65,ink,i===2?450:258,800)
    label(c,sub,x,171,i===2?48:46,ink,i===2?429:250,600)
    c.restore()
  }
}
const turn=Math.PI*2
const trim=0x50595d,steel=0xa6aba8
// Form the rising arm from continuous chamfered sections. The faces meet
// along the bend, without the gaps between a set of rotated boxes.
function arm(b,p,points,r,tint){
  let prev
  for(let i=0;i<points.length;i++){
    const [x,y]=points[i],a=points[Math.max(i-1,0)],z=points[Math.min(i+1,points.length-1)]
    const angle=Math.atan2(z[1]-a[1],z[0]-a[0])
    const dx=Math.sin(angle)*r,dy=-Math.cos(angle)*r
    const v=[offset(p,x+dx,y+dy,-r),offset(p,x-dx,y-dy,-r),
      offset(p,x-dx,y-dy,r),offset(p,x+dx,y+dy,r)]
    if(prev)for(let k=0;k<4;k++)b.quad('metal',prev[k],prev[(k+1)%4],v[(k+1)%4],v[k],tint)
    prev=v
  }
}
function mast(b,p,h,wide){
  const ring=(y,r)=>Array.from({length:6},(_,i)=>offset(p,r*Math.cos(i*turn/6),y,r*Math.sin(i*turn/6)))
  const low=ring(.89,wide?.119:.09),high=ring(h,wide?.078:.059)
  for(let i=0;i<6;i++)b.quad('metal',low[i],low[(i+1)%6],high[(i+1)%6],high[i],steel)
}
export function streetLamp(b,p,side,road,s){
  const small=road.kind==='alley',express=road.kind==='highway'
  const option=lampType(road,s,side),h=small?5.8:express?10.6:9.25
  const f=side>0?p:{...p,yaw:p.yaw+Math.PI}
  const pos=(x,y,z=0)=>{
    const [u,v,t]=offset(f,x,y,z)
    return {x:u,y:v,z:t,yaw:f.yaw}
  }
  const slab=(x,y,z,w,r,l,c,m='metal')=>b.cuboid(pos(x,y,z),w,r,l,c,m)
  mast(b,f,h,!!option?.camera)
  slab(0,.22,0,.34,.24,.34,0x898b82,'stone')
  slab(0,.63,0,.22,.79,.22,trim)
  if(!express){
    slab(0,.375,0,.292,.067,.292,0x737b79)
    slab(-.113,.753,0,.014,.362,.126,0x818784,'enamel')
    slab(0,1.002,0,.234,.046,.234,0xc7b056,'foil')
  }
  const span=small?1.37:express?3.33:2.72
  arm(b,f,[[0,h-.51],[-.16,h-.22],[-.48,h-.058],[-span+.3,h+.09]],.049,steel)
  const housing=small?.67:1.04
  slab(-span,h+.082,0,housing,.097,.377,0x576064,'enamel')
  slab(-span-.052,h+.012,0,housing*.76,.047,.316,0xffefd3,'lamps')
  if(!express){
    // A small optical halo centred on the LED lens. The existing
    // additive streetlight batch is invisible while the lamps are off.
    const glow=(u,v)=>offset(f,-span+u,h-.036+v,-.204)
    b.quad('pool',glow(-1.18,-.76),glow(1.18,-.76),glow(1.18,.76),glow(-1.18,.76),0xfff5de)
  }
  if(!option)return
  if(option.camera){
    // Keep the cantilever above the full vehicle envelope. The cameras
    // and separate illuminators are centred over the two incoming lanes.
    const span=road.edge(s,side)+.37
    const beam=span-road.width*.125+.53
    arm(b,f,[[0,5.82],[-beam,5.82]],.092,0x899596)
    arm(b,f,[[0,7.12],[-beam*.68,5.82]],.037,steel)
    for(const y of [5.79,6.03,7.08])slab(0,y,0,.276,.112,.276,trim)
    for(const lane of [.125,.375]){
      const x=lane*road.width-span
      slab(x,5.6,0,.092,.389,.1,trim)
      slab(x,5.376,-.08,.276,.197,.524,0xdee2df,'enamel')
      slab(x,5.391,-.347,.221,.148,.033,0x202629,'enamel')
      slab(x,5.488,-.143,.302,.029,.61,0xe9ecde)
      slab(x+.55,5.652,-.06,.363,.319,.136,trim)
      slab(x+.55,5.645,-.136,.312,.23,.019,0xb2bab6,'foil')
    }
  }else if(option.notice!==undefined){
    const x=-1.85,w=3.1,y=6.24
    slab(x,y,0,w+.064,w/2+.064,.116,0x717974)
    for(const k of [-.49,.49])slab(-1.73,y+k,.127,3.72,.105,.115,steel)
    b.plane('signs',pos(x,y,-.067),w,w/2,0xffffff,0,guideUV(44+option.notice))
  }else{
    // The reverse face is bare aluminium. Match the actual diameter of
    // the round area of the printed atlas, excluding the transparent bleed.
    const x=option.overhead?-2.12:.16,y=option.overhead?5.86:3.24
    if(option.overhead){
      slab(x/2,y,0,-x+.19,.115,.127,steel)
      slab(x,y,-.043,.085,.63,.073,trim)
      arm(b,f,[[0,y+.83],[x+.15,y]],.041,steel)
    }
    const point=a=>offset(f,x+.44*Math.cos(a),y+.44*Math.sin(a),-.168)
    for(let i=0;i<8;i++){
      const a=i*Math.PI/8,t=a+Math.PI/8
      b.quad('metal',point(a),point(t),point(-t),point(-a),0x919693)
    }
    b.plane('signs',pos(x,y,-.186),.93,.93,0xffffff,0,cell(80+option.speed,8,12,.0014))
    for(const k of [-.185,.185])slab(option.overhead?x:.115,y+k,-.123,.614,.046,.073,steel)
  }
}
