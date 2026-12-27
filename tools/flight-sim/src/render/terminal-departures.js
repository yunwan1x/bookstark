import {car,passing} from './terminal-traffic.js'
import {street} from './terminal-curb.js'
// L2 fixture coordinates relative to the departure floor. Lane centres
// define the openings in both rows of glazed partitions.
const pearl=0xe5e5de,satin=0xa6b0b3,steel=0x677883,ink=0x192935,navy=0x12324d
const charcoal=0x172026,teal=0x126569,gold=0xfec04a,mint=0x64ffd0,warm=0xfff1ce
const alloy='brushed',poly='polymer',rubber='rubber',lit='lit'
const lanes=[-40,-26,-12,0,12,26,40]
const islands=[-17.7,-2.7,2.7,17.7,37.7]
const doors=[-32,0,32]
const columns=[-48,-40,-24,-16,-8,8,16,24,40,48]
const cabs=[-43,-26,-7,9,26,42]
const blocks=[]
const stop=(u,d,w,h)=>blocks.push([u,d,w/2,h/2])
const dividers=[],lines=[],desks=[],kiosks=[]
for(const d of [36,48])for(let i=0;i<=lanes.length;i++){
  const l=i?lanes[i-1]+(d===48?3.11:1.69):-54
  const r=i<lanes.length?lanes[i]-(d===48?1.45:1.69):54
  dividers.push([(l+r)/2,r-l,d])
  stop((l+r)/2,d,r-l,.22)
}
for(const x of lanes){
  for(const s of [-1,1]){
    stop(x+s*1.42,36,.54,2.53)
    stop(x+s*1.3,48,.30,1.22)
  }
  stop(x+2.33,48,1.56,2.03)
  stop(x+2.33,46.13,1.21,1.71)
  stop(x+2.33,50,1.21,1.95)
  stop(x-1.67,49.21,.65,.7)
}
function belt(x,a,b){
  lines.push([x,a,b])
  stop(x,(a+b)/2,.294,b-a+.294)
}
for(const x of lanes)for(const side of [-1,1])belt(x+side*1.48,51.45,55.95)
for(const [i,x] of islands.entries()){
  const s=Math.sign(x)
  for(let j=0;j<2;j++){
    const u=x+s*4.8*j
    desks.push([u,String.fromCharCode(65+i)+(j+1)])
    stop(u,62,2.14,1.14)
    stop(u+s*1.76,61.25,1.32,4.17)
    belt(u-s*1.01,64.35,71.05)
    belt(u+s*1.12,64.35,68.82)
  }
  stop(x+s*3.18,60.93,.771,.771)
  stop(x+s*3.18,59.67,8.52,1.02)
  for(let j=0;j<3;j++){
    const u=x+s*(j*3.31-.60)
    kiosks.push(u)
    stop(u,76,.82,.82)
  }
}
for(const x of columns)stop(x,101.56,.72,.72)
for(const x of cabs)stop(x,104.79,4.84,2.23)
for(const x of doors)for(const s of [-1,1]){
  stop(x+4.82*s,98.03,.96,.96)
  stop(x+2.89*s,102.17,.28,.28)
}
const benches=[-46,-16,16,46]
for(const x of benches){
  stop(x,93.3,5.17,.78)
  for(const s of [-1,1])stop(x+3.31*s,93.3,.9,.9)
  stop(x,98.21,2.83,1.36)
}
export const departuresBlocks=blocks
// The map chooses one representative station. All stations share their service.
export const counters={
  kiosk:kiosks.map(x=>[x,77.14]),
  bag:desks.map(([x])=>[x,63.25]),
  security:lanes.map(x=>[x,49.6]),
  border:lanes.map(x=>[x,37.6])
}

