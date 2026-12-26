import * as T from 'three'
import {kit,profile} from './people.js'
import {helmetMesh} from './cartoon-head.js'

function backpack(slim=false){
  const b=kit(),ink=0x26334a
  b.add(profile([[-.253,.091,.035],[-.241,.144,.063],[-.21,.157,.085],
    [.094,.142,.079],[.138,.105,.067],[.146,.038,.038]],14,.56),0x4c6585,0,0,-.194)
  b.add(profile([[-.205,.102,.022],[-.186,.128,.037],[-.058,.119,.044],
    [-.039,.061,.016]],12,.5),0x314866,0,0,-.262)
  b.box(0,-.083,-.306,.203,.01,.006,0xe0a34b)
  b.box(.082,-.099,-.31,.007,.029,.006,0xe3dac9)
  b.box(0,.055,-.278,.069,.039,.007,0xc29253)
  // The two school uniforms have different shoulder slopes. Follow the
  // front of each garment before the strap turns under the arm.
  for(const d of [-1,1]){
    const x=d*.087
    const path=[[x,.106,-.174],[x,slim?.221:.207,-.073],[x,slim?.219:.228,.019],
      [x,.195,.075],[x,.125,slim?.111:.121],[x,.036,.145],
      [x,-.071,slim?.119+.008*d:.155],[d*.137,-.137,slim?.073:.111],
      [d*.177,-.183,-.007],[x,-.209,-.15]]
    for(let i=1;i<path.length;i++)b.tube(path[i-1],path[i],.016,ink,7)
    b.box(x,.018,.151,.033,.044,.014,0x485875)
  }
  return b.geometry()
}
function handset(){
  const b=kit()
  b.box(0,0,0,.077,.154,.011,0x1c2531)
  b.box(0,0,-.006,.071,.145,.002,0xd4e3e8)
  b.box(0,.056,-.0075,.07,.028,.001,0x47798d)
  for(let i=0;i<3;i++)b.box(-.006,.026-i*.014,-.0075,.044,.004,.001,0x557482)
  b.box(0,-.049,-.0075,.06,.022,.001,0xec9a37)
  b.box(.021,.054,.007,.024,.031,.004,0x48515c)
  b.egg(.021,.061,.01,.006,.006,.002,0x10131d)
  return b.geometry()
}
function takeaway(){
  const b=kit(),kraft=0xd8b582,twine=0x885732,ink=0xbb492f
  // Origin at the pinched handles. The narrow folded top opens into a
  // rectangular base wide enough for a lunch box.
  b.add(profile([[-.366,.008,.01],[-.365,.087,.117],[-.35,.091,.121],
    [-.213,.092,.121],[-.16,.077,.119],[-.137,.046,.117],[-.117,.037,.117],
    [-.11,.035,.117],[-.109,.004,.012]],16,.19),kraft,0,0,0)
  b.box(0,-.126,0,.082,.025,.237,0xc89c69)
  b.box(0,-.112,.038,.084,.021,.04,ink)
  for(const d of [-1,1]){
    for(const s of [-1,1]){
      b.tube([d*.043,-.147,s*.072],[d*.013,-.019,s*.04],.004,twine)
      b.tube([d*.013,-.019,s*.04],[d*.006,0,s*.028],.004,twine)
    }
    b.tube([d*.006,0,-.028],[d*.006,0,.028],.005,twine)
    b.egg(d*.093,-.257,0,.002,.031,.048,ink)
    b.box(d*.094,-.236,0,.004,.015,.095,kraft)
    b.box(d*.094,-.24,0,.004,.005,.105,ink)
    for(const z of [-.023,0,.023]){
      b.tube([d*.094,-.232,z],[d*.094,-.217,z+.005],.0026,ink)
      b.tube([d*.094,-.217,z+.005],[d*.093,-.203,z],.0026,ink)
    }
    b.box(d*.092,-.339,0,.003,.011,.207,0xb07542)
  }
  b.box(0,-.192,.123,.052,.104,.002,0xfff6df)
  for(let i=0;i<4;i++)b.box(-.004,-.169-.014*i,.125,.035,.002,.002,twine)
  return b.geometry()
}
export function contact(){
  const g=new T.CircleGeometry(.43,18).rotateX(-Math.PI/2)
  const rgba=new Float32Array(4*g.attributes.position.count).fill(1)
  for(let i=3;i<rgba.length;i+=4)rgba[i]=i===3?.52:0
  g.setAttribute('color',new T.BufferAttribute(rgba,4))
  return g
}

// Reuse the procedural riders' helmet, resizing it for a human head.
const base=new T.Matrix4(),heel=new T.Vector3(),toe=new T.Vector3()
// A diffuse body shadow plus two short contact shadows. The shoe
// follows the ankle-to-toe direction and releases as the foot lifts.
export function contactPose(shadow,j,dy,walk,sit,bag,ground){
  shadow.setMatrixAt(0,base.makeScale(.98,1,1+.24*walk).setPosition(0,.003+(ground?ground(0,0):0),.27*sit))
  let i=1
  for(const {leg} of j.sides){
    const foot=leg.tip
    heel.setFromMatrixPosition(foot.matrixWorld)
    toe.setFromMatrixPosition(foot.children[0].matrixWorld)
    const x=toe.x-heel.x,z=toe.z-heel.z
    const u=heel.x+x*.52,v=heel.z+z*.52
    const level=ground?ground(u,v):0
    const contact=T.MathUtils.clamp(1-(heel.y+dy-leg.footY-level)*7,.08,1)
    const width=(bag?.25:.3)*contact,length=(bag?.44:.54)*contact
    base.makeRotationY(Math.atan2(x,z)).scale(toe.set(width,1,length))
    shadow.setMatrixAt(i++,base.setPosition(u,.004+level,v))
  }
  shadow.instanceMatrix.needsUpdate=true
}

export function gear(){
  const shell=helmetMesh().translate(0,-1.63,0).rotateY(Math.PI).scale(.809,.86,.855)
  const props={bag:backpack(),phone:handset(),meal:takeaway(),helmet:shell,contact:contact()}
  const plain=new T.MeshLambertMaterial({vertexColors:true})
  const amber=new T.MeshLambertMaterial({vertexColors:true,color:0xffbc25})
  const shade=new T.MeshBasicMaterial({color:0x171a22,vertexColors:true,transparent:true,depthWrite:false})
  return {
    make(name,role){
      const mesh=name==='bag'&&role==='girl'?(props.slimBag??=backpack(true)):props[name]
      const m=name==='contact'?new T.InstancedMesh(props.contact,shade,3):
        new T.Mesh(mesh,name==='helmet'?amber:plain)
      if(name==='contact')m.boundingSphere=new T.Sphere(new T.Vector3(),1.42)
      m.castShadow=m.receiveShadow=name!=='contact'
      m.name='Pedestrian '+name
      return m
    },
    ground:contactPose,
    dispose(){
      for(const g of Object.values(props))g.dispose()
      plain.dispose();amber.dispose();shade.dispose()
    }
  }
}
