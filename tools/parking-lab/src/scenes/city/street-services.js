import {gateLift} from './street-traffic.js'
import {label} from './geom.js'

// The three spare cells of the existing shop-sign sheet hold signs and
// close-up details. Keep the 4 x 10 layout used by the side streets too.
const prints={
  locker:[26,0,0,208,128],notice:[26,208,0,304,128],
  parcel:[27,0,0,168,128],guard:[27,168,0,200,64],gate:[27,168,64,200,64],
  canopy:[27,368,0,144,64],meal:[27,368,64,144,64],
  welcome:[31,0,0,512,64],boom:[31,0,64,512,32],trim:[31,0,96,512,32]
}
function origin([id,x,y]){
  return [id%4*512+x,Math.floor(id/4)*128+y]
}
const art={}
for(const [key,rect] of Object.entries(prints)){
  const [x,y]=origin(rect),[,,,w,h]=rect
  const l=(x+3)/2048,r=(x+w-3)/2048,a=1-(y+h-3)/1280,z=1-(y+3)/1280
  art[key]=[l,a,r,a,r,z,l,z]
}

export function serviceSigns(c){
  const paint=(x,y,w,h,colour)=>{c.fillStyle=colour;c.fillRect(x,y,w,h)}
  for(const [key,rect] of Object.entries(prints)){
    const [,,,w,h]=rect
    c.save();c.translate(...origin(rect))
    if(key==='locker'){
      paint(0,0,w,h,'#34454c')
      for(let i=0;i<9;i++){
        let y=18
        for(const rows of [13,13,14,14,22,28]){
          const x=5+i*22
          paint(x,y,21,rows-1,i===0||i===8?'#f2ad36':'#e5e6df')
          paint(x+2,y+2,4,2,'#84939a')
          paint(x+18,y+rows/2,2,2,'#485357')
          y+=rows
        }
      }
      paint(0,0,w,17,'#117a79')
      label(c,'邻里快递柜',104,9,13,'#fafff4',118)
      paint(92,29,23,49,'#13595b');paint(95,35,17,21,'#183239')
      paint(97,37,13,16,'#8fd8df');paint(99,62,9,4,'#76ca96')
    }else if(key==='notice'){
      paint(0,0,w,h,'#21556c')
      label(c,'校园公告栏',w/2,16,19,'#fdf5d7',154)
      for(let i=0;i<3;i++){
        const x=8+97*i
        paint(x,30,93,89,'#eee8d5')
        paint(x+3,33,87,20,['#297489','#bd6142','#25866d'][i])
        label(c,['接送安排','校园活动','班级园地'][i],x+46,43,12,'#ffffff',85)
        for(let j=0;j<7;j++)paint(x+8,59+j*8,j%3===2?51:77,3,'#8e9c9e')
      }
    }else if(key==='parcel'){
      paint(0,0,w,h,'#e6eeec');paint(0,82,w,30,'#157571')
      paint(0,115,w,5,'#f0ac2e')
      label(c,'快递',w/2,47,45,'#126760',111)
      label(c,'同城配送',w/2,97,19,'#faffee',128)
    }else if(key==='boom'||key==='trim'){
      paint(0,0,w,h,'#f8f3de')
      for(let i=0;i<8;i++)paint(i*64,0,32,h,key==='boom'?'#e94b29':'#a56b52')
    }else{
      const [text,bg]={
        guard:['门 卫 室','#294c62'],gate:['来访登记','#1c605e'],
        canopy:['家长等候区','#206f99'],meal:['外卖取餐','#c34f26'],
        welcome:['高高兴兴上学来    平平安安回家去','#ae3828']
      }[key]
      paint(0,0,w,h,bg)
      label(c,text,w/2,h/2,key==='welcome'?31:34,'#fff8e6',w-20)
    }
    c.restore()
  }
}

