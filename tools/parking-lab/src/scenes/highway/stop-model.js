import * as T from 'three'
import {Batch,cell,label,sheet,stroke,tex} from '../city/geom.js'
import {tollArt} from './toll-art.js'
import {roadPose} from './highway-sim.js'
import {outerEdge,walkway,layBy,refugeCabinets,refugeLights,refugeDirections,refugeBoard,boardPosts} from './highway-stops.js'

const white=0xf4f1df,slate=0x394854,iron=0x77858a,amber=0xffbd29,black=0x202932
const textColor='#f4fff9',green='#086548',pine='#145854',blue='#194c87',brown='#714129'
const designs={
  service:['云 栖 服 务 区','YUNQI  SERVICE  AREA',pine],
  toll:['青 岚 收 费 站','QINGLAN  TOLL  STATION','#204861'],
  emergency:['应 急 停 车 带','EMERGENCY  ONLY',green]
}
const messages=[
  ['小客车  P','停车检查  →',blue],['充电区','直流快充',pine],
  ['卫生间','RESTROOM',blue],['便利店','MARKET','#a84b32'],
  ['云栖小馆','餐 饮',brown],['服务大厅','咨询 · 休息',pine],
  ['ETC 专用','20 km/h','#074334','#ffe15b'],['人工车道','停 车 缴 费',green],
  ['车道关闭','×','#7f251b'],['停车缴费','请靠左侧','#205385'],
  ['出口  ↖','并入主线',green],['紧急电话','SOS','#b44123'],
  ['非紧急情况','禁止停车','#a83416'],['护栏外通道','←  来车方向',blue],
  ['应急停车带','紧急情况专用',green],['服务区','停车 · 充电',green],
  ['收费站','ETC  /  人工',green],['车况检查','小客车',pine],
  ['01','P  小客车',blue],['即取即走','COFFEE',brown],
  ['应急救援','紧急电话','#ab341d'],['请减速','注意行人','#21488e'],
  ['充电中','68 %','#142c36','#7afad4'],['自助缴费','扫码 · 刷卡','#072833','#77ffc2'],
  ['加油  ↗','出口  ↑',green],['云栖能源','加 油 站','#af2215'],
  ['92#   95#','汽 油','#192628','#ffe29c'],['0#','柴 油','#192628','#ffbc63']
]
// One sRGB atlas per active facility. Keep the Chinese labels sharp in
// portraits and at oblique angles without adding a draw call per sign.
function signage(site){
  const size=site.levelCourt?(site.kind==='service'?1536:1024):2048
  return sheet(size,size,c=>{
    c.scale(size/2048,size/2048)
    const title=site.plate??designs[site.kind]
    const road=site.plate?site.entry?'高速入口':'滨河出口':site.toll?'205 国道':site.refuge?'应急停车带':'服务区'
    const rows=[title,[road+'   ↗',site.name,green],...messages]
    if(site.kind==='service'){
      if(site.fuelOnly)rows[27]=['西郊加油站','西郊能源','#af2215']
      rows[8]=['空闲','扫码充电','#132938','#87d8fa']
      rows[9]=['充电中','42 %','#142c36','#7afad4']
      rows[10]=['司机之家','休息 · 阅读','#305450']
      rows[11]=['地方特产','云栖集市','#8c5229']
    }
    for(const [i,[name,sub,bg,ink=textColor]] of rows.entries()){
      const large=i<2,n=i+2
      const x=large?1024*i:n%4*512,y=large?0:Math.floor(n/4)*256
      const w=large?1024:512,h=256
      c.save();c.translate(x,y)
      c.fillStyle=bg;c.fillRect(0,0,w,h)
      if(site.kind==='service'&&i===27){
        c.fillStyle='#f2b32c'
        c.beginPath();c.arc(72,126,53,0,Math.PI*2);c.fill()
        c.fillStyle=bg
        for(let j=0;j<4;j++)c.fillRect(18,128+13*j,112,5)
        label(c,name,310,124,120,'#fffaf0',350,850)
        c.restore()
        continue
      }
      stroke(c,9,9,w-18,h-18,13,null,ink,5)
      label(c,name,w/2,95,large?114:84,ink,w-66,800)
      label(c,sub,w/2,191,large?44:45,ink,w-62,600)
      c.fillStyle='#ffffff0c'
      for(let k=12;k<h;k+=7)c.fillRect(10,k,w-20,1)
      c.restore()
    }
    if(site.toll)tollArt(c,site.plate?site:null)
  })
}
export function stopModel(site,textures){
  const materials={}
  function finish(name,img,opts={}){
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,...opts})
    if(img)mat.map=tex(img)
    materials[name]=mat
  }
  finish('solid')
  finish('shop',textures.city_shop,{emissive:0x30271b})
  finish('letters',signage(site),{emissive:0x11130e,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  if(site.toll){
    materials.letters.alphaTest=.4
    materials.led=new T.MeshBasicMaterial({map:materials.letters.map,side:T.DoubleSide,toneMapped:false})
  }
  finish('paint',null,{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
  finish('glass',null,{transparent:true,opacity:.38,depthWrite:false})
  const b=new Batch(materials)
  // An independently charted level court uses local axes. Its group is
  // transformed once when installed in the continuous free-driving world.
  const pose=site.levelCourt?(s=>({x:0,y:0,z:-s,yaw:0,gradeAngle:0,crossSlope:0})):roadPose
  const station=site.s,origin=pose(station),cache=new Map()
  function basis(d){
    let frame=cache.get(d)
    if(!frame){
      const p=pose(station+d,0,station)
      frame={x:p.x-origin.x,y:p.y,z:p.z,c:Math.cos(p.yaw),s:Math.sin(p.yaw),k:p.crossSlope,yaw:p.yaw}
      cache.set(d,frame)
    }
    return frame
  }
  function point(x,y,d){
    const p=basis(d)
    return [p.x+x*p.c,p.y+p.k*x+y,p.z+x*p.s]
  }
  // UVs retain each corner's transverse offset and station before the
  // road bends. A single tangent plane can miss a pump lane by metres.
  function surface(mat,color,a,c,e,f){
    b.quad(mat,point(...a),point(...c),point(...e),point(...f),color,
      [a[0],a[2],c[0],c[2],e[0],e[2],f[0],f[2]])
  }
  function box(x,y,d,w,h,l,color,mat='solid',project=point){
    const a=x-w/2,c=x+w/2,u=d-l/2,v=d+l/2,r=y-h/2,t=y+h/2
    const A=project(a,r,u),B=project(c,r,u),C=project(c,r,v),D=project(a,r,v)
    const E=project(a,t,u),F=project(c,t,u),G=project(c,t,v),H=project(a,t,v)
    b.quad(mat,A,B,F,E,color);b.quad(mat,B,C,G,F,color)
    b.quad(mat,C,D,H,G,color);b.quad(mat,D,A,E,H,color)
    b.quad(mat,E,F,G,H,color,mat==='paving'?[a,u,c,u,c,v,a,v]:undefined)
    if(r>.001)b.quad(mat,D,C,B,A,color)
  }
  // Only fixed, level courts have a stationary world frame. The same
  // deck in a motorway drill bends and moves with the road.
  function roofBox(x,y,d,w,h,l,color,project=point){
    box(x,y,d,w,h,l,color,'alloy',project)
    if(!site.levelCourt||!site.world)return
    const bounds=new T.Box3(),height=project(x,y,d)[1]
    for(const u of [x-w/2,x+w/2])for(const v of [d-l/2,d+l/2]){
      const p=site.world(u,v)
      bounds.expandByPoint(new T.Vector3(p.x,p.y+height-h/2,p.z))
      bounds.expandByPoint(new T.Vector3(p.x,p.y+height+h/2,p.z))
    }
    ;(b.root.userData.reflectionCovers??=[]).push(bounds)
  }
  function panel(x,y,d,w,h,color,id,uv,side=0){
    const dx=side?0:w/2,dz=-side*w/2
    b.quad(id,point(x-dx,y-h/2,d-dz),point(x+dx,y-h/2,d+dz),point(x+dx,y+h/2,d+dz),
      point(x-dx,y+h/2,d-dz),color,uv)
  }
  // side = +1 faces the motorway, -1 faces away from it.
  function sign(n,x,y,d,w,h,side=0){
    const uv=n<2?cell(n,2,8,.001):cell(n+2,4,8,.001)
    panel(x,y,d,w,h,0xffffff,'letters',uv,side)
  }
  function board(n,x,d,w,h,above=1.66,side=0){
    for(const dx of boardPosts(w))
      box(x+(side?0:dx),above*.5,d+(side?dx:0),.094,above+h*.6+.35,.095,iron)
    box(x,above+h/2,d,side?.102:w+.046,h+.046,side?w+.046:.102,slate)
    sign(n,x-side*.054,above+h/2,d-(side?0:.054),w,h,side)
  }
  function line(x1,d1,x2,d2,w=.13,color=white,y=.012){
    const len=Math.hypot(d2-d1,x2-x1)||1,dx=.5*w*(d2-d1)/len,dd=-.5*w*(x2-x1)/len
    const steps=Math.ceil(len/2)
    for(let i=0;i<steps;i++){
      const x=x1+i*(x2-x1)/steps,d=d1+i*(d2-d1)/steps
      const u=x+(x2-x1)/steps,v=d+(d2-d1)/steps
      surface('paint',color,[x-dx,y,d-dd],[x+dx,y,d+dd],[u+dx,y,v+dd],[u-dx,y,v-dd])
    }
  }
  function arrow(x,d,dx=0,color=white){
    line(x-dx,d-2,x,d+1.5,.225,color)
    for(const k of [-1,1])line(x+k*.57-dx*.32,d+.32,x,d+1.65,.21,color)
  }
  function bollard(x,d,floor=0){
    box(x,floor+.048,d,.212,.096,.206,slate)
    box(x,floor+.388,d,.123,.73,.124,black)
    for(const y of [.44,.62])box(x,floor+y,d,.13,.081,.13,amber)
    box(x,floor+.76,d,.131,.045,.131,iron)
    tools.shade(x,floor+.009,d,.655,.587)
  }
  function lamp(x,d,dir=-1){
    box(x,.29,d,.42,.58,.42,iron)
    box(x,3.72,d,.144,7.39,.144,0x96a0a1)
    box(x+dir*.86,7.4,d,1.86,.092,.109,iron)
    box(x+dir*1.61,7.38,d,1.14,.152,.445,slate)
    box(x+dir*1.61,7.29,d,1.01,.047,.368,0xf4f7ed,materials.canopyLight?'canopyLight':'solid')
  }
  function buffer(x,d,dir=1){
    // Clipped nose, folded steel side panels and a reflective target.
    const p=(u,y,z)=>point(x+u,y,d+dir*z)
    const quad=(a,r,e,f,ink)=>b.quad('solid',a,r,e,f,ink)
    const end=(a,z)=>quad(p(-a,0,z),p(a,0,z),p(a,.926,z),p(-a,.926,z),amber)
    end(.153,-.74)
    end(.217,.74)
    quad(p(-.153,.926,-.74),p(.153,.926,-.74),p(.217,.926,-.566),p(-.217,.926,-.566),amber)
    quad(p(-.217,.926,-.566),p(.217,.926,-.566),p(.217,.926,.74),p(-.217,.926,.74),iron)
    for(const k of [-1,1]){
      const a=k*.217,z=k*.153
      quad(p(z,0,-.74),p(a,0,-.566),p(a,.926,-.566),p(z,.926,-.74),0xe69515)
      quad(p(a,0,-.566),p(a,0,.74),p(a,.926,.74),p(a,.926,-.566),0x536070)
      for(const h of [.274,.692]){
        for(const n of [-1,1]){
          const fold=(s,l)=>p(k*(l?.235:.217),h+n*(l?.086:.193),s)
          quad(fold(-.56,0),fold(.718,0),fold(.718,1),fold(-.56,1),n>0?0xb5b9b4:0x697378)
        }
        quad(p(k*.235,h-.086,-.56),p(k*.235,h-.086,.718),
          p(k*.235,h+.086,.718),p(k*.235,h+.086,-.56),0x96a19f)
      }
      for(let j=0;j<3;j++){
        const h=.097+j*.268
        quad(p(z,h,-.744),p(0,h+.109,-.744),p(0,h+.213,-.744),p(z,h+.104,-.744),black)
        quad(p(z,h,-.744),p(a,h,-.57),p(a,h+.104,-.57),p(z,h+.104,-.744),black)
      }
    }
    box(x,1.212,d,.074,.648,.068,iron)
    box(x,1.55,d-dir*.058,.455,.78,.058,greenHex)
    for(let j=0;j<3;j++){
      const h=1.209+.211*j
      quad(p(-.189,h,-.091),p(.189,h+.159,-.091),p(.189,h+.259,-.091),p(-.189,h+.1,-.091),white)
    }
  }
  const greenHex=0x166350
  const tools={point,basis,origin,box,roofBox,surface,panel,sign,board,line,arrow,bollard,lamp,buffer,b,site,materials}
  // A full-width plaza has no parallel express lane or right shoulder.
  if(site.levelCourt&&site.toll)return tools
  // Highway shoulder separation and deceleration lane guidance.
  board(1,11.29,-325,5.05,1.81,2.16)
  board(site.refuge?16:site.toll?18:17,outerEdge(site,-242)-.37,-242,2.24,1.15,1.77)
  board(12,outerEdge(site,152)-.53,152,2.76,1.354,1.59)
  const first=site.refuge?-188:-144,last=site.refuge?88:144
  buffer(8.96,first-.62)
  for(let i=0;i<8;i++){
    const x=9.06-i*.147
    line(x-.69,first-2.8-i*3,x,first-.89-i*3,.18)
    line(x,last+i*3,x-.657,last+1.9+i*3,.18)
  }
  for(let i=-246;i<=242;i+=4){
    const x=outerEdge(site,i),z=outerEdge(site,i+4)
    line(x-.78,i,z-.78,i+4,.141)
  }
  for(const d of [-262,244])arrow(7.58,d,d>0?-1.24:.93)
  return tools
}
export function emergencyBay({box,line,sign,board,arrow,lamp,buffer}){
  for(const d of refugeLights)lamp(17.08,d)
  for(const d of [-130,-73,42])arrow(layBy,d)
  // Keep a continuous paved path on the protected side of the rail.
  for(let d=-200;d<24;d+=2){
    line(walkway,d,walkway,d+2,2.24,0xbcb59c)
    line(14.36,d,14.36,d+2,.105,amber,.019)
  }
  buffer(14.14,-147)
  buffer(14.14,-20,-1)
  for(const d of refugeDirections){
    board(15,16.99,d,3.15,1.17,1.26,1)
    for(let i=0;i<3;i++)line(15.24+i*.22,d+1,15.24+i*.22,d-1,.064,white,.019)
  }
  board(16,refugeBoard.x,refugeBoard.d,refugeBoard.w,refugeBoard.h,refugeBoard.above)
  board(14,9.72,21,1.705,1.139,1.42)
  for(const k of [-1,1]){
    line(layBy+k*1.71,-16,layBy+k*1.71,16,.12,amber)
    for(const d of [-17,17])line(layBy+k*1.71,d,layBy+k*.66,d,.15,amber)
  }
  for(let i=0;i<8;i++)line(10.1,24+3*i,13.5,26.5+3*i,.19,amber)
  for(const d of refugeCabinets){
    box(16.79,.125,d,.7,.25,.77,slate)
    box(16.79,1.12,d,.419,2.08,.475,0xed7b21)
    box(16.79,2.18,d,.642,.11,.67,slate)
    box(16.53,1.33,d,.126,.54,.345,black)
    box(16.45,1.32,d,.07,.267,.082,white)
    sign(13,16.566,1.895,d,.427,.285,1)
    for(let i=0;i<5;i++)box(16.54,.967-i*.04,d,.094,.016,.177,slate)
  }
}
