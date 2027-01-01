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
    hose([...knots,p(.342,.967,.816),p(.397,.649,.752),
      p(.461,.565,.608),p(.505,.654,.482),p(.516,.927,.416)],.022,ink,20)
  }
}
// Bent sheet steel around the pump, with a rolled lip above the base.
// All vertices are projected onto the local road before batching.
function casing(t,x,y,d,w,h,l,colour,material){
  const a=w*.5,z=l*.5,r=.057
  const ring=(level,inset)=>[[a-r,z],[a,z-r],[a,r-z],[a-r,-z],[r-a,-z],
    [-a,r-z],[-a,z-r],[r-a,z]].map(([u,v])=>
      t.point(x+u-Math.sign(u)*inset,level,d+v-Math.sign(v)*inset))
  const bot=ring(y-h*.5,0),rim=ring(y+h*.5-.028,0),top=ring(y+h*.5,.019)
  const centre=t.point(x,y+h*.5,d),under=t.point(x,y-h*.5,d)
  for(let i=0;i<8;i++){
    const j=(i+1)%8
    t.b.quad(material,bot[i],bot[j],rim[j],rim[i],colour)
    t.b.quad(material,rim[i],rim[j],top[j],top[i],colour)
    t.b.quad(material,top[i],top[j],centre,centre,colour)
    t.b.quad(material,bot[j],bot[i],under,under,trim)
  }
}

function accessPanel(t,x,d,side){
  const {box,rod,point,b}=t
  const panel=(u,h,z,w,l,tint)=>{
    const p=(v,y)=>point(x+u*side,h+y,d+z+v)
    b.quad('solid',p(-w/2,-l/2),p(w/2,-l/2),p(w/2,l/2),p(-w/2,l/2),tint)
  }
  panel(.368,.793,0,1.022,.677,trim)
  panel(.369,.791,0,1.003,.65,0xbdbeb6)
  for(let j=0;j<5;j++)panel(.371,.515+j*.029,.084,.545,.014,0x454b49)
  for(const k of [-1,1]){
    box(x+side*.376,.788,d+k*.488,.036,.092,.024,0x747572)
    rod([x+side*.372,.987,d+k*.321],[x+side*.392,.987,d+k*.321],.018,trim,6)
  }
  // Hood over the LCD, metal return under the card reader, hose swivel.
  box(x+side*.353,1.868,d,.13,.053,1.101,0x303737)
  box(x+side*.385,1.137,d,.21,.036,.508,trim,'alloy')
  for(const k of [-1,1]){
    const u=x+side*.158
    rod([u,2.447,d+k*.397],[u,2.54,d+k*.397],.062,trim,7)
    rod([u,2.453,d+k*.415],[u,2.431,d+k*.558],.038,silver,7)
    box(x+side*.069,2.237,d+k*.57,.058,.57,.088,0x657172,'alloy')
  }
}

