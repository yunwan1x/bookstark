import * as T from 'three'
import {kit} from '../scenes/city/people.js'
import {hatchFrame,trunkLid} from './hatch.js'

const V=T.Vector3,a=new V(),target=new V()
const chrome=0xc2c6c4,zip=0x303938,leather=0x543326
const power=(x,e)=>Math.sign(x)*Math.abs(x)**e
function rounded(width,height,length,e=.42){
  const g=new T.SphereGeometry(1,28,14)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
    p.setXYZ(i,width*.5*power(p.getX(i),e),height*.5*power(p.getY(i),e),length*.5*power(p.getZ(i),e))
  }
  g.computeVertexNormals()
  return g
}
function strap(b,points,r,c){
  const spline=new T.CatmullRomCurve3(points.map(v=>new V(...v)))
  b.add(new T.TubeGeometry(spline,points.length*4,r,7,false),c,0,0,0)
}

// Soft canvas weekender. Its origin is at the handgrip, so the bag
// hangs with gravity rather than rigidly sharing the wrist's roll.
export function travelBag(){
  const b=kit()
  const top=0x315654,pipe=0x122a2a
  b.add(rounded(.212,.219,.408,.55),top,0,-.212,0)
  b.add(rounded(.201,.058,.394,.52),0x172c2c,0,-.302,0)
  for(const d of [-1,1]){
    b.add(rounded(.037,.123,.19,.46),0x233f41,0,-.235,.194*d,Math.PI*.5)
    for(const s of [-1,1]){
      strap(b,[[0,-.112,d*.158],[s*.058,-.128,d*.176],[s*.086,-.178,d*.19],
        [s*.084,-.261,d*.19],[s*.065,-.308,d*.18]],.003,pipe)
      const z=s*.111
      b.box(d*.105,-.222,z,.008,.144,.026,leather)
      for(const o of [-.009,.009])b.box(d*.11,-.218,z+o,.001,.123,.00096,0xb1805d)
      b.box(d*.101,-.157,z,.012,.028,.027,0x754f36)
      b.cyl(d*.108,-.168,z,.004,.004,.006,0xad8a60,0,0,Math.PI*.5)
      b.cyl(d*.076,-.328,s*.148,.011,.012,.011,zip)
    }
    strap(b,[[d*.103,-.164,-.112],[d*.079,-.09,-.104],[d*.021,-.017,-.078],
      [d*.013,-.005,0],[d*.021,-.017,.078],[d*.079,-.09,.104],[d*.103,-.164,.112]],.009,leather)
    b.add(rounded(.012,.089,.147),0x284746,d*.106,-.212,0)
    b.box(d*.113,-.186,0,.003,.004,.12,zip)
    b.box(d*.114,-.199,.049,.004,.023,.006,chrome)
    b.box(d*.114,-.229,0,.004,.024,.053,0xae7b47)
    for(let i=-1;i<=1;i++)b.box(d*.117,-.228,i*.009,.002,.014-Math.abs(i)*.006,.003,0x503624)
    b.tube([.005*d,-.102,-.129],[.005*d,-.102,.129],.003,zip)
  }
  b.cyl(0,-.009,0,.017,.017,.111,0x402b25,0,Math.PI*.5)
  b.box(.005,-.099,-.117,.014,.008,.026,chrome)
  const bag=b.mesh()
  bag.name='Canvas weekender'
  return bag
}
function fob(){
  const b=kit()
  b.add(rounded(.046,.086,.022,.56),chrome,0,0,0)
  b.add(rounded(.043,.083,.023,.52),0x171c20,0,0,0)
  for(const d of [-1,1]){
    for(const v of [-1,0,1]){
      b.box(0,v*.02,.012*d,.031,.018,.003,0x35383f)
      b.box(0,v*.02,.014*d,.011,.005,.001,0xdce6ee)
    }
    b.box(0,.036,.011*d,.008,.002,.002,0x52e6c2)
  }
  b.add(new T.TorusGeometry(.016,.0018,6,20),chrome,0,-.05,.001)
  b.add(rounded(.015,.063,.008),0xb66437,.008,-.089,0,0,0,.21)
  const obj=b.mesh();obj.name='Remote key'
  return obj
}

function measurements(dims){
  const b=kit()
  for(const {gap,from,to} of dims){
    if(!Number.isFinite(gap)||gap>5.6||gap<.016)continue
    const [x,z]=from,[u,v]=to
    const tint=gap<.4?0xffae35:0x4fe6b9
    b.tube([x,.025,z],[u,.025,v],.012,tint)
    const dx=(x-u)/gap,dz=(z-v)/gap
    for(const [a,c] of [from,to]){
      b.tube([a+.093*dz,.025,c-.093*dx],[a-.093*dz,.025,c+.093*dx],.013,tint)
      b.cyl(a,.025,c,.033,.035,.013,tint)
    }
  }
  const m=b.mesh();m.name='Body clearance';m.castShadow=false
  return m
}
export function pickupGear(scene,player,car,task){
  const bag=travelBag(),key=fob(),arrows=measurements(task.dims)
  scene.add(bag,key)
  player.add(arrows)
  const frame=hatchFrame(car)
  const orientation=new T.Quaternion(),lie=new T.Quaternion().setFromAxisAngle(new V(0,1,0),-Math.PI/2)
  const store=new V(0,frame.floor+.331,frame.edge-.248)
  let hatch
  function draw(q,actor,show){
    const {model,sides}=actor
    const t=q.task,u=t.bag
    if(t.lid>0&&!hatch)hatch=trunkLid(car,player)
    hatch?.set(t.lid)
    arrows.visible=t.measure&&!t.hide
    bag.visible=u===1?t.lid>.03:show
    key.visible=show&&t.remote>.166
    if(t.flash)player.userData.signal?.(false,false,3)
    if(!show&&!bag.visible)return
    if(show)model.updateMatrixWorld(true)
    if(key.visible){
      const hand=sides[0].arm.tip
      key.position.set(.023,-.106,.035).applyMatrix4(hand.matrixWorld)
      key.quaternion.setFromRotationMatrix(hand.matrixWorld)
      key.rotateX(.54)
      key.rotateZ(.23)
    }
    if(bag.visible){
      const hand=sides[1].arm.tip
      a.set(-.009,-.103,.01).applyMatrix4(hand.matrixWorld)
      target.copy(store).applyMatrix4(player.matrixWorld)
      bag.position.lerpVectors(a,target,u)
      bag.position.y+=.096*Math.sin(Math.PI*u)
      bag.rotation.set(.072*Math.sin(q.travel*4.38)*q.motion,
        -q.person.yaw+Math.PI,.035*q.motion*Math.sin(q.travel*5.34),'YXZ')
      if(u)bag.quaternion.slerp(orientation.copy(player.quaternion).multiply(lie),u)
    }
  }
  return {draw,dispose(){
    hatch?.dispose()
    for(const item of [bag,key,arrows]){item.removeFromParent();item.geometry.dispose()}
  }}
}