const steel=0x45545d,alloy=0xc0c9c9,cream=0xe4e0d3
function guardRoom(f,campus){
  const {box,panel}=f,u=-6.41
  const trim=campus?0x485968:0x344e53
  box(u,.656,1.66,3.22,1.012,2.42,0xaaa9a1,'slab')
  box(u,1.843,1.66,3.14,1.41,2.37,0x617987,'glass')
  // A small sliding service window with venetian blinds and a ledge.
  panel('blocks',u,1.842,.462,3.11,1.39,[.027,.903,.229,.903,.229,.974,.027,.974],0xb5d0dc)
  box(u,2.259,.432,3.166,.057,.084,trim)
  box(u,1.668,.407,.039,.894,.064,alloy)
  for(const k of [-1,1]){
    box(u+k*1.567,1.847,.472,.105,1.46,.136,trim)
    box(u+k*.549,1.839,.439,.057,1.446,.082,trim)
  }
  box(u,1.157,1.614,3.39,.093,2.58,alloy)
  box(u,1.173,.244,1.642,.079,.461,trim)
  box(u+.237,1.224,.19,.36,.023,.24,cream)
  box(u-.558,1.642,.349,.124,.264,.096,trim)
  panel('trim',u-.558,1.665,.298,.08,.086,undefined,alloy)
  panel('glow',u-.558,1.571,.298,.027,.02,undefined,0x80dc8b)
  box(u,2.733,1.648,3.33,.418,2.53,trim)
  panel('fascia',u,2.742,.357,1.38,.376,campus?art.guard:art.gate)
  box(u,2.978,1.57,3.682,.14,3.05,cream)
  box(u,2.931,.087,3.7,.142,.191,trim)
  box(u,2.899,.235,2.729,.057,.109,0xffebb4,'glow')
}

function locker(f){
  const {box,panel}=f,u=6.64
  box(u,.249,-.51,3.524,.183,.684,steel)
  box(u,1.292,-.514,3.41,1.933,.65,0x9da7a3)
  panel('fascia',u,1.286,-.854,3.37,1.919,art.locker)
  box(u,2.293,-.563,3.622,.104,.874,0x206567)
  box(u,1.425,-.89,.346,.68,.121,0x284547)
  panel('glow',u,1.515,-.957,.245,.313,undefined,0x94d7de)
  panel('trim',u,1.207,-.956,.125,.059,undefined,0x181c1d)
}

// The exit's two arms rise together. Keep their existing atlas and update
// just 12 vertices per arm in the tile, including when seeking in replay.
function barrier(b,f,direction,operated){
  const {point:p,box,panel}=f,u=direction*3.402
  box(u,.717,1.972,.394,1.119,.454,0xe49a30)
  box(u,1.234,1.972,.405,.139,.468,steel)
  box(u,1.483,2.065,.09,.431,.114,steel)
  box(u,1.698,2.018,.303,.229,.303,0x29353c)
  panel('glow',u,1.651,1.858,.223,.049,undefined,0xf56d45)
  const lamp=b.parts.get('glow').c.length-12
  function corners(angle){
    const du=-direction*Math.cos(angle),dy=Math.sin(angle)
    const at=(t,r,d)=>p(u+t*du+direction*r*dy,1.11+t*dy+r*Math.cos(angle),d)
    const edge=k=>[at(0,k,1.695),at(3.33,k,1.695),at(3.33,k,1.754),at(0,k,1.754)]
    const low=edge(-.07),high=edge(.07)
    return [[low[0],low[1],high[1],high[0]],low,high]
  }
  const [face,lower,upper]=corners(operated?1.474:0)
  b.quad('fascia',...face,0xffffff,art.boom)
  b.quad('trim',...lower,cream)
  b.quad('trim',...upper,cream)
  if(!operated)return
  const front=b.parts.get('fascia').p.length-12,rim=b.parts.get('trim').p.length-24
  let last=-1
  b.live.push(q=>{
    const lift=gateLift(q)
    if(lift===last)return
    last=lift
    const [face,low,high]=corners(lift*1.474)
    const write=(name,key,start,values)=>{
      const a=b.root.getObjectByName(name).geometry.attributes[key]
      a.array.set(values,start)
      a.addUpdateRange(start,values.length)
      a.needsUpdate=true
    }
    write('fascia','position',front,face.flat())
    write('trim','position',rim,[...low,...high].flat())
    const colour=lift>.98?[.091,.716,.288]:[.914,.153,.06]
    write('glow','color',lamp,[...colour,...colour,...colour,...colour])
  })
}