function suspended({tube,box,sign},x,y,d,w,h,title,subtitle,bg=navy){
  for(const s of [-1,1])tube([x+s*w*.37,y+h*.48,d],[x+s*w*.37,8.99,d],.04,steel)
  box(x,y,d,w,h,.18,ink)
  box(x,y-h*.5,d,w*.96,.033,.121,warm,lit)
  for(const face of ['S','N'])sign(x,y,d+(face==='S'?-.094:.094),w-.08,h-.067,title,subtitle,face,bg)
}

function checkpoints(k){
  const {box,round,tube,post,screen,sign,hk}=k
  for(const d of [36,48]){
    const passport=d===36
    box(0,3.27,d,108,.52,.46,navy)
    for(const y of [2.99,3.56])box(0,y,d,108,.065,.5,satin,alloy)
    for(const [x,w,v] of dividers){
      if(v!==d)continue
      box(x,1.48,d,w,2.95,.034,0xbad6df,'glass')
      box(x,.164,d,w,.328,.22,steel,alloy)
      box(x,1.21,d,w,.238,.052,0x9aadb4,poly)
      box(x,1.35,d,w,.018,.054,pearl)
      const count=Math.ceil(w/2.5)
      for(let j=0;j<=count;j++)box(x+(w-.064)*(j/count-.5),1.49,d,.063,2.98,.184,satin,alloy)
    }
    for(const [i,x] of lanes.entries()){
      const number='0'+(i+1)
      const title=passport?(hk?'出境檢查':'出国審査'):(hk?'保安檢查':'保安検査')
      const english=passport?'Passport control':'Security screening'
      for(const side of [-1,1]){
        const face=side===1?'N':'S'
        sign(x,3.27,d+side*.236,3.08,.49,title,english,face)
        sign(x-1.88,3.27,d+side*.236,.55,.48,number,'',face,gold,ink)
      }
      box(x,2.95,d,2.68,.035,.129,warm,lit)
      if(passport){
        for(const s of [-1,1]){
          const u=x+s*1.42
          box(u,.085,d,.48,.17,2.35,ink,rubber)
          round(u,.573,d,.528,.865,2.49,0xdbe2e2,alloy)
          round(u,1.022,d,.54,.102,2.53,ink,'lacquer')
          box(u,.56,d+1.249,.365,.62,.02,0x263d4a)
          for(let j=0;j<4;j++)box(u,.349+j*.038,d+1.263,.241,.017,.009,steel,alloy)
          box(u,.804,d+1.265,.228,.053,.014,mint,lit)
          box(u,1.279,d-.48,.038,.47,1.23,0xd0e7ee,'glass')
          box(u,1.52,d-.48,.053,.029,1.23,satin,alloy)
          box(u,1.08,d+.946,.32,.026,.404,0xb5dbe0,'glazing')
          box(u,1.096,d+.955,.269,.008,.013,mint,lit)
          post(u,1.284,d+.482,.065,.445,satin)
          round(u,1.665,d+.482,.456,.624,.116,ink,poly)
          screen(u,1.622,d+.545,.404,.32,'passport','N')
          tube([u,1.897,d+.533],[u,1.897,d+.56],.068,charcoal,rubber)
          box(u,1.422,d+.547,.303,.021,.009,mint,lit)
        }
      }else securityLane(k,x)
    }
  }
}

