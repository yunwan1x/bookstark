import * as T from 'three'
import {wheelRotor} from '../../cockpit/dashboard.js'
import {instruments,switchBank} from './bus-console.js'
import {sheet,tex,label} from './geom.js'
const ink=0x11171d,steel=0x9da4a6

// Wheel coordinates are in the inclined rim plane. The three spokes,
// horn, thumb switches and their bezels rotate around the same bearing.
export function busWheel(kit){
  const b=kit(),axis=new T.Group()
  b.add(new T.TorusGeometry(.201,.021,9,48),ink,0,0,0)
  b.add(new T.TorusGeometry(.185,.003,5,42),0x596168,0,0,.012)
  for(const d of [-1,1]){
    b.tube([.047*d,0,0],[.191*d,.027,0],.028,ink,9)
    b.tube([.064*d,-.041,0],[.029*d,-.173,0],.019,ink,8)
    b.tube([.07*d,-.029,.021],[.171*d,.002,.021],.004,steel)
    b.tube([.049*d,-.045,.021],[.024*d,-.161,.021],.006,steel)
    b.tube([0,-.161,.021],[.024*d,-.161,.021],.006,steel)
    b.box(.114*d,.009,.027,.062,.035,.008,0x263039)
    for(let i=-1;i<=1;i++)b.box((.114+i*.019)*d,.012,.032,.009,.004,.002,0xbdccc9)
  }
  b.egg(0,-.012,.014,.094,.082,.033,0x20272c)
  b.box(0,.009,.047,.085,.011,.003,steel)
  const rim=b.mesh()
  rim.castShadow=rim.receiveShadow=false
  axis.name='公交转向柱'
  axis.position.set(-.61,1.287,-4.891)
  axis.rotation.x=-1.108
  axis.add(rim)
  return {axis,rim}
}
export function coachWipers(kit){
  const b=kit()
  b.box(.41,.023,0,.832,.017,.023,ink)
  b.box(.63,.037,0,.896,.023,.025,0x181c1e)
  b.box(.417,.012,.013,.459,.009,.009,0x53616a)
  const blade=b.mesh()
  return [-1,1].map(d=>{
    const arm=new T.Group(),w=blade.clone()
    arm.position.set(d<0?-1.047:-.082,1.168,-5.443)
    arm.rotation.x=.079
    arm.add(w)
    return arm
  })
}

