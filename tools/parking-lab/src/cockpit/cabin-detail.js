import {compactSwitches,startButton,sportSwitch} from './console-controls.js'
import * as T from 'three'
import {highwayInterior} from '../scenes/highway/highway-interior.js'
import {bucket,rearSeat} from './upholstery.js'
import {worldLight} from '../rendering/world-light.js'
import {drivable} from '../vehicles/fleet.js'
import {sealFascia,sealPadded,sealDoor,sealConsole,sealHeadlining} from '../vehicles/sealdmi-trim.js'
import {windscreenDepth,pillarDepth,pillarProfile,dashboardSurface,glazingSections} from '../vehicles/front-shell.js'

// Sections are in metres. Each section
// specifies two coordinates, shadow tint and the finish of the next face.
const rubber=1,satin=2,cloth=3,grille=4,light=5,threadX=6,threadZ=7,perf=8
const veneer=9,speaker=10
const dark=0x090c0f,seal=0x17191c,steel=0x90989d,edge=0xc8ced2

function trimShapes(car,quad){
  const panel=car.id==='sealdmi'?0x8a5452:car.suv?0x655247:0x363b41
  function sweep(map,section,low,high,count=1) {
    const lengths=[]
    for(let i=0;i<count;i++){
      const a=low+(high-low)*i/count,b=low+(high-low)*(i+1)/count
      for(let j=1;j<section.length;j++){
        const [x,y,c,k]=section[j-1],[u,v,d]=section[j]
        const p=map(a,x,y),q=map(a,u,v),r=map(b,u,v),s=map(b,x,y)
        if(k===threadX){
          // A seam can turn almost parallel to the door. Measure pitch
          // along the leather, not the projection on the dashboard axis.
          const prev=lengths[j]||0
          const next=prev+Math.hypot(p[0]-s[0],p[1]-s[1],p[2]-s[2])
          lengths[j]=next
          quad(p,q,r,s,c,d,k,prev,next)
        }else quad(p,q,r,s,c,d,k)
      }
    }
  }
  // Rounded bezels with a real bevel and a filled face. map(u,v,d) maps
  // panel-local coordinates and relief along the inward surface normal.
  function bezel(map,cx,cy,W,H,r,rings,fill,material=rubber,segments=7) {
    let last
    for(const [inset,d,color,k] of rings){
      const pts=[],R=Math.max(r-inset,.0005)
      for(let corner=0;corner<4;corner++){
        const x=cx+(W/2-r)*(corner===0||corner===3?1:-1)
        const y=cy+(H/2-r)*(corner<2?1:-1)
        for(let j=0;j<=segments;j++){
          const t=(corner+j/segments)*Math.PI/2
          pts.push(map(x+R*Math.cos(t),y+R*Math.sin(t),d))
        }
        // Long edges cannot be a single chord spanning a curved panel. The
        // corresponding points on opposite edges must share a parameter.
        if(corner===0||corner===2){
          const steps=Math.max(1,Math.ceil((W-2*r)/(map.pitch||.048)))
          for(let j=1;j<steps;j++){
            const a=(1-2*j/steps)*(corner===0?1:-1)
            pts.push(map(cx+a*(W*.5-r),y+(corner===0?R:-R),d))
          }
        }
      }
      for(let i=0;i<pts.length;i++){
        const j=(i+1)%pts.length
        if(last)quad(last[i],pts[i],pts[j],last[j],color,color,k)
      }
      last=pts
    }
    if(fill==null)return last
    // Quad strips bridge top and bottom of the rounded rectangle.
    for(let i=0,n=last.length;i<n/2-1;i++)
      quad(last[i],last[i+1],last[n-i-2],last[n-i-1],fill,fill,material)
  }

  return {bezel,sweep,panel}
}

// Sculpted passenger seat, headrest and cushion. Kept separate
// for testing the second leg of rays reflected in the centre mirror.
export function addPassengerSeat(car,quad){
  const {panel}=trimShapes(car,quad)
  bucket(car,quad,panel)
}

