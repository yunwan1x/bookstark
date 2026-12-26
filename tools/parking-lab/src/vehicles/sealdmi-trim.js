import {sealSelector,sealParking,startButton} from '../cockpit/console-controls.js'
import {windscreenDepth,windscreenGrid,windscreenPoint} from './front-shell.js'
import {dmiRimY,dmiWindshieldRim} from './sealdmi.js'
// 2023 Seal DM-i. Upholstery, vent returns, switchgear and the high centre
// bridge live in cabin space and share the sill, instrument and seat datums.
const rubber=1,satin=2,cloth=3,grille=4,light=5,thread=6,stitch=7,wood=9,speaker=10,crystal=15,lacquer=16
const black=0x101216,ink=0x080a0c,chrome=0xc0c4c6,gun=0x686b70,walnut=0x64453b
const claret=0x8e5553,leather=0x764542,shaded=0x4d3030,linen=0xe3d6c9,biscuit=0xb8a797,threadColor=0xb58879
const smooth=t=>t<0?0:t>1?1:t*t*(3-2*t)
// Glazed panels stop short of the two roof seals and the transverse rib.
// The visible opening is smaller than the black frit on the outer glass.
export const sealPanes=[[.044,.119],[.127,.204]]

// Clip the existing inner lamination's top facets at the same curved
// aperture as the exterior. These opaque ceramic facets are part of cabin
// trim, so the rendered header and direct-vision ray tree close together.
export function sealWindshieldFrit(car,quad){
  const rim=dmiWindshieldRim(car)
  if(!rim)return
  const {nx,ny}=windscreenGrid
  const first=Math.max(0,Math.floor(ny*((rim[0]-rim[1])/car.h-.61)/.336))
  const section=j=>Array.from({length:nx+1},(_,i)=>{
    const p=windscreenPoint(car,2*i/nx-1,j/ny)
    const d=p[1]-dmiRimY(rim,p[0])
    p[2]+=.0007 // the inner face, clear of the render-only pane
    return {p,d}
  })
  const clip=tri=>{
    const face=[]
    for(let i=0;i<3;i++){
      const {p,d}=tri[i],{p:q,d:e}=tri[(i+1)%3]
      if(d>=0)face.push(p)
      if((d>=0)!==(e>=0))face.push(p.map((v,k)=>v+(q[k]-v)*d/(d-e)))
    }
    if(face.length>=3)quad(face[0],face[1],face[2],face[3]??face[2],black,black)
  }
  let lower=section(first)
  for(let j=first+1;j<=ny;j++){
    const upper=section(j)
    for(let i=0;i<nx;i++){
      clip([lower[i],lower[i+1],upper[i]])
      clip([lower[i+1],upper[i+1],upper[i]])
    }
    lower=upper
  }
}

export function sealHeadlining({zone,car,lining,roof,span,ft,crown,quad,sweep,bezel}){
  sealWindshieldFrit(car,quad)
  const half=.554,start=sealPanes[0][0]*car.l,finish=sealPanes[1][1]*car.l
  for(const side of [-1,1])sweep(roof,lining,side*half,side*span,9)
  const join=z=>[z,.014,0x37393a,cloth]
  sweep(roof,[...lining.slice(0,5),join(start)],-half,half,40)
  sweep(roof,[join(finish),...lining.slice(5)],-half,half,40)
  sweep(roof,[join(sealPanes[0][1]*car.l),join(sealPanes[1][0]*car.l)],-half,half)
  for(const [a,b] of sealPanes){
    let last
    for(const [cut,r,dy,c,k] of [
      [0,.0001,.014],[.019,.039,.014,0x333538,cloth],[.022,.04,.016,0x4a4c50,cloth],
      [.025,.039,.02,0x2e2f33,cloth],[.026,.038,.027,0x1c1c1e],[.028,.037,.028,black],
      [.028,.037,.035,0x242529],[.026,.039,.038,gun,satin],[.024,.039,.049,black],
      [.06,.008,.049,0x111215]
    ]){
      const row=[]
      for(let i=0;i<4;i++)for(let j=0;j<10;j++){
        const t=(i+j/9)*Math.PI*.5
        row.push([(i===0||i===3?1:-1)*(half-cut-r)+Math.cos(t)*r,crown+dy,
          (i<2?b*car.l-cut-r:a*car.l+cut+r)+Math.sin(t)*r])
      }
      if(last)for(let j=0;j<row.length;j++){
        const n=(j+1)%row.length
        quad(last[j],row[j],row[n],last[n],c,c,k)
      }
      last=row
    }
  }
  // Lamp cluster between the visors. Its back follows the roof rather
  // than the mirror carrier, so tilting the mirror cannot displace it.
  const cable=(y,x,d)=>[x,y,windscreenDepth(car,x,y)+d]
  sweep(cable,[[-.016,0,black],[-.015,.013,0x232629],[-.011,.021,0x28292d],
    [.011,.021,0x202125],[.015,.013,black],[.016,0,black]],crown-.05,crown+.002,14)
  const pod=(u,v,d)=>[u,crown+.014-d,ft-.004+v]
  bezel(pod,0,0,.241,.215,.045,[
    [0,-.004],[.003,.014,black],[.009,.023,0x353638],[.014,.031,0x27292a],
    [.018,.032,0x505054,satin],[.02,.032,0x1b1d20]
  ],0x17181b,satin)
  for(const s of [-1,1]){
    zone?.(s<0?'readingLeft':'readingRight',pod,s*.083,-.004,.025,.102,.034,.004)
    bezel(pod,.083*s,-.004,.023,.102,.011,[
      [0,.032],[.002,.034,gun,satin],[.004,.035,0xb3b3b1,satin]
    ],0x878885,grille)
    for(const v of [-.014,.022])bezel(pod,s*.027,v,.051,.034,.005,[
      [0,.032],[.002,.034,gun,satin],[.003,.036,0x33363a,satin]
    ],0x27282b)
  }
  bezel(pod,0,.059,.116,.024,.01,[[0,.032],[.002,.034,0x625f60,satin]],0x343538,grille)
}

