import * as T from 'three'
import {printPanel} from './cycle-finish.js'
import {kit,profile} from './people.js'
import {scooter,bicycle,sprocket} from './cycle-pose.js'

const {PI,sin,cos}=Math
const dark=0x292e36,rubber=0x20232a,alloy=0xb7bfc4,steel=0x626c76
const amber=0xffa327,tail=0xcf2427
const sides=[-1,1]
function pipe(b,points,r,tint,n,radial=8){
  const curve=new T.CatmullRomCurve3(points.map(a=>new T.Vector3(...a)))
  b.add(new T.TubeGeometry(curve,n,r,radial,false),tint,0,0,0)
}

// Rims, valves, reflectors and spokes turn as one about the axle. Forks,
// brakes and mudguards stay on the frame. The contact radius includes tread.
function rim(b,r,z,metal,detail){
  const n=detail?32:24,tyre=metal?.043:.024
  const ring=(radius,tint,tube,segments=4)=>{
    b.add(new T.TorusGeometry(radius,tube,segments,n),tint,0,r,z,PI/2)
  }
  ring(r-tyre,rubber,tyre,detail?6:4)
  ring(r-tyre*1.87,metal?steel:alloy,metal?.018:.011)
  const inside=r-tyre*1.86,hub=metal?.068:.031
  b.add(new T.CylinderGeometry(hub,hub,.115,detail?12:6),metal?dark:steel,0,r,z,0,0,PI/2)
  const count=metal?5:detail?16:12
  for(let i=0;i<count;i++){
    const a=i*2*PI/count,d=i%2?1:-1
    const u=a+(metal?.27:d*.62)
    const x=metal?0:d*.046
    b.tube([x,r+hub*.81*cos(u),z+hub*.81*sin(u)],[0,r+inside*cos(a),z+inside*sin(a)],
      metal?.021:.0037,metal?steel:alloy,metal?5:3,metal?.014:.0028)
  }
  if(!detail)return
  if(metal){
    b.add(new T.CylinderGeometry(.101,.101,.008,20),alloy,-.046,r,z,0,0,PI/2)
    b.add(new T.CylinderGeometry(.057,.057,.013,14),dark,-.052,r,z,0,0,PI/2)
    for(let k=0;k<10;k++){
      const a=k*.2*PI
      b.add(new T.CircleGeometry(.0064,5),dark,-.0506,r+.086*cos(a),z+.086*sin(a),-PI/2)
    }
  }else{
    for(const d of sides)b.box(0,r+d*.212,z,.018,.026,.086,amber)
  }
  b.tube([0,r-inside,z],[0,r-inside+.026,z],.005,rubber,4)
}
export function rollingWheel(model){
  const b=kit()
  rim(b,model.radius,0,model.powered,true)
  return b.geometry().translate(0,-model.radius,0)
}