function securityLane({box,round,tube,screen,sign,hk},x){
  for(const s of [-1,1]){
    const u=x+s*1.30
    box(u,1.382,48,.294,2.268,1.201,pearl,'lacquer')
    box(u,.124,48,.3,.248,1.22,ink,rubber)
    box(u,.269,48,.295,.046,1.215,satin,alloy)
    box(u,1.33,48.613,.153,2.09,.024,navy)
    for(let j=0;j<6;j++){
      const y=.536+j*.327
      box(u,y,48.632,.024,.294,.019,mint,lit)
      box(u-s*.1435,y,48,.012,.069,.144,ink)
    }
  }
  round(x,2.547,48,2.894,.294,1.22,pearl,'lacquer')
  box(x,2.552,48.618,.866,.127,.023,ink)
  for(let i=-2;i<=2;i++)box(x+i*.152,2.552,48.632,.112,.055,.01,mint,lit)
  // Luggage scanner with lead strips, rollers, rails and a stack of trays.
  const u=x+2.33
  box(u,.092,48,1.32,.184,1.776,charcoal,rubber)
  box(u,.421,48,1.41,.486,1.88,0x91a1a9,alloy)
  for(const side of [-1,1]){
    box(u+side*.708,.418,48,.013,.365,1.595,ink)
    box(u+side*.721,.418,48,.022,.348,1.565,0xc7d1d3,alloy)
    box(u+side*.783,1.18,48,.017,.732,1.417,0xb6c1c8,alloy)
    for(let j=0;j<6;j++)box(u+side*.794,1.023+j*.034,48.46,.007,.014,.302,steel)
  }
  box(u,2.339,48,1.56,1.239,.044,0x98c6ce,'glass')
  box(u,1.75,48,1.56,.06,.118,satin,alloy)
  box(x+1.492,2.337,48,.096,1.247,.127,satin,alloy)
  round(u,1.165,48,1.56,1.11,2.03,0xd7dedf,'lacquer')
  for(const s of [-1,1]){
    const d=48+s*1.021
    box(u,1.132,d,1.164,.798,.033,ink)
    for(let j=-5;j<=5;j++)box(u+j*.095,1.17,d+s*.024,.09,.642,.025,j%2?0x182127:0x26313a,rubber)
    const v=s===1?50:46.13
    box(u,.658,v,1.21,.129,s===1?1.95:1.71,steel,alloy)
    for(let i=-6;i<=6;i++)tube([u-.526,.746,v+i*.125],[u+.526,.746,v+i*.125],.098,i%3?0xe1e5e5:0xc6cace,alloy)
    for(const k of [-1,1]){
      box(u+k*.571,.763,v,.048,.115,1.715,satin,alloy)
      box(u+k*.483,.314,v+s*.686,.068,.628,.091,steel,alloy)
    }
    box(u,1.611,d,1.02,.047,.029,0xffb13c,lit)
    box(u,.663,v+s*(s===1?.976:.856),1.144,.094,.014,ink)
    for(const k of [-1,1]){
      box(u+k*.485,.661,v+s*(s===1?.986:.866),.108,.04,.012,gold,lit)
      box(u+k*.483,.043,v+s*.686,.106,.086,.13,charcoal,rubber)
    }
    box(u,.384,v+s*.686,.986,.049,.063,steel,alloy)
    box(u,.386,v+s*.726,.621,.227,.046,navy)
    sign(u,.386,v+s*.754,.581,.208,hk?'手提行李':'機内持込','Carry-on',s>0?'N':'S')
    tube([u-.655,1.348,d],[u-.655,1.348,d+s*.045],.102,gold,poly)
    tube([u-.655,1.348,d+s*.044],[u-.655,1.348,d+s*.066],.064,0xba3230,poly)
  }
  for(let j=0;j<3;j++){
    const y=.824+j*.053
    // Open stack of nesting trays with a reinforced lip and finger pulls.
    box(u,y,50.31,.801,.044,.62,0x577083,poly)
    for(const s of [-1,1]){
      box(u+s*.4,y+.052,50.31,.026,.098,.672,0x97aeb9,poly)
      box(u,y+.052,50.31+s*.323,.8,.089,.026,0x91a6b1,poly)
      box(u,y+.093,50.31+s*.325,.845,.017,.044,0xd2dcde,poly)
      box(u,y+.056,50.31+s*.34,.213,.023,.009,0x284358,rubber)
    }
  }
  box(u,.954,50.31,.748,.011,.57,0x425c65,rubber)
  box(x-1.67,.09,49.21,.631,.18,.64,charcoal,rubber)
  round(x-1.67,.769,49.21,.54,1.185,.532,pearl,'lacquer')
  box(x-1.67,.713,49.479,.394,.84,.029,navy)
  box(x-1.67,.689,49.497,.341,.337,.019,ink)
  box(x-1.67,.697,49.512,.232,.119,.018,0xb0d7dd,'glazing')
  box(x-1.67,.697,49.524,.199,.009,.01,mint,lit)
  sign(x-1.67,.988,49.503,.35,.124,hk?'登機證':'搭乗券','Boarding pass','N')
  box(x-1.67,1.235,49.481,.344,.038,.012,mint,lit)
  round(x-1.67,1.526,49.21,.65,.458,.161,ink,poly)
  screen(x-1.67,1.526,49.295,.592,.334,'security','N')
}

