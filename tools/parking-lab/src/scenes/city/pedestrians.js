import * as T from 'three'
import {pose,rise} from './route.js'
import {rand} from './geom.js'
import {kit,profile} from './people.js'
import {cartoonHead,complexion,distantHead,helmetMesh} from './cartoon-head.js'
import {links,armPose,fitLink} from './cycle-pose.js'
import {nearRiders,allRiders} from './cycle-flow.js'

const {PI,sin,cos}=Math
const coats=[0xe1a154,0xf27425,0x23546e,0x269881,0xb64f38,0x426974,0xefd9bd,0x5f594d,
  0x6e817a,0xc3a085,0x36425a,0xb19a97,0x486958,0x738ca9,0xa78758,0x663b49]
const pants=[0x334250,0x484547,0x414854,0x2f383b,0x605750,0x505663,0x827664,0x393e44]
const caps=[0xf2f0e8,0x293644,0xd7e5e1,0x973c33,0xf0e3c8,0x368ba0,0xe8e9ed,0x414549]
const shape=(a,b,n=10)=>new T.CylinderGeometry(a,b,1,n)
// Clothing profiles use their fourth component for fabric shading.
const cloth=(rings,n,round)=>profile(rings.map(([y,x,z,t])=>[y,x,z,0,t]),n,round)
function torso(){
  const b=kit()
  b.add(cloth([[.845,.031,.035,.23],[.849,.171,.128,.36],[.866,.19,.14,.88],[.887,.191,.143],
    [.918,.182,.139,.77],[.945,.187,.148],[1.074,.172,.14,.9],
    [1.22,.193,.151],[1.32,.209,.126],[1.365,.183,.117],[1.401,.096,.097,.62],
    [1.42,.104,.098,.47],[1.421,.064,.067,.23]],12),0xffffff,0,0,0)
  b.tube([0,.885,-.143],[0,1.22,-.151],.0055,0x8c9299)
  b.tube([0,1.22,-.151],[0,1.393,-.099],.0055,0x989da1)
  b.box(0,1.32,-.135,.011,.022,.008,0xe9e9ed)
  return b.geometry()
}
// All actors share a small set of articulated draws. Clothes and stride are
// stable for a given address even when neighbours stream in or out of view.
export function pedestrians(scene){
  const body=new T.Group(),parts=[],limit=64
  scene.add(body)
  const plain=new T.MeshLambertMaterial({vertexColors:false})
  const shade=new T.MeshBasicMaterial({color:0x14141a,vertexColors:true,transparent:true,depthWrite:false})
  const garment=new T.MeshLambertMaterial({vertexColors:true})
  function batch(geo,mat=plain,capacity=limit*2){
    const m=new T.InstancedMesh(geo,mat,capacity)
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    m.castShadow=mat!==shade;m.receiveShadow=mat!==shade
    m.frustumCulled=false
    m.count=0;body.add(m);parts.push(m)
    return m
  }
  const both=limit+nearRiders
  const jacket=batch(torso(),garment,both),faces=[0,1,2,3].map(i=>{
    const o=batch(cartoonHead(i),garment,both)
    o.name='Cartoon head '+i
    return o
  })
  const distant=batch(cloth([[.85,.18,.14],[1.18,.185,.154],
    [1.337,.205,.114],[1.401,.077,.082]],8),garment,allRiders)
  const remoteSleeve=batch(shape(.072,.055,5).scale(1,.31,1).translate(0,-.143,0),plain,allRiders*4)
  const distantHeads=batch(distantHead(),garment,allRiders)
  distantHeads.name='Distant cartoon head'
  const distantCaps=batch(cloth([[1.621,.148,.164,.42],[1.653,.147,.161],
    [1.739,.102,.114],[1.775,.007,.008]],8),garment,allRiders)
  const helmet=batch(helmetMesh(),garment,nearRiders)
  const bun=batch(new T.SphereGeometry(1,10,7).scale(.077,.093,.071).translate(0,1.55,.14))
  const bag=kit()
  bag.add(cloth([[-.187,.01,.01],[-.179,.122,.053],[-.154,.151,.074],
    [.128,.147,.083],[.191,.107,.062],[.198,.018,.014]],12,.52),0x363e46,0,1.138,.183)
  bag.add(cloth([[-.076,.01,.01],[-.064,.112,.031],[.047,.12,.034],[.074,.093,.015],
    [.075,.022,.004]],10,.5),0x525b61,0,1.071,.25)
  bag.box(0,1.104,.284,.205,.011,.008,0x282f33)
  bag.box(.077,1.091,.289,.012,.031,.006,0xc8c1b5)
  bag.box(0,1.236,.263,.069,.027,.008,0xa77c50)
  for(const d of [-1,1]){
    bag.box(d*.127,1.21,-.119,.042,.306,.036,0x363a40,0,0,d*-.11)
    bag.box(d*.132,1.366,-.045,.043,.037,.168,0x363a40,0,-.16)
    bag.box(d*.133,1.342,.097,.041,.037,.16,0x35363b,0,.57)
  }
  const bags=batch(bag.geometry(),garment,limit+allRiders)
  const thigh=batch(shape(.094,.076).scale(1,.439,1).translate(0,-.196,0))
  const shin=batch(shape(.073,.055).scale(1,.404,1).translate(0,-.196,0))
  const shoe=batch(new T.SphereGeometry(1,10,6).scale(.065,.061,.126).translate(0,-.397,-.055))
  const shoulder=batch(cloth([[-.31,.056,.057,.68],[-.301,.073,.071,.87],
    [-.264,.066,.069],[-.109,.081,.085],[-.02,.079,.077],[.025,.061,.062],[.048,.008,.008,.86]],8),garment,both*2)
  const arm=batch(cloth([[-.24,.041,.037,.46],[-.22,.046,.043,.56],[-.21,.048,.043],
    [-.14,.055,.051],[-.087,.066,.064],[-.038,.063,.064,.83],
    [0,.062,.061],[.032,.047,.049,.88],[.054,.005,.006,.54]],8),garment,both*2)
  const hand=batch(new T.SphereGeometry(1,8,6).scale(.046,.077,.047).translate(0,-.271,0))
  const fist=kit()
  fist.egg(0,.013,.004,.052,.032,.044,0xffffff)
  fist.egg(0,-.007,-.024,.044,.029,.019,0xf5e9db)
  fist.egg(0,-.017,.017,.026,.018,.026,0xfff6ed)
  const gripping=batch(fist.geometry(),garment,nearRiders*2)
  const contact=new T.CircleGeometry(.393,14).rotateX(-PI/2)
  const fade=Array.from({length:contact.attributes.position.count},(_,i)=>[1,1,1,i?0:.57])
  contact.setAttribute('color',new T.Float32BufferAttribute(fade.flat(),4))
  const shadow=batch(contact,shade)
  const world=new T.Matrix4(),chest=new T.Matrix4(),look=new T.Matrix4()
  const parent=new T.Matrix4(),limb=new T.Matrix4(),joint=new T.Matrix4(),wrist=new T.Matrix4()
  const tint=new T.Color(),reach=links()
  function put(mesh,m,color){
    const i=mesh.count++
    mesh.setMatrixAt(i,m)
    if(color!==undefined)mesh.setColorAt(i,tint.setHex(color))
  }
  return {
    begin(){for(const part of parts)part.count=0},
    // Seated riders reuse the walkers' faces, jackets and sleeves. Fit both
    // arms to the real grips while the head can glance across the junction.
    rider(id,frame,model,delivery,t,speed,phase,close){
      const n=Math.floor(rand(id,37)*16384)
      const {powered,hipY,hipZ}=model
      const riding=rise(.12,1.45,speed),effort=powered?0:riding
      const scale=.891+rand(n,13)*.116
      const lean=(powered?.185:.369)+.071*rand(n,21)+.014*effort*cos(2*phase)
      const top=delivery?0xf5b326:coats[n%coats.length]
      const sway=.013*effort*sin(phase),hip=hipY-.012+.005*effort*sin(phase*2)
      const up=scale*cos(lean),forward=scale*sin(lean)
      parent.makeRotationX(-lean).multiply(joint.makeScale(.974,scale,1))
        .setPosition(sway,hip-.849*up,hipZ+.849*forward)
      chest.multiplyMatrices(frame,parent)
      put(close?jacket:distant,chest,top)
      if(!powered&&n%3!==0)put(bags,chest)
      const angle=sin(t*.87+n*2.39)*(.314-.245*riding)
      joint.makeRotationY(angle).setPosition(sway,hip+.694*up-1.569,hipZ-.607*forward)
      look.multiplyMatrices(frame,joint)
      put(close?faces[n%4]:distantHeads,look)
      put(close?helmet:distantCaps,look,delivery?0xffbc25:caps[Math.floor(rand(n,23)*caps.length)])
      for(const d of [-1,1]){
        armPose(reach,model,d,parent)
        fitLink(joint,reach.root,reach.joint,.294)
        put(close?shoulder:remoteSleeve,limb.multiplyMatrices(frame,joint),top)
        fitLink(joint,reach.joint,reach.end,.271)
        limb.multiplyMatrices(frame,joint)
        put(close?arm:remoteSleeve,limb,top)
        if(close){
          joint.makeRotationY(-d*.237).setPosition(reach.end)
          put(gripping,limb.multiplyMatrices(frame,joint),complexion(n))
        }
      }
    },
    add(id,s,x,h,yaw,t,walk=0,wave=false,glance=0,frame=null,options={}){
      if(shadow.count>=limit)return
      const p=frame??pose(s,x,h)
      const scale=options.fallbackScale??options.scale??(.9+rand(id,7)*.166)
      const top=coats[id%coats.length],legs=pants[(id*3)%pants.length]
      const phase=(options.phase==null?t*5.96:options.phase*(2*PI)/(scale*1.33))+id*3.98
      // Keep the lowest sole on the walking surface through heel strike.
      let bob=-1
      for(const d of [-1,1]){
        const thigh=walk*(.365*sin(phase)*d+.037)+(1-walk)*d*.029
        const foot=thigh-walk*(.09+.49*Math.max(0,-d*cos(phase)))
        const sole=.412*cos(thigh)+.397*cos(foot)-.055*sin(foot)+Math.hypot(.061*cos(foot),.126*sin(foot))
        bob=Math.max(bob,sole-.872)
      }
      world.makeRotationY(-p.yaw-yaw).multiply(parent.makeScale(scale,scale,scale)).setPosition(p.x,p.y+.004,p.z)
      put(shadow,world)
      chest.multiplyMatrices(world,parent.makeRotationY(walk*.064*sin(phase)).setPosition(0,bob,0))
      put(jacket,chest,top)
      if(options.bag||id%5===1||id%7===3)put(bags,chest)
      look.multiplyMatrices(chest,parent.makeRotationY(.065*sin(t*1.4)+(options.look??glance)))
      put(faces[id%4],look)
      if(id%4===1)put(bun,look,0x28211d)
      for(const d of [-1,1]){
        const a=sin(phase)*d,flex=Math.max(0,-d*cos(phase))
        const angle=walk*(.365*a+.037)+(1-walk)*d*.029
        limb.multiplyMatrices(world,parent.makeRotationX(angle).setPosition(.095*d,.872+bob,0))
        put(thigh,limb,legs)
        joint.multiplyMatrices(limb,parent.makeRotationX(-walk*(.09+.49*flex)).setPosition(0,-.412,0))
        put(shin,joint,legs)
        put(shoe,joint,id%3===0?0x373736:0xe4dfda)
        const raised=d===1?Number(wave):0,motion=-.6*raised+(1-raised)*walk*(-.317*a+.042)
        limb.multiplyMatrices(chest,parent.makeRotationZ(d*.108+raised*(2.012+.12*sin(t*4)))
          .multiply(wrist.makeRotationX(motion)).setPosition(.206*d,1.329,0))
        put(shoulder,limb,top)
        joint.multiplyMatrices(limb,parent.makeRotationX(.25*raised+(.22+.18*walk)*(1-raised)).setPosition(0,-.294,0))
        put(arm,joint,id%3?top:complexion(id));put(hand,joint,complexion(id))
      }
    },
    end(){
      for(const part of parts){
        part.visible=!!part.count
        if(!part.visible)continue
        upload(part.instanceMatrix,part.count)
        if(part.instanceColor)upload(part.instanceColor,part.count)
      }
    }
  }
}

function upload(buffer,count){
  buffer.clearUpdateRanges()
  buffer.addUpdateRange(0,count*buffer.itemSize)
  buffer.needsUpdate=true
}