// Roll the painted crown down either side of the tyre.
function mudguard(b,z,r,front,wide,color,coarse=false){
  const a=front?-1.047:-1.15,span=front?2.58:3.16
  const w=wide?.071:.044,steps=coarse?6:12
  const section=coarse?[-1,0,1]:[-1.04,-1,-.72,.72,1,1.04],n=section.length
  const vs=[],idx=[]
  for(let i=0;i<=steps;i++){
    const t=a+span*i/steps
    for(const d of section){
      const radius=r+(Math.abs(d)>1?-.012:Math.abs(d)===1?.009:.033)
      vs.push(w*d,r+radius*cos(t),z+radius*sin(t))
    }
    if(i===0)continue
    for(let j=0;j<n-1;j++){
      const k=i*n+j
      idx.push(k-n,k,k+1,k-n,k+1,k-n+1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vs,3))
  g.setIndex(idx);g.computeVertexNormals()
  b.add(g,color,0,0,0)
}

function handlebar(b,m,ink,detail,sport){
  const {powered,gripY:y,gripZ:z}=m
  b.tube([0,y-.28,-.426],[0,y-.011,-.39],.021,steel)
  for(const d of sides){
    b.tube([0,y-.018,-.39],[d*.118,y-.014,-.364],.018,alloy)
    b.tube([d*.118,y-.014,-.364],[d*.191,y,z-.012],.016,alloy)
    b.tube([d*.17,y,z-.016],[d*.303,y,z+.016],.017,rubber,8)
    b.egg(d*.303,y,z+.016,.009,.017,.017,dark)
    if(powered){
      const mirror=[d*.259,1.182,-.39]
      b.tube([d*.173,y,-.354],mirror,.009,dark)
      b.egg(...mirror,.06,.039,.022,dark,-d*.16,0,d*.27)
      b.egg(d*.256,1.182,-.373,.052,.031,.011,0x94afbf,-d*.16,0,d*.27)
    }
    if(!detail)continue
    b.tube([d*.156,y,z-.024],[d*.19,y,z-.017],.029,rubber,8)
    b.tube([d*.16,y,z-.026],[d*.179,y-.017,z-.085],.009,dark)
    b.tube([d*.179,y-.017,z-.085],[d*.288,y-.023,z-.063],.007,steel)
    b.egg(d*.288,y-.023,z-.063,.01,.01,.012,alloy)
    b.tube([d*.159,y-.014,z-.022],[d*.083,y-.138,-.41],.005,dark,4)
    b.tube([d*.083,y-.138,-.41],[d*.012,y-.188,-.417],.005,dark,4)
  }
  if(!powered)return
  b.egg(0,y+.021,-.339,.107,.052,.065,dark)
  b.egg(0,y+.034,-.329,.092,.044,.06,0x617679)
  if(sport){
    b.add(profile([[y-.094,.096,.063],[y-.068,.17,.088],[y+.023,.169,.097],
      [y+.062,.138,.079],[y+.068,.002,.003]],12,.48),ink,0,0,-.394)
    b.add(profile([[y-.058,.124,.034],[y-.043,.145,.046],[y+.025,.14,.044],
      [y+.037,.11,.029]],10,.39),dark,0,0,-.47)
    for(const d of sides){
      b.box(d*.06,y-.008,-.516,.099,.035,.012,0xbfdbea,-d*.07,0,d*.072)
      b.box(d*.058,y-.001,-.524,.085,.016,.006,0xffffee,-d*.068,0,d*.072)
      b.box(d*.115,y-.034,-.509,.036,.009,.009,amber,-d*.13,0,d*.1)
    }
    return
  }
  b.egg(0,y-.019,-.39,.141,.092,.116,ink)
  b.add(new T.CylinderGeometry(.081,.088,.042,20),dark,0,y-.018,-.489,0,PI/2)
  b.add(new T.TorusGeometry(.071,.009,6,20),alloy,0,y-.018,-.51)
  printPanel(b,'lamp',0,y-.018,-.514,.135,.135,PI)
}

function stepThrough(b,ink,detail,delivery,sport){
  const {front,rear,radius,deck}=scooter
  // Form a wheel well behind the front mudguard. The upper lamp stays
  // on the steering head while the lower shield curves around the tyre.
  function panel(...args){
    const g=profile(...args),p=g.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      if(Math.abs(x)>.115||z>-.225||y>.51)continue
      const clearance=Math.sqrt(Math.max(0,(radius+.051)**2-(y-radius)**2))
      p.setZ(i,Math.max(z,front+clearance))
    }
    g.computeVertexNormals()
    return g
  }
  // Step-through apron. The wheel turns below its rising front lip.
  b.add(panel([[.149,.125,.206,-.077,.49],[.166,.166,.213,-.082,.8],
    [.196,.18,.235,-.091],[.219,.172,.238,-.086]],14,.48),ink,0,0,0)
  b.add(panel([[.204,.177,.216,-.078],[deck,.161,.211,-.078],
    [deck,.001,.001,-.078]],14,.48),dark,0,0,0)
  b.add(panel([[.189,.147,.044,-.267,.6],[.258,.174,.064,-.287,.92],
    [.385,.184,.066,-.315],[.499,.181,.062,-.369],
    [.556,.179,.091,-.395],[.58,.18,.127,-.411],
    [.684,.169,.132,-.418],[.774,.149,.103,-.405],
    [.85,.079,.053,-.397,.88],[.85,.018,.026,-.397,.69]],14,.67),ink,0,0,0)
  // A separate dark inner shield and a narrow band around the ignition.
  b.add(panel([[.211,.139,.026,-.237],[.47,.155,.029,-.296],
    [.685,.143,.048,-.317],[.756,.112,.035,-.329],
    [.81,.026,.02,-.351]],12,.68),dark,0,0,0)
  // Chrome piping set into the leg shield and an inset direction indicator.
  if(sport){
    b.add(profile([[.57,.045,.012,-.542],[.676,.087,.024,-.547],
      [.781,.112,.02,-.501],[.79,.095,.01,-.481]],12,.55),dark,0,0,0)
    for(const d of sides){
      b.tube([0,.66,-.572],[d*.074,.723,-.545],.008,alloy,6)
      b.tube([d*.074,.723,-.545],[d*.084,.748,-.53],.006,0xe0faff)
    }
  }else{
    b.add(new T.TorusGeometry(.027,.005,5,16),alloy,0,.712,-.545,0,.29)
    b.egg(0,.712,-.546,.025,.025,.006,0x314655,0,.29)
    b.tube([-.014,.709,-.554],[0,.698,-.558],.003,alloy)
    b.tube([0,.698,-.558],[.014,.721,-.551],.003,alloy)
  }
  b.add(panel([[.794,.052,.055,-.404],[.877,.069,.064,-.4],
    [.956,.044,.048,-.39]],10),ink,0,0,0)

  // Raised battery case ahead of the rear wheel and swept rear quarters.
  b.add(profile([[.16,.125,.103,.143,.48],[.219,.162,.117,.149],
    [.419,.183,.117,.167],[.547,.186,.121,.192]],12,.56),dark,0,0,0)
  b.add(profile([[.5,.138,.26,.303,.49],[.548,.193,.341,.348],
    [.637,.195,.345,.351],[.67,.171,.311,.322,.89],
    [.68,.138,.259,.296,.42]],14,.65),ink,0,0,0)
  for(const d of sides){
    b.add(profile([[.261,.028,.083,.173,.48],[.307,.039,.122,.202,.72],
      [.385,.052,.183,.24],[.493,.058,.244,.284],[.567,.065,.266,.314],
      [.619,.052,.248,.309]],12,.62),ink,d*.141,0,0)
    b.tube([d*.123,radius,rear],[d*.123,.548,.423],.02,steel)
    b.tube([d*.082,radius,front],[d*.082,.49,-.469],.027,dark)
    b.tube([d*.082,.48,-.47],[d*.066,.681,-.388],.017,alloy)
    b.tube([d*.084,radius,rear],[d*.084,.288,.134],.035,steel)
    const tilt=-d*.78
    b.egg(d*.138,.648,-.509,.029,.065,.018,dark,tilt,.045)
    b.egg(d*.144,.648,-.515,.021,.053,.012,amber,tilt,.045)
    if(!detail)continue
    b.tube([d*.18,.278,-.304],[d*.191,.536,-.379],.006,steel,5)
    b.tube([d*.191,.536,-.379],[d*.163,.75,-.408],.006,steel,5)
    pipe(b,[[d*.198,.54,.14],[d*.205,.566,.31],[d*.197,.585,.434],
      [d*.194,.592,.48],[d*.174,.604,.556]],.007,alloy,9,5)
    for(let k=0;k<3;k++){
      const z=.331+k*.034
      b.tube([d*.198,.477,z],[d*.202,.51,z+.038],.006,dark,4)
    }
    b.egg(d*.098,.239,front,.011,.038,.038,dark)
    b.egg(d*.108,.239,front,.004,.016,.016,steel)
    b.tube([d*.17,.204,-.205],[d*.17,.203,.087],.008,steel)
    b.egg(d*.118,.599,.668,.033,.024,.028,amber)
    for(const z of [-.16,-.104,-.048,.008,.064])b.box(d*.094,deck+.001,z,.107,.004,.01,0x44494a)
  }

  b.add(profile([[.64,.151,.256,.307,.39],[.68,.173,.301,.321],
    [.726,.166,.291,.324],[.744,.134,.252,.31],
    [.754,.033,.12,.28]],16,.72),0x29272d,0,0,0)
  b.egg(0,.628,.689,.119,.045,.027,dark)
  b.egg(0,.628,.706,.101,.031,.014,tail)
  b.box(0,.547,.677,.124,.036,.128,dark,0,.49)
  b.box(0,.5,.726,.211,.117,.027,rubber,0,-.22)
  printPanel(b,'registration',0,.503,.741,.2,.103,0,-.22)
  if(!delivery){
    pipe(b,[[-.151,.619,.51],[-.158,.728,.621],[-.139,.742,.638],
      [0,.743,.642],[.139,.742,.638],[.158,.728,.621],[.151,.619,.51]],.017,alloy,16)
  }
}
function carrier(b,detail){
  for(const d of sides)b.tube([d*.13,.62,.543],[d*.14,.8,.663],.016,steel)
  // The insulated box has a separate plinth, welted lid, reflector and straps.
  const band=(y,h,w,color)=>b.add(profile([[y,w,w*.88],[y+h,w,w*.88]],12,.33),color,0,0,.601)
  band(.755,.041,.202,dark)
  b.add(profile([[.787,.172,.172,0,.46],[.814,.227,.197],
    [1.127,.231,.203],[1.159,.216,.187],[1.161,.001,.001]],12,.31),0xffb626,0,0,.601)
  band(.803,.042,.231,dark)
  band(.924,.034,.235,0xffefb5)
  band(1.082,.034,.238,dark)
  if(!detail)return
  printPanel(b,'courier',0,.998,.808,.237,.082)
  for(const d of sides){
    printPanel(b,'courier',d*.233,1.009,.601,.279,.096,d*PI/2)
    b.box(d*.143,.965,.803,.022,.317,.012,dark)
    b.box(d*.143,1.065,.812,.036,.025,.012,steel)
    b.box(d*.22,1.144,.6,.018,.018,.328,dark)
    b.box(d*.143,1.16,.6,.022,.009,.319,dark)
  }
}