function queues({post,box}){
  for(const [x,a,b] of lines){
    const n=Math.round((b-a)/2.24)
    for(let i=0;i<=n;i++){
      const d=a+(b-a)*i/n
      post(x,.024,d,.294,.048,ink,rubber)
      post(x,.057,d,.225,.033,satin)
      post(x,.105,d,.093,.068,steel)
      post(x,.496,d,.051,.886,0xe7ebee,alloy)
      post(x,.929,d,.083,.143,ink,poly)
      post(x,.992,d,.086,.012,satin)
      post(x,.862,d,.086,.012,steel)
    }
    box(x,.923,(a+b)/2,.009,.086,b-a,0x224767,'linen')
    box(x,.95,(a+b)/2,.011,.007,b-a,0x7a94aa)
  }
}

function counter(k,x,id){
  const {box,round,post,tube,screen,sign,hk}=k
  const s=Math.sign(x),u=x+s*1.76
  // White oak front on a recessed plinth, stone counter and tag printer.
  box(x,.081,62,1.95,.162,.923,ink,rubber)
  box(x,.548,62,2.054,.827,.985,navy)
  for(let j=-3;j<=3;j++)box(x+.29*j,.54,62.509,.283,.807,.068,0xfff0df,'oak')
  round(x,1,62,2.14,.077,1.14,0xe6e8e6,'terrazzo')
  for(const side of [-1,1]){
    box(x+side*1.031,.54,62,.024,.806,.976,0xe6d3ba,'oak')
    box(x+side*1.038,.54,62.505,.026,.806,.067,0xd7d8d6,alloy)
  }
  box(x,.142,62.469,1.891,.024,.032,satin,alloy)
  box(x,.947,62.553,2.046,.017,.022,warm,lit)
  box(x,.513,62.549,1.537,.411,.031,satin,alloy)
  box(x,.513,62.565,1.49,.38,.016,ink)
  sign(x,.513,62.577,1.454,.355,hk?'行李託運':'手荷物預け','Bag drop','N',navy)
  post(x,1.185,62,.067,.304,steel)
  round(x,1.4,62,.602,.347,.068,ink,poly)
  screen(x,1.4,61.96,.564,.31,'checkin')
  box(x,1.41,62.043,.308,.175,.026,charcoal)
  box(x,1.06,61.73,.466,.04,.172,ink)
  round(x-s*.724,1.154,62.152,.296,.23,.352,steel,poly)
  box(x-s*.724,1.169,62.334,.23,.046,.015,ink)
  box(x-s*.724,1.16,62.374,.157,.005,.077,pearl)
  box(x+s*.67,1.071,62.27,.26,.064,.301,ink)
  box(x+s*.67,1.105,62.27,.191,.009,.235,0xabc5d3,'glazing')
  // A weighing conveyor drops onto the shared transverse collector.
  box(u,.137,61.25,1.32,.274,4.17,steel,alloy)
  box(u,.292,61.75,1.129,.047,3.15,charcoal,rubber)
  for(const j of [-1,1]){
    box(u+j*.604,.319,61.75,.098,.201,3.15,satin,alloy)
    box(u+j*.606,.42,61.75,.079,.012,3.14,ink)
    box(u+j*.44,.182,63.339,.115,.069,.013,gold,lit)
  }
  // Stainless weighing frame, inset tread and a guarded idle roller.
  box(u,.111,63.339,.537,.102,.011,ink)
  for(let j=-3;j<=3;j++)box(u+j*.069,.112,63.348,.039,.061,.011,steel,alloy)
  tube([u-.548,.295,63.292],[u+.548,.295,63.292],.077,0xbec8cf,alloy)
  for(const sd of [-1,1])box(u+sd*.543,.319,61.708,.016,.011,3.04,0xd7b057,'lacquer')
  for(const side of [-1,1]){
    box(u+side*.665,.15,61.75,.013,.169,2.938,0x364554)
    box(u+side*.669,.15,61.75,.015,.129,2.816,satin,alloy)
  }
  for(let i=0;i<7;i++)box(u,.318,63.188-i*.44,1.118,.006,.02,0x39444a,rubber)
  // Only the two outer positions on a staffed island show a loaded scale.
  const loaded=id==='B2'||id==='C2'
  if(loaded){
    round(u,.559,62.072,.682,.473,.79,id==='B2'?0x833b35:navy,'linen')
    for(const side of [-1,1])box(u+side*.221,.562,62.072,.036,.48,.805,ink,rubber)
    box(u,.807,62.337,.137,.013,.244,pearl)
  }
  const p=u-s*.537
  post(p,.828,62.933,.039,.838,satin)
  round(p,1.237,62.933,.335,.206,.061,ink,'lacquer')
  box(p,1.125,62.933,.13,.022,.052,steel,alloy)
  sign(p,1.237,62.969,.312,.171,loaded?(x<0?'14.3 kg':'17.5 kg'):'0.0 kg','','N',charcoal,mint)
  const a=x+s*.64
  round(a,2.987,62,3.373,1.066,.151,ink,poly)
  box(a,2.455,62,3.287,.025,.163,satin,alloy)
  box(a,2.431,62,2.875,.021,.087,warm,lit)
  sign(a+s*1.122,2.987,62.083,.975,1.006,id,'','N',gold,ink)
  const priority=id==='B2'||id==='C2'
  sign(a-s*.51,2.987,62.083,2.253,1.006,
    priority?(hk?'優先櫃位':'優先カウンター'):(hk?'辦理登機':'搭乗手続き'),
    priority?'Priority':'Check-in','N',priority?0x483756:teal)
  sign(a,2.987,61.918,3.26,.96,id,hk?'辦理登機 • Check-in':'搭乗手続き • Check-in')
}

