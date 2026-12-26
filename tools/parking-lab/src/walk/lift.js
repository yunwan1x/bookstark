import * as T from 'three'
import {kit} from '../scenes/city/people.js'
import {rise} from '../scenes/city/route.js'

// The landing changes behind closed doors. Leave the garage geometry
// (including its cached mirrors and floor probe) in its own coordinates.
import {mall,floorShift,visitors} from './foyer.js'
const ivory=0xe4dfd3,linen=0xbab6ac,sand=0x998b7d,jet=0x202529,ink=0x111518
const steel=0x90999e,alloy=0xc9cfd0,silver=0xe7ebec,bronze=0xac8757
const timber=0x855234,oak=0xb0794d,light=0xfff2ce,teal=0x235856
const darkGlass=0x14242c

function metal(){
  const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.32,roughness:.44})
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 pSteel;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npSteel=position;')
    shader.fragmentShader='varying vec3 pSteel;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=pSteel;
      float brush=fract(sin(floor(p.y*790.)*.83)*4798.9)-.5;
      float x=p.x+p.z;
      float profile=.54+.23*cos(5.*x+.47*p.y)+.12*cos(11.*x+.34*p.y);
      float reflection=.065+.82*pow(.5+.5*cos(3.17*x+1.62*p.y),6.);
      diffuseColor.rgb*=.395+profile+.14*brush;
      diffuseColor.rgb+=diffuseColor.rgb*reflection*.66;
    `)
  }
  return mat
}

function label(parent,x,y,z,w,h,paint,yaw=0,res=512){
  const canvas=document.createElement('canvas')
  canvas.width=res;canvas.height=Math.max(48,Math.round(res*h/w))
  const c=canvas.getContext('2d')
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const panel=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}))
  panel.position.set(x,y,z);panel.rotation.y=yaw
  parent.add(panel)
  const update=(content=paint)=>{
    const W=canvas.width,H=canvas.height
    c.fillStyle=content[0];c.fillRect(0,0,W,H)
    for(const [text,a,b,size,color,align='center'] of content.slice(1)){
      c.fillStyle=color||'#f5f2e9';c.textAlign=align;c.textBaseline='middle'
      c.font='600 '+Math.round(size*H)+'px "Noto Sans CJK SC",Arial,sans-serif'
      c.fillText(text,a*W,b*H,W*.949)
    }
    map.needsUpdate=true
  }
  update()
  return update
}

function cab(root){
  const b=kit(),m=kit(),lit=kit()
  const front=1.161,lights=[]
  b.box(0,.009,0,2.461,.019,2.285,0x666364)
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
    b.box(i*.722,.016,j*.71,.718,.012,.706,0xc0bcb4)
  for(const d of [-1,1]){
    b.box(1.439*d,1.353,0,.212,2.706,2.314,0x787674)
    b.box(1.554*d,.092,0,.029,.184,2.33,0x44494d)
    b.box(1.559*d,1.25,.042,.022,.943,2.245,teal)
    b.box(1.56*d,.735,.042,.024,.031,2.23,0x99b4ae)
    b.box(1.556*d,2.551,.059,.031,.086,2.19,steel)
    m.box(1.532*d,1.288,1.166,.074,2.572,.087,steel)
    label(root,d*1.572,1.258,-.02,1.72,.736,['#235856',['B2    A 区',.5,.365,.52],['客梯厅   LIFT LOBBY',.51,.788,.166,'#b6dfd1']],d*Math.PI*.5)
    b.box(1.05*d,1.33,1.124,.986,2.66,.089,0x646261)
    for(let i=0;i<4;i++){
      b.box(d*1.122,2.282-.652*i,front,.824,.641,.036,ivory)
      b.box(1.542*d,2.282-.652*i,0,.037,.641,2.33,linen)
    }
    b.box(1.121*d,.096,1.173,.847,.191,.032,0x373b3c)
    m.box(.638*d,1.128,1.114,.151,2.255,.179,steel)
    m.box(.715*d,1.128,1.198,.016,2.256,.024,alloy)
    m.box(.553*d,1.118,1.108,.018,2.235,.088,jet)
    m.box(.801*d,1.178,.878,.523,2.29,.029,alloy)
    m.box(.551*d,1.123,.922,.038,2.251,.087,steel)
    m.box(1.089*d,1.186,0,.055,2.356,2.213,steel)
    for(let i=-1;i<=1;i++){
      m.box(1.057*d,1.228,i*.654,.021,2.17,.65,i?steel:alloy)
      m.box(i*.71,1.207,-1.074,.704,2.24,.021,alloy)
    }
    m.box(1.033*d,.075,0,.053,.145,2.129,jet)
    m.tube([.978*d,.917,-.834],[.978*d,.917,.713],.025,silver,12)
    for(const v of [-.811,.68])m.tube([1.057*d,.917,v],[.978*d,.917,v],.019,steel)
    m.box(.768*d,1.195,.856,.173,1.062,.024,jet)
    m.box(.768*d,1.194,.84,.154,1.043,.016,steel)
    for(let i=-2;i<=2;i++)for(const u of [-.032,.032]){
      m.cyl(.768*d+u,1.174+i*.083,.822,.027,.027,.024,ink,0,Math.PI/2)
      m.cyl(.768*d+u,1.174+i*.083,.806,.022,.022,.009,silver,0,Math.PI/2)
      const number=['◀▶','▶◀','B2','B1','1','2','3','4','5','6'][2*(i+2)+(u<0?1:0)]
      const draw=label(root,.768*d+u,1.174+i*.083,.800,.033,.029,['#dfe4e6',[number,.5,.5,.79,'#101d26']],Math.PI,80)
      if(number==='1')lights.push(draw)
    }
    lit.box(.878*d,2.341,0,.077,.032,1.976,light)
    lit.box(1.164*d,2.546,1.217,.643,.019,.034,light)
  }
  m.box(0,.924,-1.014,1.97,.048,.046,silver)
  b.box(0,2.442,0,3.079,.144,2.322,jet)
  b.box(0,2.321,1.15,1.421,.255,.071,ivory)
  m.box(0,2.247,1.113,1.438,.135,.169,steel)
  m.box(0,2.252,.966,2.163,.195,.163,alloy)
  b.box(0,2.369,0,2.141,.028,2.172,jet)
  for(let i=-2;i<=2;i++)lit.box(i*.293,2.341,0,.285,.012,1.821,0xfff7e4)
  for(const t of [0,1,2,3])m.box(0,.019,.953+t*.072,1.186,.028,.061,alloy)
  m.box(.917,1.204,1.196,.146,.506,.053,jet)
  m.box(.917,1.201,1.228,.132,.472,.015,steel)
  for(const s of [-1,1]){
    m.cyl(.917,1.162+.069*s,1.245,.038,.038,.014,jet,0,Math.PI*.5)
    m.cyl(.917,1.162+.069*s,1.253,.031,.031,.009,silver,0,Math.PI*.5)
  }
  b.box(0,2.596,1.144,3.128,.241,.209,teal)
  b.box(0,2.796,0,3.114,.273,2.31,0x474f51)
  b.box(0,2.726,0,3.127,.024,2.378,0x909393)
  const matte=b.mesh(),metallic=m.mesh(),shine=lit.mesh()
  const brushed=metal()
  metallic.material=brushed
  shine.material=new T.MeshBasicMaterial({vertexColors:true})
  root.add(matte,metallic,shine)
  const signs=[]
  const display=(x,y,z,w,h,yaw)=>signs.push(label(root,x,y,z,w,h,['#101a20'],yaw,240))
  display(0,2.397,1.191,.306,.116,0)
  display(0,2.227,.874,.407,.143,Math.PI)
  display(.768,1.512,.824,.136,.107,Math.PI)
  label(root,.917,1.332,1.24,.113,.108,['#152128',['▲',.5,.5,.66,'#81ebcc']],0,100)
  label(root,-1.108,1.522,1.181,.542,.946,['#193a3a',
    ['楼层指引',.5,.102,.081],['DIRECTORY',.5,.173,.032,'#91b3a6'],
    ['04    餐饮娱乐',.5,.304,.056],['03    生活家居',.5,.427,.056],['02    潮流服饰',.5,.547,.056],
    ['01    商场入口',.5,.671,.056],['B1    生鲜超市',.5,.791,.056],['B2    停车场',.5,.907,.056,'#efc089']],0,272)
  const sign=label(root,0,2.601,1.25,2.58,.196,['#235856'],0,960)
  const doors=[]
  for(const d of [-1,1]){
    const k=kit()
    k.box(0,1.095,1.033,.556,2.164,.051,steel)
    k.box(-d*.267,1.095,1.033,.01,2.164,.055,jet)
    k.box(d*.211,1.1,1.033,.005,2.133,.054,alloy)
    const door=k.mesh()
    door.material=brushed
    doors.push(door)
    root.add(door)
  }
  let floor,number,selected
  return (open,level,up,lit)=>{
    if(lit!==selected){
      for(const draw of lights)draw([lit?'#69ffdb':'#dfe4e6',['1',.5,.5,.79,'#101d26']])
      selected=lit
    }
    doors[0].position.x=-.28-.565*open
    doors[1].position.x=.28+.565*open
    if(level!==number){
      for(const update of signs)update(['#112024',['▲  '+level,.5,.51,.515,'#8dffe4']])
      number=level
    }
    if(floor!==up){
      sign(['#245855',[up?'1F     商场入口     GALLERIA':'B2     A 区    |    客梯厅     LIFT',.5,.493,.649]])
      floor=up
    }
  }
}

export function elevator(garage,layout){
  const {lift}=layout.pickup,root=new T.Group()
  root.name='B2 passenger lift'
  root.position.set(lift.x,0,lift.z)
  garage.add(root)
  const move=cab(root)
  let store,people
  const release=garage.userData.dispose
  garage.userData.dispose=()=>{people?.dispose();release?.()}
  function update(q){
    const task=q?.task,u=task?.lift||0,up=u>=.55
    const open=rise(.028,.137,u)*(1-rise(.345,.454,u))+rise(.701,.82,u)*(1-rise(.945,1,u))
    root.position.z=lift.z+(up?floorShift:0)
    if(u>.14&&!store){
      store=mall(label)
      store.position.set(lift.x,0,lift.z+floorShift)
      garage.add(store)
      people=visitors(store)
    }
    if(store)store.visible=up
    if(up)people.draw(q.time,q.person.x-lift.x,q.person.z-root.position.z)
    move(open,u<.486?'B2':u<.6?'B1':'1F',up,u>.338&&u<.692)
  }
  update()
  garage.userData.elevator=update
}