export function sealPadded(path,brightness){
  for(const v of path){
    if(v[3]===thread||v[3]===stitch){v[2]=threadColor;continue}
    const scale=Math.min(1.08,((v[2]>>8)&255)/59)*brightness*.89
    v[2]=Math.round(168*scale)*65536+Math.round(104*scale)*256+Math.round(101*scale)
  }
}

// The undercut and the light guide turn through the same door section
// on both sides of the 4 mm shut. All dimensions are in metres.
const doorSection=(sill,pad)=>[
    pad.at(-1),[-.047,.059,shaded],[-.051,.057,leather],[-.056,.057,0x5d3e34,wood],
    [-.064,.055,0x835a4a,wood],[-.072,.055,walnut,wood],[-.076,.053,black],
    [-.078,.055,0x4a433c,satin],[-.08,.055,chrome,satin],[-.082,.054,0x719ba2,light],
    [-.084,.054,0x151719],[-.087,.053,0x583432],[-.094,.054,leather,cloth],
    [-.154,.058,0x8c5554,cloth],[-.158,.059,0x8e5757,thread],[-.1595,.059,threadColor],
    [-.162,.059,shaded],[-.164,.058,0xae9e96],[-.169,.06,linen],[-.211,.058,0xede3d8],
    [-.281,.054,linen],[-.324,.046,biscuit],[-.34,.039,black],[-.415,.047,0x252427],
    [-sill+.081,.017,black]
  ]