function checkin(k){
  const {box,round,post,tube,sign,screen,hk,animate}=k
  for(const [x,id] of desks)counter(k,x,id)
  for(const [i,x] of islands.entries()){
    const s=Math.sign(x),u=x+s*3.18
    // Collector belt with flexible curtains at the transfer hood.
    box(u,.166,59.67,8.52,.329,1.02,steel,alloy)
    box(u,.333,59.67,8.49,.022,.93,charcoal,rubber)
    box(u,.424,59.185,8.52,.21,.048,satin,alloy)
    for(const side of [-1,1]){
      box(u+side*3.77,.782,59.67,.941,.948,1.014,steel,alloy)
      box(u+side*3.29,.745,59.67,.027,.781,.891,charcoal,rubber)
      for(let j=-3;j<=3;j++)box(u+side*3.267,.747,59.67+j*.118,.028,.744,.085,ink,rubber)
    }
    animate(({round,box})=>{
      round(0,.222,0,.75,.414,.505,[0x6a4754,0x274768,0xb3855d,0x38424c,0x34585d][i],'linen')
      for(const j of [-1,1])box(j*.205,.218,0,.042,.427,.513,charcoal,rubber)
      box(.128,.44,.083,.098,.015,.292,pearl)
      return (object,t)=>object.position.set(u+s*((t*.74+i*1.56)%7.48-3.74),.345,-59.67)
    })
    const p=u
    post(p,4.5,60.93,.70,9,0xefedeb,'terrazzo')
    post(p,.176,60.93,.771,.352,steel)
    post(p,7.6,60.93,.78,.233,steel)
    for(const side of [-1,1]){
      tube([p,7.42,60.93],[p+side*2.51,8.95,60.93],.144,satin)
      tube([u+side*3.25,3.6,62],[u+side*3.25,8.99,62],.069,steel)
    }
    box(u,3.595,62,8.455,.217,1.649,0x725846,'oak')
    box(u,3.719,62,8.51,.046,1.696,satin,alloy)
    for(const j of [-1,1])box(u,3.48,62+j*.658,8.187,.031,.075,warm,lit)
    suspended(k,u,4.43,62,5.24,1.02,String.fromCharCode(65+i)+'   '+(hk?'辦理登機':'搭乗手続き'),'Check-in   /   Bag drop',i%2?teal:navy)
  }
  for(const [i,x] of kiosks.entries()){
    // Thin metal footing, lift-off cabinet, dark seams and a separate
    // camera bezel. Keep all service parts inside the 820 mm footprint.
    round(x,.039,76,.82,.078,.82,charcoal,rubber)
    round(x,.086,76,.798,.026,.792,satin,alloy)
    box(x,.122,76,.639,.07,.574,ink)
    round(x,.563,76,.704,.91,.607,0xe4e9e8,'lacquer')
    round(x,1.297,75.938,.816,.908,.349,0x687786,alloy)
    for(const side of [-1,1]){
      box(x+side*.353,.541,76.014,.012,.638,.437,steel)
      box(x+side*.362,.541,76.014,.013,.61,.412,0xc8d4d8,alloy)
      for(let j=0;j<6;j++)box(x+side*.371,.353+j*.029,76.011,.01,.013,.247,0x3c4d57)
      box(x+side*.405,1.341,75.984,.012,.624,.026,0x98aaac,alloy)
      box(x+side*.385,1.417,76.098,.021,.496,.021,0x61d8c2,lit)
    }
    box(x,1.723,76.086,.284,.049,.044,ink)
    tube([x,1.723,76.106],[x,1.723,76.13],.036,steel)
    tube([x,1.723,76.129],[x,1.723,76.138],.023,0x132434,rubber)
    box(x,1.384,76.121,.764,.626,.052,ink)
    screen(x,1.412,76.153,.693,.394,'checkin','N')
    sign(x,1.142,76.156,.487,.093,'K'+String(i+1).padStart(2,'0'),'','N',ink)
    box(x-.273,1.142,76.15,.041,.016,.014,mint,lit)
    round(x,1.007,76.214,.805,.109,.37,navy,'lacquer')
    box(x-.141,1.061,76.244,.351,.012,.251,satin,alloy)
    box(x-.141,1.07,76.244,.323,.008,.23,0x9fbdcc,'glazing')
    box(x-.141,1.076,76.234,.279,.006,.015,mint,lit)
    // Contactless pad and a printed guide around the passport glass.
    box(x+.22,1.068,76.263,.186,.024,.196,0x576370,poly)
    box(x+.22,1.083,76.263,.167,.008,.174,0x203443,rubber)
    for(const side of [-1,1]){
      box(x-.141+side*.149,1.076,76.245,.008,.006,.194,pearl)
      box(x+.22+side*.064,1.089,76.263,.004,.004,.084,pearl)
      box(x+.22,1.089,76.263+side*.04,.132,.004,.004,pearl)
    }
    for(let n=0;n<4;n++)box(x+.19+n*.019,1.091,76.268,.007,.004,.014+n*.009,mint,lit)
    box(x,1.008,76.397,.69,.011,.008,0xb4bfc1,alloy)
    box(x,.657,76.31,.567,.472,.049,0x93a1a6,alloy)
    round(x,.657,76.345,.553,.456,.028,ink,poly)
    for(const y of [.534,.744]){
      sign(x,y+.042,76.364,.417,.067,y>.6?'BOARDING PASS':'BAG TAG','','N',ink)
      box(x,y-.023,76.371,.393,.055,.023,charcoal,rubber)
      box(x,y-.049,76.387,.384,.017,.04,satin,alloy)
      box(x-.225,y-.024,76.365,.022,.022,.019,mint,lit)
    }
    box(x,.334,76.308,.546,.011,.017,steel,alloy)
    sign(x,.256,76.315,.391,.08,hk?'自助登機':'自動チェックイン','','N',navy)
    box(x,.504,75.693,.492,.552,.018,0xb9c5c7,alloy)
    for(let j=0;j<5;j++)box(x,.377+j*.029,75.678,.381,.011,.016,steel)
    sign(x,1.374,75.758,.723,.478,hk?'自助登機':'自動チェックイン','Check-in','S',teal)
  }
  for(const u of [-20,0,20,40])suspended(k,u,3.727,76,5.135,.955,
    hk?'自助辦理登機':'自動チェックイン','Self check-in',teal)
  // The central display is suspended clear of the cross passage.
  for(const x of [-32,0,32]){
    const w=x===0?7.194:5.784,h=w*9/16,y=2.94+h/2
    for(const side of [-1,1])tube([x+side*w*.36,y+h/2,85],[x+side*w*.36,8.99,85],.079,satin)
    box(x,y,85,w+.139,h+.139,.239,ink)
    for(const side of [-1,1]){
      box(x+side*(w/2+.074),y,85,.03,h+.165,.244,steel,alloy)
      box(x,y+side*(h/2+.031),85,w+.066,.034,.243,0x425059,poly)
      box(x+side*w*.36,y+h/2+.158,85,.174,.201,.187,steel,alloy)
    }
    box(x,y-h/2-.105,85,w*.89,.022,.087,warm,lit)
    box(x,y-h/2-.074,85,w+.165,.038,.255,satin,alloy)
    screen(x,y,85.127,w,h,'flights','N')
    screen(x,y,84.873,w,h,x===0?'flights':'map','S')
  }
}