// The SU7 release sits on a rising bridge over the grip pocket. The
// supporting strap, inboard switch bank and upholstered ledge turn into
// one another, well below the lower edge of the side window.
function sportDoor({sweep,bezel,door,front,side,start,end,joint,sill,pad,piping}){
  const leading=front?joint:start
  const length=end-leading
  if(front)sweep(door,[pad.at(-1),[-.074,.051,0x161b20],[-.156,.047,0x111417],
    [-.24,.037,0x1a1c21],[-sill+.065,.008,dark]],start,leading,8)
  const run=Math.min(1,length/.632)
  const map=(u,y,d)=>door(leading+u*run,y,d)
  const tail=length/run
  const fade=T.MathUtils.smoothstep
  const fascia=(u,y,d)=>{
    const t=fade(u,.015,.43),v=fade(-y,.046,.139)*(1-fade(-y,.15,.331))
    return map(u,y+v*(.018*t-.006),d+.007*v*Math.sin(5.2*u))
  }
  // Satin strip in the reveal below the black waist rail. Below that,
  // the leather folds outwards into the shaded recess under the pull.
  const reveal=[
    pad.at(-1),[-.048,.056,dark],[-.053,.051,0x121619],
    [-.056,.050,0x171e21,light],[-.0578,.050,piping],
    [-.06,.048,dark],[-.062,.045,0x252a2e],[-.075,.046,0x373c43],
    [-.081,.050,0x414750],[-.084,.051,0x676964,satin],
    [-.0855,.052,0x969ca0,satin],[-.088,.051,0x181b20],[-.094,.049,0x484d52],
    [-.121,.046,0x43474e],[-.143,.045,0x3c4147],[-.178,.038,0x34383d],
    [-.229,.034,0x272c31],[-.258,.033,0x21252a],[-.267,.036,0x2c2f34],
    [-.276,.041,0x24282b],[-.281,.041,0x131518],[-.286,.038,0x15181d],
    [-.333,.036,0x24262a],[-.477,.031,0x17191d],[-sill+.065,.008,dark]
  ]
  sweep(fascia,reveal,front?.002:0,tail,40)
  if(front){
    // The door shut follows the varying depth of the door card. Return
    // the brightwork into a 4 mm seal and close its forward edge; a flat
    // vertical strip would float over the recess near the pull.
    const seal=reveal.map(([y,d])=>[y,d,0x111418,rubber])
    sweep((u,y,d)=>fascia(u,y,d-.0017*Math.cos(785*u)),seal,-.002,.002,4)
    sweep((t,y,d)=>fascia(-.002-.004*t,y,d*(1-t)+.021*t),
      reveal.map(([y,d])=>[y,d,0x272c32]),0,1,2)
  }
  // Close the exposed edges of both cards at the B pillar. The rear
  // waist rail is higher and narrower, so this is a stepped joint.
  const lining=reveal.map(([y,d])=>[y,d,0x14181d,rubber])
  for(const end of front?[tail]:[0,tail]){
    const dir=end?1:-1
    sweep((t,y,d)=>fascia(end+dir*.004*t,y,d*(1-t)-.005*t),lining,0,1,2)
  }

  const stop=Math.min(.664,tail-.014)
  const profile=u=>.105*(1-fade(u,.014,.312))+.009*fade(u,.456,stop)
  const strap=(u,y,d)=>{
    const a=fade(u,.01,.155)*(1-fade(u,stop-.093,stop))
    const width=fade(u,.154,.299)
    const inset=.040+.056*a
    const far=d<.041?d*(1-.88*width):d-.036*width*(1-fade(d,.041,.053))
    const join=fade(u,.009,.067)*(1-fade(u,stop-.052,stop))
    return map(u,y+profile(u),.026+join*(inset+far-.026))
  }
  sweep(strap,[
    [-.273,.003,0x16191e],[-.241,.003,0x2c3037],[-.231,.007,0x41454b],
    [-.228,.012,0x4e545b],[-.227,.039,0x484e54],[-.229,.046,0x42474e],
    [-.231,.049,0x757778,threadZ],[-.2322,.05,0x484c53],[-.235,.053,0x3d4248],
    [-.246,.056,0x333941],[-.261,.055,0x31363b],[-.27,.050,0x292c34],
    [-.275,.041,0x73787e,satin],[-.276,.039,steel,satin],[-.279,.037,0x262b30],
    [-.282,.024,0x0e1114],[-.279,.008,0x1c1f24],[-.273,.003,0x16191e]
  ],.009,stop,46)
  // A short thumb switch on the sloped portion, with a bright perimeter
  // and the pictogram inset in its face. The door is modelled as closed.
  const key=(u,v,d)=>strap(u,-.227+d,.026+v)
  key.pitch=.005
  bezel(key,.099,0,.046,.031,.011,[
    [0,-.002],[.001,.0006,0x161a1e],[.002,.0014,steel,satin],
    [.003,.0017,0xa6aaad,satin],[.005,.001,0x202327],[.006,.002,0x383e42]
  ],0x32363b)
  const icon=(points,tint=edge)=>{
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i-1],[a,b]=points[i]
      const k=.00049/Math.hypot(x-a,y-b)
      const mark=(u,t,d)=>key(.099+.001*(x+u*(a-x))+t*(b-y)*k,
        .001*(y+u*(b-y))+t*(x-a)*k,.00248+d)
      sweep(mark,[[-1,0,tint],[1,0,tint]],0,1)
    }
  }
  icon([[-6,-5],[6,-5],[6,5],[-2,5],[-6,1],[-6,-5]])
  icon([[-6,0],[6,0]])
  icon([[1,-2.3],[4,-2.3]],0xc5e3dc)
  // Window rockers live on a separate horizontal ledge next to the grip.
  const bank=(u,v,d)=>map(u,-.226+d+profile(u),.083+v)
  bank.pitch=.007
  sweep((u,y,d)=>map(u,y+profile(u),.032+d*fade(u,.19,.278)*(1-fade(u,stop-.086,stop))),[
    [-.224,0,0x181c21],[-.227,.018,0x31363c],[-.227,.061,0x41464c],
    [-.23,.074,0x40454a],[-.237,.079,0x303339],[-.273,.077,0x272d31],
    [-.288,.05,0x1c2024],[-.297,.002,0x121518]
  ],.19,stop,36)
  const driver=front&&side<0
  bezel(bank,.354,0,driver?.157:.126,.057,.021,[
    [0,-.011],[.002,.001,0x17191c],[.003,.002,0x787b7f,satin],
    [.004,.002,0x4c5056],[.006,.001,0x131518]
  ],0x121619)
  for(const x of driver?[.336,.382]:[.342])for(const v of driver?[-.011,.011]:[0]){
    const lever=(u,y,d)=>bank(u,y,d-.066*(u-x))
    bezel(lever,x,v,.042,driver?.018:.027,.005,[
      [0,.001],[.002,.004,0x0d1014],[.003,.006,0x5f646b],[.005,.007,0x33383e]
    ],0x2b3035,rubber,3)
    sweep(lever,[[v-.006,.0073,edge],[v+.006,.0073,steel]],x-.012,x-.01)
  }
  bezel(map,.123,-.371,.187,.159,.061,[
    [0,.031],[.003,.044,0x202428],[.005,.044,0x5a5f64,satin],
    [.008,.042,0x1e2225],[.012,.042,0x212529]
  ],0x2e3339,grille,8)
  bezel(map,.419,-.368,.352,.143,.044,[
    [0,.032],[.005,.042,0x111418],[.009,.059,0x303236],[.013,.064,0x282b30],
    [.017,.063,0x15171a],[.022,.049,0x0d1013]
  ],0x0b0e11)
}