export function sealFascia({sweep,bezel,dash,rail,w,fw,base,wrap,joint,railY,sill,pad}){
  // Piano-black continuous visor over the recessed displays. The two
  // vanes at each end sit in its lower edge. The blade narrows as it
  // returns to the A post and sweeps down into the centre stack.
  const end=rail-.034
  const curve=x=>.073*(1-smooth((Math.abs(x)-.122)/.128))-.033*smooth((Math.abs(x)-end+.137)/.106)
  const mapper=(x,v,d)=>{
    const drop=curve(x)*smooth((-v-.048)/.106)
    const z=d+.301+.018*(1-smooth((Math.abs(x)-.689)/.147))
    const point=dash(x,z,-v+drop)
    // Return the lower edge of the leather hood behind the tilted cluster.
    // Keep the opening wide enough for the outside edges of the black bezel.
    const recess=1-smooth((Math.abs(x+.21*w)-.137)/.049)
    point[2]-=.047*recess*smooth((-v-.040)/.013)*(1-smooth((-v-.124)/.029))
    return point
  }
  const profile=[
    [-.017,-.059,0x572f32],[-.021,-.015,0x804e4e],[-.027,.003,claret],
    [-.032,.016,0x683739],[-.038,.017,shaded],[-.044,.015,0x21181c],
    [-.045,.012,0x191518],[-.046,.007,black],[-.047,.004,0x06080c,satin],
    [-.079,.003,0x10141a,satin],[-.108,.003,0x0d1216,satin],[-.113,.004,0x1b2128,satin],
    [-.117,.003,ink],[-.119,-.002,ink],[-.120,-.003,0x463129,wood],
    [-.125,-.001,walnut,wood],[-.137,.001,0x81594d,wood],[-.142,.002,walnut,wood],
    [-.1425,.002,0x171619],[-.144,.003,black],[-.145,.006,gun,satin],
    [-.147,.007,chrome,satin],[-.149,.007,0x464c51,satin],[-.150,.006,0x749299,light],
    [-.152,.004,black],[-.154,-.001,0x2b1b1d],[-.157,.001,0x664341,cloth],
    [-.174,.005,0x915e5a,cloth],[-.185,.007,0x905e5d,thread],[-.186,.007,threadColor],
    [-.188,.007,0x603d3c],[-.189,.006,shaded],[-.19,.005,biscuit],[-.193,.008,linen],
    [-.212,.01,0xece3d9],[-.217,.009,linen],[-.221,.005,biscuit],[-.224,.004,0x76655e],
    [-.225,.004,0x86766a],[-.228,.006,0xc5b4a4],[-.33,-.027,linen],
    [-.345,-.038,0xb3a296],[-.35,-.042,black],[-.39,-.15,0x201e20],[-base+.09,-.236,black]
  ]
  // Curl the last 30 mm of the fascia onto the front of each door.
  // Collapse the piano-black visor above the walnut while preserving the
  // thin chrome return. The tangent at the joint follows the side window.
  const start=rail-.087
  sweep(mapper,profile,-start,start,174)
  const outline=doorSection(sill,pad)
  const pairs=[
    [.017,.03],[.045,.045],[.112,.049],[.119,.051],[.120,.056],[.125,.064],[.137,.072],
    [.142,.076],[.144,.077],[.145,.078],[.147,.080],[.150,.082],[.152,.084],[.154,.087],
    [.157,.094],[.174,.154],[.185,.158],[.186,.1595],[.188,.162],[.190,.164],[.193,.169],
    [.224,.211],[.225,.212],[.330,.281],[.345,.324],[.350,.34],[.390,.415],[base-.09,sill-.081]
  ]
  function match(table,value){
    let i=1
    while(i<table.length-1&&table[i][0]<value)i++
    const [a,x]=table[i-1],[b,y]=table[i]
    return x+(y-x)*(value-a)/(b-a)
  }
  const depths=outline.map(([y,d])=>[-y,d])
  for(const side of [-1,1]){
    const curve=profile.map(([v,d])=>{
      const y=match(pairs,-v),depth=y<.045?.059-(.045-y)*1.52:match(depths,y)
      const a=mapper(side*start,v,d),b=mapper(side*(start+.0005),v,d)
      const end=[side*(rail-depth),railY(-y,joint-.002),joint-.002]
      const length=Math.min(.029,(Math.abs(end[0])-start)*.72)
      const lead=Math.min(.046,Math.max(.012,(end[2]-a[2])*.446))
      return [a,a.map((x,j)=>x+(b[j]-x)*length/.0005),
        [end[0],end[1],end[2]-lead],end]
    })
    const corner=(t,i)=>{
      const [a,b,c,d]=curve[i],u=1-t
      return a.map((x,j)=>x*u*u*u+3*b[j]*u*u*t+3*c[j]*u*t*t+d[j]*t*t*t)
    }
    sweep(corner,profile.map(([,,color,material],i)=>[i,0,color,material]),0,1,16)
  }
  // Tapering air registers and the silver tabs on their horizontal vanes.
  for(const side of [-1,1]){
    const x=side*.349*w
    const port=(u,v,d)=>{
      const t=side*u/.092
      return mapper(x+u*(1+v*.46),-.079+v*(1-.227*t)+.004*t,.0055+d)
    }
    port.pitch=.005
    bezel(port,0,0,.184,.061,.014,[
      [0,-.003],[.001,.001,0x292c2d],[.0021,.002,0x989997,satin],
      [.0038,.002,0x272c30,satin],[.006,.0006,0x1b1c20]
    ],0x07090a,grille,8)
    for(let j=-1;j<=1;j++){
      const y=.014*j
      sweep(port,[
        [y-.003,.0014,0x070809],[y-.002,.004,0x141617,satin],[y,.005,0x454b4f,satin],
        [y+.001,.005,0x63666b,satin],[y+.002,.003,0x212325]
      ],-.085,.085,40)
    }
    bezel(port,0,0,.042,.009,.0038,[
      [0,.004],[.001,.008,0x303538],[.0017,.009,0x9a9ea1,satin],[.003,.0095,0x394146,satin]
    ],0x252a2d)
  }
  // Beige glove compartment is a closed panel with a recessed release.
  const glove=(x,y,d)=>[x,base+y-curve(x),fw+.320+d+wrap(x)]
  glove.pitch=.009
  bezel(glove,.242*w,-.282,.29*w,.123,.025,[
    [0,-.064],[.002,-.009,0x503d39],[.004,-.003,0x9d8979],[.007,.004,linen]
  ],0xdacdbf,0)
  bezel(glove,.172*w,-.265,.109,.027,.009,[
    [0,.004],[.002,.006,biscuit],[.004,.008,0xf3e9dc],[.005,.007,0xb9aca3],
    [.008,.006,0x65564c]
  ],0xc9bcac,0)
}