// Swept basket stays, open top, graduated rails and a perforated bottom.
function basket(b,detail,shared,ink){
  const y=.694,z=-.636
  b.add(profile([[y,.001,.001],[y,.139,.107],[y+.024,.144,.111]],12,.39),dark,0,0,z)
  for(const d of sides){
    b.tube([d*.057,.326,-.535],[d*.129,y,z],.008,steel)
    b.tube([d*.085,y,-.543],[d*.073,.794,-.414],.011,dark)
    for(const a of sides){
      b.tube([d*.124,y,z+.097*a],[d*.151,y+.185,z+.119*a],.008,dark)
      if(detail&&d===1){
        for(let i=-2;i<=2;i+=2){
          b.tube([i*.04,y,z+.106*a],[i*.049,y+.185,z+.134*a],.004,dark,4)
          b.tube([a*.139,y,z+i*.03],[a*.166,y+.185,z+i*.037],.004,dark,4)
        }
      }
    }
  }
  if(shared){
    b.add(profile([[y+.014,.145,.113],[y+.055,.152,.12],[y+.067,.151,.117]],12,.37),ink,0,0,z)
    b.add(profile([[y+.175,.17,.135],[y+.19,.17,.135]],12,.37),ink,0,0,z)
  }
  const n=detail?4:2
  for(let i=1;i<=n;i++){
    const k=i/n,h=y+k*.185,w=.139+.028*k,l=.106+.027*k
    b.add(profile([[h-.006,w,l],[h+(i===n?.012:.003),w,l]],12,.37),i===n?steel:dark,0,0,z)
  }
  b.box(0,.789,-.769,.121,.065,.012,dark,0,-.147)
  printPanel(b,'basket',0,.789,-.777,.119,.063,PI,-.147)
}
function cityFrame(b,ink,detail,shared){
  const {front,rear,radius}=bicycle,{y,z}=sprocket
  // Low swept step-through frame with seat stays and a split rear triangle.
  const bend=(points,r,n=7)=>pipe(b,points,r,ink,n)
  bend([[0,y,z],[0,.441,-.145],[0,.586,-.235],[0,.739,-.417]],.035,10)
  if(shared){
    // A step-through rental with an enclosed drive and a rear wheel lock.
    b.add(profile([[.269,.011,.253,.301],[.314,.02,.281,.306],[.388,.016,.21,.281]],10,.48),
      ink,.093,0,0)
    for(const d of sides)b.box(d*.053,.596,.38,.026,.087,.069,dark,0,.45)
    b.box(0,.646,.344,.125,.035,.069,dark,0,.45)
  }else bend([[0,.452,.109],[0,.493,-.152],[0,.57,-.221],[0,.736,-.412]],.017)
  b.add(new T.CylinderGeometry(.045,.045,.157,10),ink,0,y,z,0,0,PI/2)
  b.tube([0,.704,-.435],[0,.821,-.401],.036,ink,9)
  b.tube([0,y,z],[0,.733,.181],.027,ink,9)
  b.tube([0,.717,.173],[0,.876,.211],.022,steel,8)
  b.tube([0,.718,.171],[0,.755,.184],.034,dark)
  b.add(profile([[.837,.053,.095],[.861,.105,.131,.006],
    [.891,.096,.121,.007],[.894,.023,.05,.021]],10,.7),dark,0,0,.198)
  for(const d of sides){
    bend([[d*.065,radius,front],[d*.059,.527,-.474],[d*.057,.626,-.455],
      [d*.046,.671,-.442],[0,.724,-.427]],.02,8)
    if(detail){
      for(const u of [front,rear])b.add(new T.CylinderGeometry(.016,.016,.019,6),steel,d*.074,radius,u,0,0,PI/2)
      b.tube([d*.059,.525,-.474],[d*.058,.566,-.466],.021,alloy,8)
    }
    b.tube([d*.065,radius,rear],[d*.072,y,z],.014,ink)
    b.tube([d*.065,radius,rear],[d*.029,.693,.166],.013,ink)
    b.tube([d*.075,radius,rear],[d*.075,.718,.618],.009,steel)
    b.tube([d*.075,.718,.328],[d*.075,.718,.675],.011,dark)
    b.tube([d*.075,.718,.328],[d*.043,.661,.153],.009,steel)
  }
  for(const u of [.35,.505,.671])b.tube([-.08,.718,u],[.08,.718,u],.01,dark)
  b.box(0,.689,.679,.091,.055,.028,tail,0,.37)
  const hub=.092
  b.add(new T.CylinderGeometry(.087,.087,.013,18),steel,hub,y,z,0,0,PI/2)
  b.add(new T.CylinderGeometry(.06,.06,.02,14),dark,hub,y,z,0,0,PI/2)
  for(const d of sides)b.tube([hub,y+d*.084,z],[hub,radius+d*.043,rear],.006,dark,5)
  b.tube([hub,.395,.063],[hub,.385,.527],.013,ink)
  if(!detail)return
  b.egg(0,.753,-.466,.04,.037,.041,0xfff9dc)
  b.add(new T.TorusGeometry(.041,.009,4,15),steel,hub,radius,rear,PI/2)
  for(const d of sides){
    b.tube([d*.056,.344,rear],[d*.044,.601,.725],.005,steel)
    b.tube([d*.056,.344,front],[d*.046,.544,-.264],.005,steel)
  }
}

