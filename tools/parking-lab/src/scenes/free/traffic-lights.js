import * as T from 'three'
import {quadBatch,tex} from '../city/geom.js'
import {signalAtlas} from '../city/signal-optics.js'
import {stopPaint} from './street-events.js'
import {kit} from '../city/people.js'

function crossing(light,materials){
  const {width,frame,road,s}=light,{solid,paint,glass}=materials
  const root=new T.Group(),b=kit(),faces=[],panels=quadBatch(),stripes=quadBatch()
  const ink=[],white=new T.Color(0xf6f4e6)
  // Paint stays flush, with a little less pigment under both wheel paths.
  function stripe(x,z,w,l,tone){
    const a=x-w*.5,d=x+w*.5,f=z+l*.5,k=z-l*.5
    stripes.quad([a,.023,f],[d,.023,f],[d,.023,k],[a,.023,k])
    for(let i=0;i<4;i++)ink.push(white.r*tone,white.g*tone,white.b*tone)
  }
  root.name='信号控制 · '+road.name
  root.position.set(frame.x,frame.y,frame.z)
  root.rotation.set(frame.gradeAngle,-frame.yaw,0,'YXZ')
  const black=0x242b31,metal=0xb2b9b9,foot=0x777d80
  function face(x,y,z,yaw,ped=false,bike=false){
    const w=ped?.32:bike?.36:.50,h=ped?.64:bike?.88:1.23
    // Every head on this approach uses the same atlas. Bake the yaw into
    // the corners so a phase change only touches the shared UV buffer.
    const dx=w*.5*Math.cos(yaw),dz=-w*.5*Math.sin(yaw)
    panels.quad([x-dx,y-h*.5,z-dz],[x+dx,y-h*.5,z+dz],
      [x+dx,y+h*.5,z+dz],[x-dx,y+h*.5,z-dz])
    b.box(x-.088*Math.sin(yaw),y,z-.088*Math.cos(yaw),w+.026,h+.026,.17,black,yaw)
    // Matt visors shade each recessed lamp separately.
    for(let i=0;i<(ped?2:3);i++){
      b.box(x+.092*Math.sin(yaw),y+h*(.45-i/(ped?2:3)),z+.092*Math.cos(yaw),
        w*.78,.023,.196,black,yaw)
    }
    faces.push({start:faces.length*4,row:ped?1:bike?4:0,last:-1})
  }
  for(const bar of light.stopBars){
    const {dir}=bar,mark=stopPaint(road,bar,width)
    const x=dir*(width+.61),z=-2.7*dir
    const head=dir*mark.head,mid=(head+x)/2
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
    for(const [lo,hi] of mark.spans)stripe((lo+hi)*.5*dir,s-bar.s,hi-lo,.36,1)
  }
  if(light.walk){
    for(const dir of [-1,1]){
      const x=dir*(width+.48),z=2.13*dir
      b.cyl(x,1.29,z,.052,.066,2.53,metal)
      b.cyl(x,.25,z,.095,.121,.29,foot)
      face(x-.18*dir,2.19,z,-dir*Math.PI/2,true)
    }
    const n=Math.floor((width-.23)/.83)
    const lane=road.width/(2*(road.lanes||1))
    for(let i=-n;i<=n;i++){
      const x=i*.83,across=Math.abs(Math.abs(x)%lane-.5*lane)
      const worn=Math.max(0,1-Math.abs(across-.79)/.52)
      stripe(x,0,.46,3.8,.95-.37*worn)
    }
  }
  const mast=new T.Mesh(b.geometry(),solid)
  mast.castShadow=mast.receiveShadow=true
  const paintwork=new T.Mesh(stripes.geometry(),paint)
  paintwork.geometry.setAttribute('color',new T.Float32BufferAttribute(ink,3))
  paintwork.receiveShadow=true;paintwork.renderOrder=3
  const lamps=new T.Mesh(panels.geometry(),glass)
  const uv=lamps.geometry.attributes.uv
  root.add(lamps,mast,paintwork)
  // These local transforms never change. Keep world updates enabled for
  // a moved parent, including the very first frame after restoring a save.
  root.traverse(o=>{o.updateMatrix();o.matrixAutoUpdate=false})
  return {root,update(p){
    root.visible=(p.x-frame.x)**2+(p.z-frame.z)**2<345**2
    if(!root.visible)return
    let changed=false
    for(const item of faces){
      const phase=item.row===1?light.ped:item.row===4?light.bikeLamp:light.lamp
      if(item.last===phase)continue
      item.last=phase
      const left=(phase+.013)/3,right=(phase+.987)/3
      const top=1-(item.row+.006)/5,bottom=1-(item.row+.994)/5
      uv.setXY(item.start,left,bottom);uv.setXY(item.start+1,right,bottom)
      uv.setXY(item.start+2,right,top);uv.setXY(item.start+3,left,top)
      changed=true
    }
    if(changed)uv.needsUpdate=true
  }}
}
export function lightViews(root,lights,streetPaint){
  const materials={
    solid:new T.MeshLambertMaterial({vertexColors:true}),
    paint:streetPaint||new T.MeshLambertMaterial({vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-3}),
    glass:new T.MeshBasicMaterial({map:tex(signalAtlas(),false,4),toneMapped:false})
  }
  const signs=lights.map(l=>crossing(l,materials))
  for(const o of signs)root.add(o.root)
  return {update(p){for(const o of signs)o.update(p)},dispose(){
    for(const o of signs){o.root.removeFromParent();o.root.traverse(m=>m.geometry?.dispose())}
    materials.glass.map.dispose()
    for(const m of Object.values(materials))if(m!==streetPaint)m.dispose()
  }}
}
