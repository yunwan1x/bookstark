import * as T from 'three'
import {cell} from '../city/geom.js'
import {kit} from '../city/people.js'
import {tube,lightingMast} from './stop-metal.js'
import {islands,booths,channels,fan,nose,tollEdge,limitLine,cones,medianStations} from './toll-layout.js'
import {canopy} from './toll-canopy.js'

const red=0xc92824,light=0xe6e8de,rail=0x748491,ink=0x1a222c,steel=0x9ba6ab
const warm=0xffb311,blue=0x124e7b,black=0x232a32,concrete=0xbdbcb2
const uv=n=>cell(n+2,4,8,.002)
function cone({b,point,box},x,d){
  box(x,.057,d,.46,.096,.46,0x282426)
  const at=y=>point(x,y,d)
  let low=.097
  for(const high of [.31,.418,.573,.69,.806]){
    tube(b,at(low),at(high),.202-.202*low,high===.418||high===.69?light:0xde4226,9,.202-.202*high)
    low=high
  }
}
// The vehicle detector is a sealed saw cut in the existing concrete.
// Clip the corners and route each lead out to the corresponding island.
function inductionLoop(line,x,d,dir){
  const rim=0x4b4c49
  for(const side of [-1,1]){
    const u=x+side*1.383,z=d+side*.791
    line(u,d-.604,u,d+.604,.049,rim,.014)
    line(x-1.196,z,x+1.196,z,.049,rim,.014)
    for(const k of [-1,1])line(u,d+k*.604,x+side*1.196,d+k*.791,.049,rim,.014)
  }
  line(x-dir*1.383,d,x-dir*2.068,d,.049,rim,.014)
}

