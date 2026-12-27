import * as T from 'three'
import {label,tex,sheet,stroke} from '../scenes/city/geom.js'
import {mirrorRainGLSL} from '../scenes/free/glass-film.js'
import {cameraPods} from './heavy-cabin.js'
import {truckMirrorOffset} from './intercity.js'

const V=T.Vector3,pi=Math.PI
const white='#f2f4ee',green='#6ce4a2',yellow='#ffb13f',red='#ff4836'
function binnacle(image,bus,s,d,seconds){
  const c=image.getContext('2d'),km=Math.round(Math.abs(s.v)*3.6)
  const light=bus?'#b4deef':'#ece6cd'
  c.fillStyle='#0e1216';c.fillRect(0,0,864,352)
  const arc=(x,y,r,col,width=3,a=0,b=2*pi)=>{
    c.beginPath();c.arc(x,y,r,a,b);c.lineWidth=width;c.strokeStyle=col;c.stroke()
  }
  function dial(x,read,max,unit,legend,limit){
    const y=171
    const a=v=>pi*(.77+1.46*v/max)
    arc(x,y,143,bus?'#445258':'#c5c8c6',11)
    arc(x,y,139,'#242427',6)
    arc(x,y,131,light,2,a(0),a(max))
    if(limit)arc(x,y,129,red,9,a(limit),a(max))
    const face=c.createRadialGradient(x,y,34,x,y,126)
    face.addColorStop(0,'#101518');face.addColorStop(1,bus?'#132432':'#222427')
    arc(x,y,67,face,120)
    for(let i=0;i<=max*5/unit;i++){
      const v=i*unit/5,l=i%5?9:19,t=a(v)
      arc(x,y,130-l/2,v>=limit&&limit?red:white,l,t-.008,t+.008)
      if(!(i%5))label(c,v,x+92*Math.cos(t),y+92*Math.sin(t),22,white,44,600)
    }
    label(c,legend,x,y+65,17,light)
    const t=a(Math.min(max,read))
    c.save();c.translate(x,y);c.rotate(t)
    c.fillStyle=bus?yellow:red;c.beginPath();c.moveTo(-25,-7);c.lineTo(123,-1)
    c.lineTo(123,1);c.lineTo(-25,7);c.fill()
    c.fillStyle='#fff6e4';c.fillRect(25,-1,94,1.7)
    c.restore()
    arc(x,y,15,'#494f58',9);arc(x,y,7,'#182125',14)
  }
  if(bus){
    // Two small auxiliary gauges below the main drums leave the trip
    // computer unobstructed. Both needles follow live physical state.
    c.save();c.translate(31,-8);c.scale(.812,.812)
    dial(158,d.rpm/100,30,5,'×100 r/min',23)
    dial(830,km,140,20,'km/h')
    c.restore()
    for(const [x,f] of [[158,d.fuel],[706,d.coolant/125]]){
      arc(x,292,71,'#394953',12,pi*1.077,pi*1.923)
      arc(x,292,71,light,3,pi*1.077,pi*1.923)
      const t=pi*(1.077+.846*Math.min(1,f))
      c.strokeStyle=yellow;c.lineWidth=5;c.beginPath();c.moveTo(x,292)
      c.lineTo(x+67*Math.cos(t),292+67*Math.sin(t));c.stroke()
    }
  }else{
    dial(158,d.rpm/100,30,5,'×100 r/min',23)
    dial(706,km,140,20,'km/h')
  }
  stroke(c,314,40,236,276,13,bus?'#103431':'#0e1618',bus?'#447975':'#353d41',4)
  const clock=n=>String(Math.floor(n)%60).padStart(2,'0')
  label(c,clock(seconds/3600)+':'+clock(seconds/60),432,64,24,white)
  label(c,km,398,132,88,bus?'#bdf3d4':white,146)
  label(c,s.gear==='D'?(d.manual?'M':'A')+d.transmission:s.gear,503,126,50,s.gear==='R'?yellow:light,72)
  label(c,Math.round(d.air)+' kPa',432,197,32,d.air<480?red:light)
  const warning=({tyre:'轮胎失压',engine:'启动故障',air:'气路漏气'})[d.fault]||
    (d.air<480?'气压过低':d.brakeTemp>250?'制动过热':d.belt===false?'请系安全带':
      d.front||d.middle?'车门开启':d.luggageOpen?'行李舱开启':!d.engine?'未启动':'')
  label(c,warning||'缓速 '+d.retarder+'   '+Math.round(d.brakeTemp)+'°C',432,240,25,warning?yellow:white)
  label(c,(d.metres/1000).toFixed(1)+' km',432,286,22,light)
  for(const [x,text,f,alert] of [[158,'F  '+Math.round(d.fuel*100)+' %',d.fuel,d.fuel<.1],[706,Math.round(d.coolant)+' °C',d.coolant/125,d.coolant>102]]){
    label(c,text,x,bus?309:277,bus?23:20,alert?red:white)
    if(!bus){
      stroke(c,x-77,299,154,8,3,'#36434a')
      if(f>0)stroke(c,x-77,299,154*Math.min(1,f),8,3,alert?red:light)
    }
  }
  if(s.indicatorBits&1)label(c,'◀',336,18,31,green)
  if(s.indicatorBits&2)label(c,'▶',528,18,31,green)
  if(s.headlampMode&&s.headlampMode!=='off')label(c,s.headlampMode==='high'?'远光':'近光',432,18,21,s.headlampMode==='high'?'#55b7ff':green)
  const sheen=c.createLinearGradient(0,0,70,178)
  sheen.addColorStop(0,'#dfefff25');sheen.addColorStop(1,'#ffffff00')
  c.fillStyle=sheen;c.fillRect(0,0,864,352)
}