function curb(k){
  const {box,tube,post,plant,hk,sign}=k
  // Continuous elevated sidewalk and two traffic lanes.
  box(0,-.174,99.5,108,.346,7,0xc5c4bb,'terrazzo')
  // Contrasting edge paving, drain slots and lane markings sit flush
  // with the kerb. Leave the pedestrian line and doorways level.
  box(0,.006,102.638,108,.016,.232,0xdab669,'terrazzo')
  box(0,.006,102.351,108,.016,.142,ink,alloy)
  for(let j=0;j<72;j++)box(-53.25+j*1.5,.016,102.351,1.466,.008,.081,steel,alloy)
  box(0,-.232,107,108,.413,8,0x414850,rubber)
  box(0,-.577,103.5,108,.449,15,0x797f82)
  for(const y of [-.187,-.673])box(0,y,110.988,108,.086,.024,steel,alloy)
  for(let i=0;i<36;i++){
    const x=-52.5+i*3
    box(x,.002,102.912,2.977,.02,.176,i%2?gold:ink)
    box(x,.002,99.44,.013,.006,6.736,steel)
    box(x,.001,106.79,1.797,.011,.114,pearl)
  }
  for(const d of [103.32,110.62])box(0,.001,d,108,.011,.099,pearl)
  box(0,.324,110.856,108,.665,.247,0xbdbdb5,'stone')
  tube([-54,.966,110.856],[54,.966,110.856],.083,satin)
  for(let i=-52;i<=52;i+=4)post(i,.794,110.856,.065,.397,steel)
  for(const [i,x] of cabs.entries())car(k,x,104.79,Math.PI/2,i,true,2)
  street(k,2)
  passing(k,2)
  // Twin cantilever arms carry a glazed ribbon above the loading bays.
  for(const x of columns){
    post(x,2.692,101.56,.407,5.384,pearl,alloy)
    post(x,.285,101.56,.72,.57,steel,alloy)
    post(x,.568,101.56,.726,.044,0xd6ddde,alloy)
    post(x,.065,101.56,.722,.088,ink,rubber)
    post(x,1.321,101.56,.424,.14,gold,lit)
    for(const d of [97.41,105.638])tube([x,3.771,101.56],[x,5.245,d],.139,satin)
    box(x,5.331,101.75,.19,.315,11.5,pearl)
  }
  for(const d of [97.75,101.675,105.998]){
    box(0,5.506,d,108,.178,3.332,0xd3d8d5,alloy)
    box(0,5.395,d,108,.089,.124,warm,lit)
  }
  for(const d of [99.69,103.638])box(0,5.525,d,108,.073,d<100?.584:1.019,0xacc8d7,'glass')
  box(0,5.365,107.544,108,.535,.265,navy)
  box(0,5.171,107.66,108,.036,.059,warm,lit)
  for(let i=-52;i<=52;i+=4)box(i,5.449,101.75,.056,.115,11.555,steel,alloy)
  for(const [i,x] of doors.entries()){
    for(const s of [-1,1]){
      plant(x+4.82*s,0,98.03,1.1)
      const u=x+2.89*s
      post(u,.051,102.17,.28,.102,ink)
      post(u,.517,102.17,.166,.984,satin,alloy)
      post(u,.837,102.17,.174,.162,gold)
      post(u,1.014,102.17,.168,.018,ink,rubber)
      tube([x+s*2.58,3.864,100.22],[x+s*2.58,5.417,100.22],.057,steel)
    }
    box(x,3.413,100.22,6.19,.954,.194,ink)
    sign(x,3.413,100.322,6.09,.88,'0'+(i+1)+'    '+(hk?'離境大堂':'出発ロビー'),'Departures  •  Level 2','N')
    sign(x,3.413,100.118,6.09,.88,hk?'只准落客':'降車専用','Drop-off only','S',teal)
  }
}