function forecourt(t){
  const {point,line,arrow,box,b,board}=t
  for(const d of [-95,95]){
    lightingMast(t,11.5,d)
    lightingMast(t,79,d)
  }
  for(const side of [-1,1]){
    for(const x of [islands[4],islands[7]]){
      // Protected central median and physical separation from the lorry
      // queue. Continue the taper through the asphalt/concrete seam.
      for(const i of medianStations){
        const a=side*i,z=side*(i+2),u=tollEdge(a,x),v=tollEdge(z,x)
        const h=i>67?.61:.82
        const p=(dx,y)=>point(u+dx,y,a),q=(dx,y)=>point(v+dx,y,z)
        for(const k of [-1,1]){
          b.quad('masonry',p(k*.333,0),q(k*.333,0),q(k*.207,h),p(k*.207,h),concrete)
          b.quad('solid',p(k*.211,h-.066),q(k*.211,h-.066),q(k*.207,h),p(k*.207,h),i%4<2?warm:ink)
        }
        b.quad('masonry',p(-.207,h),q(-.207,h),q(.207,h),p(.207,h),0xbfbcae)
        // Green anti-glare screens on the tapered median. Stepped ends
        // leave vehicle heights and the sight lines to the signs clear.
        if(i>93){
          const h1=h+.26+1.691*Math.min(1,(i-92)/24,(174-i)/7)
          const face=k=>k===1?0x336557:0x416e65
          for(const k of [-1,1]){
            b.quad('solid',p(k*.064,h),q(k*.064,h),q(k*.064,h1),p(k*.064,h1),face(k))
            b.quad('alloy',p(k*.067,h1-.063),q(k*.067,h1-.063),q(k*.067,h1),p(k*.067,h1),rail)
          }
          box(u,h+(h1-h)*.5,a,.144,h1-h+.06,.112,rail)
        }
        if((i-nose)%12===0&&i<=93){
          box(u,h+.137,a,.073,.301,.077,steel,'alloy')
          box(u,h+.275,a,.157,.177,.112,warm)
        }
      }
    }
    for(const x of [37.5,44,50.5,57]){
      for(let d=22;d<194;d+=4){
        if(d>90&&d%12===6&&x!==37.5&&x!==57)continue
        const px=station=>x===37.5||x===57?tollEdge(station,x)+(x===37.5?.61:-.61):fan(station,x)
        line(px(d),d*side,px(d+4),(d+4)*side,x===37.5||x===57?.16:.139,x===44?warm:light)
      }
    }
    for(const [i,x] of booths.entries()){
      if(i===7)continue
      for(const k of [-1,1]){
        line(x+k*2.048,side*nose,x+k*2.048,side*8,.144,i===4?warm:light)
        line(x+k*2.048,side*nose,x+k*3.24,side*35,.139,i===4?warm:light)
        for(let j=1;j<=5;j++){
          const a=x+k*(2.06+.177*j)
          line(a,side*(21.65+j*1.91),x+k*3.224,side*(23.43+1.91*j),.18)
        }
      }
      const dir=i<4?-1:1
      if(dir===side)continue
      if(i>=4){
        for(const d of [29,48,78])arrow(x,-d)
        const row=(k,z)=>point(x+k,.024,-39+z)
        b.quad('letters',row(-1.26,-1.72),row(1.26,-1.72),row(1.26,1.72),row(-1.26,1.72),0xffffff,
          uv(i===4?19:i>7?21:20))
        for(let j=0;j<3;j++)line(x-1.819,-57-j*1.86,x+1.819,-57-j*1.86,.287,warm)
      }
      for(const d of [-11.27,-4.645,5.79])inductionLoop(line,x,d*dir,dir)
      line(x-2.014,dir*limitLine,x+2.014,dir*limitLine,.285)
    }
  }
  for(const {x,d} of cones)cone(t,x,d)
  for(const d of [-106,-86]){
    const a=fan(d,channels[0]),z=fan(d,channels[2])
    for(const x of [a,(a+z)/2,z])arrow(x,d,-.36)
  }
  board(25,tollEdge(-121,37.5),-121,3.62,1.74,2.69)
  board(22,tollEdge(-104,57),-104,2.98,1.69,2.134)
  board(12,tollEdge(103,57),103,3.48,1.43,2.27)
  board(23,booths[7],-23.86,2.717,1.39,1.28)
  for(let i=0;i<6;i++)cone(t,booths[7]-1.7+i*.68,-27.13-i*.76)
  for(const y of [.53,1.076]){
    box(booths[7],y,-22.18,4.37,.213,.129,light)
    for(let j=0;j<7;j++)box(booths[7]-1.91+j*.626,y,-22.255,.287,.21,.026,red)
  }
  for(const x of [58.68,61.815])box(x,.64,-22.134,.136,1.273,.185,steel,'alloy')
}
// Reuse the penumbra pass on top of the raised concrete islands. The
// main canopy footprint is on the asphalt, below the plinths and rails.
function contact(t,x,d,w,l){
  if(!t.materials.canopyShade)return
  const at=(u,v)=>t.point(x+u*w/2,.402,d+v*l/2)
  t.b.quad('canopyShade',at(-1,-1),at(1,-1),at(1,1),at(-1,1),
    0xffffff,[-1,-1,1,-1,1,1,-1,1])
}
function island(t,x,index){
  const {box,b,point,panel,sign}=t
  // A 40 m chord can cut through an entire row of hazard stripes on a
  // bend. Use the same corners for the stone cap and the striped face.
  const warning=t.site.levelCourt?'reflective':'letters'
  const corner=(side,d,h)=>point(x+side*(h>.34?1.145:1.18),h,d)
  for(let i=-16;i<16;i++){
    const a=i*1.245,z=(i+1)*1.245
    for(const side of [-1,1]){
      const edge=(d,h)=>corner(side,d,h)
      b.quad(t.site.levelCourt?'reflective':'solid',edge(a,-.01),edge(z,-.01),edge(z,.338),edge(a,.338),i%2?ink:warm)
      b.quad('masonry',edge(a,.338),edge(z,.338),edge(z,.395),edge(a,.395),concrete)
    }
    b.quad('masonry',corner(-1,a,.395),corner(1,a,.395),corner(1,z,.395),corner(-1,z,.395),concrete)
  }
  for(const dir of [-1,1]){
    // Concrete plinth swept up from a rounded impact nose. Chevron
    // returns and a shallow granite cap continue down the island side.
    const p=(x0,h,s)=>point(x+x0,h,dir*s)
    const shape=[[19.92,.395,1.18],[20.41,1.254,1.123],[21.802,1.04,1.099],[nose,.956,.941]]
    for(let k=1;k<shape.length;k++){
      const [d,y,u]=shape[k-1],[z,h,v]=shape[k]
      for(const side of [-1,1]){
        b.quad(warning,p(side*u,0,d),p(side*v,0,z),p(side*v*.908,h,z),p(side*u*.908,y,d),0xffffff,uv(14))
      }
      b.quad('masonry',p(-u*.908,y,d),p(u*.908,y,d),p(v*.908,h,z),p(-v*.908,h,z),0xc7b888)
    }
    b.quad(warning,p(-.941,0,nose),p(.941,0,nose),p(.855,.956,nose),p(-.855,.956,nose),0xffffff,uv(15))
    // Stainless pedestrian rails on the raised refuge.
    for(const side of [-1,1]){
      for(const d of [8.226,10.724,13.22,15.721]){
        box(x+side*.911,.877,dir*d,.069,.979,.069,steel,'alloy')
      }
      for(const y of [.93,1.361])box(x+side*.911,y,dir*12,.069,.062,7.7,0xadb4b2)
    }
  }
  if(index>=4&&index<=7){
    const center=index===4
    const d=-21.031
    box(x,1.798,d,.102,2.079,.139,steel,'alloy')
    box(x,2.657,d,1.058,1.939,.142,0x303439)
    sign(center?10:11,x,3.065,d-.085,.971,.958)
    sign(13,x,2.177,d-.085,.971,.834)
    box(x,4.011,d,.124,1.017,.124,rail,'alloy')
    box(x,4.48,d-.26,.348,.21,.865,light)
    box(x,4.472,d-.701,.252,.162,.022,ink)
    box(x,4.618,d-.359,.395,.068,.809,steel,'alloy')
    if(index!==7){
      for(const k of [-1,1])box(x+k*.466,1.462,-21.68,.078,.076,1.283,rail,'alloy')
      box(x,1.436,-22.334,1.713,.742,.112,blue)
      panel(x,1.436,-22.395,1.656,.701,0xffffff,'letters',uv(index===4?24:17))
    }
  }
}
// Plate camera and hood are fixed to the refuge, behind its painted
// edge. The adjacent infrared emitters are unlit in daylight.
function plateCamera({box,b,point},x,d){
  box(x,.478,d,.411,.168,.427,rail,'alloy')
  box(x,1.01,d,.102,1.028,.117,steel,'alloy')
  box(x,1.479,d-.081,.306,.095,.295,ink)
  box(x,1.631,d-.164,.384,.238,.597,light)
  box(x,1.631,d-.463,.336,.196,.039,black)
  box(x,1.768,d-.242,.434,.042,.777,steel,'alloy')
  const lens=(off,y,r,col,z)=>tube(b,point(x+off,y,d-.478),point(x+off,y,d-z),r,col,8)
  lens(-.058,1.633,.081,rail,.539)
  lens(-.058,1.633,.058,0x092133,.544)
  for(const y of [1.592,1.678])lens(.089,y,.03,0xbfc6bd,.498)
}