function dispenser(t,x,d,i){
  const {box,detail,rod,shade}=t
  const color=i?red:navy,enamel=t.site.levelCourt?'enamel':'solid'
  shade(x,.254,d,1.57,2.917)
  casing(t,x,.311,d,.854,.133,1.27,0x303032,'alloy')
  casing(t,x,.413,d,.812,.134,1.227,color,enamel)
  casing(t,x,.831,d,.733,.824,1.147,0xbfbeb6,enamel)
  box(x,1.481,d,.649,.847,1.135,ink,t.site.levelCourt?'insulator':'solid')
  box(x,1.912,d,.711,.116,1.147,white)
  box(x,1.712,d,.116,1.957,1.397,0x9da09e,enamel)
  for(const k of [-1,1]){
    box(x,1.521,d+k*.699,.171,2.12,.062,trim,'alloy')
    box(x,.542,d+k*.698,.18,.24,.067,ink)
    box(x+k*.072,2.223,d,.026,.553,1.066,0x69777a,'alloy')
  }
  casing(t,x,2.606,d,.758,.18,1.526,0xbcbeb8,enamel)
  box(x,2.703,d,.79,.047,1.563,ink)
  for(const k of [-1,1])box(x+k*.278,2.509,d,.106,.025,.714,0xffebbf,'canopyLight')
  casing(t,x,2.90,d,.81,.372,1.593,color,enamel)
  for(const side of [-1,1]){
    accessPanel(t,x,d,side)
    detail(i?'fuel':'diesel',x+side*.412,2.897,d,1.433,.311,-side)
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
  box(x,.117,92,1.194,.256,20.896,0x888782,'masonry')
  for(const side of [-1,1]){
    const u=x+side*.558
    box(u,.246,92,.071,.012,20.863,0x676456,'alloy')
  }
  for(let j=-4;j<=4;j++)box(x,.246,92+j*2.21,1.112,.009,.018,0x454441)
  for(const k of [-1,1]){
    const nose=92+k*10.448,d=92+k*4.94
    const arc=(n,y)=>point(x+.597*Math.cos(Math.PI*n/12),y,nose+k*.597*Math.sin(Math.PI*n/12))
    for(let j=0;j<12;j++){
      b.quad('solid',arc(j,0),arc(j+1,0),arc(j+1,.246),arc(j,.246),j%4<2?amber:ink)
      const c=point(x,.246,nose)
      b.quad('masonry',c,arc(j,.246),arc(j+1,.246),c,0x888782)
    }
    for(const q of [-1,1]){
      box(x+k*.599,.122,92+q*8.321,.018,.228,4.247,ink)
      for(let j=0;j<9;j++)box(x+k*.612,.122,92+q*(6.33+j*.493),.018,.228,.266,amber)
      const u=x+k*.416,z=92+q*10.321
      box(u,.284,z,.227,.066,.221,trim,'alloy')
      shade(u,.253,z,.53,.52)
      rod([u,.236,z],[u,.975,z],.066,amber,8)
      for(const h of [.414,.718])rod([u,h,z],[u,h+.113,z],.07,ink,8)
    }
    box(x,3.386,d,.67,6.624,.67,0xb5b5ad,'alloy')
    box(x,5.915,d,.94,.303,.94,0x606669,'alloy')
    box(x,5.742,d,.81,.062,.81,trim)
    for(const side of [-1,1]){
      for(const q of [-1,1])box(x+side*.322,3.62,d+q*.323,.046,4.32,.046,0x767b7b,'alloy')
      box(x+side*.106,4.127,d+.345,.039,3.31,.045,0x888a84)
    }
    for(const h of [.32,1.54])box(x,h,d,.844,.078,.844,ink)
    box(x,1.32,d,.834,.082,.834,0xb49d62)
    box(x,.85,d,.81,1.467,.81,trim,'alloy')
    box(x,2.249,d,.71,.348,.711,i?red:navy,t.site.levelCourt?'enamel':'solid')
    for(const side of [-1,1])detail('quiet',x+.343*side,1.833,d,.621,.457,-side)
    box(x,4.568,d-.382,.718,.827,.119,trim)
    for(const h of [3.21,5.44])box(x,h,d,.691,.028,.691,0x707573)
    detail('island'+i,x,4.57,d-.451,.63,.745,0)
    shade(x,.251,d,1.863,1.933)
    dispenser(t,x,d-1.451,i)
    t.extinguisher(x,.246,d+1.193)
  }
  for(const k of [-1,1])rod([x-.426,.951,92+10.321*k],[x+.426,.951,92+10.321*k],.066,amber,8)
  for(const k of [-1,1])line(x,92+k*11.02,x,92+k*15.83,.139,white,.037)
  t.arrow(x+2.66,74.5)
}
function canopy({box,roofBox,sign,detail,site,b,point}){
  const fascia=site.levelCourt?'enamel':'solid'
  roofBox(57,6.891,92,24.24,1.053,27.676,0x9c9f9c)
  // Fine longitudinal soffit joints are strips, not closed boxes.
  for(let i=0;i<37;i++){
    const x=45.12+i*.66
    const p=(u,d)=>point(x+u,6.356,d)
    b.quad('solid',p(0,78.27),p(.018,78.27),p(.018,105.73),p(0,105.73),0x595c58)
  }
  // Recessed luminaires, cross beams and metal soffit seams.
  for(let i=0;i<18;i++)box(57,6.355,79.08+1.52*i,24.1,.034,.024,0x666663)
  for(const k of [-1,1]){
    const x=57+k*12.106,d=92+k*13.84
    box(57,7.115,d,24.325,1.176,.211,0xa81e16,fascia)
    box(57,7.699,d,24.41,.087,.293,trim,'alloy')
    box(57,6.497,d,24.37,.088,.31,ink,'alloy')
    for(let j=-5;j<=5;j++){
      if(Math.abs(j)<2)continue
      box(57+2.2*j,7.148,d+k*.11,.024,.961,.014,0x781914)
    }
    box(57,6.62,d-k*.01,24.372,.131,.263,0xf3b431)
    box(x,7.115,92,.211,1.176,27.68,0xa81e16,fascia)
    box(x,7.699,92,.293,.087,27.68,trim,'alloy')
    box(x-k*.01,6.62,92,.262,.131,27.68,0xf3b431)
    box(57,6.209,92+k*4.94,23.94,.317,.386,silver,'alloy')
    box(56.99,6.39,92+k*13.84,24.28,.13,.193,white,'canopyLight')
  }
  for(const [i,x] of pumps.entries()){
    box(x,6.271,92,.237,.174,27.57,0x939490,'alloy')
    box(x+.437,6.283,92,.127,.107,27.57,0x636765,'alloy')
    for(const k of [-1,1]){
      const d=92+4.94*k
      const p=(u,v)=>point(x+u,6.345,d+v)
      b.quad('shade',p(-2,-2.5),p(2,-2.5),p(2,2.5),p(-2,2.5))
    }
    for(let j=-2;j<=2;j++){
      const d=92+5.4*j
      box(x+2.134,6.301,d,1.015,.154,.613,trim)
      box(x+2.134,6.219,d,.912,.058,.494,0xfff3da,'canopyLight')
      for(const k of [-1,1])box(x+2.134+.15*k,6.192,d,.022,.025,.492,0x969284)
    }
    for(const side of [-1,1])box(x+side*.78,5.975,81.356,.039,.886,.039,trim)
    box(x,5.385,81.356,2.113,.864,.15,i?red:navy)
    detail('island'+i,x,5.386,81.269,2.106,.864,0)
  }
  sign(27,57,7.143,78.029,6.207,.974)
  sign(27,44.771,7.143,92,6.207,.974,1)
}
// Pull three different shelf strips from the market photograph. The
// cabinet, shelf lips and jambs are at different depths behind the glass.
function displayCase(t,d,index){
  const {box,panel}=t
  const [x,y,r,,,z]=cell(1,2,4)
  const left=index%2===0
  const a=left?x:x+(r-x)*.70,u=a+(r-x)*.30
  box(70.463,.911,d,.361,1.479,2.179,0x594f43,'timber')
  for(let i=0;i<3;i++){
    const h=.426+i*.452
    const v=y+(z-y)*(.09+.17*((i+index)%3)),w=v+(z-y)*.162
    panel(70.272,h,d,2.052,.44,0xddd5ba,'shop',[a,v,u,v,u,w,a,w],1)
    box(70.245,h-.216,d,.083,.047,2.14,0x967447,'timber')
  }
  box(70.405,1.603,d,.393,.112,2.194,0x714636,'timber')
  t.detail(index<2?'drink':'bakery',70.192,1.634,d,1.929,.221)
}

// The service counter faces the sheltered walkway. Staggered displays
// and shelves sit behind separate panes; there is no tree in the shop.
function shop(t){
  const {box,point,b,detail,panel,sign,bollard}=t
  box(74.79,2.451,90,7.977,4.882,24.02,0xabaa9e,'masonry')
  // The blind return faces the driveway. Carry the fascia round the
  // corner above a plinth, a service door and two louvred vents.
  for(const side of [-1,1]){
    const edge=90+side*12.04
    box(74.79,.568,edge,7.98,.826,.139,0x655f56,'masonry')
    box(74.38,4.153,edge,8.872,.754,.164,trim,'alloy')
    box(75.928,1.435,edge+side*.06,1.5,2.671,.063,trim,'alloy')
    for(let k=0;k<2;k++){
      const x=72.024+1.215*k
      box(x,2.049,edge+side*.052,.926,1.35,.146,ink)
      for(let j=-5;j<=5;j++)box(x,2.012+j*.114,edge+side*.154,.951,.069,.104,0x747877,'alloy')
    }
    box(78.26,2.387,edge+side*.183,.109,4.721,.118,0x8b8d83,'alloy')
  }
  sign(5,74.241,4.185,77.851,3.312,.683)
  box(69.867,4.327,90,1.886,.357,24.18,0xaaa69b,'alloy')
  box(68.892,4.626,90,.058,.077,24.14,0xedb345)
  box(74.34,.072,90,9.934,.149,24.61,0xc8bca8,'paving')
  for(let i=0;i<3;i++){
    const d=82+i*8
    panel(70.689,1.766,d,7.918,3.227,0xe1dbcf,'shop',cell([3,1,0][i],2,4),1)
    box(70.336,.258,d,.521,.24,7.94,0x343a3a,'alloy')
    box(70.227,3.308,d,.548,.102,7.92,0x4b4e49,'alloy')
    box(69.988,3.067,d,.123,.106,7.945,0x4e514e,'alloy')
    t.shade(70.032,.156,d,1.58,10.45)
    box(69.57,4.118,d,.113,.079,7.96,0xffefda,'canopyLight')
    box(70.382,3.743,d,.831,.793,7.995,0x464d52,'alloy')
    box(74.236,4.898,d,10.69,.739,8.02,0x9b2216,t.site.levelCourt?'enamel':'solid')
    box(69.136,4.476,d,.333,.103,7.942,0xf9dc8c,'canopyLight')
    const X=70.131
    for(const j of [-2,0,2])box(X,1.822,d+j,.183,3.334,.089,silver,'alloy')
    for(const k of [-1,1]){
      box(X,1.805,d+k*3.943,.353,3.32,.313,0xabaea9,'alloy')
      box(X,.614,d+k*3.943,.364,.926,.329,0x5e605b,'masonry')
      box(X-.109,1.049,d+k*2.918,.031,.068,1.841,0xb5a784)
      const p=(z,y)=>point(X,y,d+k*z)
      b.quad('glass',p(0,.166),p(4,.166),p(4,3.391),p(0,3.391),0x417890)
      if(i===1){
        box(70.017,1.784,d+k*1.052,.11,3.046,.068,trim,'alloy')
        box(X-.152,1.353,d+k*.154,.049,1.073,.051,0xb7a281,'alloy')
        for(const h of [.84,1.858])box(X-.081,h,d+k*.154,.158,.047,.06,0x898270,'alloy')
        box(X-.121,1.061,d+k*.609,.019,.078,.735,0xb39965)
      }else{
        displayCase(t,d+k*2.761,i+(k===1?1:0))
      }
    }
    for(const v of i===1?[-3.48,-1.51,1.51,3.48]:[-3.16,0,3.16])
      bollard(69.488,d+v,.1465)
    if(i===1)detail('cashier',69.958,3.753,d,3.773,.735)
    else sign(i?5:27,69.953,3.759,d,3.544,.804,1)
  }
  box(69.776,.159,90,.696,.018,2.15,0x4b4741)
  t.extinguisher(69.785,.148,84.643)
}
export function forecourt(t){
  const {box,sign,line,surface}=t
  const start=new Map()
  for(const [name,part] of t.b.parts)start.set(name,part.p.length)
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
  // A flush run of narrow cast drain covers at the edges of the pad.
  for(const x of [45.09,68.67]){
    box(x,.026,92,.279,.015,29.99,0x403f39,'alloy')
    for(let j=0;j<150;j++){
      const d=77.1+j*.2
      const p=(u,z)=>t.point(x+u,.037,d+z)
      t.b.quad('solid',p(-.112,-.067),p(.112,-.067),p(.112,.067),p(-.112,.067),0x72726d)
    }
  }
  canopy(t)
  box(44.31,5.416,69.382,2.927,10.812,.78,trim,'alloy')
  for(const [i,n] of [27,28,29,4].entries())sign(n,44.31,9.883-1.536*i,68.979,2.871,1.489)
  shop(t)
  if(!t.site.levelCourt)return
  // The compact renderer omits most dynamic shadow casters. Bake ambient
  // occlusion at island bases, behind the pumps and below the overhang
  // into existing vertices. Do not darken labels or illuminated panels.
  for(const name of ['solid','alloy','enamel','masonry','insulator','hose']){
    const part=t.b.parts.get(name)
    if(!part)continue
    const {p,c}=part
    for(let i=start.get(name)||0;i<p.length;i+=3){
      const x=p[i],y=p[i+1],d=-p[i+2]
      if(x<45||x>69.3||d<78||d>106||y>6.365)continue
      const foot=Math.max(0,1-Math.abs(y-.25)/.59)
      const beam=Math.max(0,1-Math.abs(y-6.33)/1.93)
      const post=Math.max(0,1-Math.abs(Math.abs(d-92)-4.94)/2.33)
      const shade=.782-.19*post-.207*foot-.19*beam
      c[i]*=shade*.94;c[i+1]*=shade;c[i+2]*=shade*1.069
    }
  }
}
