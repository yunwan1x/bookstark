import {guideUV} from './roadside.js'
import {cargoYard} from './freight-yard.js'
import {contact} from './pavement.js'
import {cell,offset} from '../city/geom.js'
import {grass,planted} from './blocks.js'
import {photoUV} from './blocks-materials.js'

export const streetBoards=[
 ['西郊物流园','仓储配送　·　收货区'],['西郊产业园','园区入口　·　限速 20'],
 ['01 库','装卸作业区'],['02 库','冷链配送区'],['03 库','快件分拨区'],
 ['长青广场','购物中心　·　西门'],['P　商场停车场','←　入口　限速 10'],
 ['P　河滨停车场','入口　→　限速 10'],['P　小区停车场','←　住户车辆'],
 ['槐树胡同　↑','单向通行　限速 15'],['西郊加油站　↑','92　·　95　·　柴油'],
 ['明珠小学','接送临停区　→'],['滨河公园','亲水步道　·　西岸'],
 ['槐树里','前方尽头　请慢行']
]

function facade(b,p,side){
  const pt=(x,y,d)=>offset(p,x*side,y,d*side)
  const frame=(x,h,d)=>{
    const [X,y,z]=pt(x,h,d)
    return {x:X,y,z,yaw:p.yaw}
  }
  const slab=(x,y,d,w,h,l,color,mat='metal')=>b.cuboid(frame(x,y,d),w,h,l,color,mat)
  const wall=(x,y,d,w,h,texture,tint=0xffffff,uv)=>{
    const u=d+w/2,v=d-w/2
    b.quad('blockPhoto',pt(x,y,u),pt(x,y,v),pt(x,y+h,v),pt(x,y+h,u),tint,photoUV(texture,uv))
  }
  const sign=(index,x,y,d,w)=>b.plane('signs',frame(x,y,d),w,w/2,0xffffff,side*Math.PI/2,guideUV(index))
  return {pt,frame,slab,wall,sign}
}