// At street distances the paint, carrier, lamps, helmet and wheel travel
// must still agree with the close model. Omit cables and small fittings.
function distanceModel(b,m,ink,delivery,sport,shared){
  const {front,rear,radius:r,powered,gripY:y,gripZ:z}=m
  mudguard(b,front,r,true,powered,powered?ink:steel,true)
  mudguard(b,rear,r,false,powered,dark,true)
  // Keep the fork, suspension and stays on opposite sides of the tyre
  // envelope when the smaller batches replace the full chassis.
  for(const d of sides){
    const u=d*(powered?.085:.064),tip=[u,2*r+.027,-.46]
    b.tube([u,r,front],tip,powered?.025:.018,powered?steel:ink,5)
    b.tube(tip,[0,.726,-.421],.017,ink,4)
  }
  b.tube([0,.7,-.423],[0,y,-.38],.023,dark,5)
  b.tube([-.303,y,z],[.303,y,z],.022,dark,5)
  // The wrist is fixed to the grip even when the elbow is animated.
  for(const d of sides)b.add(new T.SphereGeometry(1,6,4).scale(.052,.041,.041),
    0xf2ba8d,d*m.gripX,y,z-.014)
  if(powered){
    b.add(profile([[.15,.155,.185,-.07],[.22,.18,.197,-.075],
      [.228,.144,.18,-.064]],8,.45),dark,0,0,0)
    b.add(profile([[.18,.134,.1,.157],[.412,.178,.115,.157],
      [.498,.182,.136,.164]],8,.57),dark,0,0,0)
    b.add(profile([[.497,.137,.277,.316],[.571,.195,.342,.349],
      [.646,.187,.327,.332],[.693,.164,.284,.312]],8,.57),ink,0,0,0)
    b.add(profile([[.19,.16,.039,-.234],[.385,.183,.057,-.282],
      [.511,.183,.09,-.366],[.575,.179,.121,-.402],
      [.655,.17,.133,-.416],[.785,.126,.08,-.401],[.945,.052,.051,-.39]],8,.64),ink,0,0,0)
    for(const d of sides){
      b.add(profile([[.265,.026,.071,.167],[.421,.05,.182,.238],
        [.576,.059,.26,.31]],6,.61),ink,d*.139,0,0)
      b.tube([d*.102,r,rear],[d*.114,.546,.37],.031,steel,5)
      b.tube([d*.082,r,rear],[d*.078,.276,.145],.023,steel,5)
    }
    if(sport){
      b.add(profile([[y-.094,.096,.063],[y-.054,.171,.097],[y+.031,.163,.09],
        [y+.068,.002,.003]],8,.5),ink,0,0,-.394)
      b.box(0,y-.009,-.486,.257,.073,.044,dark)
      for(const d of sides)b.box(.06*d,y-.006,-.51,.11,.037,.014,0xf1f9ff,0,0,d*.08)
    }else{
      // Closed housing and lens. A tube alone leaves a hole in the
      // headlamp when another rider approaches the camera head-on.
      b.add(new T.CylinderGeometry(.089,.089,.155,10),ink,0,y,-.4195,0,PI/2)
      b.tube([0,y,-.491],[0,y,-.525],.069,alloy,10)
      b.add(new T.CircleGeometry(.069,10),0xfff4d9,0,y,-.525,PI)
    }
    b.add(new T.SphereGeometry(1,8,4).scale(.17,.06,.32),rubber,0,.688,.319)
    for(const d of sides){
      b.tube([d*.169,y,z],[d*.254,1.178,-.391],.01,rubber,3)
      b.add(new T.SphereGeometry(1,6,3).scale(.058,.039,.024),rubber,d*.254,1.178,-.391)
      b.add(new T.SphereGeometry(1,6,3).scale(.025,.052,.018),amber,d*.135,.639,-.511,-d*.73)
    }
    b.box(0,.628,.696,.17,.05,.034,tail)
    b.box(0,.506,.728,.19,.11,.016,0xc2d9d2,0,-.22)
  }else{
    for(const d of sides){
      b.tube([d*.064,r,rear],[d*.067,.304,.057],.016,ink,5)
      b.tube([d*.064,r,rear],[d*.033,.68,.166],.014,ink,5)
      b.tube([d*.063,r,rear],[d*.069,.717,.615],.012,steel,4)
    }
    b.tube([0,.304,.057],[0,.479,-.173],.036,ink,5)
    b.tube([0,.479,-.173],[0,.726,-.423],.036,ink,5)
    if(shared){
      b.add(profile([[.27,.011,.253,.301],[.314,.02,.281,.306],[.388,.016,.21,.281]],6,.48),ink,.093,0,0)
      b.box(0,.644,.344,.125,.05,.069,dark,0,.45)
    }else b.tube([0,.451,.101],[0,.521,-.199],.02,ink,4)
    b.tube([0,.3,.057],[0,.877,.211],.026,ink,6)
    b.box(0,.867,.211,.167,.05,.24,dark)
    b.box(0,.718,.503,.14,.026,.345,dark)
    for(const h of [.694,.789,.875])
      b.add(profile([[h,.153,.123],[h+.022,.153,.123]],8,.5),shared&&h===.694?ink:dark,0,0,-.636)
    for(const d of sides)b.tube([d*.065,r,front],[d*.142,.895,-.61],.01,steel,4)
  }
  if(delivery){
    b.box(0,.976,.602,.46,.367,.394,0xffb626)
    for(const h of [.799,1.103])b.box(0,h,.602,.47,.039,.407,dark)
    b.box(0,.941,.602,.47,.034,.406,0xffefb5)
  }
}

