import * as T from 'three'
import {kit} from '../scenes/city/people.js'
import {rise} from '../scenes/city/route.js'

// Local +Z faces the approaching traffic. All faces have physical depth,
// including the backing plate, folding feet, reflector and fluorescent band.
function triangle(){
  const k=kit()
  const frame=0x88120f,red=0xff2117
  const h=Math.sqrt(3)/2
  function band(side,depth,z,color){
    const y=.236
    for(let i=0;i<3;i++){
      const a=i*2*Math.PI/3,r=side/h/2
      const x=Math.sin(a)*r,v=y+Math.cos(a)*r
      const b=a+Math.PI*2/3,u=Math.sin(b)*r,w=y+Math.cos(b)*r
      k.box((x+u)/2,(v+w)/2,z,side+.034,depth,.015,color,0,0,Math.atan2(w-v,u-x))
    }
  }
  const stand=kit()
  for(const sx of [-1,1])for(const sz of [-1,1]){
    stand.tube([sx*.056,.079,0],[sx*.253,.021,sz*.201],.011,0x465154)
    stand.box(sx*.257,.016,sz*.204,.049,.026,.039,0x191c23)
  }
  stand.box(0,.082,0,.436,.074,.056,0x26292b)
  stand.box(0,.055,0,.172,.065,.07,frame)
  band(.482,.091,0,frame)
  band(.421,.063,.011,0xff6826)
  band(.512,.046,.016,red)
  band(.511,.019,.025,0xff4730)
  for(let i=0;i<3;i++){
    const a=i*2*Math.PI/3
    const x=.294*Math.sin(a),y=.236+.294*Math.cos(a)
    k.cyl(x,y,.006,.026,.026,.048,red,0,Math.PI/2)
    k.cyl(x,y,.035,.008,.008,.016,0xb6bdbe,0,Math.PI/2)
  }
  return {frame:k.geometry().translate(0,-.082,0),stand:stand.geometry()}
}
function caseModel(){
  const k=kit()
  k.box(0,-.131,0,.089,.123,.483,0xbe211a)
  k.box(0,-.068,0,.103,.027,.5,0xee4228)
  k.box(0,-.009,0,.018,.019,.176,0x262b30)
  for(const s of [-1,1]){
    k.box(0,-.036,.078*s,.021,.058,.016,0x27292b)
    k.box(0,-.13,.189*s,.097,.115,.032,0x811d10)
    k.box(s*.046,-.128,0,.008,.027,.257,0xe2dece)
  }
  return k.geometry()
}
function canModel(){
  const k=kit()
  k.cyl(0,0,0,.034,.035,.13,0xc34022)
  for(const dir of [-1,1]){
    k.cyl(0,dir*.066,0,.033,.033,.011,0xbfc7c3)
    k.cyl(0,dir*.043,0,.035,.035,.009,0xf8e4bc)
  }
  k.cyl(.013,.072,0,.011,.011,.002,0x24282b)
  k.cyl(0,.073,0,.008,.008,.002,0x838c8d)
  return k.geometry()
}
export function safetyGear(scene){
  const items=[],hand=new T.Vector3()
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.18})
  function item(name,geometry,material=mat){
    const mesh=new T.Mesh(geometry,material)
    mesh.name=name
    mesh.castShadow=mesh.receiveShadow=material===mat
    scene.add(mesh);items.push(mesh)
    return mesh
  }
  const paint=new T.MeshBasicMaterial({color:0x47f7ce,transparent:true,opacity:.82,side:T.DoubleSide,depthWrite:false})
  const ring=item('步行目标',new T.RingGeometry(.273,.314,40).rotateX(-Math.PI/2),paint)
  let warning,bag,can,feet
  const aim=new T.Vector3(),hinge=new T.Quaternion()
  const normal=new T.Vector3(0,1,0),axis=new T.Vector3(1,0,0)
  function apply(obj,p){obj.position.set(p.x,p.y,p.z)}
  return {draw(q,driver,visible){
    const t=q.task,a=t.animation,u=a?.u||0
    const spot=t.marker()
    ring.visible=!!spot&&!a
    if(ring.visible){
      apply(ring,spot)
      ring.position.y+=.043
      paint.opacity=.71+.177*Math.cos(4.5*q.time)
    }
    const active=q.phase==='walk'&&visible
    if(active)driver.sides[0].arm.tip.getWorldPosition(hand)
    if(t.emergency){
      if(!warning){
        const model=triangle()
        warning=item('三角警示牌',model.frame)
        feet=item('三角牌脚架',model.stand)
        bag=item('折叠警示牌',caseModel())
      }
      const w=t.warning||a?.warning
      const phase=t.warning?1:u
      const down=w?rise(.26,.49,phase):0
      const open=w?rise(.47,.721,phase):0
      warning.visible=feet.visible=!!w&&phase>=.469
      bag.visible=active||!!w
      if(active){
        bag.position.copy(hand);bag.position.y-=.046
        bag.rotation.set(.043*Math.cos(q.time*4.8),-q.person.yaw,0,'YXZ')
        bag.scale.setScalar(1)
      }
      if(w){
        const p=q.space.frame.point(w.s,w.l)
        apply(feet,w)
        feet.rotation.set(p.gradeAngle,-w.yaw,p.bankAngle,'YXZ')
        feet.position.y+=.007
        // The folded case turns crosswise and becomes the weighted base.
        // Pivot the reflector on its lower edge. The four feet keep the
        // local road pitch and bank throughout the entire unfolding.
        bag.scale.y=1-.63*down
        aim.copy(normal).multiplyScalar(.193*bag.scale.y).applyQuaternion(feet.quaternion).add(feet.position)
        bag.position.lerp(aim,down)
        hinge.setFromAxisAngle(normal,Math.PI/2).premultiply(feet.quaternion)
        bag.quaternion.slerp(hinge,down)
        feet.scale.z=.071+.929*rise(.469,.607,phase)
        warning.position.copy(normal).multiplyScalar(.082).applyQuaternion(feet.quaternion).add(feet.position)
        warning.quaternion.copy(feet.quaternion).multiply(hinge.setFromAxisAngle(axis,-1.483*(1-open)))
      }
    }else if(t.can){
      can??=item('轮边空罐',canModel())
      can.visible=!t.checks[4].done
      if(can.visible){
        apply(can,t.can);can.position.y+=.039
        can.rotation.set(.11,-q.space.anchor.yaw+.6,1.48,'YXZ')
        if(active&&a?.check===t.checks[4]){
          can.position.lerp(hand,rise(.478,.658,u))
          can.rotation.z-=1.18*rise(.486,.726,u)
        }
      }
    }
  },dispose(){
    for(const item of items){item.removeFromParent();item.geometry.dispose()}
    mat.dispose();paint.dispose()
  }}
}
