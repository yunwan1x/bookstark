// Loading courts are baked into the same 100 m street tiles as shops.
// Only the station nameplates and timetable need a separate texture.
import {offset,cell,label,sheet,tex} from '../city/geom.js'
import {photoUV} from './blocks-materials.js'
import {contact} from './pavement.js'

const ink=0x293737,light=0xe5e4d9,amber=0xe7ad3d
const names=[
  ['长青客运站','CHANGQING  COACH  STATION'],['滨河客运站','BINHE  COACH  STATION'],
  ['西郊物流园','WEST  FREIGHT  TERMINAL'],['东仓卸货台','EAST  DISTRIBUTION  CENTRE'],
  ['01　检票口　→','请携带车票　有序排队'],['02　到达　→','下车请带好随身物品'],
  ['行李托运','大件行李请放入行李舱'],['发车区　↑','车辆出站　注意避让'],
  ['01　装货区','停稳熄火　检查捆扎'],['02　卸货区','倒车入位　注意车后'],
  ['地磅　↑','限速  5 km/h　整车上磅'],['计量室','WEIGHBRIDGE'],
  ['调度室','DISPATCH'],['出口　↑','车辆慢行'],
  ['车辆检修','维修工位　禁止烟火'],['接驳处','出站口　→']
]
export function stationSheet(){
  return tex(sheet(1024,1024,c=>{
    for(const [i,[name,note]] of names.entries()){
      c.save();c.translate(i%2*512,Math.floor(i/2)*128)
      const color=i===0||i===1?'#17465a':i===2||i===3?'#35484c':
        [6,7,13].includes(i)?'#286864':[10,14].includes(i)?'#964431':'#245681'
      c.fillStyle=color;c.fillRect(0,0,512,128)
      c.fillStyle='#f8c255';c.fillRect(4,5,8,118)
      c.fillStyle='#95b4bc';c.fillRect(16,117,487,2)
      label(c,name,260,45,62,'#fafaf8',465,700)
      label(c,note,260,94,23,'#e0e7df',470,500)
      c.restore()
    }
  }))
}

