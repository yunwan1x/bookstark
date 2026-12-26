import {cell} from '../city/geom.js'
import {portCover} from './service-charge.js'
import {pumps} from './service-plan.js'
const ink=0x202830,trim=0x48525a,white=0xe1e2db,red=0xc4271f,green=0x196b51
const amber=0xf7b820,navy=0x174169,silver=0xa9afb2
// Match the two existing panel seams on the original rear quarter meshes.
// The cutout leans in at the top and follows the taper toward the tail.
function filler(t,car,side){
  const hatch=car.l<4.4
  const port=car.offset-side*(hatch?.8:.846)
  const z=car.s-car.l*.5+(hatch?.661:.994)
  const attached=t.mount(car)
  const q=(dx,h,dd)=>attached(port-side*dx,h+(hatch?.072:.055),z+dd)
  const edge=(y,d)=>hatch?.009-.62*y+.12*d-.25*Math.abs(y-.022):.001-.348*y+.048*d
  const rim=hatch?[[-.145,.021],[-.128,-.04],[-.083,-.073],[.119,-.076],
    [.149,-.048],[.151,-.022],[.124,.017],[.083,.063],[.049,.07],[-.117,.071]]:
    [[-.097,.039],[-.097,-.042],[-.077,-.072],[-.056,-.081],[.054,-.081],
    [.086,-.067],[.095,-.048],[.095,.046],[.075,.076],[.053,.081],[-.056,.081],[-.087,.065]]
  const face=(i,k=0)=>{
    const [d,y]=rim[i%rim.length]
    return q(edge(y,d)+k,.827+y,d).toArray()
  }
  const hub=q(.014,.827,0).toArray()
  for(let i=0;i<rim.length;i++){
    t.b.quad('solid',hub,face(i),face(i+1),hub,0x171c21)
    t.b.quad('solid',face(i),face(i,-.024),face(i+1,-.024),face(i+1),ink)
  }
  t.rod(q(-.053,.827,0),q(.047,.827,0),.063,ink,16,.058)
  t.rod(q(.047,.827,0),q(.055,.827,0),.052,silver,16)
  t.rod(q(.054,.827,0),q(.069,.827,0),.044,0x161b20,14)
  portCover(t,(u,y,r)=>q(r+edge(y-.809,-.1),y+.018,(hatch?-.012:.032)-u),
    car,hatch?.257:.18,hatch?.148:.161)
  return q
}
function nozzle(t,x,d,side,k,color,car){
  const {box,rod,hose}=t
  const p=(u,y,z)=>[x+u*side,y,d+k*z]
  box(x+side*.283,1.176,d+k*.416,.206,.464,.207,ink)
  box(x+side*.396,1.269,d+k*.416,.034,.101,.18,color)
  t.detail(color===green?'petrol95':color===red?'petrol92':'diesel',
    x+side*.417,1.268,d+k*.416,.171,.091,-side)
  const knots=[p(.158,2.526,.393),p(.193,2.421,.679),p(.234,1.733,.83)]
  if(car){
    const q=filler(t,car,side)
    rod(q(.061,.827,0),q(.193,.83,0),.028,silver,10)
    rod(q(.181,.83,0),q(.32,.792,0),.064,color,8,.051)
    rod(q(.31,.796,0),q(.384,.59,.016),.041,ink,8)
    rod(q(.223,.785,0),q(.334,.673,.008),.016,silver,5)
    hose([...knots,p(.482,.613,.843),p(.831,.216,.717),q(.526,.217,.041),q(.376,.593,.016)],.023,ink,23)
  }else{
    rod(p(.338,1.231,.416),p(.482,1.151,.416),.051,color,8)
    rod(p(.481,1.151,.416),p(.516,.927,.416),.037,color,7)
    rod(p(.394,1.077,.416),p(.51,1.002,.416),.014,silver,5)
    hose([...knots,p(.363,.69,.777),p(.455,.548,.573),p(.516,.927,.416)],.021,ink,16)
  }
}
function dispenser(t,x,d,i){
  const {box,detail,rod,shade}=t
  const color=i?red:navy,enamel=t.site.levelCourt?'enamel':'solid'
  shade(x,.254,d,1.57,2.917)
  box(x,.356,d,.812,.197,1.227,color)
  box(x,.831,d,.733,.824,1.147,white,enamel)
  box(x,1.481,d,.649,.847,1.135,ink,t.site.levelCourt?'insulator':'solid')
  box(x,1.912,d,.711,.116,1.147,white)
  box(x,1.712,d,.116,1.957,1.397,white)
  box(x,2.608,d,.758,.18,1.526,white)
  box(x,2.87,d,.81,.373,1.593,color,enamel)
  for(const side of [-1,1]){
    detail(i?'fuel':'diesel',x+side*.412,2.865,d,1.433,.351,-side)
    box(x+side*.326,1.48,d,.024,.712,1.035,trim)
    const car=i>0&&side===-1&&t.parked.find(v=>v.fuel&&Math.abs(v.s-1.24-d)<.45&&Math.abs(x+side*2.63-v.offset)<.15)
    const grade=!i?2:i===3?1:0
    t.reading(car?3+grade:grade,x+side*.345,1.604,d,.934,.451,-side)
    detail('receipt',x+side*.37,.886,d,.453,.254,-side)
    box(x+side*.379,.703,d,.031,.063,.281,ink)
    box(x+side*.342,1.246,d,.057,.238,.466,ink)
    detail('keypad',x+side*.374,1.247,d,.438,.219,-side)
    rod([x+side*.375,.745,d-.432],[x+side*.401,.745,d-.432],.062,amber,9)
    rod([x+side*.397,.745,d-.432],[x+side*.425,.745,d-.432],.044,red,8)
    detail('stop',x+side*.372,.592,d-.432,.196,.094,-side)
    const handles=!i?[navy,navy]:grade===1?[green,red]:[red,green]
    nozzle(t,x,d,side,-1,handles[0],car)
    nozzle(t,x,d,side,1,handles[1])
  }
}
function island(t,x,i){
  const {point,b,box,detail,rod,line,shade}=t
  box(x,.117,92,1.194,.256,20.896,0xb5b5ab,'masonry')
  for(const k of [-1,1]){
    const nose=92+k*10.448,d=92+k*4.94
    const arc=(n,y)=>point(x+.597*Math.cos(Math.PI*n/12),y,nose+k*.597*Math.sin(Math.PI*n/12))
    for(let j=0;j<12;j++){
      b.quad('solid',arc(j,0),arc(j+1,0),arc(j+1,.246),arc(j,.246),j%4<2?amber:ink)
      const c=point(x,.246,nose)
      b.quad('masonry',c,arc(j,.246),arc(j+1,.246),c,0xb5b5ab)
    }
    for(const q of [-1,1]){
      box(x+k*.599,.122,92+q*8.321,.018,.228,4.247,ink)
      for(let j=0;j<9;j++)box(x+k*.612,.122,92+q*(6.33+j*.493),.018,.228,.266,amber)
      const u=x+k*.416,z=92+q*10.321
      rod([u,.236,z],[u,.975,z],.066,amber,8)
      for(const h of [.414,.718])rod([u,h,z],[u,h+.113,z],.07,ink,8)
    }
    box(x,3.386,d,.67,6.624,.67,white,'alloy')
    box(x,.85,d,.81,1.467,.81,trim)
    box(x,2.249,d,.71,.348,.711,i?red:navy)
    for(const side of [-1,1])detail('quiet',x+.343*side,1.833,d,.621,.457,-side)
    box(x,4.568,d-.382,.637,.753,.119,trim)
    detail('island'+i,x,4.57,d-.451,.63,.745,0)
    shade(x,.251,d,1.863,1.933)
    dispenser(t,x,d-1.451,i)
    t.extinguisher(x,.246,d+1.193)
  }
  for(const k of [-1,1])rod([x-.426,.951,92+10.321*k],[x+.426,.951,92+10.321*k],.066,amber,8)
  for(const k of [-1,1])line(x,92+k*11.02,x,92+k*15.83,.139,white,.037)
  t.arrow(x+2.66,74.5)
}
function canopy({box,sign,detail}){
  box(57,6.891,92,24.24,1.053,27.676,0xd6d9d5,'alloy')
  // Recessed luminaires, cross beams and metal soffit seams.
  for(let i=0;i<18;i++)box(57,6.355,79.08+1.52*i,24.1,.034,.024,silver)
  for(const k of [-1,1]){
    const x=57+k*12.106,d=92+k*13.84
    box(57,7.115,d,24.325,1.176,.211,red)
    box(57,6.62,d-k*.01,24.372,.131,.263,0xf3b431)
    box(x,7.115,92,.211,1.176,27.68,red)
    box(x-k*.01,6.62,92,.262,.131,27.68,0xf3b431)
    box(57,6.209,92+k*4.94,23.94,.317,.386,silver,'alloy')
    box(56.99,6.39,92+k*13.84,24.28,.13,.193,white,'lit')
  }
  for(const [i,x] of pumps.entries()){
    box(x,6.271,92,.237,.174,27.57,white)
    for(let j=-2;j<=2;j++){
      const d=92+5.4*j
      box(x+2.134,6.288,d,1.015,.124,.613,trim)
      box(x+2.134,6.219,d,.912,.058,.494,0xfff8e9,'lit')
    }
    for(const side of [-1,1])box(x+side*.78,5.975,81.356,.039,.886,.039,trim)
    box(x,5.385,81.356,2.113,.864,.15,i?red:navy)
    detail('island'+i,x,5.386,81.269,2.106,.864,0)
  }
  sign(27,57,7.143,78.029,6.207,.974)
  sign(27,44.771,7.143,92,6.207,.974,1)
}
// The service counter faces the sheltered walkway. Staggered displays
// and shelves sit behind separate panes; there is no tree in the shop.
function shop(t){
  const {box,point,b,detail,panel,sign,bollard}=t
  box(74.79,2.451,90,7.977,4.882,24.02,0xe3ddd0,'masonry')
  box(74.34,.072,90,9.934,.149,24.61,0xc8bca8,'paving')
  for(let i=0;i<3;i++){
    const d=82+i*8
    panel(70.689,1.766,d,7.918,3.227,0xffffff,'shop',cell(i===1?0:1,2,4),1)
    box(70.382,3.743,d,.831,.793,7.995,0x464d52,'alloy')
    box(74.236,4.898,d,10.69,.739,8.02,red)
    box(69.136,4.476,d,.333,.103,7.942,0xf9dc8c,'lit')
    const X=70.131
    for(const j of [-2,0,2])box(X,1.822,d+j,.183,3.334,.089,silver,'alloy')
    for(const k of [-1,1]){
      box(X,1.805,d+k*3.943,.353,3.32,.313,white)
      const p=(z,y)=>point(X,y,d+k*z)
      b.quad('glass',p(0,.166),p(4,.166),p(4,3.391),p(0,3.391),0x417890)
      if(i===1)box(X-.128,1.333,d+k*.14,.06,.763,.051,silver,'alloy')
      else{
        box(70.351,.652,d+k*2,.392,.991,3.07,0xad9368,'timber')
        for(let j=0;j<9;j++)box(70.331,1.294,d+2*k+(j-4)*.304,.16,.291,.242,
          [0xb63623,0xd89031,0x457654][j%3])
      }
    }
    for(let j=0;j<3;j++)bollard(69.488,d-3.42+j*2.515,.1465)
    if(i===1)detail('cashier',69.958,3.753,d,4.911,.83)
    else sign(i?5:27,69.953,3.759,d,3.544,.804,1)
  }
  t.extinguisher(69.785,.148,84.643)
}
export function forecourt(t){
  const {box,sign,line,surface}=t
  // Flush concrete replacement patch, expansion joints and tyre paths.
  for(let i=0;i<16;i++){
    const d=76+i*2
    surface('apron',0xb3ae9f,[44,.019,d],[69.4,.019,d],[69.4,.019,d+2],[44,.019,d+2])
    if(i%2===0)line(44,d,69.4,d,.026,0x625e54,.028)
  }
  for(const [i,x] of pumps.entries()){
    line(x,76,x,108,.039,trim,.032)
    for(const k of [-1,1])line(x+k*1.218,79.728,x+k*1.218,104.291,.124,amber,.035)
    island(t,x,i)
  }
  canopy(t)
  box(44.31,5.416,69.382,2.927,10.812,.78,trim,'alloy')
  for(const [i,n] of [27,28,29,4].entries())sign(n,44.31,9.883-1.536*i,68.979,2.871,1.489)
  shop(t)
}