export function sealDoor({zone,sweep,bezel,door,front,side,start,end,joint,sill,pad}){
  const edge=front?joint:start
  const cx=edge+(front?.168:.24)
  const fold=z=>.025*smooth((z-edge)/.46)-.009*smooth((z-edge-.58)/.36)
  const face=(z,y,d)=>door(z,y-fold(z)*smooth((-y-.046)/.075),d)
  const profile=doorSection(sill,pad)
  sweep(face,profile,front?joint+.002:start,end,68)
  if(front)sweep(door,profile.map(([y,d])=>[y,d,0x1b1112,rubber]),joint-.002,joint+.002)
  // Return the higher rear card and the front bolster independently into
  // the pillar. The two waist rails meet at different heights and depths.
  const cap=[...pad,...profile.slice(1)].map(([y,d])=>[y,d,0x372224,rubber])
  for(const z of front?[end]:[start,end]){
    const dir=z===end?1:-1
    sweep((t,y,d)=>face(z+dir*.003*t,y,d*(1-t)-.01*t),cap,0,1,3)
  }
  // Inner pull with a bright teardrop rim, shadowed undercut and a fluted
  // satin surround. Flaring and twisting both axes keeps its forward tip
  // narrow even at oblique head turns.
  function handle(u,v,d){
    return face(cx+u,-.111+v*(1-.31*u/.135)-.099*u,.061+d-.004*(u/.155)**2)
  }
  handle.pitch=.004
  bezel(handle,0,.001,.319,.096,.046,[
    [0,-.006],[.002,.001,shaded],[.004,.003,0x242324],[.006,.005,gun,satin],
    [.008,.005,chrome,satin],[.011,.004,0x393c43,satin]
  ],0x383b40,satin,12)
  for(let j=-7;j<=7;j++){
    const v=.0048*j,y=v+.003,L=Math.sqrt(Math.max(0,1-(v/.04)**2))
    sweep(handle,[[y,.0042,0x4b4d52,satin],[y+.0011,.0054,0xd7d5d4,satin],
      [y+.0022,.0042,0x6f7579,satin]],-.073-.062*L,-.064+.03*L,19)
  }
  // Continuous return instead of a second nested oval. The casting
  // twists around a triangular recess, ending at a raised thumb piece.
  const grip=(t,r,d)=>{
    const c=Math.cos(t),s=Math.sin(t)
    const x=.079*r*c+.005,y=.033*s*r+.012*r*r*c*c-.006+.009*c*r*(1-r)
    return handle(x,y*(.94-.29*c*r)-.055*x,d)
  }
  sweep(grip,[
    [1,.003,black],[.984,.007,0x202125],[.966,.008,black],[.945,.011,0x5a5b5d,satin],
    [.916,.015,0xd3d5d5,satin],[.864,.017,0xe9eaeb,satin],[.79,.018,chrome,satin],
    [.717,.017,0x8f9295,satin],[.665,.015,0x48494d,satin],[.635,.011,0x1c1e20],
    [.623,.008,ink],[.58,.0065,0x121315],[.34,.006,0x202329],[.002,.006,0x16191d]
  ],0,2*Math.PI,72)
  const tongue=(u,v,d)=>{
    const w=1-u*u
    return handle(.041*u-.002,.017*u*u-.018-.003*u+v*w,.009+d*w)
  }
  sweep(tongue,[[-.006,0,ink],[-.005,.003,gun,satin],[-.003,.007,chrome,satin],
    [.001,.009,0xd2d3d4,satin],[.004,.008,0xf5f5f5,satin],[.005,.006,gun,satin],[.006,0,ink]],-.994,.994,34)
  // Roll the ends of the silver switch support into the upholstered card.
  // On top, keep a flat land at the same level as the switch bank.
  const length=Math.min(end-cx+.043,.62)
  const rest=(u,v,d)=>{
    const a=cx-.072+u,rise=.043*(1-smooth(u/.28))
    return face(a,v+rise,.054+d)
  }
  const rail=[
    [-.228,-.009,shaded],[-.226,.004,black],[-.225,.009,gun,satin],
    [-.225,.015,0x77797c,satin],[-.225,.074,0x85898c,satin],
    [-.2258,.084,0x9a9c9d,satin],[-.227,.09,0xa6a8a8,satin],
    [-.229,.094,0xbdbcb8,satin],[-.231,.097,0xb0a9a6,satin],[-.234,.1,0x888985,satin],[-.238,.101,gun,satin],
    [-.242,.103,0x39363a,satin],[-.244,.102,0x211416],[-.246,.104,leather],
    [-.248,.105,claret,stitch],[-.25,.106,0x95615d],[-.269,.106,leather],
    [-.277,.104,shaded],[-.283,.095,0x341f20],[-.304,.06,ink],[-.312,.015,black],[-.34,-.005,black]
  ]
  sweep(rest,rail,.064,length-.073,46)
  for(const leading of [true,false]){
    const r=leading?.064:.073
    sweep((t,v,d)=>{
      const u=r*(1-Math.sin(t))
      const depth=(d+.014)*Math.cos(t)-.014
      return rest(leading?u:length-u,v-.007*(1-Math.cos(t)),depth)
    },rail,0,Math.PI*.5,13)
  }
  if(front){
    const keys=(u,v,d)=>rest(u,-.225+d,.048+v)
    keys.pitch=.007
    const driver=side<0
    bezel(keys,.212,0,driver?.246:.127,.068,.029,[
      [0,-.005],[.002,.002,black],[.003,.002,0xb4a7a2,satin],[.005,.003,0x42454a]
    ],black)
    if(driver){
      // Gallery 7772770 (2023 尊荣型): folding switch forward, round
      // direction pad, separate aft L/R wings, THEN two square door locks.
      // Do not turn the locks or the folding key into a direction selector.
      const u0=.13,r=.0176,back=.1573,outer=.0264
      const edge=v=>u0+Math.sqrt(Math.max(0,(r+.0011)**2-v*v))+.00045
      bezel(keys,.1280,0,.062,.055,.012,[[0,.003],[.0014,.006,gun,satin],[.0026,.006,black]],0x242628,satin)
      zone?.('mirrorPad',keys,u0,0,2*r,2*r,.010,.004,(u,v)=>Math.hypot(u-u0,v)<=r)
      bezel(keys,u0,0,2*r,2*r,r,[[0,.006],[.0014,.008,gun,satin],
        [.0023,.009,chrome,satin],[.0032,.010,0x232527],[.006,.011,0x404347]],0x313336,satin,16)
      for(let i=0;i<4;i++){
        const a=i*Math.PI/2,c=Math.cos(a),s=Math.sin(a)
        const tick=(x,y,h)=>keys(u0+c*x-s*y,s*x+c*y,h)
        for(const k of [-1,1])sweep((x,y,h)=>tick(x,k*(.0105-x)*.74+y,h),
          [[-.00043,.0115,linen],[.00043,.0115,linen]],.0074,.0105)
      }
      const symbol=(u,v,points,side,h=.0091)=>{
        for(let i=1;i<points.length;i++){
          const [a,b]=points[i-1],[c,e]=points[i],ang=Math.atan2(e-b,c-a)
          sweep((t,q,d)=>keys(u+(a+t*(c-a)+q*Math.sin(ang))*.001,
            v+side*(b+t*(e-b)-q*Math.cos(ang))*.001,d),[[-.45,h,linen],[.45,h,linen]],0,1)
        }
      }
      for(const k of [-1,1]){
        // Contour is cut away around the circular pad. Draw exactly the
        // same footprint used by the ray test; thin key gaps remain inert.
        const wing=(v,t,h)=>keys(edge(v)+(back-edge(v))*t,k*v,h)
        sweep(wing,[[0,.0061,black],[.033,.0084,0x3b3c3e],[.972,.0084,0x303134],[1,.0061,black]],.0008,outer,22)
        zone?.(k<0?'mirrorLeft':'mirrorRight',keys,(u0+back)/2,k*(outer+.0008)/2,back-u0,outer-.0008,
          .0084,.0029,(u,v)=>u>=edge(Math.abs(v))+.0002&&u<=back)
        symbol(.151,k*.014,[[2.8,-3.7],[.3,-4.6],[-1.7,-3.7],[-1.8,.6],[-.3,3.2],[1.7,3.8],[2.8,3.5],[2.8,-3.7]],k)
        symbol(.152,k*.014,[[0,3.5],[1.5,5]],k)
        const y=.014*k
        // The two following keys are unlock/lock. There is no door
        // mechanism in the driving simulation; no invented response here.
        bezel(keys,.171,y,.021,.026,.004,[[0,.003],[.001,.006,0x161718],
          [.002,.007,0x484644]],0x38383a)
        sweep(keys,[[y-.003,.0074,linen],[y+.003,.0074,linen]],.17,.174)
        sweep((a,r,h)=>keys(.17+.0028*r*Math.cos(a),y+.0025*r*Math.sin(a),h),
          [[1,.0075,linen],[.65,.0075,linen]],Math.PI*.5,(k===1?1.5:1.26)*Math.PI,9)
      }
    }
    for(const u of driver?[.207,.264]:[.212])for(const v of driver?[-.014,.014]:[0]){
      bezel(keys,u,v,.049,.023,.006,[
        [0,.003],[.002,.004,0x07080a],[.004,.009,0x47494b],[.005,.009,0x31363a]
      ],0x282a2e)
      sweep(keys,[[v-.007,.0094,0xc2c2be],[v+.007,.01,0xded9d7]],u-.012,u-.01)
      const icon=[[-3,-4],[3,-4],[3,4],[-1,4],[-3,2],[-3,-4]]
      for(let j=1;j<icon.length;j++){
        const [x,y]=icon[j-1],[a,b]=icon[j],angle=Math.atan2(b-y,a-x)
        sweep((t,r,h)=>keys(u+.003+.001*(x+t*(a-x)+r*Math.sin(angle)),
          v+.001*(y+t*(b-y)-r*Math.cos(angle)),h),[[-.49,.0095,linen],[.49,.0095,linen]],0,1)
      }
    }
  }
  // Lower door pocket and the inset speaker remain beneath the armrest.
  bezel(face,cx,-.382,.181,.161,.063,[
    [0,.041],[.002,.056,0x171819],[.006,.058,0x545359,satin],[.008,.056,black]
  ],0x353334,speaker,10)
}

