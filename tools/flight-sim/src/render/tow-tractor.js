import {obstacle} from './ground-obstacles.js'
import * as T from 'three'
import {group,boxes,mesh,paint} from './primitives.js'
import {weld,strut} from './airframe-geometry.js'
import {placard} from './cabin-finishes.js'
import {pools} from './apron.js'
import {clamp} from '../sim/aero.js'
import {noseArmFor} from '../sim/taxiways.js'

export function towTractor(scene){
  const root=group(scene),pivot=group(root),truck=group(pivot),metal=group(truck)
  const body=[],lamps=[],rubber=paint(0x1a1d21,.87),rim=paint(0xb8bdc1,.44,.56)
  const black=0x292e31,cream=0xd3d7d4,amber=0xe6a435
  const part=(...args)=>body.push(args)
  part(0,.622,0,2.61,.689,6.77,black)
  part(0,1.152,0,3.013,.526,6.89,amber)
  part(0,1.444,.076,2.986,.065,6.71,cream)
  part(0,1.494,1.41,2.36,.047,2.97,black)
  for(let k=0;k<20;k++)part(0,1.522,.06+k*.144,2.28,.022,.034,0x717575)
  part(0,1.538,-2,2.73,.223,2.176,cream)
  const windshield=mesh(truck,new T.BoxGeometry(2.646,.795,1.92),paint(0x223745,.15,.54),0,2.012,-2)
  windshield.material.envMapIntensity=1.9
  for(const s of [-1,1]){
    part(0,.657,s*3.426,3.08,.458,.23,black)
    for(const end of [-1,1]){
      part(s*1.33,2.031,-2+end*.971,.083,.861,.08,cream)
      part(s*1.43,.712,end*.248,.166,.652,.459,black)
      lamps.push([s*1.16,1.157,end*3.461,.278,.127,.048,end>0?0xa9221f:0xfff9df])
      const wheel=group(truck,s*1.312,.583,end*2.064)
      for(const [diameter,width,x,mat] of [[.583,.57,0,rubber],[.341,.061,.283,rim],[.241,.063,.3,rubber],[.126,.086,.31,rim]]){
        const m=mesh(wheel,new T.CylinderGeometry(diameter,diameter,width,32),mat,x*s,0,0)
        m.rotation.z=Math.PI/2
      }
      for(let i=0;i<8;i++){
        const t=i*Math.PI/4
        mesh(wheel,new T.SphereGeometry(.031,6,5),rim,s*.335,.19*Math.sin(t),.19*Math.cos(t))
      }
      weld(wheel)
    }
    part(s*1.33,2,-2,.073,.87,.059,cream)
    part(s*1.557,.886,.019,.024,.227,1.137,cream)
    part(s*1.515,1.239,1.712,.031,.285,2.386,cream)
    part(s*1.499,.433,0,.23,.046,1.293,0x939793)
    for(let k=0;k<3;k++)part(s*1.505,.55+k*.143,0,.188,.031,1.227,0xbfc3c2)
    placard(truck,'GSE   74',s*1.539,1.238,1.697,1.25,.251,s*Math.PI/2,'#cacdc7','#202d34')
    strut(metal,rim,[s*1.27,2.381,-2.93],[s*1.63,2.303,-2.865],.024)
    part(s*1.633,2.199,-2.84,.121,.317,.207,black)
    strut(metal,rubber,[s*.554,1.632,-2.986],[s*1.111,2.075,-2.986],.018)
    for(let k=-4;k<=4;k++){
      const m=mesh(metal,new T.BoxGeometry(.119,.435,.031),rim,k*.324,.66,s*3.547)
      m.rotation.z=Math.sign(k)*.508
    }
  }
  part(0,2.465,-2,2.84,.137,2.18,cream)
  part(0,2.531,-2,1.993,.091,1.535,0xa4a5a3)
  part(0,2.044,-2.975,.058,.835,.045,black)
  const beacon=mesh(truck,new T.CylinderGeometry(.093,.109,.196,16),new T.MeshBasicMaterial({color:0xffa82f,toneMapped:false}),1.109,2.633,-2.24)
  strut(metal,paint(amber,.47),[0,.653,3.391],[0,.63,8.215],.101)
  for(let i=0;i<3;i++)strut(metal,rubber,[0,.64,4.21+i],[0,.64,4.33+i],.115)
  weld(metal)
  boxes(truck,paint(0xffffff,.54,.21),body)
  boxes(truck,new T.MeshBasicMaterial(),lamps)
  pools(truck,[[0,0,5.14,10.112],[0,0,3.954,9.24],[0,5.685,.703,6.881]])
  truck.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.castShadow=o.receiveShadow=true})
  let cleared,bodyBox,barBox,lastTime
  root.visible=false
  return a=>{
    const t=a.ground.tug
    if(!t&&!cleared){root.visible=false;return}
    if(t){
      if(bodyBox)bodyBox.active=barBox.active=false
      const noseArm=noseArmFor(a)
      root.position.set(a.x+Math.sin(a.yaw)*noseArm,0,-a.s-Math.cos(a.yaw)*noseArm)
      root.rotation.y=-a.yaw
      pivot.rotation.y=-a.ground.steer
      cleared=t.phase==='clear'?{time:a.time-t.time,side:t.side}:null
    }
    root.visible=true
    // Once released the tug crosses the apron independently. Let it
    // yield to an aircraft ahead without jumping forward on resumption.
    if(!t&&bodyBox?.active&&cleared.side*(a.x-bodyBox.x)>0&&Math.hypot(a.x-bodyBox.x,a.s+bodyBox.z)<52)
      cleared.time+=Math.max(0,a.time-lastTime)
    lastTime=a.time
    const wait=t?.paused?t.time:cleared?a.time-cleared.time:0
    // Brake to a stop before the gate stairs and the terminal wall.
    const run=wait<=28?wait*7:206-10*(1-clamp((wait-28)*.35,0,1))**2
    const away=t?.phase==='connect'?9*(1-t.time/6)**2:cleared?Math.min(run,wait*wait*.43):0
    const side=cleared?.side??1,angle=clamp((away-4)/12,0,Math.PI/2)
    const lateral=12*(1-Math.cos(angle))+Math.max(0,away-4-6*Math.PI)
    truck.position.set(-side*lateral,0,-8.212-Math.min(away,4)-12*Math.sin(angle))
    truck.rotation.y=side*angle
    if(!t&&scene.userData.obstacles){
      truck.updateWorldMatrix(true,false)
      const m=truck.matrixWorld.elements,angle=Math.atan2(m[8],m[10])
      bodyBox??=obstacle(scene,'vehicle',0,0,3.23,7.12,2.58)
      barBox??=obstacle(scene,'vehicle',0,0,.23,4.82,.77,.52)
      bodyBox.active=barBox.active=true
      bodyBox.x=m[12];bodyBox.z=m[14]
      barBox.x=m[12]+5.8*m[8];barBox.z=m[14]+5.8*m[10]
      bodyBox.angle=barBox.angle=angle
    }
    beacon.material.color.setHex(a.time%1<.38?0xffb22b:0x80532a)
  }
}