export function lightWheel({radius:r,powered}){
  const b=kit(),w=powered?.043:.024
  b.add(new T.TorusGeometry(r-w,w,4,14),rubber,0,0,0,PI/2)
  const n=powered?5:8
  for(let i=0;i<n;i++){
    const a=i*PI*2/n
    b.tube([0,0,0],[0,(r-w)*cos(a),(r-w)*sin(a)],powered?.018:.004,alloy,3)
  }
  if(powered)b.add(new T.CylinderGeometry(.085,.085,.104,7),steel,0,0,0,0,0,PI/2)
  else for(const d of sides)b.box(0,d*.212,0,.018,.026,.086,amber)
  return b.geometry()
}

// A raised passenger backrest and a spare child helmet distinguish the
// family scooters from the one-seat sports models in the school racks.
function backrest(b,ink){
  for(const d of sides){
    b.tube([d*.128,.698,.601],[d*.132,.952,.618],.014,steel)
    b.tube([d*.133,.91,.617],[d*.171,.846,.389],.019,dark)
  }
  b.add(profile([[.83,.111,.028,.609],[.861,.155,.043,.61],
    [1.011,.153,.046,.624],[1.038,.086,.033,.629]],10,.59),ink,0,0,0)
  b.egg(0,.944,.578,.133,.094,.041,dark)
  b.box(0,.978,.672,.145,.029,.009,tail)
  b.egg(0,.803,.259,.127,.112,.144,0xffd465)
  b.egg(0,.785,.163,.116,.074,.071,0x3a4755)
}

