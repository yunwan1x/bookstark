import * as T from 'three'
import {tex} from '../city/geom.js'
import {signalAtlas} from '../city/signal-optics.js'
import {kit} from '../city/people.js'

function crossing(light,materials){
  const {width,frame,road,s}=light,{solid,paint,glass}=materials
  const root=new T.Group(),b=kit(),faces=[],stripes=kit()
  root.name='信号控制 · '+road.name
  root.position.set(frame.x,frame.y,frame.z)
  root.rotation.set(frame.gradeAngle,-frame.yaw,0,'YXZ')
  const black=0x242b31,metal=0xb2b9b9,foot=0x777d80
  function face(x,y,z,yaw,ped=false,bike=false){
    const w=ped?.32:bike?.36:.50,h=ped?.64:bike?.88:1.23
    const g=new T.PlaneGeometry(w,h)
    const o=new T.Mesh(g,glass)
    o.rotation.y=yaw
    o.position.set(x,y,z)
    root.add(o)
    b.box(x-.088*Math.sin(yaw),y,z-.088*Math.cos(yaw),w+.026,h+.026,.17,black,yaw)
    // Matt visors shade each recessed lamp separately.
    for(let i=0;i<(ped?2:3);i++){
      b.box(x+.092*Math.sin(yaw),y+h*(.45-i/(ped?2:3)),z+.092*Math.cos(yaw),
        w*.78,.023,.196,black,yaw)
    }
    faces.push({g,ped,bike,last:-1})
  }
  for(const {dir} of light.stopBars){
    const x=dir*(width+.61),z=-2.7*dir
    const head=dir*road.width*.22,mid=(head+x)/2
    const yaw=dir>0?0:Math.PI
    b.cyl(x,3.28,z,.077,.117,6.48,metal)
    b.cyl(x,.39,z,.138,.177,.64,foot)
    b.box(x,.179,z,.38,.121,.38,foot)
    for(const h of [1.02,1.31,5.85,6.32])b.cyl(x,h,z,.113,.12,.082,black)
    b.tube([x,6.25,z],[head-.18*dir,6.25,z],.082,metal,10,.057)
    b.tube([x,5.46,z],[mid,6.25,z],.042,metal)
    b.box(head,6.1,z,.068,.46,.068,metal)
    face(head,5.46,z+.18*dir,yaw)
    face(x,2.59,z+.28*dir,yaw)
    if(light.bike){
      b.tube([x,3.67,z],[x-dir*1.33,3.67,z],.043,metal)
      face(x-dir*1.21,3.23,z+.18*dir,yaw,false,true)
    }
    stripes.box((width*.5+.03)*dir,.019,3.25*dir,width-.26,.008,.36,0xf6f5ea)
  }
  if(light.walk){
    for(const dir of [-1,1]){
      const x=dir*(width+.48),z=2.13*dir
      b.cyl(x,1.29,z,.052,.066,2.53,metal)
      b.cyl(x,.25,z,.095,.121,.29,foot)
      face(x-.18*dir,2.19,z,-dir*Math.PI/2,true)
    }
    const n=Math.floor((width-.23)/.83)
    for(let i=-n;i<=n;i++)stripes.box(.83*i,.018,0,.46,.009,3.8,0xf2f0e2)
  }
  const mast=new T.Mesh(b.geometry(),solid)
  mast.castShadow=mast.receiveShadow=true
  const paintwork=new T.Mesh(stripes.geometry(),paint)
  paintwork.receiveShadow=true;paintwork.renderOrder=3
  root.add(mast,paintwork)
  return {root,update(p){
    root.visible=(p.x-frame.x)**2+(p.z-frame.z)**2<345**2
    if(!root.visible)return
    for(const item of faces){
      const phase=item.ped?light.ped:item.bike?light.bikeLamp:light.lamp
      if(item.last===phase)continue
      item.last=phase
      const uv=item.g.attributes.uv
      for(let i=0;i<4;i++)uv.setXY(i,(phase+(i%2?.987:.013))/3,1-((item.ped?1:item.bike?4:0)+(i>1?.994:.006))/5)
      uv.needsUpdate=true
    }
  }}
}
export function lightViews(root,lights){
  const materials={
    solid:new T.MeshLambertMaterial({vertexColors:true}),
    paint:new T.MeshLambertMaterial({vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-3}),
    glass:new T.MeshBasicMaterial({map:tex(signalAtlas(),false,4),toneMapped:false})
  }
  const signs=lights.map(l=>crossing(l,materials))
  for(const o of signs)root.add(o.root)
  return {update(p){for(const o of signs)o.update(p)},dispose(){
    for(const o of signs){o.root.removeFromParent();o.root.traverse(m=>m.geometry?.dispose())}
    materials.glass.map.dispose()
    for(const m of Object.values(materials))m.dispose()
  }}
}
