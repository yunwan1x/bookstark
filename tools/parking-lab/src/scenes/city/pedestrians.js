import * as T from 'three'
import {pose,clamp} from './route.js'
import {tex,rand} from './geom.js'
import {kit} from './people.js'
import {nearRiders,allRiders} from './cycle-flow.js'

const {PI,sin,cos}=Math
const coats=[0xe1a154,0xf27425,0x23546e,0x269881,0xb64f38,0x426974,0xefd9bd,0x5f594d,
  0x6e817a,0xc3a085,0x36425a,0xb19a97,0x486958,0x738ca9,0xa78758,0x663b49]
const pants=[0x334250,0x484547,0x414854,0x2f383b,0x605750,0x505663,0x827664,0x393e44]
const caps=[0xf2f0e8,0x293644,0xd7e5e1,0x973c33,0xf0e3c8,0x368ba0,0xe8e9ed,0x414549]
const skin=0xd19b79
const shape=(a,b,n=10)=>new T.CylinderGeometry(a,b,1,n)
// Low-cost elliptical profiles give sleeves, hems and bags rounded seams.
// Instance colours tint the shared cloth, preserving the folds and seams.
function profile(rings,n=10,round=1){
  const vs=[],idx=[],tones=[]
  const shape=v=>Math.sign(v)*Math.abs(v)**round
  for(const [i,[y,x,z,tone=1]] of rings.entries())for(let j=0;j<n;j++){
    const a=2*PI*j/n
    vs.push(x*shape(sin(a)),y,z*shape(cos(a)))
    tones.push(tone,tone,tone)
    if(i){
      const k=i*n+j,l=i*n+(j+1)%n
      idx.push(k-n,l-n,k,l-n,l,k)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vs,3))
  g.setAttribute('color',new T.Float32BufferAttribute(tones,3))
  g.setIndex(idx);g.computeVertexNormals()
  return g
}
function torso(){
  return profile([[.849,.171,.128,.36],[.866,.19,.14,.88],[.887,.191,.143],
    [.918,.182,.139,.77],[.945,.187,.148],[1.074,.172,.14,.9],
    [1.22,.193,.151],[1.32,.209,.126],[1.365,.183,.117],[1.401,.096,.097,.62],
    [1.42,.104,.098,.47],[1.421,.064,.067,.23]],12)
}
function head(index){
  const geo=new T.SphereGeometry(1,18,12),p=geo.attributes.position,uv=geo.attributes.uv
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    // Keep the neutral atlas background off the cheek and jaw in profile.
    const u=z>0?.21:.5-x*(.414+.044*Math.min(0,y))
    const v=z>0?.38:.51+y*.467
    uv.setXY(i,(index%2+u)*.5,((index<2?1:0)+v)*.5)
    p.setXYZ(i,x*(.111+.014*y),1.573+.147*y,-.019+.125*z)
  }
  geo.computeVertexNormals()
  return geo
}