function deliveryCart(b,f){
  const u=-6.414,d=-.48
  // The gate landing is level, the adjacent footway follows the road.
  const lift=Math.max(.16,f.pavementHeight(u))-.154
  const p=(x,y,z)=>f.point(x,y+lift,z)
  const box=(x,y,...params)=>f.box(x,y+lift,...params)
  const panel=(id,x,y,...params)=>f.panel(id,x,y+lift,...params)
  const tyre=0x25292b,teal=0x19716e
  // One front wheel and a full rear axle. The tyre tread is a short
  // cylinder. Its sidewalls share the same silhouette as the metal hub.
  function wheel(x,z){
    const edge=(i,r,t)=>p(x+Math.cos(i*Math.PI/6)*r,.392+Math.sin(i*Math.PI/6)*r,z+t)
    for(let j=0;j<12;j++){
      b.quad('trim',edge(j,.238,-.058),edge(j+1,.238,-.058),edge(j+1,.238,.058),edge(j,.238,.058),tyre)
      if(j%2)continue
      for(const k of [-1,1]){
        const disc=(r,t,colour)=>b.quad('trim',edge(j,r,t),edge(j+1,r,t),edge(j+2,r,t),p(x,.392,z+t),colour)
        disc(.238,k*.058,tyre)
        disc(.136,k*.062,alloy)
      }
    }
  }
  wheel(u+.967,d)
  for(const k of [-1,1])wheel(u-.503,d+k*.387)
  box(u-.201,.442,d,1.847,.14,.507,teal)
  box(u-.478,.601,d,1.43,.156,1.01,steel)
  box(u-.478,1.198,d,1.423,1.063,.969,cream)
  panel('fascia',u-.478,1.202,d-.497,1.381,1.023,art.parcel)
  box(u-.478,1.75,d,1.498,.085,1.045,teal)
  box(u-.478,.732,d-.504,1.324,.044,.028,0xe99b20)
  box(u+.412,.644,d,.312,.412,.416,teal)
  box(u+.429,.86,d,.395,.115,.534,tyre)
  box(u+.924,.788,d,.114,.769,.13,steel)
  box(u+.855,1.153,d,.113,.07,.869,tyre)
  box(u+1.018,1.108,d,.127,.146,.24,0xf5ddb5,'glow')
  b.quad('glass',p(u+1.071,1.18,d-.374),p(u+1.071,1.18,d+.374),
    p(u+.862,1.737,d+.374),p(u+.862,1.737,d-.374),0x92aeb9)
  for(const k of [-1,1]){
    const z=d+.38*k
    b.quad('trim',p(u+1.029,1.107,z),p(u+1.095,1.107,z),
      p(u+.887,1.759,z),p(u+.82,1.759,z),teal)
    box(u+.934,.681,d+.103*k,.073,.619,.053,teal)
  }
  box(u+.601,1.756,d,.803,.078,.894,teal)
  for(const k of [-1,1])box(u-1.207,.765,d+k*.397,.064,.101,.145,0xb53828)
}

export function schoolDoors(f,w,d){
  const {box,panel}=f
  const bay=w/4
  // The inset panes share the street's reflective glass. The aluminium
  // frame, safety bands, pull handles and bulletin sit in front of it.
  panel('towers',0,1.471,d-.067,w,2.62,[32.18,.014,32.82,.014,32.82,.241,32.18,.241],0xe1eceb)
  for(const y of [.218,2.342,2.77])box(0,y,d-.087,w,.088,.128,alloy)
  for(let i=-2;i<=2;i++)box(i*bay,1.483,d-.093,.071,2.637,.159,alloy)
  for(const k of [-1,1]){
    const u=k*bay*.5
    box(u,1.283,d-.096,.053,2.103,.108,alloy)
    for(const side of [-1,1]){
      const x=u+side*.113
      box(x,1.284,d-.231,.036,.656,.042,cream)
      for(const y of [1.041,1.525])box(x,y,d-.153,.033,.031,.16,alloy)
    }
    box(k*bay*1.5,.514,d-.062,bay-.05,.637,.174,0xb5bfc1)
  }
  for(const y of [1.071,1.168])panel('trim',0,y,d-.116,w,y<1.1?.022:.107,undefined,0xcd4532)
  const u=bay*1.5
  box(u,1.61,d-.132,bay*.89,.803,.113,steel)
  panel('fascia',u,1.61,d-.199,bay*.866,.775,art.notice)
  box(0,2.851,d-.58,w+.48,.115,1.246,cream)
  box(0,2.851,d-1.202,w+.55,.147,.132,0x8f4f3e)
}