export function addTrim({car,base,back,crown,shoulder,width,fw,ft,rear,quad,zone}){
  const {w,h}=car
  const piping=car.suv?0xe3b487:car.id==='golf'?0x688bbb:0x61bdbb
  const {bezel,sweep,panel}=trimShapes(car,quad)
  // The header starts at the same crown used for visibility checks.
  // Two parked blades and their arms sit outside the laminated windscreen.
  // Use the lower glass seal as the datum, not a screen-space overlay.
  if(drivable(car)){
    for(const [centre,blade,tilt] of [[-.166,.672,.006],[.18,.519,-.015]]){
      const x=centre*w
      const map=(u,z,d)=>[x+u,base+.006+tilt*u+.003*Math.cos(u*6.7)+d,
        windscreenDepth(car,x+u,base)-.024+z+.012*u*u]
      sweep(map,[
        [-.015,-.006,0x0a0c0f,rubber],[-.014,.002,0x181b20,rubber],[-.010,.007,0x43454a],
        [-.003,.008,0x31363a],[.004,.003,0x131518],[.005,-.005,dark,rubber],
        [.015,-.005,0x232729,rubber],[.016,-.009,dark,rubber]
      ],-blade*.5,blade*.5,20)
      sweep(map,[[-.022,.001,dark],[-.016,.011,0x363b40],[.007,.011,0x1c2024],
        [.009,-.001,dark]],-.028,.028,2)
      for(const s of [-1,1]){
        const u=s*blade*.5
        sweep(map,[[-.017,-.006,dark],[-.012,.008,0x22252a],[.006,.007,0x15191d],[.007,-.006,dark]],
          u-.007,u+.007)
      }
      sweep((u,z,d)=>map(u,z-.053*u,d-.044*u),
        [[-.009,-.002,dark],[-.009,.006,0x282e33],[.005,.006,0x42484c],[.006,-.002,dark]],.016,blade*.482,5)
    }
  }
  // Finish the glass return before the first roof opening. The lip and
  // the front edge of the panoramic frame must share the same Z.
  const returnLength=car.id==='sealdmi'?.178:.22
  const roof=(x,z,d)=>[x,crown+d,z+(windscreenDepth(car,x,crown)-ft)*Math.max(0,1-(z-ft)/returnLength)]
  const span=width(crown)
  const lining=[
    [ft,0,dark,rubber],[ft+.006,0,seal],[ft+.013,.004,0x393b3c,cloth],
    [ft+.026,.006,0x555652,cloth],[ft+.12,.014,0x37393a,cloth],
    [rear-.218,.014,0x434445,cloth],[rear-.094,.012,0x393d43,cloth],
    [rear-.062,.008,0x414448,cloth],[rear-.037,.004,0x303338,cloth],
    [rear-.023,.003,0x23272b,cloth],[rear-.019,.003,0x37393d,cloth],
    [rear-.013,.005,0x212426,rubber],[rear-.009,.001,0x13161b,rubber],
    [rear,0,0x111318,rubber],[back,0,seal]
  ]
  if(car.id==='sealdmi')sealHeadlining({car,lining,roof,span,ft,crown,quad,sweep,bezel,zone})
  else sweep(roof,lining,-span,span,40)
  for(const side of [-1,1]){
    const x=w*.204*side
    const screen=(u,v,d)=>roof(u,v-(car.id==='sealdmi'?.02:0),.011-d)
    bezel(screen,x,ft+.115,w*.21,.17,.025,[
      [0,0],[.002,.004,dark],[.005,.006,0x57585a,cloth],[.01,.008,0x47484b,cloth]
    ],0x3c3e40,cloth)
    bezel(screen,x,ft+.117,w*.112,.102,.012,[[0,.008],[.002,.009,seal],[.004,.010,0x555659,cloth]],0x333537,cloth)
    // Padded A post, weatherstrips and the rolled edge above each door.
    const pillar=(t,dx,dz)=>{
      const p=pillarProfile(car,t)
      const s=-dx/.055
      const u=p.x+(p.inner-p.x-p.boot)*s
      return [side*u,p.y,windscreenDepth(car,u,p.y)+dz*(p.span/.055+.34*p.foot+.38*p.head)+
        .009*Math.sin(Math.PI*t)*s*(1-s)]
    }
    sweep(pillar,[
      [-.055,0,dark,rubber],[-.05,.001,0x202327],[-.045,.004,0x0e1014,rubber],
      [-.041,.006,0x2d2f32,cloth],[-.039,.009,0x626163,cloth],
      [-.036,.015,0x696969,cloth],[-.030,.023,0x545354,cloth],
      [-.023,.030,0x454548,cloth],[-.017,.034,0x303134,cloth],
      [-.014,.036,0x212327],[-.011,.037,0x090b0f,rubber],
      [-.009,.041,0x3f4449,rubber],[-.006,.046,0x1f2329,rubber],
      [0,.055,dark]
    ],0,1,56)
    // The door sail below the mirror stem is separate from the padded
    // pillar. Roll its rear edge into the belt moulding of the side glass.
    const sail=(t,v,d)=>{
      const p=pillarProfile(car,t)
      const tail=.167*Math.max(0,1-t/.29)**1.71
      return [side*(p.x-.002-d),p.y,p.z+p.span-.009+p.foot*.028+tail*v]
    }
    sweep(sail,[
      [-.06,.018,0x16191f],[.04,.021,0x2b2f34],[.16,.019,0x20242a,grille],
      [.78,.017,0x1f2429,grille],[.84,.016,0x34373c],
      [.91,.015,0x22272b,rubber],[.987,.011,0x0b0f13,rubber],[1,0,0x2f3539]
    ],.015,.289,28)
    // A slim stitched cap and the soft shadow in the joint at its foot.
    for(const t of [.048,.054])sweep((s,y,d)=>{
      const [u,v,z]=pillar(t+y+.016*(s-.5)**2,-s*.055,.044*(1-s))
      return [u-side*d,v,z+d+.011]
    },[[0,.001,dark],[.003,.0015,t>.05?0x4a4b4c:0x1a1d21]],.26,.81,14)
    sweep((z,x,d)=>[side*(span-x),crown+d,z],[
      [-.015,0,dark,rubber],[.004,0,0x202126],[.011,.002,0x070709],
      [.017,.001,0x3f4349,cloth],[.022,.001,0x646565,cloth],[.065,.015,0x252527]
    ],ft+.025,back)
    // B-pillar lap belt and height adjuster stay within the post.
    const post=(u,v,d)=>[side*(width(v)-d),v,shoulder+u]
    sweep((y,u,d)=>post(u,y,d),[
      [-.025,.008,dark],[-.024,.016,0x242931,cloth],[-.022,.018,0x45494e,cloth],
      [.022,.018,0x34363c,cloth],[.025,.014,0x25272f],[.026,.007,dark]
    ],base-.27,crown-.11)
    bezel(post,0,crown-.138,.088,.135,.014,[
      [0,.006],[.004,.015,0x22262b],[.009,.023,0x505459]
    ],0x33383e)
    bezel(post,0,crown-.169,.069,.027,.011,[
      [0,.024],[.002,.026,steel,satin],[.005,.027,0x303238]
    ],dark)
  }
  // A shallow brow curls around each door. Keep the original clearance
  // for the binnacle and the centre display, under the windscreen lip.
  const {wrap,deck:dash}=dashboardSurface(car)
  const sport=car.id==='su7',dmi=car.id==='sealdmi'
  const surfaceDepth=z=>.006+(z-.05)*.030
  const top=(x,z,d)=>dash(x,z,surfaceDepth(z)-d)
  top.pitch=.013
  const ledge=sport||dmi?[.05,.072,.082,.092,.098,.103,.107,.115,.129,.145,.172,.181,.187,.191,.197,.204,.21]
    .map(z=>[z,surfaceDepth(z),0x363a3f]):[[.05,.006,0x41464b],[.15,.009,0x34363b],[.21,.011,0x3d4044]]
  // Common cross section at the door shut. The two lines of stitching
  // run around a real corner, instead of two sweeps crossing at right angles.
  const sillTop=.62*h,half=width(base),rail=width(sillTop)
  const lipZ=fw+.298+wrap(rail-.056),joint=lipZ+.05
  const railY=(y,z)=>{
    const u=Math.min(1,Math.max(0,(z-lipZ-.025)/.22))
    const t=Math.min(1,Math.max(0,(-y-.004)/.037),Math.max(0,(.141+y)/.07))
    return sillTop+y-(1-u*u*(3-2*u))*t*(.01*h+.0028)
  }
  const pad=[
    [-.011,.018,dark],[-.011,.023,0x3c3f43],[-.013,.034,0x41464b],[-.016,.043,0x4a4c50,threadZ],
    [-.0165,.044,0x41464b],[-.018,.047,0x141618],[-.019,.048,0x3e4144],
    [-.021,.051,0x414349,threadZ],[-.022,.052,0x43464a],[-.026,.056,0x383a40],
    [-.031,.059,0x222629],[-.039,.060,0x191a1d],[-.045,.059,0x101113]
  ]
  const band=[
    [.21,surfaceDepth(.21),0x363a3f],[.231,.0116,0x373b40],
    [.24,.012,0x2e3136],[.246,.0124,0x393c40,threadX],[.247,.0125,0x4c4d50],
    [.25,.013,0x202225],[.252,.0132,0x141619],[.254,.013,0x44474c],
    [.257,.013,0x404347,threadX],[.258,.013,0x43464a],[.271,.014,0x3a3d41],
    [.284,.017,0x32363c],[.294,.021,0x303338],[.299,.027,0x222529],
    [.301,.037,0x15171b],[.301,.045,0x14161a]
  ]
  // Thread rows and the seam recess meet the corresponding door rows.
  if(dmi){
    sealPadded(pad,.57)
    sealPadded(band,.75)
    for(const section of ledge)section[2]=0x704745
  }
  const cross=[0,0,2,3,4,4.65,5,6,7,8,8.5,9,10,10.6,11,12]
  function behind(x,z,d){
    const m=Math.min(1,Math.max(0,(Math.abs(x)-rail+.049)/(half-rail+.049)))
    if(z<.20||!m)return dash(x,z,d)
    const a=m*m*(3-2*m)*Math.min(1,(z-.20)*100)
    const p=dash(x+Math.sign(x)*(rail-.018-half)*a,z,d)
    p[1]+=(railY(-.011,p[2])-p[1])*a
    return p
  }
  function rounded(x,i){
    const [z,d]=band[i],start=rail-.107
    if(!i||Math.abs(x)<=start)return behind(x,z,d)
    const side=Math.sign(x),t=(Math.abs(x)-start)/(half-start),u=1-t
    const a=dash(side*start,z,d),b=dash(side*(start+.001),z,d)
    const k=Math.floor(cross[i]),f=cross[i]-k
    const [py,px]=pad[k].slice(0,2).map((v,j)=>f?v+(pad[k+1][j]-v)*f:v)
    const endZ=joint-.002
    const end=[side*(rail-px),railY(py,endZ),endZ]
    const scale=Math.min(.061,(rail-px-start)*.78)/.001
    const tangent=Math.min(.088,(endZ-a[2])*.42)
    return a.map((v,j)=>v*u*u*u+3*(v+(b[j]-v)*scale)*u*u*t+
      3*(end[j]-(j===2?tangent:0))*u*t*t+end[j]*t*t*t)
  }
  sweep(rounded,band.map(([, ,c,m],i)=>[i,0,c,m]),-half,half,192)
  sweep(behind,[
    [-.004,.008,dark,rubber],[0,0,dark,rubber],[.009,0,0x17191b],[.013,.001,dark],[.025,.004,0x303338],
    ...ledge
  ],-half,half,192)
  // Stop the lower fascia on the cabin side of the door shut. The last
  // 30 mm of the dashboard surface wraps rapidly toward the seat.
  const lowerDash=(x,z,d)=>{
    const p=dash(x,z,d)
    if(sport){
      // The end of the lower moulding tucks under the turned outlet.
      // Leave room for its forward return as well as the bright edge.
      const t=Math.min(1,Math.max(0,(Math.abs(x)-rail+.136)/.085))
      p[2]=Math.min(joint-.009,p[2])-.016*t*t*(3-2*t)
    }
    return p
  }
  if(dmi)sealFascia({sweep,bezel,dash:lowerDash,rail,w,fw,base,wrap,joint,railY,sill:sillTop,pad})
  else sweep(lowerDash,[
    [.301,.045,0x14161a],[.297,.05,dark],
    [.296,.052,0x353739,satin],[.298,.054,steel,satin],[.298,.056,0x343a40],
    [.293,.057,dark,light],[.293,.060,piping],[.292,.062,dark],[.287,.068,0x24282c],
    [.287,.100,0x32353b,veneer],[.288,.131,0x181a1c],[.290,.134,dark],
    [.293,.137,0x535960,satin],[.293,.140,0x92979a,satin],[.292,.142,0x363a3c],
    [.285,.145,dark],[.28,.148,0x292c31],[.277,.155,panel],[.266,.219,0x24262c],
    [.264,.223,0x07080b],[.262,.226,0x191b1f],[.24,.32,0x111316],[.15,base-.06,dark]
  ],-width(base),width(base),160)
  if(sport){
    // Recessed HUD lens, padded perimeter, black internal mask and a narrow
    // highlight at the rear lip. These all follow the same compound surface.
    const x=-w*.21
    bezel(top,x,.145,.186*w+.021,.105,.035,[
      [0,.0017],[.003,.002,0x494c52],[.005,.0016,0x2b3037],
      [.009,.0012,0x090c0f,rubber],[.013,.003,0x12151b,rubber],
      [.018,.0035,0x0a0b10,rubber],[.022,.004,0x1d222a,rubber]
    ],0x060810,rubber,12)
    sweep(top,[[.157,.005,0x0e1319,rubber],[.166,.004,0x19202b,rubber],
      [.167,.005,0x3c434a,rubber]],x-.157,x+.157,28)
    bezel(top,.067,.12,.326,.062,.026,[
      [0,.001],[.002,.002,0x212529],[.005,.0016,0x4e5358]
    ],0x20252a,grille)
  }
  for(const side of [-1,1]){
    // Recessed demisters on the upper dash.
    const deck=top
    const shift=sport?-.019:0
    bezel(deck,side*w*.213,.078+shift,w*.35,.026,.011,[
      [0,.0016],[.001,.0024,0x141618],[.003,.0022,0x21252b]
    ],dark,grille)
    for(const z of [.074+shift,.083+shift])
      sweep(deck,[[z,.0026,0x191a20],[z+.0016,.003,0x393c41]],side*w*.04,side*w*.385,36)
    for(let j=0;j<21;j++){
      const xx=side*w*(.05+.0162*j)
      sweep(deck,[[.068+shift,.003,0x16181d],[.088+shift,.0033,0x393c40]],xx,xx+.003)
    }
    // Small side-window demister with a stepped bezel next to the A post.
    const nozzle=(u,v,d)=>deck(side*(.404*w+u-.16*v),.149+v-.13*u,d)
    bezel(nozzle,0,0,.083,.066,.018,[[0,0],[.002,.0022,0x272a2f],
      [.004,.002,0x15181b],[.007,.0008,0x484b50]],0x090b0c,grille)
    for(let j=-2;j<=2;j++)sweep(nozzle,[[j*.009-.001,.0011,0x121416],[j*.009+.001,.002,0x565a5d]],-.028,.028)
    // The small raised solar sensor sits under the windscreen.
    if(side===1)bezel(deck,0,.057,.030,.030,.015,[[0,.0004],[.002,.003,0x090b0e],
      [.005,.005,0x31353a],[.011,.007,0x242832]],0x111316,rubber,9)
    // Veneer and air register, with balanced light/dark louvres.
    if(dmi)continue
    const dashFace=(x,y,d)=>dash(side*x,.293+d,-y)
    dashFace.pitch=.009
    const x=.363*w
    if(sport){
      // Horizontal outlet below an upholstered return. Follow the bow all
      // the way to the door, with a brushed adjuster on the double seam.
      const start=side<0?.287*w:.106*w
      const end=rail-.032
      const brow=(u,v,d)=>{
        const f=(u-start)/(end-start)
        const arch=Math.sin(Math.PI*f)
        const edge=Math.max(0,(f-.68)/.32)**2*.009
        const depth=d+.009+.020*arch
        const face=dashFace(u,v-edge+.004*arch,depth)
        const a=rail-.112
        if(u<=a)return face
        // Roll the instrument-panel brow onto the cheek of the door.
        // The far end of the unmodified sweep projected 50 mm through
        // the card, including its underside and the two stitched rows.
        const t=(u-a)/(end-a),q=1-t
        const y0=dashFace(a,v-edge+.004*arch,depth)
        const y1=dashFace(a+.001,v-edge+.004*arch,depth)
        const depthAtEnd=.044+.176*d
        const stop=[side*(rail-depthAtEnd),face[1],joint-.002]
        return y0.map((value,i)=>value*q*q*q+3*(value+24*(y1[i]-value))*q*q*t+
          3*(stop[i]-(i===2?.037:0))*q*t*t+stop[i]*t*t*t)
      }
      sweep(brow,[
        [-.052,-.023,0x090b0e],[-.047,-.008,0x121519],[-.046,.002,0x1c2025],
        [-.049,.015,0x23272c],[-.055,.022,0x2b2e32],[-.069,.029,0x34383d],
        [-.086,.032,0x33373c],[-.088,.032,0x87867e,threadX],
        [-.0896,.032,0x23282e],[-.092,.031,dark],
        [-.094,.032,0x848780,threadX],[-.0954,.032,0x353940],
        [-.110,.030,0x2f343a],[-.118,.025,0x20242b],
        [-.12,.014,0x0f1116],[-.120,-.002,0x05070a,rubber],
        [-.134,-.002,0x0d0e10,rubber],[-.135,.011,0x171b1f],
        [-.136,.016,0x686b6c,satin],[-.1384,.0165,0x858a8b,satin],
        [-.1395,.014,0x22272c],[-.141,-.014,dark]
      ],start,end,72)
      const key=(u,v,d)=>brow(u,v,.034+d)
      key.pitch=.003
      bezel(key,x,-.091,.026,.023,.011,[
        [0,.002],[.001,.004,0x131518],[.002,.006,steel,satin],
        [.003,.007,edge,satin],[.005,.008,0x4b5055,satin]
      ],0x9a9c9b,satin,10)
      for(const line of [-.003,-.001,0,.002,.004])sweep(key,[
        [-.097,.0085,0x323436,satin],[-.085,.0087,0xafb3b5,satin]
      ],x+line,x+line+.00055)
      continue
    }
    bezel(dashFace,x,-.099,w*.084,.083,.017,[
      [0,0],[.003,.009,dark],[.005,.011,steel,satin],[.007,.011,edge,satin],
      [.010,.007,0x474c53,satin],[.014,.004,dark]
    ],0x090b0f)
    for(let i=-2;i<=2;i++){
      const y=-.099+.010*i
      sweep(dashFace,[
        [y-.003,.006,0x0f1217],[y-.001,.011,0x363a3e,satin],
        [y+.001,.011,0x686c71,satin],[y+.003,.006,0x24262b]
      ],x-w*.033,x+w*.033,24)
    }
    bezel(dashFace,x,-.099,.045,.012,.005,[
      [0,.009],[.0015,.014,0x353739],[.003,.015,edge,satin]
    ],steel,satin)
  }
  for(const side of [-1,1]) for(const front of [true,false]){
    // Door top, belt weatherstrip and wrapped shoulder. The outer lip is the
    // original sill height; all decorative pieces are on the cabin side.
    const sill=h*(front?.62:.65),start=front?pillarDepth(car,base):shoulder,end=front?shoulder:back
    const lip=front?lipZ:fw+.298+wrap(width(sill)-.056)
    // Turn the waist rail onto the instrument panel. The upper light pipe
    // and its lower metal trim meet across the door shut, at different
    // heights, without leaving either strip sticking through the veneer.
    const door=(z,y,d)=>[side*(width(sill)-d),front?railY(y,z):sill+y,z]
    // Unbroken inner door skin sits outside the trim. Overlap the pillar
    // bases but stay below the waist seal to leave the glazing unobstructed.
    sweep(door,[[-.006,-.009,0x0c1014,rubber],[-sill+.047,-.009,dark]],
      start-.017,end+.017)
    sweep(door,[
      [-.006,-.067,dark],[-.002,-.010,seal,rubber],[0,0,0x3d4245,rubber],
      [-.001,.005,0x111418],[-.005,.009,dark],[-.006,.012,0x24272b,satin],
      [-.007,.015,steel,satin],[-.010,.018,0x41474d],pad[0]
    ],start,end,front?62:1)
    sweep(door,pad,front?joint+.002:start,end,front?48:1)
    if(front){
      sweep(door,pad.map(([y,d])=>[y,d,0x0c1013,rubber]),joint-.002,joint+.002)
      // Cover the inside of the trim behind the top rail.
      sweep(door,[pad[0],[-.014,.023,dark],[-.022,.036,dark],[-.045,.059,dark]],start,joint-.002,12)
    }
    if(sport||dmi){
      const buildDoor=dmi?sealDoor:sportDoor
      buildDoor({zone,sweep,bezel,door,front,side,start,end,joint,sill,pad,piping})
      continue
    }
    sweep(door,[
      pad.at(-1),
      [-.048,.057,dark],[-.051,.055,0x0f1113,light],[-.054,.055,piping],
      [-.059,.054,0x0d1012],[-.067,.052,0x282a2d,veneer],[-.083,.052,panel,veneer],
      [-.141,.057,0x2e3238],[-.151,.059,0x161719],[-.154,.06,0x494d52,satin],
      [-.155,.062,edge,satin],[-.159,.062,steel,satin],[-.162,.056,dark],
      [-.165,.052,0x111216],[-.17,.049,0x272832],[-.214,.047,0x272a32],
      [-.276,.05,0x0c0f12],[-.28,.048,0x24252b],[-.37,.039,0x141519],
      [-sill+.065,.008,dark]
    ],start,end,front?62:1)
    if(front){
      const seam=(y,x,d)=>door(lip+.05+x+.023*y,y,d)
      sweep(seam,[
        [-.004,.060,0x32373c],[-.0024,.061,0x181b1f],
        [-.0016,.062,dark],[.0018,.062,0x111417],[.003,.061,0x44474b],
        [.004,.060,0x282a2e]
      ],-.158,-.035,16)
    }
    // Leave a hand-width clear between the latch and the end of the dash.
    const cx=front?lip+.187:start+.36
    // Recessed latch cup, polished release lever and index mark.
    bezel(door,cx,-.106,.222,.072,.033,[
      [0,.053],[.002,.060,0x17191d],[.004,.062,0x444a54],
      [.007,.062,0x26292d],[.013,.059,0x0a0b0f]
    ],0x090b0e)
    const handle=(u,v,d)=>door(cx+u,-.103+v+.009*u/.08,.060+d+.014*(1-(u/.082)**2))
    sweep(handle,[
      [.016,-.008,0x22262a],[.015,-.001,0x565f66,satin],[.014,.002,edge,satin],
      [.013,.004,0xe1e5e7,satin],[.010,.006,0x90979c,satin],
      [.006,.008,0x777d84,satin],[0,.009,0x51565d,satin],[-.007,.009,steel,satin],
      [-.009,.008,edge,satin],[-.012,.006,0x42474d,satin],[-.013,.002,0x17181c],
      [-.012,-.004,dark]
    ],-.082,.082,10)
    for(const u of [-.082,.082])
      bezel((v,d,t)=>handle(u+Math.sign(u)*t,v,d),0,.002,.030,.015,.006,
        [[0,0],[.002,.001,0x797f87,satin]],0x454a4f,satin,2)
    // Speaker below the raised armrest.
    bezel(door,cx-.072,-.36,.159,.145,.065,[
      [0,.032],[.003,.052,seal],[.005,.053,0x676c70,satin],[.008,.053,0x34373d,satin],
      [.011,.052,dark]
    ],0x33373a,speaker,6)
    bezel(door,cx+.235,-.36,.37,.126,.033,[
      [0,.036],[.006,.052,seal],[.011,.062,0x24262c],[.015,.055,dark]
    ],0x0c0d0f)
    const length=end-cx-.042
    const rest=(u,y,d)=>{
      const rise=.046*Math.max(0,1-u/.26)**2
      const taper=Math.min(1,u*8,(length-u)*19)
      return door(cx+u,y+rise,.045+d*taper)
    }
    sweep(rest,[
      [-.201,0,dark],[-.201,.057,0x202228],[-.202,.067,0x121419],
      [-.203,.083,0x44494d],[-.205,.090,0x41444a,threadZ],
      [-.206,.091,0x36393d],[-.209,.095,0x31353b],[-.214,.098,0x22242a],
      [-.222,.100,0x292c31],[-.238,.100,0x212328],[-.246,.098,0x121316],
      [-.247,.096,0x5e6065,satin],[-.249,.093,0x393a3e],[-.251,.090,0x17181c],
      [-.266,.064,0x101113],[-.272,.002,dark]
    ],0,length,18)
    if(front&&length>.39){
      const keys=(u,v,d)=>rest(u,-.200+d,v)
      bezel(keys,.244,.037,.190,.058,.013,[
        [0,-.002],[.002,.001,0x181b20],[.003,.002,0x606469,satin],[.006,.002,dark]
      ],0x15171b)
      const driver=side===-1
      for(const x of driver?[.217,.27]:[.237])for(const v of driver?[.026,.048]:[.037]){
        bezel(keys,x,v,.042,.019,.004,[
          [0,.002],[.001,.004,dark],[.002,.008,0x41454a]
        ],0x242931,rubber,2)
        sweep(keys,[[v-.006,.0081,0xa8acb0],[v+.006,.0081,0xb2b9bb]],x-.012,x-.010)
      }
    }
  }

  if(dmi){
    rearSeat({car,quad,panel,rear,sweep,bezel})
    sealConsole({zone,sweep,bezel,h,fw,base})
    return
  }
  // The passenger glove compartment sits behind the lower stitched ridge.
  const glove=(u,v,d)=>[u,base+v,fw+.259+d+wrap(u)*.80]
  bezel(glove,.23*w,-.258,.296*w,.195,.031,[
    [0,-.011],[.003,.019,dark],[.006,.022,0x32353a],[.012,.025,0x2d3036]
  ],0x1b1d21)
  bezel(glove,.225*w,-.197,.114,.032,.011,[
    [0,.026],[.003,.028,0x0a0c0e],[.006,.027,0x45494d,satin]
  ],0x15181c)

  // Low cushions and the console stay below all sight lines to the windows.
  rearSeat({car,quad,panel,rear,sweep,bezel})
  const consoleTop=(u,v,d)=>[u,.36*h+d,v]
  const rim=bezel(consoleTop,0,sport?-.002:-.08,.235,sport?.68:.836,.043,[
    [0,sport?-.061:-.43],[.001,-.02,0x15171b],[.004,-.004,0x36393f],
    [.005,-.001,steel,satin],[.009,0,0x303438,satin]
  ],sport?null:0x111417)
  if(sport){
    // Raised central spine. The upholstered bridge is open beneath the
    // charging tray. The pads slope up into the fascia below the display.
    const tray=(x,z,d)=>consoleTop(x,z,d-.308*(z+.323))
    bezel(consoleTop,0,.034,.211,.617,.048,[
      [0,-.45],[.001,-.121,0x17191c],[.005,-.068,0x1e2126]
    ],0x15171a)
    bezel(consoleTop,0,-.411,.221,.396,.039,[
      [0,-.42],[.001,-.292,0x26292c],[.009,-.286,0x393a40],
      [.015,-.294,0x15171a]
    ],0x1b1d22,rubber)
    bezel(tray,0,-.512,.243,.395,.024,[
      [0,-.063],[.001,-.021,0x181b21],[.003,-.008,0x42474c],
      [.006,-.004,0x282a30],[.008,-.003,0x979b9f,satin],[.011,-.004,0x121518]
    ],0x191b20,rubber)
    for(const sign of [-1,1]){
      const bridge=(v,u,d)=>{
        const z=-.324+v
        const t=T.MathUtils.smoothstep(v,-.032,.015)
        return consoleTop(sign*(.118+u),z,d+.308*Math.max(-v,0)*(1-t))
      }
      sweep(bridge,[[-.017,-.027,dark],[.003,-.019,0x1c1f25],[.008,-.015,0x515359],
        [.012,-.017,panel],[.014,-.023,0x353b40],[.0145,-.027,0x91918e,threadZ],
        [.0145,-.0284,panel],[.014,-.048,0x30353a],[.01,-.059,0x202328],
        [.003,-.064,0x13161a],[0,-.065,0x8b9095,satin],[-.009,-.065,0x222428],
        [-.025,-.073,dark]],-.368,.637,68)
      const u=.0525*sign
      bezel(tray,u,-.461,.099,.244,.013,[
        [0,-.002],[.0015,.0007,0x383d42],[.003,.0017,0x55585d],
        [.005,.001,0x27292d],[.007,-.001,0x15161a]
      ],0x24272b,rubber)
      for(let i=0;i<19;i++){
        const z=-.358-.0115*i
        sweep(tray,[[z,-.001,0x1b1e22],[z-.001,.0001,0x34383b],
          [z-.002,-.001,0x2a2e32]],u-.04,u+.04)
      }
      bezel(tray,u,-.345,.086,.013,.006,[
        [0,.0004],[.001,.006,0x131518],[.003,.007,0x575b5c,satin]
      ],0x23272b,rubber,5)
    }
    // The cross-piece terminates the phone shelf under the display.
    sweep(tray,[[-.688,-.03,0x181b20],[-.646,.02,0x282d31],
      [-.615,.034,0x0a0c10],[-.61,.032,0x66686a,satin],[-.607,.027,0x121418],
      [-.6,.003,0x24272b],[-.592,-.005,0x191c1e]],-.108,.108)
    // Recessed double cup well. Triangulate the surround with an actual
    // aperture so there is no face across it when looking down or sideways.
    const ring=bezel(consoleTop,.035,-.212,.116,.188,.041,
      [[0,0]],null)
    const planar=points=>points.map(([x,,z])=>new T.Vector2(x,z))
    const border=rim.concat(ring)
    for(const [i,j,k] of T.ShapeUtils.triangulateShape(planar(rim),[planar(ring)])){
      quad(border[i],border[j],border[k],border[k],0x4b4c4f,0x4b4c4f,veneer)
    }
    bezel(consoleTop,.035,-.212,.116,.188,.041,[
      [0,0],[.001,.001,dark],[.002,.002,steel,satin],[.004,.002,edge,satin],
      [.005,.0004,steel,satin],[.007,-.004,0x36393f],[.008,-.012,0x26292c],
      [.010,-.046,0x1e2125],[.012,-.071,0x191c20],[.018,-.078,dark]
    ],0x141619,rubber)
    for(const side of [-1,1]){
      // Two concave springs follow the outline of a cup. Use the shallow
      // rubber waist to bridge the two openings, free of square tabs.
      const latch=(u,y,d)=>{
        const length=Math.abs(u)
        const neck=.006+.018*Math.exp(-((u/.025)**2))
        const lip=Math.sqrt(Math.max(0,1-((y+.038)/.037)**2))
        const end=1-T.MathUtils.smoothstep(length,.054,.073)
        return [.035+side*(.051-(neck+d)*lip*end),.36*h+y,-.212+u]
      }
      sweep(latch,[[-.073,-.005,dark],[-.066,0,0x1b1f22],[-.057,.002,0x27292e],
        [-.027,.003,0x303337],[-.02,.002,0x37393d],[-.013,0,0x414247],
        [-.009,-.003,0x34363a],[-.009,-.018,0x191d20]],-.072,.072,32)
    }
    // Four individual rocker keys and the raised front selector.
    bezel(consoleTop,-.061,-.212,.060,.201,.024,[
      [0,0],[.001,.001,0x22252a],[.002,.0023,0x948576,satin]
    ],0x66615b,satin)
    for(let i=0;i<5;i++){
      const z=sportSwitch(i)
      if(!i){
        bezel(consoleTop,-.061,z,.046,.043,.015,[
          [0,.0023],[.001,.005,dark],[.003,.008,steel,satin],[.005,.01,edge,satin],
          [.006,.01,dark],[.007,.011,seal],[.008,.012,0x76675e,satin]
        ],0x585052,satin)
        for(const d of [-.002,.002])
          sweep(consoleTop,[[z+d,.0122,0xa9a6a4],[z+d+.001,.0122,0x838383]],-.067,-.055)
        continue
      }
      bezel(consoleTop,-.061,z,.048,.025,.007,[
        [0,.0023],[.001,.003,0x1f2124],[.002,.004,dark],[.003,.0043,seal]
      ],0x101317,rubber,5)
      bezel(consoleTop,-.055,z,.027,.015,.005,[
        [0,.0045],[.001,.006,0x2c3032],[.002,.009,steel,satin],[.003,.0095,0x34363b,satin]
      ],0x222629,satin,5)
      sweep(consoleTop,[[z-.0021,.0097,0x9b9d9e,satin],[z,.010,0xeae7e1,satin],
        [z+.001,.0097,0x858685,satin]],-.066,-.044)
      bezel(consoleTop,-.077,z,.006,.007,.0025,[
        [0,.0045],[.0009,.0046,0xbcbfc1]
      ],0x15181b,rubber,3)
    }
    bezel(consoleTop,0,-.092,.041,.021,.005,[
      [0,.001],[.001,.006,dark],[.002,.008,steel,satin]
    ],0x777a7b,satin)
  }else{
    compactSwitches(consoleTop,car,bezel,sweep)
    startButton(consoleTop,car,bezel,sweep)
  }
  bezel(consoleTop,0,.113,.226,.426,.032,[
    [0,-.004],[.005,.046,0x25272d],[.015,.057,panel],[.018,.058,0x585960],
    [.021,.058,0x383b41]
  ],0x303237)
  sweep(consoleTop,[[-.003,.058,0x313337],[-.0007,.0584,0x131416],
    [.0007,.0584,0x44474a],[.003,.058,0x353739]],-.093,.093)
  for(const side of [-1,1])sweep((z,x,y)=>consoleTop(x,z,y),[
    [.087*side,.058,0x858380,threadZ],[.088*side,.0587,0x383c40]
  ],-.052,.284)
}