function instrument(img,d,s,seconds){
  const c=img.getContext('2d')
  const a='#6af1cf',white='#eef9fb',slate='#9dbbca',warn='#ffbc64'
  c.fillStyle='#06131e';c.fillRect(0,0,768,270)
  const km=Math.round(Math.abs(s.v)*3.6)
  c.lineWidth=11
  for(const [fraction,col] of [[1,'#233f50'],[Math.min(1,km/80),a]]){
    c.strokeStyle=col;c.beginPath();c.arc(378,163,128,.9*Math.PI,(.9+1.2*fraction)*Math.PI)
    c.stroke()
  }
  label(c,String(km),378,136,130,white)
  label(c,'km/h',378,213,31,slate)
  label(c,s.gear,111,119,104,s.gear==='R'?warn:a)
  const unit=n=>String(Math.floor(n)%60).padStart(2,'0')
  label(c,unit(seconds/3600)+':'+unit(seconds/60),113,36,32,white)
  label(c,Math.round(d.charge*100)+' %',111,212,36,a)
  const arrow=(side,flag)=>{
    if(s.indicatorBits&flag)label(c,side<0?'◀':'▶',378+side*162,55,47,a)
  }
  arrow(-1,1);arrow(1,2)
  if(s.headlampMode==='low'||s.headlampMode==='high')
    label(c,s.headlampMode==='high'?'远光':'近光',216,201,28,s.headlampMode==='high'?'#59acff':a)
  if(s.hazards)label(c,'△',536,198,31,'#ff7658')
  label(c,Math.round(d.air)+' kPa',634,48,34,white)
  label(c,Math.round(d.kw||0)+' kW',634,103,35,a)
  for(const [j,opening] of [d.front,d.middle].entries()){
    const x=587+j*97
    c.strokeStyle=opening?warn:slate;c.lineWidth=4
    c.strokeRect(x-26,150,52,60)
    c.fillStyle=opening?warn:a
    for(const sign of [-1,1])c.fillRect(x-5+sign*(4+opening*17),153,9,52)
  }
  label(c,d.front||d.middle?'车门联锁':'前门    中门',634,240,24,d.front||d.middle?warn:slate)
}
// Allocate displays only to the coach being driven. The side cameras
// look aft alongside each body panel. A third camera covers the rear
// bumper in R.
export function busDisplays(coach){
  const group=new T.Group(),screen=new T.Group()
  const image=sheet(768,270,()=>{}),map=tex(image)
  function panel(x,y,z,w,h,angle,texture,flip=false){
    const geo=new T.PlaneGeometry(w,h)
    if(flip){
      const uv=geo.attributes.uv
      for(let i=0;i<uv.count;i++)uv.setX(i,1-uv.getX(i))
    }
    const m=new T.Mesh(geo,new T.MeshBasicMaterial({map:texture,toneMapped:false}))
    m.rotation.x=angle;m.position.set(x,y,z)
    screen.add(m)
    return m
  }
  const sight=switchBank(coach)
  const axis=coach.getObjectByName('公交转向柱')
  const face=tex(document.getElementById('rim'),false,6)
  const {rotor}=wheelRotor(face)
  rotor.scale.setScalar(1.19)
  axis.add(rotor)
  const lcd=(i,map,flip=false)=>{
    const [u,y,z,w,h]=instruments[i]
    return panel(-.61+u,y,z,w,h,-.432,map,flip)
  }
  lcd(0,map)
  const feeds=[-1,1,0].map(side=>{
    const rt=new T.WebGLRenderTarget(side?240:304,side?184:136)
    if(side){
      const glass=panel(side*1.416,2.143,-5.105,.142,.389,0,rt.texture,true)
      glass.rotation.y=-side*.19
      lcd(side<0?1:2,rt.texture,true)
    }else lcd(0,rt.texture,true).name='倒车'
    return rt
  })
  const reverse=screen.getObjectByName('倒车')
  const gauge=screen.children[0]
  group.name='公交实时仪表'
  group.add(screen,sight.labels);coach.add(group)
  let stamp='',frame=0
  const camera=new T.PerspectiveCamera()
  function update(s,d,seconds,paint){
    group.visible=true
    sight.indicators(s)
    axis.children[0].visible=false
    rotor.rotation.z=-s.wheel*Math.PI/180
    const key=[s.gear,s.indicatorBits,Math.round(Math.abs(s.v)*3.6),Math.round(d.air),Math.floor(seconds/60),
      s.headlampMode,s.hazards,Math.round(d.charge*100),Math.round(d.kw||0),Math.round(d.front*10),Math.round(d.middle*10)].join('/')
    if(key!==stamp){instrument(image,d,s,seconds);map.needsUpdate=true;stamp=key}
    const back=s.gear==='R'
    gauge.visible=!back;reverse.visible=back
    const pt=(x,y,z)=>coach.localToWorld(new T.Vector3(x,y,z))
    screen.visible=false
    try{
      for(const [i,side] of [-1,1,0].entries()){
        if(side===0?!back:frame>0&&frame%2!==i)continue
        const rt=feeds[i]
        camera.fov=side?48:52
        camera.near=.077;camera.far=90;camera.aspect=rt.width/rt.height
        camera.position.copy(side?pt(side*1.54,2.173,-5.066):pt(0,2.432,5.49))
        camera.lookAt(side?pt(side*2.835,.855,.345):pt(0,.421,7.962))
        camera.updateProjectionMatrix()
        paint(camera,rt,true)
      }
    }finally{screen.visible=true}
    frame++
  }
  return {group,update,sight,dispose(){
    rotor.removeFromParent()
    for(const m of rotor.children){m.geometry.dispose();m.material.dispose()}
    face.dispose()
    sight.labels.material.map.dispose()
    sight.labels.material.dispose()
    sight.labels.geometry.dispose()
    group.removeFromParent()
    for(const rt of feeds)rt.dispose()
    for(const m of screen.children){m.geometry.dispose();m.material.dispose()}
    map.dispose()
  }}
}