// Use the same physical buttons and spindle for pointer hit testing,
// including a tilted steering column, head rotation and seat adjustment.
export function cabSight({frame,column,buttons}){
  const projection=new T.Matrix4(),inverse=new T.Matrix4(),point=new V()
  function project(camera){
    frame.updateWorldMatrix(true,false)
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(frame.matrixWorld)
    inverse.multiplyMatrices(projection,column.matrix).invert()
  }
  function button(u,v){
    for(const {corners,id} of buttons){
      let l=1,h=-1,r=-1,b=1
      for(const p of corners){
        point.fromArray(p).applyMatrix4(projection)
        if(point.z<0||point.z>1)continue
        l=Math.min(l,point.x);r=Math.max(r,point.x)
        b=Math.min(b,point.y);h=Math.max(h,point.y)
      }
      if(u*2-1>=l-.004&&u*2-1<=r+.004&&1-v*2>=b-.01&&1-v*2<=h+.01)return id
    }
  }
  function gripPlane(){
    const m=inverse.clone()
    return (u,v)=>{
      const p=new V(u*2-1,1-v*2,-1).applyMatrix4(m)
      const q=new V(u*2-1,1-v*2,0).applyMatrix4(m).sub(p)
      if(Math.abs(q.z)<1e-6||q.z*p.z>0)return null
      p.addScaledVector(q,-p.z/q.z)
      return {x:p.x/.206,y:-p.y/.206}
    }
  }
  function wheelHit(u,v){
    const p=gripPlane()(u,v)
    return !!p&&Math.hypot(p.x,p.y)<1.11
  }
  return {project,button,gripPlane,wheelHit}
}

function panel(parent,[x,y,z,w,h,a=0,b=0],map,mirror=0,crop){
  const geometry=new T.PlaneGeometry(w,h),uv=geometry.attributes.uv
  if(mirror)for(let i=0;i<uv.count;i++){
    const [u,v,U,V]=crop||[0,0,1,1]
    uv.setXY(i,u+(1-uv.getX(i))*(U-u),v+uv.getY(i)*(V-v))
  }
  const material=new T.MeshBasicMaterial({map,toneMapped:false})
  if(mirror){
    const wet=material.userData.wet={value:0}
    material.onBeforeCompile=s=>{
      s.uniforms.mirrorWet=wet
      s.uniforms.mirrorSide={value:mirror}
      s.fragmentShader=mirrorRainGLSL+s.fragmentShader.replace('#include <map_fragment>',
        'diffuseColor.rgb*=mirrorSample(map,vMapUv);')
    }
  }
  const screen=new T.Mesh(geometry,material)
  screen.position.set(x,y,z);screen.rotation.set(b,a,0,'YXZ')
  parent.add(screen)
  return screen
}

