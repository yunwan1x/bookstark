import * as T from 'three'
import {trafficPaint} from './highway-sim.js'
import {chargeTail} from './service-plan.js'
const dark=0x202930,steel=0x596369,white=0xe2e5e3,green=0x0e755e,yellow=0xeeb525
// A folded sheet with a pin at the edge of the recessed socket.
export function portCover({rod,b},plug,car,u=.199,v=.217){
  // The body shader includes a cool sky reflection. Approximate its fill
  // on these six little hinged parts in the shared scenery batch.
  const paint=new T.Color(trafficPaint(car.id)).lerp(new T.Color(0xb6c7da),.225).getHex()
  const r=.034
  const corners=[[0,r],[r,0],[u-r,0],[u,r],[u,v-r],[u-r,v],[r,v],[0,v-r]]
  const face=(l,h,a)=>plug(.112+l*.288+a,.809+h-v/2,.025+l).toArray()
  const rim=a=>corners.map(([l,h])=>face(l,h,a))
  const inside=rim(0),outside=rim(.011)
  for(const side of [inside,outside]){
    for(let j=1;j<7;j+=2)b.quad('solid',side[0],side[j],side[j+1],side[j+2],side===inside?dark:paint)
  }
  for(let i=0;i<8;i++){
    const j=(i+1)%8
    b.quad('solid',inside[i],inside[j],outside[j],outside[i],dark)
  }
  for(const a of [-1,1]){
    const h=.809+a*v*.222
    rod(plug(.083,h,.023),plug(.114,h,.034),.013,steel,7)
    rod(plug(.112,h-.024,.026),plug(.112,h+.024,.026),.012,dark,7)
  }
}
function lead(t,d,car,k){
  const {box,rod,hose}=t
  const at=(x,h,z)=>[x,h,d+k*z]
  box(45.426,1.184,d+k*.426,.299,.468,.064,dark,t.site.levelCourt?'insulator':'solid')
  rod(at(45.697,1.059,.405),at(45.697,1.059,.504),.045,steel,8)
  const start=[at(45.697,1.059,.495),at(45.68,.876,.617),at(45.548,.544,.751)]
  if(!car){
    hose([...start,at(45.276,.429,.737),at(45.169,.61,.605),at(45.166,.956,.555)],.021,dark)
    rod(at(45.166,.933,.555),at(45.248,1.197,.55),.043,dark,8,.054)
    rod(at(45.237,1.183,.55),at(45.38,1.265,.446),.069,white,9)
    rod(at(45.249,1.187,.552),at(45.287,1.21,.527),.074,green,8)
    return
  }
  const wall=car.w*.474,x=chargeTail-car.l*.149
  const attached=t.mount(car)
  const plug=(dx,h,z)=>attached(...at(x+dx,h,z+wall))
  // Round gasket, open cover, collar, strain relief and the angled grip.
  rod(plug(0,.809,-.116),plug(0,.809,.056),.116,0x171c21,12)
  rod(plug(0,.809,.055),plug(0,.809,.073),.093,steel,10)
  portCover(t,plug,car)
  rod(plug(0,.809,.067),plug(0,.809,.199),.071,white,10,.066)
  rod(plug(0,.809,.137),plug(0,.809,.177),.073,green,10)
  rod(plug(0,.809,.186),plug(0,.67,.235),.065,dark,9,.039)
  rod(plug(0,.682,.232),plug(.019,.551,.285),.042,steel,9,.03)
  hose([...start,at(45.16,.216,1.042),at(44.85,.137,1.219),at(44.386,.199,1.257),
    plug(.05,.378,.341),plug(.019,.554,.285)],.021,dark,23)
}
function pedestal(t,d,i,car){
  const {shade,box,detail,rod,number}=t
  shade(45.62,.027,d,1.83,2.061)
  box(45.681,.135,d,.914,.27,1.146,steel,'masonry')
  box(45.615,.313,d,.706,.141,.956,dark,t.site.levelCourt?'insulator':'solid')
  box(45.616,1.169,d,.675,1.761,.85,white,t.site.levelCourt?'enamel':'solid')
  box(45.603,2.082,d,.739,.08,.899,0xc6cacb,'alloy')
  box(45.594,2.034,d,.694,.034,.88,dark)
  box(45.273,1.52,d,.065,.93,.744,dark,t.site.levelCourt?'insulator':'solid')
  box(45.229,1.645,d,.044,.395,.626,0x081117)
  t.reading(car?6+[2,4,7,9].indexOf(i):5,45.203,1.645,d,.582,.329)
  box(45.221,1.326,d,.058,.139,.222,0x424c50)
  box(45.183,1.338,d,.023,.032,.152,0x0c1019)
  rod([45.231,1.328,d+.252],[45.191,1.328,d+.252],.059,yellow,9)
  rod([45.19,1.328,d+.252],[45.156,1.328,d+.252],.041,0xcd3022,9)
  box(45.219,1.167,d,.047,.043,.561,car?0x53e69b:0x68b1e8,'canopyLight')
  number(i,45.266,.881,d)
  detail('phase',45.268,.594,d,.492,.203)
  for(let j=0;j<6;j++)box(45.96,.551+.042*j,d,.031,.018,.743,steel)
  box(45.949,1.63,d,.037,.417,.684,0xb7c2c2)
  number(i,45.972,1.630,d,-1)
  for(const k of [-1,1])lead(t,d,k>0&&car,k)
}
function EVmark({line,surface},d){
  // Stencilled plug outline and a lightning bolt.
  const stripe=(x,a,y,z,w=.062)=>line(x,d+a,y,d+z,w,0xebefe5,.023)
  for(const k of [-1,1]){
    stripe(41.15,k*.508,42.149,k*.508,.078)
    stripe(42.148,k*.219,42.499,k*.219,.098)
    stripe(41.15,k*.499,40.87,k*.207,.082)
  }
  stripe(42.15,-.55,42.15,.55,.079)
  stripe(40.87,-.21,40.87,.21,.088)
  stripe(40.87,0,40.56,0,.1)
  const p=(x,z)=>[x,.025,d+z]
  const a=p(41.426,.026),z=p(41.618,-.018)
  surface('paint',white,p(42.018,-.186),p(41.454,-.236),a,z)
  surface('paint',white,a,p(41.047,.231),p(41.633,.208),z)
}
// Each cabling bay shares its pedestal's identifier and pilot colour.
// The shallow fascia is readable from the car park aisle at either end.
function bayIndicator(t,d,i,car){
  const {box,number}=t
  const pilot=car?0x53e69b:0x68b1e8
  box(39.943,3.818,d,.167,.544,.584,dark)
  box(39.851,3.818,d,.049,.525,.539,0x172a2a)
  number(i,39.822,3.817,d,1,2.13)
  for(const k of [-1,1]){
    box(39.855,3.797,d+k*.631,.081,.144,.603,dark)
    box(39.809,3.797,d+k*.631,.023,.082,.511,pilot,'canopyLight')
  }
}
export function charging(t,mid){
  const {line,box,sign,bollard,rod,shade}=t
  for(let j=-2;j<=2;j++){
    const d=mid+j*3.28,i=(mid<0?0:5)+j+2
    const car=t.parked.find(v=>v.charging&&Math.abs(v.s-d)<.08)
    line(42.854,d-1.622,42.854,d+1.622,6.276,0x267969,.009)
    line(39.72,d-1.64,45.95,d-1.64,.133)
    line(39.72,d-1.64,39.72,d+1.64,.084)
    EVmark(t,d)
    for(const k of [-1,1]){
      const z=d+k*.795
      shade(44.317,.015,z,.558,1.196)
      box(44.317,.069,z,.193,.139,.647,dark)
      for(const u of [-1,1])box(44.319,.111,z+u*.179,.201,.068,.157,yellow)
    }
    pedestal(t,d,i,car)
    bayIndicator(t,d,i,car)
  }
  line(39.72,mid+8.2,45.95,mid+8.2)
  // A shallow slotted drain catches run-off along the aisle.
  line(39.478,mid-8.188,39.478,mid+8.188,.2,steel,.014)
  for(let j=0;j<146;j++){
    const d=mid-8.117+j*.112
    line(39.41,d,39.546,d,.041,dark,.019)
  }
  for(const k of [-1,1]){
    const d=mid+k*8.19
    box(45.3,1.984,d,.269,3.98,.258,steel,'alloy')
    box(45.31,.32,d,.523,.64,.48,steel)
    for(let j=0;j<3;j++)box(45.31,.119+j*.196,d,.528,.091,.487,yellow)
    bollard(44.714,d,.01)
    box(45.113,2.208,d,.118,.468,.867,steel)
    t.detail('fast',45.049,2.207,d,.841,.437)
    rod([45.27,2.309,d],[42.152,3.652,d],.077,steel,7)
    shade(45.23,.022,d,1.091,1.457)
  }
  t.extinguisher(45.69,.014,mid-8.988)
  // Cable trays meet the support posts and the cross-beams. Narrow
  // gutters break up the long, otherwise continuous green flashing.
  for(const x of [44.74,45.15])box(x,3.524,mid,.079,.116,16.43,steel,'alloy')
  for(const z of [-8.19,8.19])box(44.943,3.499,mid+z,.841,.082,.11,dark)
  box(39.914,4.102,mid,.198,.066,17.316,0xc2c5bc,'alloy')
  box(39.921,3.492,mid,.154,.069,17.288,dark)
  box(43.2,3.85,mid,6.416,.318,17.24,steel,'alloy')
  box(39.964,3.806,mid,.194,.57,17.32,green)
  for(let i=-2;i<=2;i++){
    box(43.226,3.634,mid+i*3.28,5.9,.125,.134,0xc3cdce)
    box(42.371,3.54,mid+i*3.28,2.117,.076,.166,0xffefce,'canopyLight')
  }
  for(let i=0;i<6;i++){
    const d=mid+(i-2.5)*2.81
    box(43.2,4.013,d,6.11,.056,2.75,0x374f62)
    for(let j=1;j<6;j++)box(40.134+1.02*j,4.041,d,.022,.019,2.735,0x92a1ac)
  }
  for(const side of [-1,1])sign(3,39.853,3.809,mid+side*1.64,1.372,.374,1)
  box(43.2,3.83,mid-8.628,6.387,.922,.219,green)
  sign(3,43.2,3.811,mid-8.741,4.01,.826)
}