export function cycleModel(ink,m,{delivery=false,parked=false,far=false,sport=delivery,shared=false}={}){
  const coat=tint=>tint===ink?-.94:tint===alloy||tint===0x94afbf?1:
    tint===steel||tint===tail||tint===amber?.56:tint===0xffffff?.33:0
  const b=kit(coat),{radius,front,rear,powered}=m
  if(far){
    distanceModel(b,m,ink,delivery,sport,shared)
    return b.geometry()
  }
  if(parked){
    for(const z of [front,rear])rim(b,radius,z,powered,false)
    if(powered&&!sport)backrest(b,ink)
    if(!powered)for(const d of sides){
      b.tube([d*.109,.304,.057],[d*.109,.304+.16*d,.057],.012,steel)
      b.box(d*.14,.304+.16*d,.057,.1,.031,.075,dark)
    }
    b.tube([.044,.252,.251],[.176,.008,.314],.012,dark)
  }
  mudguard(b,front,radius,true,powered,powered?ink:steel)
  mudguard(b,rear,radius,false,powered,dark)
  if(powered)stepThrough(b,ink,!parked,delivery,sport)
  else{
    cityFrame(b,ink,!parked,shared)
    basket(b,!parked,shared,ink)
  }
  handlebar(b,m,ink,!parked,sport)
  if(delivery)carrier(b,true)
  return b.geometry()
}