function court(b,p){
  const coach=p.heavy==='coach',source=!!(p.key==='coachWest'||p.key==='stakeWest')
  const trim=coach?(source?0x29535e:0x436a6d):(source?0x536573:0x875443)
  const q=(x,y,d)=>{
    const [X,Y,Z]=offset(p,x,y,d)
    return {x:X,y:Y,z:Z,yaw:p.yaw}
  }
  const box=(x,y,d,w,h,l,c,id='metal')=>b.cuboid(q(x,y,d),w,h,l,c,id)
  const shade=(x,d,w,l,y=.137,a=.63)=>contact(b,q(x,0,d),w,l,y,a)
  const paint=(x,d,w,l,c=light,y=.015)=>b.quad('paint',offset(p,x-w/2,y,d-l/2),offset(p,x+w/2,y,d-l/2),
    offset(p,x+w/2,y,d+l/2),offset(p,x-w/2,y,d+l/2),c)
  const photo=(x,y,d,l,h,tile,tint,uv)=>b.plane('blockPhoto',q(x,y,d),l,h,tint,Math.PI/2,photoUV(tile,uv))
  const sign=(x,y,d,id,w,side=true)=>{
    box(x,y,d,side?.13:w,w/4,side?w:.13,ink)
    b.plane('stationBoards',q(x-(side?.069:0),y,d-(side?0:.069)),w,w/4,0xffffff,side?Math.PI/2:0,cell(id,2,8,.004))
  }
  // A lane aligned with the berth can also be used to pull past the
  // receiving dock before reversing the last few metres.
  for(const dir of [-1,1]){
    paint(dir*1.76,0,.127,14.5)
    for(const d of [-7.25,7.25])paint(dir*1.24,d,1.16,.128)
    const a=offset(p,0,.017,14.7),f=offset(p,0,.017,14.29)
    b.quad('paint',a,offset(p,dir*.84,.017,13.1),offset(p,dir*.57,.017,13.1),f,light)
  }
  paint(0,12.81,.255,3)
  for(let i=-25;i<=(p.weigh?56:25);i+=2)paint(2.12,i,.12,1.78,amber)
  // Destination name hangs across the sheltered departure lane. Keep a
  // full five metres underneath the lower edge of the gantry.
  box(5.53,2.91,17,.31,5.61,.32,trim)
  box(1.23,5.62,17,8.68,.26,.23,trim)
  sign(-.87,5.61,16.745,coach?7:p.weigh?10:13,4.31,false)
  for(let i=-2;i<=2;i++)box(5.53,.82+i*.19,17,.322,.184,.33,i%2?ink:amber,'enamel')
  const start=coach?-23:-24,finish=p.weigh?54:24,mid=(start+finish)/2,span=finish-start
  // A full-depth rear volume closes the perimeter even when the player
  // looks back from the far end of the scales.
  box(16,3.88,mid,18,7.8,span,0x98a29f,'stone')
  box(15.47,7.81,mid,19.6,.32,span+.54,trim)
  box(6.15,7.67,mid,.45,.51,span+.63,0x859796)
  for(const d of [-18,0,18]){
    box(11,8.47,d,3.15,1.09,4.38,0x818d8f)
    for(let i=-3;i<=3;i++)box(9.398,8.51+.12*i,d,.06,.043,4.02,ink)
    box(12,8.19,d+3,2.61,.59,1.76,0xbfc8c6)
  }
  // A narrow row of soffit lights, drainpipes and sun blades run behind
  // the boarding line, separate from the panel cladding.
  box(4.42,4.89,mid,5.64,.26,span+.33,0xc7cac2)
  box(1.6,4.92,mid,.161,.49,span+.49,trim)
  for(let d=start+1;d<finish;d+=4){
    box(3.88,4.74,d,4.63,.11,.115,0x6a7877)
    box(2.27,4.645,d,.11,.08,2.12,0xffedc6,'lamps')
    box(6.91,3.36,d,.13,6.58,.12,trim)
    if(d+2<finish)photo(6.98,6.31,d+1.97,3.93,1.78,'towers',coach?0x8bafc1:0x819094,cell((d+32)%4,2))
  }
  box(6.76,5.22,mid,.24,.44,span,trim)
  box(6.76,7.33,mid,.24,.27,span,trim)
  sign(6.42,6.34,0,coach?(source?0:1):(source?2:3),8.75)
  for(const d of [-20,-10,10,20]){
    box(5.58,2.413,d,.275,4.58,.29,0xa9aeaa)
    box(5.58,.415,d,.402,.55,.412,trim)
    box(5.58,3.912,d,.321,.074,.33,trim)
    shade(5.58,d,1.42,1)
  }
  // The public pavement ends just in front of the glazing. Aluminium
  // frames project from the glass and cast shadows on the sill.
  function window(d,w,base=1.11){
    box(6.68,2.18,d,.54,4.07,w,0x30424a)
    const door=base<.5
    photo(6.395,(base+3.79)*.5,d,w-.08,3.79-base,door?'shop':'towers',
      door?0xadbab6:0x809398,door?cell(4,2,4):cell(1,2))
    box(6.365,base,d,.1,.113,w,0x929e9f)
    box(6.334,3.09,d,.138,.102,w,0x526164)
    for(let i=0,n=Math.ceil(w/1.446);i<=n;i++)box(6.326,2.11,d-w/2+i*w/n,.168,3.99,.079,0x647273)
    shade(6.39,d,1.73,w*.66,.139,.82)
  }
  if(coach){
    for(const d of [-18,-12,-6,0,6,12,18]){
      const door=d===6||d===-6
      window(d,5.95,door?.19:.83)
      if(door){
        box(6.29,1.589,d,1.16,.02,5.77,0xede1ad,'enamel')
        for(const k of [-1,1])box(6.137,1.34,d+k*.16,.066,.674,.081,0xb9b7a4)
        box(5.96,.15,d,.848,.03,3.81,0x3f4242,'rubber')
      }
    }
    sign(6.21,3.429,6,source?4:5,3.69)
    sign(6.21,3.429,-6,6,3.69)
    sign(6.21,3.429,18,15,3.69)
    // A row of linked seats at either end keeps the wheelchair boarding
    // path and the queue in front of the two doors clear.
    for(const d of [-12.8,16.1]){
      box(5.66,.47,d,.143,.127,2.88,ink)
      for(const dir of [-1,1]){
        box(5.66,.326,d+dir*1.01,.096,.374,.117,ink)
        box(5.66,.172,d+dir*1.01,.652,.071,.123,ink)
      }
      for(let i=-2;i<=2;i++){
        const z=d+i*.581
        box(5.687,.568,z,.487,.087,.546,0x739497,'enamel')
        box(5.921,.83,z,.087,.49,.546,0x627e88,'enamel')
        box(5.642,.802,z+.281,.45,.049,.046,0xb3b9b1)
        box(5.799,.621,z+.281,.041,.361,.044,0xb3b9b1)
      }
      shade(5.66,d,.89,2.69)
    }
    // Luggage trolleys and luggage pieces have separate recessed wheels,
    // trim bands and telescoping handles.
    for(const d of [-16,-8.65,12.43]){
      box(5.32,.285,d,.799,.083,1.674,0x989c94)
      for(const dir of [-1,1]){
        box(5.32+dir*.33,.738,d-.741,.046,1.031,.044,0xb3b5b1)
        box(5.32+dir*.282,.192,d-.54,.11,.141,.126,ink,'rubber')
        box(5.32+dir*.282,.192,d+.54,.11,.141,.126,ink,'rubber')
      }
      box(5.32,1.237,d-.741,.712,.067,.071,trim)
      for(const [i,z] of [-.375,.011,.457].entries()){
        const top=1+i*.083
        box(5.32,(top+.341)*.5,d+z,.514,top-.341,.342,[0xab5544,0x335066,0xb39772][i],'cloth')
        for(const dir of [-1,1]){
          box(5.32+dir*.084,top+.044,d+z,.023,.121,.027,0xa4a89c)
          box(5.055,(top+.341)*.5,d+z+dir*.093,.018,top-.392,.019,ink,'rubber')
        }
        box(5.32,top+.113,d+z,.221,.041,.049,ink,'rubber')
      }
      shade(5.32,d,.97,1.17)
    }
  }else{
    for(const d of [-18,-6,6,18]){
      // Recessed sectional doors and rubber dock seals. Side shutters
      // remain visibly different from the far office windows.
      box(6.6,2.32,d,.61,4.49,6.58,ink)
      box(6.2,2.45,d,.22,4.06,5.61,0x919ea0)
      for(let i=0;i<23;i++)box(6.071,.58+i*.162,d,.047,.035,5.59,0x515f61)
      for(const dir of [-1,1]){
        box(6.12,2.21,d+dir*3.064,.45,3.98,.4,0x343b3a,'rubber')
        for(let j=0;j<4;j++)box(5.88,.48+j*.49,d+dir*3.064,.052,.241,.4,amber,'enamel')
      }
      box(6.11,4.267,d,.26,.43,6.03,trim)
      shade(6.32,d,1.42,3.77)
    }
    sign(5.921,4.12,6,source?8:9,3.23)
    sign(5.921,4.12,18,14,3.23)
    for(const d of [-13,-1.62,13.32]){
      box(5.394,.187,d,1.17,.13,1.391,0x90735b,'teak')
      for(const k of [-1,1])for(const j of [0,1,2]){
        const y=.479+j*.453,z=d+k*.327
        box(5.394,y,z,1.014,.441,.61,0xb79c78,'teak')
        for(const t of [-1,1])box(4.879,y,z+t*.147,.021,.448,.024,0x333839,'rubber')
        box(4.875,y-.021,z,.022,.102,.14,0xededdf,'enamel')
      }
      shade(5.37,d,1.2,1.07)
    }
    sign(6.58,2.42,-11.67,12,2.39)
    if(p.weigh){
      for(const d of [27,33,39,45,51])window(d,5.9,1.14)
      sign(6.208,3.48,33,11,3.28)
      // The deck is level with the driving surface. Paint is broken into
      // panels over two scale platforms. The control box faces the driver.
      for(const d of [30.6,39.4]){
        box(0,-.007,d,3.86,.05,8.76,0x666d69)
        for(const side of [-1,1])box(side*1.079,.018,d,.61,.009,8.74,0x818583)
        for(let i=0;i<8;i++)box(0,.023,d-4.12+i*1.136,3.8,.012,.035,ink)
      }
      for(const side of [-1,1]){
        for(let i=0;i<22;i++)box(side*1.936,.053,26.593+i*.8,.195,.107,.79,i%2?amber:ink,'enamel')
        if(side>0)for(const dir of [-1,1])for(let i=0;i<5;i++)
          box(side*2.02,.087+i*.18,35+dir*8.7,.144,.179,.144,i%2?amber:ink,'enamel')
      }
      box(2.92,1.104,42,.184,1.966,.19,ink)
      box(2.92,2.01,42,.609,.721,.511,0x777e77)
      box(2.92,2.09,41.73,.398,.272,.034,0x262b29)
      box(2.92,1.958,41.706,.244,.041,.011,0x6ca28b,'lamps')
      shade(2.92,42,.57,.63)
    }else{
      box(.856,.587,-8.935,5.26,1.174,2.73,0x99998f,'stone')
      box(.856,1.186,-8.935,5.41,.122,2.77,0x797d7c)
      for(let i=0;i<7;i++)box(-1.62+i*.529,.856,-10.322,.49,.23,.063,i%2?ink:amber,'enamel')
      // Warn the approaching driver before the solid dock. The left
      // aisle leads past it to the starting position for reversing.
      for(let i=0;i<8;i++){
        const d=-10.6-i*.74
        b.quad('paint',offset(p,-1.88,.018,d),offset(p,-1.88,.018,d-.23),
          offset(p,2.01,.018,d-1.19),offset(p,2.01,.018,d-.96),amber)
      }
      for(const x of [-.88,.88])box(x,.734,-7.493,.37,.72,.177,0x222c2b,'rubber')
      for(let i=0;i<14;i++)box(-1.62+i*.38,1.167,-7.524,.38,.151,.087,i%2?amber:ink,'enamel')
      box(1.625,2.276,-9.898,.134,2.25,.132,ink)
      sign(1.625,3.31,-9.812,9,2.99,false)
      b.plane('stationBoards',q(1.625,3.31,-9.741),2.99,.748,0xffffff,Math.PI,cell(9,2,8,.004))
      shade(1,-8.95,4.22,2.31,.019,.845)
    }
  }
}

export function stationModels(b,r,a,z){
  for(const station of r.stations||[])if(station.s>=a&&station.s<z)court(b,station)
}