function portal({box,panel,b,point},x,i){
  const w=i===9?7.451:5.912,d=i===4?-19.11:-15.987
  for(const dir of [-1,1]){
    const X=x+dir*w*.5
    tube(b,point(X,.38,d),point(X,5.738,d),.115,light,9)
    box(X,.65,d,.47,.6,.49,rail,'alloy')
    for(let j=0;j<2;j++)box(X,.59+j*.241,d,.479,.102,.499,warm)
    box(x+dir*.991,5.463,d,.073,.722,.092,rail,'alloy')
    box(x+dir*1.95,5.869,d-.032,.366,.356,.601,light)
    box(x+dir*1.95,5.879,d-.36,.308,.267,.143,ink)
  }
  box(x,5.719,d,w+.249,.223,.23,light)
  box(x,5.426,d-.087,3.684,.937,.212,ink)
  panel(x,5.426,d-.203,3.606,.859,0xffffff,'led',uv(i))
  box(x,5.911,d-.125,3.786,.066,.382,0x444a51)
  box(x,5.036,d+.217,.951,.153,.439,steel,'alloy')
  box(x,4.958,d+.217,.89,.053,.404,light)
}
function booth({box,sign,panel},i){
  const dir=i<4?-1:1
  const x=islands[dir>0?i:i+1],d=-3.599*dir
  const color=i===4||i<4?0x176aaa:i<8?0xd8a322:0x237269
  // Recessed sliding panes, rounded fascia bands, ticket tray, terminal
  // and ceiling light in each glazed box.
  box(x,.919,d,1.694,1.121,3.106,color)
  box(x,1.467,d,1.829,.131,3.211,light)
  box(x,2.085,d,1.62,1.189,3.058,0x306581,'glass')
  box(x,2.837,d,1.889,.345,3.44,0x253848)
  box(x,2.968,d,1.926,.117,3.487,color)
  box(x,2.592,d,1.722,.051,3.208,light)
  for(const k of [-1,1]){
    for(const j of [-1,1])box(x+k*.818,2.064,d+j*1.499,.073,1.213,.076,steel,'alloy')
    box(x+k*.779,2.162,d-1.506*dir,.136,1.294,.135,color)
    box(x+dir*.824,2.089,d+k*.733,.081,1.165,.062,rail,'alloy')
  }
  box(x,1.614,d+.498*dir,1.329,.126,1.821,0x59514b)
  box(x+.317*dir,1.917,d+.329*dir,.167,.492,.762,black)
  if(i===5||i===6){
    box(x-.073,1.113,d-.556,.478,.103,.478,black)
    box(x-.338,1.441,d-.556,.113,.764,.471,black)
    box(x+.541,1.618,d-.556,.468,.136,1.106,steel,'alloy')
  }
  box(x,2.51,d-.01,.756,.07,.479,light)
  box(x+dir*.845,2.104,d,.117,1.199,.065,steel,'alloy')
  box(x+dir*.934,1.071,d-.519*dir,.413,.803,.748,ink)
  sign(16,x+1.151*dir,1.201,d-.521*dir,.695,.391,-dir)
  box(x+1.138*dir,.946,d-.52*dir,.032,.054,.516,rail,'alloy')
  box(x+1.119*dir,.859,d-.52*dir,.216,.093,.665,concrete,'masonry')
  if(dir>0)panel(x,1.018,d-1.564,1.53,.766,0xffffff,'letters',uv(28))
}
export function tollCourt(tools){
  forecourt(tools)
  canopy(tools)
  islands.forEach((x,i)=>island(tools,x,i))
  for(const [i,x] of booths.entries()){
    if(i===7)continue
    if(i>=4)portal(tools,x,i)
    if(i>=4&&i<=6){
      plateCamera(tools,islands[i+1]-.702,-7.448)
      contact(tools,islands[i+1]-.702,-7.448,.841,.873)
      contact(tools,islands[i],-3.599,2.276,4.25)
      contact(tools,islands[i]+.84,2.92,.495,.903)
    }
    booth(tools,i)
  }
}

