import * as T from 'three'
import {kit,profile} from './people.js'

const {sin,cos,PI,sqrt}=Math
const hair=[0x302b2b,0x482f27,0x262633,0x53433e]
const skin=[0xf2ba8d,0xffc697,0xda9968,0xeeb487]
export const complexion=id=>skin[id&3]

// Distant riders still need a readable face in a queue. The lower-poly
// dome and open neck leave room for eyes and straps in the same draw.
export function distantHead(){
  const b=kit(),ink=0x31232b,tone=complexion(0)
  b.add(new T.SphereGeometry(1,12,6).scale(.12,.137,.126),tone,0,1.569,-.021)
  b.add(profile([[1.485,.083,.056],[1.584,.13,.087],[1.646,.123,.081]],8),0x332a29,0,0,.057)
  b.tube([0,1.366,0],[0,1.476,0],.067,tone,6)
  b.add(profile([[1.616,.148,.165],[1.628,.15,.166]],10),ink,0,0,0)
  for(const d of [-1,1]){
    b.add(new T.CircleGeometry(1,7).scale(.013,.018,1),ink,d*.046,1.558,-.14,PI-d*.41)
    b.tube([0,1.505,-.136],[d*.024,1.515,-.137],.004,0x883f39,3)
    b.tube([d*.123,1.621,-.051],[d*.088,1.463,-.047],.007,ink,3)
  }
  return b.geometry()
}

// The eyes, brows and smile follow the head in profile and in the mirrors.
// All features share a single instanced draw, with no image or billboard.
export function cartoonHead(style){
  const b=kit(),tone=complexion(style),ink=0x31232b,locks=hair[style]
  const y0=1.569,z0=-.018,w=style===2?.115:.121,h=.14,r=.129
  const dome=new T.SphereGeometry(1,16,12)
  const pos=dome.attributes.position
  for(let i=0;i<pos.count;i++){
    const y=pos.getY(i)
    pos.setXYZ(i,pos.getX(i)*(w+.011*y),y*h,pos.getZ(i)*r)
  }
  dome.computeVertexNormals()
  b.add(dome,tone,0,y0,z0)
  b.cyl(0,1.435,0,.064,.057,.121,tone)
  b.egg(0,1.637,.007,.128,.105,.138,locks)
  b.egg(0,1.601,.063,.118,.126,.086,locks)
  b.egg(style%2?.044:-.045,1.646,-.101,.077,.035,.034,locks,0,0,style%2?.3:-.3)
  const front=(x,y)=>z0-r*sqrt(Math.max(0,1-(x/(w+.011*y/h))**2-(y/h)**2))
  function patch(points,color,depth=.003){
    const p=[],idx=[]
    for(const [i,[x,y]] of points.entries()){
      p.push(x,y+y0,front(x,y)-depth)
      if(i>=2)idx.push(0,i,i-1)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setIndex(idx);g.computeVertexNormals()
    b.add(g,color,0,0,0)
  }
  function oval(x,y,a,b,color,depth){
    const points=[]
    for(let i=0;i<12;i++){
      const angle=2*PI*i/12
      points.push([x+a*cos(angle),y+b*sin(angle)])
    }
    patch(points,color,depth)
  }
  function arch(x,y,a,b,t,color){
    for(let i=0;i<7;i++){
      const f=k=>2*k/7-1
      const pt=(k,d)=>[x+a*f(k),y+b*(1-f(k)**2)+d]
      patch([pt(i,0),pt(i+1,0),pt(i+1,t),pt(i,t)],color)
    }
  }
  for(const d of [-1,1]){
    b.egg(d*.116,1.555,-.003,.018,.032,.028,tone)
    b.egg(d*.105,1.605,-.026,.019,.052,.057,locks,0,-.18,0)
    const x=d*.046,y=-.009
    oval(d*.073,-.039,.016,.007,style===2?0xc87858:0xee907a)
    oval(x,y,.012,style===3?.014:.018,ink,.004)
    oval(x-.003,y+.006,.0038,.0047,0xfff6de,.006)
    arch(x,.018,.018,style===1?.006:.004,.0045,locks)
    if(style===3)b.add(new T.TorusGeometry(.029,.003,4,14),0x47363a,x,y0+y,-.148,d*-.23)
  }
  if(style===3)b.box(0,y0-.006,-.155,.035,.004,.004,0x47363a)
  b.egg(0,y0-.028,-.141,.011,.009,.008,style===2?0xc67e53:0xe9a17a)
  arch(0,-.049,style===1?.026:.021,style===2?-.004:-.01,.005,0x873f36)
  return b.geometry()
}

// Deep lower rim, short peak and two chin straps.
export function helmetMesh(){
  const b=kit(),dark=0x393c46
  b.add(profile([[1.63,.143,.155,0,.36],[1.649,.147,.16,0,.86],
    [1.703,.136,.148,.003],[1.744,.104,.112,.008],
    [1.769,.065,.067,.01],[1.778,.001,.001,.013]],16),0xffffff,0,0,0)
  b.add(profile([[1.621,.139,.157],[1.624,.147,.163],[1.638,.147,.163]],16),dark,0,0,0)
  b.egg(0,1.629,-.135,.133,.012,.071,dark)
  b.box(0,1.665,.157,.095,.018,.005,0xe1e5eb)
  for(const d of [-1,1]){
    b.egg(d*.132,1.618,.034,.013,.041,.063,dark)
    b.tube([d*.111,1.63,-.07],[d*.101,1.481,-.049],.006,dark)
    b.tube([d*.121,1.578,.024],[d*.101,1.481,-.049],.006,dark)
    b.tube([d*.101,1.481,-.049],[d*.047,1.434,-.059],.008,dark)
    b.egg(d*.061,1.744,-.064,.01,.008,.042,dark,0,.49)
  }
  return b.geometry()
}