function warehouse(b,p,side,i){
  const {pt,frame,slab,wall,sign}=facade(b,p,side)
  const trim=[0x335d60,0x813833,0x505b63,0x385170,0x847349,0x5b4b44][i+(side>0?0:3)]
  // Continuous paved delivery apron, sectional cladding and dock levelers.
  b.quad('stone',pt(8.35,.117,-31),pt(8.35,.117,31),pt(32,.11,31),pt(32,.11,-31),0xc2bdb2)
  // Enclose the rear yard with a masonry plinth and steel perimeter fence.
  // The gate openings are kept on the road side of each loading apron.
  for(const k of [-1,1]){
    slab(21,1.1,40*k,24,2.2,.33,0x969990,'stone')
    slab(21,2.2,40*k,24,.16,.43,trim)
    for(let j=0;j<6;j++){
      slab(9+j*4,1.28,40*k,.38,2.56,.41,0xc0bfb2,'stone')
      slab(14+j*5,1.13,29.54*k,.28,2.27,.27,0x56606a)
      planted(b,rack(16+j*5,35*k),j%5)
    }
    for(const y of [.37,1.13,2])slab(26,y,29.54*k,25,.08,.11,0x727c80)
    slab(43,2.83,34*k,11,5.66,8.27,0x777d79,'stone')
    for(let j=0;j<8;j++)slab(21+j*3.3,5.57,29.02*k,.26,10.97,.25,0x718089)
  }
  function rack(x,d){
    const [u,y,z]=pt(x,.08,d)
    return {x:u,y,z,yaw:p.yaw}
  }
  slab(33,5.65,0,27,11.3,58,0xa0aab0,'stone')
  slab(33,11.5,0,29,.44,59,trim)
  slab(19.31,9.8,0,.47,1.2,58.2,trim)
  for(let d=-28;d<=28;d+=8){
    wall(19.43,.15,d,7.94,9,'plaster',0xbec5ca)
    wall(19.38,6.5,d,7.83,2.15,'towers',0xcddae1,cell(2,2))
    for(let j=-4;j<4;j++)slab(19.36,5,d+j,.15,8,.055,0xb8c0c3)
  }
  for(let j=-2;j<=2;j++){
    const d=j*10
    contact(b,frame(16.95,0,d),4.7,6.1,.135,.79)
    slab(18.58,.54,d,2.15,1.02,7.7,0xbcb6a6,'stone')
    slab(19.23,3.25,d,.32,4.76,4.87,0x313e45)
    const open=(j+side+i)%4===0?7:0
    for(let k=open;k<13;k++)slab(19,1.24+k*.306,d,.12,.288,4.39,open?0x6d7673:0x849396)
    if(open)for(let n=0;n<3;n++){
      for(let h=0;h<=n%2;h++)slab(18.22,1.44+.78*h,d+1.21*(n-1),1.14,.75,1.17,n?0x9a7954:0xbc935f,'teak')
      slab(18.22,1.11,d+1.21*(n-1),1.28,.16,1.22,0x85604c,'teak')
    }
    for(const u of [-1,1]){
      slab(18.9,3.42,d+2.35*u,.25,4.64,.16,0x404951,'rubber')
      slab(17.46,.81,d+1.49*u,.19,.6,.18,0x333735,'rubber')
      for(let k=0;k<6;k++)slab(16.8,.24+.15*k,d+3*u,.22,.15,.22,k%2?0xfac414:0x312e2b)
    }
    slab(12.36,.128,d-4,7.95,.01,.12,0xf7f1cd,'paint')
  }
  slab(17.65,5.86,0,4.6,.29,57,trim)
  slab(15.38,5.75,0,.19,.28,57,0xe5daaf)
  sign(28+i,18.94,8.25,0,5.67)
  sign(i?27:26,18.93,8.16,16,7.45)
}
function shopping(b,p){
  const {pt,slab,wall,sign,frame}=facade(b,p,-1)
  slab(27,8.1,0,21,16.2,98,0xcfc6b7,'stone')
  b.quad('stone',pt(8,.116,-50),pt(8,.116,50),pt(23,.112,50),pt(23,.112,-50),0xc2bdb3)
  // Each shop spans a *pair* of columns in the photo atlas. The middle
  // bank is the recessed west entrance, with a view into the lobby.
  const stores=[7,6,3,2,4,0,5,1,3]
  const glass=(x,d,w,y,h)=>{
    const a=d+w/2,z=d-w/2
    b.quad('entryGlass',pt(x,y,a),pt(x,y,z),pt(x,y+h,z),pt(x,y+h,a),0xc4d6de)
  }
  for(let j=-4;j<=4;j++){
    const d=j*10.8
    wall(16.38,.23,d,10.68,14.9,'towers',0xe3ecf3,cell(1,2))
    const store=stores[j+4]
    wall(16.24,.22,d,10.62,4.32,'shop',0xb6b3ad,cell(store,2,4))
    if(j!==0){
      const sign=store+(j>0?8:0)
      slab(15.977,4.05,d,.58,.93,10.69,0x3a4041)
      wall(15.667,3.646,d,3.418,.82,'fascia',0xf6f1e4,cell(sign,4,10,.004))
      glass(15.93,d,10.53,.23,3.36)
      slab(15.86,.22,d,.52,.23,10.56,0x6b6763,'stone')
      for(const offset of [-4.97,-2.91,-1.49,0,1.49,2.91,4.97])
        slab(15.93,1.911,d+offset,.217,3.42,.071,0x424544)
      for(const side of [-1,1]){
        slab(15.79,1.43,d+side*.168,.079,.974,.042,0xb4a384)
        slab(11.63,.47,d+side*3.83,1.17,.73,2.48,0x78756a,'stone')
        const pos=frame(11.63,.818,d+side*3.83)
        for(const k of [-1,0,1])grass(b,pos,.69*k,0,k===0?1.25:.89,k===0?14:6)
        contact(b,frame(11.63,0,d+side*3.83),1.37,2.32,.127,.79)
      }
    }
    contact(b,frame(14,0,d),4.54,8.57,.126,.59)
    for(const k of [-1,1])slab(13.6,4.54,d+k*3.1,5.89,.072,.18,0xded4bc,'lamps')
    for(let k=-2;k<=2;k++)slab(13.6,4.539,d+2.105*k,5.83,.056,.059,0x494641)
    slab(10.54,4.988,d,.33,.233,10.8,0x998769)
    for(let i=0;i<3;i++)slab(15.96,7.8,d+3.6*i-5.4,.47,15.48,.19,0xd0cbc3)
    slab(15.9,13.92,d,1,1.82,10.79,j%2?0xe8dfc9:0x968373,'stone')
    for(const h of [4.76,8.75,12.74])slab(15.7,h,d,1.97,.22,10.8,0xd2d4cf)
    slab(13.6,4.76,d,6,.38,10.8,0x61655d)
    slab(10.58,4.76,d,.13,.14,10.8,0xffe5b9,'lamps')
    if(j!==0){
      slab(11.63,2.38,d,.49,4.69,.49,0xc6c2ad,'stone')
      slab(11.63,.473,d,.58,.742,.58,0x605d59,'stone')
      slab(11.63,4.32,d,.71,.81,.71,0x676758)
    }
  }
  slab(15.35,10.2,0,.87,8.2,19,0x183d43,'enamel')
  sign(31,14.89,10.2,0,13.42)
  slab(14.31,2.64,0,3.55,4.36,9.62,0x33414a)
  wall(12.51,.2,0,8.98,4.23,'shop',0xece2d2,cell(4,2,4))
  glass(12.28,0,8.99,.22,4.23)
  for(let i=-3;i<=3;i++)slab(12.23,2.286,i*1.49,.16,4.38,.09,0x655e52)
  slab(12.23,3.382,0,.28,.413,9.179,0x474d4b)
  for(const k of [-1,1]){
    slab(12.06,1.469,k*.157,.086,1.221,.06,0xb6a57e)
    slab(12.194,1.147,k*2.19,.02,.071,4.34,0xab935f)
  }
  slab(11.425,.126,0,1.31,.013,4.86,0x414344,'rubber')
  for(const k of [-2,-1,0,1,2])slab(10,.51,2.24*k,.22,.91,.22,0x878782)
}

// All station windows are emitted once, by the slice containing the centre.
export function landmarks(b,r,a,z){
  const inside=d=>a<=d&&d<z
  if(r.id==='depot')for(const [i,d] of [69,173,277].entries()){
    if(inside(d))for(const side of [-1,1])warehouse(b,r.pose(d),side,i)
  }
  if(r.id==='depot')for(const [i,d] of [121,225].entries()){
    if(inside(d))for(const side of [-1,1])cargoYard(b,r.pose(d),side,i)
  }
  if(r.id==='mall'&&inside(311))shopping(b,r.pose(311))
  if(r.oneWay&&r.kind==='alley'&&inside(r.length-23)){
    const p=r.pose(r.length-23,3.31)
    const pos=y=>({...p,y,yaw:p.yaw+Math.PI})
    b.cuboid(pos(1.67),.074,3.34,.074,0x727a80,'metal')
    b.cuboid(pos(2.86),.81,.81,.07,0xb42219,'enamel')
    b.cuboid(pos(2.86),.62,.14,.086,0xf7f7e9)
  }
}