let neutralLeather
function leatherTex(textures) {
  if (textures?.leather) {
    const tex = new T.Texture(textures.leather)
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.needsUpdate = true
    return tex
  }
  if (!neutralLeather) {
    neutralLeather = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1)
    neutralLeather.wrapS = neutralLeather.wrapT = T.RepeatWrapping
    neutralLeather.needsUpdate = true
  }
  return neutralLeather
}

// Local coordinates keep the real photographic Nappa leather grain, perforations,
// thread and speaker holes registered to the car through head and vehicle movement.
export function trimMaterial(car, textures = null, highway = false) {
  const extended=highway&&textures?.interior
  const relief=leatherTex(extended?{leather:textures.interior}:textures)
  const finish=extended&&textures?.inlays?leatherTex({leather:textures.inlays}):null
  if(extended)relief.anisotropy=4
  const material=new T.ShaderMaterial({
    vertexColors:true,side:T.DoubleSide,
    uniforms:{
      size:{value:new T.Vector3(car.w,car.h,car.l)},
      twoTone:{value:car.id==='sealdmi'},
      postProfile:{value:glazingSections(car).map(s=>new T.Vector4(...s))},
      reveal:{value:.004},
      finishMap:{value:finish},hasInlays:{value:!!finish},
      sideBodies:{value:[new T.Vector4(0,0,0,0),new T.Vector4(0,0,0,0)]},
      keyLevel:{value:1},ambientLevel:{value:1},cabinLight:worldLight.cabinLight,
      leatherMap:{value:relief},
      outdoorEnv:worldLight.outdoorEnv,
      sunDirLocal:worldLight.sunDirLocal,
      alleyShade:worldLight.alleyShade,
    },
    vertexShader:`
      attribute float finish,stitchLength;
      // At subpixel bevels, a covered MSAA sample can belong to a
      // triangle whose extrapolated colour at the pixel centre is negative.
      centroid varying vec3 albedo,vNorm;
      varying vec3 local,eye;
      varying float kind,along;
      #ifdef STREET_SUN
        varying vec3 streetPoint;
      #endif
      void main(){
        local=position; albedo=color; kind=finish; along=stitchLength*.0001; vNorm=normal;
        #ifdef STREET_SUN
          streetPoint=(modelMatrix*vec4(position,1.)).xyz;
        #endif
        vec4 p=modelViewMatrix*vec4(local,1.);
        eye=-p.xyz*mat3(modelViewMatrix);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:extended?highwayInterior:`
      uniform vec3 size,sunDirLocal;
      uniform sampler2D leatherMap;
      uniform float outdoorEnv,alleyShade;
      uniform vec3 cabinLight;
      #ifdef STREET_SUN
        varying vec3 streetPoint;
      #endif
      centroid varying vec3 albedo,vNorm;
      varying vec3 local,eye;
      varying float kind,along;
      float hash3(vec3 p){
        vec3 n=fract(p*vec3(.1031,.11369,.13787));
        n+=dot(n,n.yzx+19.19);
        return fract((n.x+n.y)*n.z);
      }
      float vnoise(vec3 p){
        vec3 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        float a=mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y);
        float b=mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y);
        return mix(a,b,f.z)-.5;
      }
      float triLeather(vec3 p, vec3 n){
        vec3 w=abs(n); w=pow(w,vec3(4.)); w/=max(w.x+w.y+w.z,1e-4);
        float sx=texture2D(leatherMap,p.zy).r;
        float sy=texture2D(leatherMap,p.xz).r;
        float sz=texture2D(leatherMap,p.xy).r;
        return sx*w.x+sy*w.y+sz*w.z-.5;
      }
      void main(){
        vec3 V=normalize(eye),dx=dFdx(local),dy=dFdy(local);
        // Smooth crease-aware vertex normal removes all faceted origami edges on seats & headrests!
        vec3 N=normalize(length(vNorm)>.01?vNorm:cross(dx,dy));
        N*=dot(N,V)<0.?-1.:1.;
        float pixel=max(length(dx),length(dy));
        vec3 pos=local/size;
        float aaFine=1.-smoothstep(.00035,.0032,pixel);
        float aaMid=1.-smoothstep(.001,.005,pixel);

        // Real photographic Nappa leather pebble grain & analytic bump gradient via triplanar texture
        vec3 lp=local*7.2;
        float l0=triLeather(lp,N);
        vec3 lGrad=vec3(
          triLeather(lp+vec3(.004,0,0),N)-l0,
          triLeather(lp+vec3(0,.004,0),N)-l0,
          triLeather(lp+vec3(0,0,.004),N)-l0
        )*2.6*aaFine;
        float grain=l0*aaFine+.22*vnoise(local*240.)*aaMid;
        float k=floor(kind+.5);
        float bumpAmt=(k==0.||k==8.?.42:k==3.?.35:k==1.?.16:0.);
        vec3 Np=normalize(N-lGrad*bumpAmt);
        vec3 R=reflect(-V,Np);
        float ndv=clamp(dot(Np,V),0.,1.);
        float edge=1.-ndv;
        float side=abs(pos.x);
        float skylight=.56+.44*smoothstep(.32,.62,pos.y);
        float window=.84+.16*smoothstep(.04,.35,side)-.18*smoothstep(.38,.448,side);
        float bounce=skylight*window*(.86+.18*Np.y-.10*Np.z-.10*abs(pos.z));
        float shine=.5+.5*cos(local.x*5.+local.z*3.2);
        float reflected=.15+.46*smoothstep(.12,.52,R.y)+.18*shine;
        vec3 c=albedo*bounce;

        // World-synced outdoor afternoon sunlight entering windshield & side windows
        vec3 sL=normalize(sunDirLocal);
        float windMask=smoothstep(.26,-.12,pos.z)*smoothstep(.30,.58,pos.y);
        float sideMask=smoothstep(.14,.40,side)*smoothstep(.34,.62,pos.y);
        float sunExpose=cabinLight.x*clamp(max(windMask,sideMask*.85),0.,1.)*(1.-alleyShade*.42);
        #ifdef STREET_SUN
          if(sunExpose>.001)sunExpose*=streetSunAt(streetPoint,1.38);
        #endif
        float sunDiff=max(dot(Np,sL),0.)*sunExpose;
        vec3 H=normalize(V+sL);
        float nh=max(dot(Np,H),0.);
        vec3 skyFill=mix(vec3(.24,.30,.38),vec3(.48,.62,.80),smoothstep(-.1,.7,Np.y))*skylight;

        if(outdoorEnv>.5){
          c=albedo*(bounce*.66+skyFill*.46+vec3(1.10,.98,.82)*sunDiff*.82);
        }
        if(k==2.){
          // Brushed satin aluminum / chrome vents, bezels & door handles
          float brush=vnoise(vec3(local.x*90.,local.y*1100.,local.z*1100.))*aaFine;
          float strip=1.-smoothstep(.04,.26,abs(R.y-.58));
          vec3 envTint=outdoorEnv>.5?mix(vec3(.28,.32,.36),vec3(.68,.78,.90),smoothstep(.0,.6,R.y)):vec3(.25,.27,.31);
          c=mix(c,vec3(.24,.26,.28),.18)*(.46+.85*reflected+brush*.18)
            +envTint*strip*(.55+.45*shine);
          if(outdoorEnv>.5){
            c+=vec3(1.15,1.06,.92)*pow(nh,44.)*(.38+.62*sunExpose)*(1.+brush*.25);
          }
        }else if(k==3.){
          // Soft Alcantara / woven A-pillar & headliner textile with velvet Fresnel
          c*=1.+.32*grain;
          vec3 velvet=outdoorEnv>.5?vec3(.028,.034,.044):vec3(.013,.014,.016);
          c+=velvet*pow(edge,2.4)*skylight;
        }else if(k==4.){
          // Perforated speaker grille & upper dash demister vents
          vec2 uv=(abs(N.x)>.7?local.zy:local.xz)*365.;
          uv.x+=.5*mod(floor(uv.y),2.);
          float d=length(fract(uv)-.5);
          float coverage=mix(smoothstep(.20,.36,d),.68,smoothstep(.0007,.0022,pixel));
          c*=.08+.94*coverage+.12*grain;
        }else if(k==5.){
          c=albedo*(outdoorEnv>.5?.82:1.);
        }else if(k>=6.&&k<7.5){
          // Raised contrast double-stitching thread catching light
          float t=(k==6.?along:local.z)*127.;
          float twine=1.-smoothstep(.19,.35,abs(fract(t)-.50));
          vec3 threadTint=outdoorEnv>.5?vec3(.38,.35,.31)*(1.+.45*sunDiff):vec3(.32,.29,.26);
          c+=threadTint*mix(twine,.50,smoothstep(.002,.005,pixel));
        }else{
          // Luxury Nappa leather (k=0) & perforated seat insert leather (k=8)
          float holeMask=1.;
          if(k>7.5){
            vec2 puv=(abs(N.y)>.6?local.xz:local.xy)*135.;
            puv.x+=.5*mod(floor(puv.y),2.);
            float pd=length(fract(puv)-.5);
            holeMask=mix(smoothstep(.14,.26,pd),.84,smoothstep(.0015,.0045,pixel));
          }
          float fres=.04+.96*pow(edge,4.2);
          float sheen=(.12+.88*fres)*reflected;
          c*=(1.+.34*grain)*(.38+.62*holeMask);
          if(outdoorEnv>.5){
            vec3 skyGlare=mix(vec3(.45,.56,.70),vec3(.92,.95,1.),smoothstep(.1,.7,R.y));
            float leatherSpec=pow(nh,28.)*(.06+.17*sunExpose)*holeMask;
            c+=(k==1.?.014:.062)*skyGlare*sheen*(1.+grain*.38)*holeMask
              +vec3(1.,.95,.86)*(k==1.?.25:1.)*leatherSpec;
          }else{
            c+=(k==1.?.011:.046)*vec3(.84,.89,1.)*sheen*(1.+grain*.45)*holeMask;
          }
        }
        c*=cabinLight.y;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  if(relief!==neutralLeather){
    const release=()=>{relief.dispose();finish?.dispose();material.removeEventListener('dispose',release)}
    material.addEventListener('dispose',release)
  }
  return material
}