export function departures(k){
  checkpoints(k)
  queues(k)
  checkin(k)
  // Recess one regional travel photograph in each end-wall bay.
  for(const side of [-1,1]){
    const u=side*53.62,d=70
    k.box(u,2.12,d,.128,2.31,3.81,0xffead1,'oak')
    k.box(u-side*.071,2.12,d,.026,2.182,3.67,ink,alloy)
    k.photo(u-side*.089,2.12,d,3.55,2.036,side<0?6:7,side<0?'E':'W')
    k.box(u-side*.09,3.31,d,.078,.038,3.59,warm,lit)
  }
  curb(k)
  vestibule(k)
}

function vestibule({box,tube,plant,seat,sign,hk}){
  for(const x of benches){
    for(let i=-3;i<=3;i++)seat(x+i*.746,0,93.3,0,i===3?0xb58751:0x325770)
    for(const s of [-1,1])plant(x+s*3.31,0,93.3,1)
    // Side-by-side airport baggage carts with casters and wire baskets.
    for(let i=-1;i<=1;i++){
      const u=x+i*.864
      for(const s of [-1,1]){
        const y=u+s*.299
        tube([y,.207,97.652],[y,.207,98.613],.038,satin)
        tube([y,.19,98.488],[y,1.038,98.815],.041,satin)
        for(const d of [97.712,98.529]){
          tube([y-.043,.094,d],[y+.043,.094,d],.183,ink,rubber)
          box(y,.157,d,.046,.142,.033,steel,alloy)
        }
        tube([y,.926,98.771],[y,.926,98.315],.022,satin)
      }
      for(let j=0;j<5;j++)tube([u-.3,.206,97.66+j*.183],[u+.3,.206,97.66+j*.183],.024,satin)
      tube([u-.334,1.042,98.815],[u+.334,1.042,98.815],.064,ink,rubber)
      box(u,.711,98.537,.63,.028,.478,steel,alloy)
      for(let j=0;j<4;j++)box(u,.739+j*.063,98.317,.619,.017,.017,satin,alloy)
      box(u,.815,98.742,.629,.224,.033,navy)
      sign(u,.814,98.765,.593,.199,hk?'行李車':'カート','Trolley','N')
    }
  }
}