// One instanced set for all arms, one for the red / green aspects. Only
// rotate the tube, not its motor or signal. The interpolated bank at the
// pivot is used for the closed position.
export function tollGates({point,basis,b,box}){
  const steelwork=new T.MeshStandardMaterial({vertexColors:true,roughness:.57})
  const signals=new T.MeshBasicMaterial({toneMapped:false})
  const k=kit(),width=4.217
  k.box(2.078,0,0,width,.138,.108,light)
  for(let j=0;j<7;j++)k.box(.264+j*.59,0,0,.286,.144,.119,0xbc2316)
  k.box(2.07,-.089,0,4.18,.047,.058,ink)
  k.cyl(0,0,0,.135,.135,.19,rail,0,Math.PI/2)
  const arms=new T.InstancedMesh(k.geometry(),steelwork,booths.length)
  const lamps=new T.InstancedMesh(new T.CircleGeometry(.103,14),signals,booths.length*2)
  const temp=new T.Object3D(),tints=[0xff2c1b,0x4cff9d,0x311816,0x102d21].map(n=>new T.Color(n))
  arms.castShadow=true;arms.name='收费栏杆';lamps.name='放行灯'
  const lanes=booths.map((x,i)=>{
    const dir=i<4?-1:1,d=2.92*dir,p=basis(d),span=islands[i+1]-islands[i]-2.3
    const pivot=point(x-dir*span/2,1.073,d)
    const X=x-dir*(span/2+.31)
    const yaw=-p.yaw+(dir===1?0:Math.PI)
    box(X,.929,d,.495,1.156,.468,0xd57426)
    box(X,1.501,d,.538,.084,.518,ink)
    box(X,1.949,d,.174,.884,.197,steel,'alloy')
    box(X,2.19,d,.423,.798,.388,ink)
    for(const j of [0,1]){
      const y=2.346-.313*j
      box(X,y+.156,d-.293*dir,.363,.053,.318,black)
      temp.position.fromArray(point(X,y,d-.208*dir))
      temp.rotation.set(0,yaw,0,'YXZ')
      temp.updateMatrix()
      lamps.setMatrixAt(i*2+j,temp.matrix)
    }
    return value=>{
      temp.position.fromArray(pivot)
      const slope=p.k*dir
      temp.rotation.set(0,yaw,slope+(1.505-slope)*value*value*(3-2*value),'YXZ')
      temp.scale.x=span/width
      temp.updateMatrix()
      arms.setMatrixAt(i,temp.matrix)
      lamps.setColorAt(2*i,tints[value<.91?0:2])
      lamps.setColorAt(2*i+1,tints[value<.91?3:1])
    }
  })
  b.root.add(arms,lamps)
  let prev=[]
  return {draw(state){
    let dirty=false
    for(const [i,move] of lanes.entries()){
      const value=(i>=4&&i<7?state.gates[i-4]:state.plaza?.arms[i])||0
      if(prev[i]!==value){dirty=true;move(value);prev[i]=value}
    }
    if(!dirty)return
    arms.instanceMatrix.needsUpdate=lamps.instanceColor.needsUpdate=true
    arms.computeBoundingSphere()
  },dispose(){arms.dispose();lamps.dispose();steelwork.dispose();signals.dispose()}}
}