export function cabDisplays(vehicle,cab,bus){
  const image=sheet(864,352,()=>{}),map=tex(image),camera=new T.PerspectiveCamera()
  map.generateMipmaps=false;map.minFilter=T.LinearFilter
  const group=new T.Group(),sight=cabSight(cab)
  vehicle.add(group)
  const screens=new T.Group()
  screens.position.copy(cab.frame.position);group.add(screens)
  const gauge=panel(screens,cab.gauge,map)
  const feeds=[-1,1,0].map((side,i)=>{
    const rt=new T.WebGLRenderTarget(side?188:240,side?288:152)
    const [x,y,mount]=cab.p.mirror
    const z=mount+(!bus&&side<0?truckMirrorOffset:0)
    if(side){
      // One wide vertical field covers the main and the curb lens. The
      // main mirror crops it around the vanishing point on the body side.
      const mid=side<0?.15:.76
      const main=panel(group,[side*x,y+(bus?.058:0),z,.169,bus?.296:.394],rt.texture,side,
        [mid*.46,.409,.538+mid*.46,.987])
      main.name=side<0?'左主镜':'右主镜'
      const wide=panel(group,[side*x,y-(bus?.152:.388),z,.169,bus?.108:.184],rt.texture,side,[0,0,1,.65])
      wide.name=side<0?'左广角镜':'右广角镜'
      if(bus||side>0)panel(screens,cameraPods[i],rt.texture,side)
      return {side,rt,main,wide}
    }
    const screen=panel(screens,cab.monitor,rt.texture,1)
    screen.name='前下视和倒车监控'
    return {side,rt,screen}
  })
  let stamp='',frame=0,lastMode,lastAim
  function update(s,d,q,paint,compact){
    const key=[s.gear,s.indicatorBits,s.headlampMode,d.engine,d.manual,d.transmission,d.belt,d.luggageOpen,
      Math.round(d.rpm/45),Math.round(Math.abs(s.v)*3.6),Math.round(d.air/5),Math.floor(q.seconds/60),
      Math.round(d.coolant),Math.round(d.fuel*100),Math.round(d.brakeTemp),d.fault,d.retarder,!!d.front,!!d.middle,Math.floor(d.metres/100)].join()
    if(key!==stamp){binnacle(image,bus,s,d,q.seconds);map.needsUpdate=true;stamp=key}
    const mode=s.gear==='R'?'back':bus&&(d.front||d.middle)?'cabin':(s.indicatorLever===2?'blind':'front')
    const aim=d.mirrorX+'/'+d.mirrorY
    const pt=(x,y,z)=>vehicle.localToWorld(new V(x,y,z))
    group.visible=false
    try{
      for(const [i,{side,rt,main,wide,screen}] of feeds.entries()){
        if(side){
          main.material.userData.wet.value=wide.material.userData.wet.value=q.rain||0
          if(frame&&lastAim===aim&&frame%2!==i)continue
        }else if(lastMode===mode&&frame%(mode==='back'?1:compact?6:3))continue
        const back=mode==='back',inside=mode==='cabin',blind=mode==='blind'
        if(screen)screen.material.userData.wet.value=inside?0:q.rain||0
        camera.fov=side?86:inside?84:68
        camera.near=.058;camera.far=side?112:inside?14:46;camera.aspect=rt.width/rt.height
        camera.position.copy(side?pt(side*1.55,2.402,-5.34):back?pt(0,2.46,6.12):
          inside?pt(0,2.974,-4.19):blind?pt(1.55,2.74,-5.22):pt(.17,2.72,-6.13))
        camera.up.set(0,1,0)
        const target=side?pt(side*(2.77+(d.mirrorX||0)*4.5),1.06+(d.mirrorY||0)*4.5,-.84):
          back?pt(0,.52,9):inside?pt(.08,2.14,-.97):blind?pt(2.41,.31,-3.56):pt(.15,.15,-7.61)
        camera.lookAt(target);camera.updateProjectionMatrix()
        paint(camera,rt,true)
      }
    }finally{group.visible=true}
    frame++;lastMode=mode;lastAim=aim
  }
  return {update,sight,group,gauge,dispose(){
    for(const {rt} of feeds)rt.dispose()
    group.removeFromParent()
    group.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})
    map.dispose()
  }}
}