// All actors share a small set of articulated draws. Clothes and stride are
// stable for a given address even when neighbours stream in or out of view.
export function pedestrians(scene,images){
  const body=new T.Group(),parts=[],limit=64
  scene.add(body)
  const plain=new T.MeshLambertMaterial({vertexColors:false})
  const skinMap=new T.MeshLambertMaterial({map:tex(images.city_faces,false,3),emissive:0x0f0905})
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
  const jacket=batch(torso(),garment,both),faces=[0,1,2,3].map(i=>batch(head(i),skinMap,both))
  const distant=batch(new T.SphereGeometry(1,7,5).scale(.216,.33,.156).translate(0,1.137,0),plain,allRiders)
  const hair=kit()
  hair.egg(0,1.636,.005,.119,.108,.135,0x25231f)
  hair.egg(0,1.594,.064,.113,.128,.081,0x292523)
  hair.cyl(0,1.432,0,.068,.082,.152,skin)
  for(const d of [-1,1])hair.egg(d*.111,1.56,-.007,.017,.036,.025,skin)
  hair.egg(0,1.553,-.14,.014,.021,.013,skin)
  const hairBatch=batch(hair.geometry(),garment,both)
  const shell=kit()
  shell.egg(0,1.669,.003,.139,.118,.168,0xffffff)
  shell.egg(0,1.635,-.129,.129,.016,.081,0x3d4142)
  shell.box(0,1.671,.166,.136,.017,.008,0xd1d4d8)
  for(const d of [-1,1])shell.box(d*.104,1.546,-.029,.018,.154,.018,0x292828,0,.38)
  const helmet=batch(shell.geometry(),garment,nearRiders)
  const bun=batch(new T.SphereGeometry(1,10,7).scale(.077,.093,.071).translate(0,1.55,.14))
  const bag=kit()
  bag.add(profile([[-.187,.01,.01],[-.179,.122,.053],[-.154,.151,.074],
    [.128,.147,.083],[.191,.107,.062],[.198,.018,.014]],12,.52),0x363e46,0,1.138,.183)
  bag.add(profile([[-.076,.01,.01],[-.064,.112,.031],[.047,.12,.034],[.074,.093,.015],
    [.075,.022,.004]],10,.5),0x525b61,0,1.071,.25)
  bag.box(0,1.104,.284,.205,.011,.008,0x282f33)
  bag.box(.077,1.091,.289,.012,.031,.006,0xc8c1b5)
  bag.box(0,1.236,.263,.069,.027,.008,0xa77c50)
  for(const d of [-1,1]){
    bag.box(d*.127,1.21,-.119,.042,.306,.036,0x363a40,0,0,d*-.11)
    bag.box(d*.132,1.366,-.045,.043,.037,.168,0x363a40,0,-.16)
    bag.box(d*.133,1.342,.097,.041,.037,.16,0x35363b,0,.57)
  }
  const bags=batch(bag.geometry(),hairBatch.material)
  const thigh=batch(shape(.094,.076).scale(1,.439,1).translate(0,-.196,0))
  const shin=batch(shape(.073,.055).scale(1,.404,1).translate(0,-.196,0))
  const shoe=batch(new T.SphereGeometry(1,10,6).scale(.065,.061,.126).translate(0,-.397,-.055))
  const shoulder=batch(profile([[-.31,.056,.057,.68],[-.301,.073,.071,.87],
    [-.264,.066,.069],[-.109,.081,.085],[-.02,.079,.077],[.025,.061,.062],[.048,.008,.008,.86]],8),garment,both*2)
  const arm=batch(shape(.058,.041).scale(1,.241,1).translate(0,-.113,0),plain,both*2)
  const hand=batch(new T.SphereGeometry(1,8,6).scale(.046,.077,.047).translate(0,-.271,0),plain,both*2)
  const contact=new T.CircleGeometry(.393,14).rotateX(-PI/2)
  const fade=Array.from({length:contact.attributes.position.count},(_,i)=>[1,1,1,i?0:.57])
  contact.setAttribute('color',new T.Float32BufferAttribute(fade.flat(),4))
  const shadow=batch(contact,shade)
  const world=new T.Matrix4(),chest=new T.Matrix4(),look=new T.Matrix4()
  const parent=new T.Matrix4(),limb=new T.Matrix4(),joint=new T.Matrix4(),wrist=new T.Matrix4()
  const tint=new T.Color()
  function put(mesh,m,color){
    const i=mesh.count++
    mesh.setMatrixAt(i,m)
    if(color!==undefined)mesh.setColorAt(i,tint.setHex(color))
  }
  return {
    begin(){for(const part of parts)part.count=0},
    // Seated riders reuse the walkers' faces, jackets and sleeves. Fit both
    // arms to the real grips while the head can glance across the junction.
    rider(id,frame,powered,delivery,t,stopped,close){
      const n=Math.floor(rand(id,37)*16384),lift=powered?0:.132
      const scale=.879+rand(n,13)*.112,lean=powered?.235:.41
      const top=delivery?0xf5b326:coats[n%coats.length]
      const hip=.764+lift,back=powered?.149:.183
      parent.makeRotationX(-lean).multiply(joint.makeScale(.974,scale,1))
        .setPosition(0,hip-.849*scale*cos(lean),back+.849*scale*sin(lean))
      chest.multiplyMatrices(frame,parent)
      if(!close)return put(distant,chest,top)
      put(jacket,chest,top)
      const angle=sin(t*.87+n*2.39)*(stopped?.314:.069)
      parent.makeRotationY(angle).setPosition(0,hip+.665*scale-1.573,back-.704*sin(lean))
      look.multiplyMatrices(frame,parent)
      put(faces[n%4],look)
      put(hairBatch,look)
      put(helmet,look,delivery?0xffbc25:caps[Math.floor(rand(n,23)*caps.length)])
      const y=hip+.477*scale*cos(lean),z=back-.477*scale*sin(lean)
      const dy=1.035-y,dz=-.314-z,len=Math.hypot(dy,dz)
      const bend=Math.sqrt(Math.max(0,.254**2-len*len/4))/len
      const ey=y+dy/2+dz*bend,ez=z+dz/2-dy*bend
      for(const d of [-1,1]){
        parent.makeRotationX(Math.atan2(z-ez,y-ey)).multiply(joint.makeScale(1,.84,1)).setPosition(d*.178,y,z)
        limb.multiplyMatrices(frame,parent)
        put(shoulder,limb,top)
        parent.makeRotationX(Math.atan2(ez+.314,ey-1.035)).multiply(joint.makeScale(1,.94,1)).setPosition(d*.178,ey,ez)
        limb.multiplyMatrices(frame,parent)
        put(arm,limb,top);put(hand,limb,skin)
      }
    },
    add(id,s,x,h,yaw,t,walk=0,wave=false,glance=0,frame=null){
      if(shadow.count>=limit)return
      const p=frame??pose(s,x,h)
      const scale=.9+rand(id,7)*.166
      const top=coats[id%coats.length],legs=pants[(id*3)%pants.length]
      const phase=t*5.96+id*3.98
      const bob=.026*walk*Math.abs(sin(phase))
      world.makeRotationY(-p.yaw-yaw).multiply(parent.makeScale(scale,scale,scale)).setPosition(p.x,p.y+.004,p.z)
      put(shadow,world)
      chest.multiplyMatrices(world,parent.makeRotationY(walk*.064*sin(phase)).setPosition(0,bob,0))
      put(jacket,chest,top)
      if(id%5===1||id%7===3)put(bags,chest)
      look.multiplyMatrices(chest,parent.makeRotationY(.065*sin(t*1.4)+glance))
      put(faces[id%4],look);put(hairBatch,look)
      if(id%4===1)put(bun,look,0x28211d)
      for(const d of [-1,1]){
        const a=sin(phase)*d,flex=Math.max(0,-d*cos(phase))
        const angle=walk*(.365*a+.037)+(1-walk)*d*.029
        limb.multiplyMatrices(world,parent.makeRotationX(angle).setPosition(.095*d,.872+bob,0))
        put(thigh,limb,legs)
        joint.multiplyMatrices(limb,parent.makeRotationX(-walk*(.09+.49*flex)).setPosition(0,-.412,0))
        put(shin,joint,legs)
        put(shoe,joint,id%3===0?0x373736:0xe4dfda)
        const raised=wave&&d===1,motion=raised?-.6:walk*(-.317*a+.042)
        limb.multiplyMatrices(chest,parent.makeRotationZ(raised?2.12+.12*sin(t*4):d*.108)
          .multiply(wrist.makeRotationX(motion)).setPosition(.206*d,1.329,0))
        put(shoulder,limb,top)
        joint.multiplyMatrices(limb,parent.makeRotationX(raised?.25:.22+.18*walk).setPosition(0,-.294,0))
        put(arm,joint,id%3?top:skin);put(hand,joint,skin)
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