function schoolGate(b,f){
  const {box,panel,point:p}=f
  box(6.66,1.693,-.231,3.688,1.487,.152,steel)
  panel('fascia',6.66,1.689,-.319,3.626,1.428,art.notice)
  box(6.66,2.482,-.302,3.855,.094,.492,0x44616d)
  // A partially retracted stainless scissor gate leaves the centre free.
  for(const k of [-1,1]){
    const layer=(x,y,d)=>p(x*k,y,d)
    box(k*1.473,.874,.662,.312,1.43,.56,0x576468)
    box(k*1.473,1.6,.662,.332,.081,.57,alloy)
    for(let j=0;j<6;j++){
      const x=1.62+j*.394
      for(const t of [-1,1]){
        const a=.873+t*.476,z=.873-t*.476
        b.quad('trim',layer(x,a,.543),layer(x+.058,a,.543),layer(x+.455,z,.543),layer(x+.397,z,.543),alloy)
      }
    }
    for(const y of [.376,1.374])box(k*2.813,y,.553,2.407,.061,.096,steel)
  }
}

export function gateServices(b,f,s,campus){
  guardRoom(f,campus)
  if(campus)return schoolGate(b,f)
  locker(f)
  for(const k of [-1,1])barrier(b,f,k,s===5850)
  if(s===5850||s===1220||s===6408)deliveryCart(b,f)
}

export function schoolWall(f,s){
  const {box,panel}=f
  if(s===720||s===774){
    box(0,1.412,-4.954,7.414,.846,.166,0x7f3931)
    panel('fascia',0,1.41,-5.051,7.36,.808,art.welcome)
  }else if(s===738){
    for(const u of [-2.36,2.36])box(u,1.54,-4.879,.136,2.825,.188,steel)
    box(0,2.915,-5.856,5.392,.136,2.143,0x416973)
    box(0,2.691,-6.885,5.37,.351,.121,0x33596c)
    panel('fascia',0,2.693,-6.956,1.624,.32,art.canopy)
    for(const u of [-1.34,1.34])box(u,.351,-5.368,.17,.421,.324,steel)
    for(const d of [-5.24,-5.39,-5.54])box(0,.594,d,3.69,.106,.127,0x896248)
  }
}

export function takeoutShelf(f,u){
  const {box,panel}=f
  for(const k of [-1,1])box(u+k*.554,.878,-.424,.064,1.336,.41,steel)
  for(const y of [.336,.838,1.288])box(u,y,-.43,1.14,.057,.489,0xd6aa74)
  box(u,1.633,-.446,1.229,.28,.47,0xbd5229)
  panel('fascia',u,1.632,-.696,1.208,.267,art.meal)
  for(const [x,y,colour] of [[-.217,.504,0xc89969],[.302,.537,0xd3b17c],[-.286,1.036,0xe1c9a2]]){
    box(u+x,y,-.487,.312,2*(y-(y<.8?.365:.867)),.296,colour)
    panel('trim',u+x,y,-.645,.108,.122,undefined,0xf4ead9)
  }
}

export function awning(b,f,u,w,fabric,stripes){
  const p=f.point,a=u-w/2,z=u+w/2
  b.quad('trim',p(a,2.845,-1.24),p(z,2.845,-1.24),p(z,3.292,-.134),p(a,3.292,-.134),fabric)
  f.box(u,2.747,-1.24,w,.219,.069,fabric)
  f.panel('trim',u,2.696,-1.28,w-.093,.034,undefined,0xe4d7b2)
  if(stripes)f.panel('fascia',u,2.779,-1.281,w-.094,.12,art.trim)
  for(const x of [a+.1,z-.1]){
    b.quad('trim',p(x,2.811,-1.236),p(x,2.852,-1.236),p(x,2.392,-.097),p(x,2.325,-.097),steel)
    b.quad('trim',p(x,2.8,-1.219),p(x,2.853,-1.219),p(x,3.311,-.137),p(x,3.254,-.137),steel)
  }
}