export function sealConsole({zone,sweep,bezel,h,fw,base}){
  const centre=fw+.446
  const raised=z=>.084*smooth((-z-.315)/.244)
  const top=(x,z,d)=>[x,.351*h+raised(z)+d,z]
  const strip=(x,z,d)=>top(x,z,d)
  top.pitch=.009
  const along=(z,x,d)=>top(x,z,d)
  // Lower tunnel, floating bridge and satin surface. Leave the charging
  // pocket open between the bridge supports under the forward ramp.
  bezel(top,0,-.101,.256,.915,.042,[
    [0,-.446],[.006,-.265,black],[.011,-.249,0x2f3031]
  ],0x161719,rubber)
  bezel(top,0,.102,.253,.479,.033,[
    [0,-.397],[.003,-.072,black],[.009,-.003,leather]
  ],0x16171b)
  for(const side of [-1,1]){
    const path=[
      [0,-.064,0x17181a],[.091,-.064,0x222126],[.113,-.059,0x141417],[.125,-.048,shaded],
      [.132,-.04,leather],[.134,-.033,claret,stitch],[.135,-.031,0xb17f76],
      [.135,-.012,leather],[.132,-.006,claret],[.126,.002,0xc9bcb0,satin],
      [.123,.004,0xc1c1be,satin],[.121,.003,gun,satin],[.119,.001,0xc4bab3,satin],[0,.001,0xaaa7a5,satin]
    ]
    sweep(along,path.map(([u,...rest])=>[side*u,...rest]),centre-.032,.314,66)
  }
  // Two horizontal vents above the charging mat, split by the adjuster.
  const vent=(u,v,d)=>[u*(1+.815*v),base-.257+v+.004*(1-(u/.139)**2),centre+d-.43*v-.436*u*u]
  vent.pitch=.008
  // Tapered outer shroud, grain and silver blade form a continuous
  // return from the dash to the opening above the charging tray.
  bezel(vent,0,0,.286,.082,.021,[
    [0,-.139],[.001,-.047,shaded],[.003,-.034,leather],[.004,-.026,walnut,wood],
    [.005,-.008,0x4a3733,wood],[.006,-.003,black],[.008,.004,0x28292e],
    [.009,.007,chrome,satin],[.011,.008,gun,satin],[.012,.006,black],[.013,.001,0x17181b]
  ],ink,grille,10)
  for(const y of [-.017,0,.017]){
    sweep(vent,[[y-.002,.003,ink],[y-.0018,.013,0x191a1d,satin],
      [y,.014,0x817f7d,satin],[y+.001,.014,0x4d4e51,satin],[y+.002,.006,0x17181c]],-.128,.128,32)
  }
  for(const x of [-.063,.063]){
    bezel(vent,x,0,.044,.009,.004,[[0,.012],[.001,.017,gun,satin],
      [.002,.018,chrome,satin],[.003,.018,gun,satin]],0x28292a)
  }
  bezel(vent,0,0,.006,.055,.003,[[0,.002],[.001,.015,gun,satin],[.002,.016,chrome,satin]],0x8a8a8d)
  // Suede Qi tray and its two shallow retainers. Use a longitudinal map so
  // the entire bottom surface follows the slope of the console.
  const pad=(u,v,d)=>top(v,u,d)
  pad.pitch=.005
  bezel(pad,-.413,0,.20,.211,.02,[
    [0,.002],[.002,.004,black],[.004,.005,0x3c3a3b],[.006,.005,0x191b1c]
  ],0x7b7e80,cloth)
  for(const x of [-.051]){
    bezel(top,x,-.349,.069,.011,.005,[[0,.005],[.002,.01,0x272629],[.003,.012,gun]],0x454244)
    for(const v of [x-.041,x+.041])bezel(pad,-.43,v,.06,.006,.003,[[0,.004],[.002,.009,0x686b6c,cloth]],0x85878a,cloth)
    bezel(top,x,-.43,.020,.020,.0099,[[0,.006],[.002,.006,0x35373a]],0x777779,cloth)
    sweep(top,[[-.436,.007,0x333333],[-.414,.007,0x37373a]],x+.003,x+.006)
  }
  // Metallic channel around the crystal selector, central parking switch
  // and the knurled EV/mode and volume rollers to its left and right.
  startButton(top,{id:'sealdmi',h},bezel,sweep)
  const shift=(x,z,d)=>strip(x,z+sealSelector,d)
  bezel(shift,0,0,.207,.142,.017,[
    [0,.002],[.002,.006,0x25272a],[.003,.006,chrome,satin],[.005,.006,0x191a1e]
  ],0x101214,lacquer)
  bezel(shift,0,0,.067,.139,.006,[
    [0,.007],[.001,.009,0xb2b4b1,satin],[.004,.009,gun,satin]
  ],0xc1bfbc,satin)
  for(let x=-.025;x<=.0251;x+=.00333){
    const channel=(z,v,d)=>shift(x+v,z,d)
    sweep(channel,[[-.00167,.01,0x1b1d22],[-.00104,.0112,0x353941],
      [.0003,.0125,0xc6c8ca,satin],[.0011,.012,0x646a70,satin],[.00167,.010,0x181a1c]],.007,.024)
  }
  bezel(shift,0,sealParking,.054,.032,.004,[
    [0,.01],[.001,.011,chrome,satin],[.003,.014,black]
  ],0x303135,satin)
  // The dark shift face is inclined towards the driver. Move the
  // lettering with it, including the vertical component of its slope.
  const key=(u,v,d)=>{
    const shoulder=smooth((d-.025)/.049)
    return shift(u*(1-.178*shoulder),v-.023,d-(.79*v+4.4*u*u)*shoulder)
  }
  bezel(key,0,0,.067,.066,.014,[
    [0,.01],[.001,.011,chrome,satin],[.002,.015,gun,satin],[.002,.022,0x252527,satin],
    [.0027,.023,0x918c85,satin],[.004,.024,black],[.004,.026,0x08090c,crystal],
    [.003,.027,0x292d2d,crystal],[.002,.028,0x151718,crystal],[.002,.030,0x3a3b3c,crystal],
    [.001,.032,0x10120f,crystal],[.0003,.037,0x121616,crystal],[0,.041,0x1b1c1d,crystal],
    [.001,.043,0x111213,crystal],[.001,.059,0x0d100f,crystal],[.002,.064,0x363833,crystal],
    [.003,.066,0x131616,crystal],[.004,.068,0x181912,crystal],[.005,.069,0x44494a,crystal],
    [.007,.071,0x21221f,crystal],[.009,.072,0x111310,crystal],[.01,.073,0x606560,crystal],
    [.011,.0735,0x101212,crystal],[.012,.074,0x030607,crystal]
  ],0x060908,crystal,8)
  // Chamfered top and the dark inlay behind the illuminated letters.
  bezel(key,0,-.017,.057,.018,.006,[[0,.066],[.001,.073,0x595952,crystal],
    [.002,.076,0x1b1c1a,crystal],[.003,.078,0x3d423d,crystal],
    [.0045,.079,0x171717,crystal]],0x171716,crystal)
  bezel(key,0,.004,.032,.032,.005,[[0,.073],[.0012,.0749,0x111616,crystal]],
    0x040504,crystal,8)
  // Fine white strokes on the selector, constant in millimetres.
  const letters={
    P:[[0,6],[0,0],[4,0],[4,3],[0,3]],R:[[0,6],[0,0],[4,0],[4,3],[0,3],[4,6]],
    N:[[0,6],[0,0],[4,6],[4,0]],D:[[0,6],[0,0],[3,0],[4,1],[4,5],[3,6],[0,6]]
  }
  for(const [code,path] of Object.entries(letters)){
    const park=code==='P',centre=park?sealParking:-.005+'RND'.indexOf(code)*.0093
    const map=park?shift:key
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[u,v]=path[i],t=Math.atan2(v-z,u-x)
      const line=(s,q,d)=>{
        const k=park?.00154:.00107
        return map((x+s*(u-x)-2)*k+q*Math.sin(t),centre+(z+s*(v-z)-3)*k-q*Math.cos(t),d)
      }
      const y=park?.0147:.0758
      sweep(line,[[-.00052,y,0xfaf6ed],[.00052,y,0xfaf6ed]],0,1)
    }
  }
  zone?.('hazard',shift,-.067,-.05,.059,.022,.007,.005)
  zone?.('gearP',shift,0,sealParking,.054,.032,.014,.008)
  zone?.('gear',key,0,0,.062,.066,.072,.016)
  zone?.('volume',shift,.083,.041,.029,.043,.012,.008) // outer roller; adjacent .051 is drive MODE
  // Millimetre-scale pad printing on the two banks of switches.
  function symbol(x,z,points,c=0xf6f5ed){
    for(let i=1;i<points.length;i++){
      const [a,b]=points[i-1],[u,v]=points[i],t=Math.atan2(v-b,u-a)
      sweep((s,q,d)=>shift(x+.001*(a+s*(u-a)+q*Math.sin(t)),
        z+.001*(b+s*(v-b)-q*Math.cos(t)),d),[[-.58,.007,c],[.58,.007,c]],0,1)
    }
  }
  symbol(-.067,-.05,[[0,-6],[7,5],[-7,5],[0,-6]],0xff796d)
  symbol(-.067,-.05,[[0,-1],[2,2],[-2,2],[0,-1]],0xf6b6a7)
  symbol(-.067,-.029,[[-6,-4],[-6,3],[-2,3],[-2,-4],[-6,-4]])
  for(const d of [0,3])symbol(-.067,-.029,[[d,-1],[d+2,0],[d+3,3]])
  symbol(-.067,-.007,[[-3,3],[0,-3],[3,3]])
  symbol(-.067,-.007,[[-2,1],[2,1]])
  symbol(-.067,-.007,Array.from({length:17},(_,j)=>[5*Math.cos(j*Math.PI/8),5*Math.sin(j*Math.PI/8)]))
  symbol(.067,-.007,[[-4,3],[-7,-2],[-3,-4],[3,-4],[7,-2],[4,3],[-4,3]])
  for(const u of [-3,0,3])symbol(.067,-.007,[[u,5],[u,0]])
  for(let j=0;j<4;j++){
    const d=j*Math.PI*.5
    symbol(.067,-.029,[[0,0],[-4,-2],[-4,-4],[-2,-4],[0,0]].map(([u,v])=>
      [u*Math.cos(d)-v*Math.sin(d),v*Math.cos(d)+u*Math.sin(d)]))
  }
  symbol(.067,-.05,[[-5,4],[-2,-4],[1,4]])
  symbol(.067,-.05,[[2,-4],[2,4],[6,4],[6,-4]])
  for(const side of [-1,1]){
    const x=side*.067
    for(let j=-1;j<=1;j++){
      const z=j*.022-.019
      sweep(shift,[[z,.007,0xd2d0cd],[z+.001,.007,0xfffcf4]],x-.008,x+.008)
    }
    for(const u of [x-.016,x+.016]){
      bezel(shift,u,.041,.031,.047,.005,[[0,.007],[.001,.008,0x06090b]],0x232326,lacquer)
      for(let i=-6;i<=6;i++){
        const a=u+i*.0017
        sweep(shift,[[.033,.008,black],[.037,.014,gun,satin],[.043,.016,chrome,satin],
          [.046,.013,0x77797a,satin],[.05,.009,black]],a-.00076,a+.00076)
      }
    }
  }
  // Paired cup holders and high padded armrest.
  for(const s of [-1,1])bezel(top,s*.052,-.102,.099,.099,.048,[
    [0,.001],[.002,.004,chrome,satin],[.004,.004,gun,satin],[.006,.002,black]
  ],ink,rubber,10)
  bezel(top,0,.131,.258,.392,.048,[
    [0,-.031],[.002,.025,0x242126],[.004,.049,shaded],[.009,.062,leather],
    [.014,.068,claret],[.018,.07,shaded],[.019,.0705,threadColor],[.02,.071,leather],[.027,.073,claret]
  ],0x965d5b,0,16)
}
