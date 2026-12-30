import * as T from 'three'
import {captain} from './captain.js'
import {person} from './people.js'
import {dispose} from './primitives.js'
import {seatHeight} from '../sim/seat-motion.js'

// Mint CC0 sources in people.bin (NOTICE.md). Keep every source triangle
// in the selected section, including split normals and photo UV seams.
// Compact the attributes too, so two heads don't retain two extra bodies.
function section(source,cut,above){
  const p=source.attributes.position,ix=source.index.array
  const ids=new Int32Array(p.count).fill(-1),points=[],indices=[]
  for(let i=0;i<ix.length;i+=3){
    const a=p.getY(ix[i]),b=p.getY(ix[i+1]),c=p.getY(ix[i+2])
    if(above?Math.max(a,b,c)<=cut:Math.min(a,b,c)>=cut)continue
    for(let j=i;j<i+3;j++){
      const k=ix[j]
      if(ids[k]<0){ids[k]=points.length;points.push(k)}
      indices.push(ids[k])
    }
  }
  const geometry=new T.BufferGeometry()
  for(const [key,attr] of Object.entries(source.attributes)){
    const n=attr.itemSize,values=new attr.array.constructor(points.length*n)
    for(let i=0;i<points.length;i++)for(let j=0;j<n;j++)values[i*n+j]=attr.array[points[i]*n+j]
    geometry.setAttribute(key,new T.BufferAttribute(values,n,attr.normalized))
  }
  geometry.setIndex(indices)
  return geometry
}

// Pack the actual head's UV islands once on the 384 px material grid.
// Keep the three PBR maps in register without a global portrait texture.
function packHead(geometry,material){
  if(typeof document==='undefined'||!material.map.image?.width)return
  const uv=geometry.attributes.uv,ix=geometry.index.array
  const parent=Int32Array.from({length:uv.count},(_,i)=>i)
  function find(i){
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
    return i
  }
  for(let i=0;i<ix.length;i+=3){
    const a=find(ix[i])
    parent[find(ix[i+1])]=a
    parent[find(ix[i+2])]=a
  }
  const tiles=new Map(),size=384,width=192
  for(let i=0;i<uv.count;i++){
    const k=find(i),u=uv.getX(i)*size,v=uv.getY(i)*size
    if(!tiles.has(k))tiles.set(k,{u:size,v:size,endU:0,endV:0})
    const t=tiles.get(k)
    t.u=Math.min(t.u,Math.max(0,Math.floor(u)-3))
    t.v=Math.min(t.v,Math.max(0,Math.floor(v)-3))
    t.endU=Math.max(t.endU,Math.min(size,Math.ceil(u)+3))
    t.endV=Math.max(t.endV,Math.min(size,Math.ceil(v)+3))
  }
  let x=0,y=0,height=0
  for(const t of [...tiles.values()].sort((a,b)=>(b.endV-b.v)-(a.endV-a.v))){
    t.w=t.endU-t.u
    t.h=t.endV-t.v
    if(x+t.w>width){x=0;y=height}
    t.x=x
    t.y=y
    x+=t.w
    height=Math.max(height,y+t.h)
  }
  for(let i=0;i<uv.count;i++){
    const t=tiles.get(find(i))
    uv.setXY(i,(uv.getX(i)*size-t.u+t.x)/width,(uv.getY(i)*size-t.v+t.y)/height)
  }
  for(const map of [material.map,material.roughnessMap,material.normalMap]){
    const src=map.image,ratio=src.width/size,k=map===material.map?3:1
    const atlas=document.createElement('canvas')
    atlas.width=k*width
    atlas.height=k*height
    const ctx=atlas.getContext('2d')
    for(const t of tiles.values())ctx.drawImage(src,t.u*ratio,t.v*ratio,t.w*ratio,t.h*ratio,
      t.x*k,t.y*k,t.w*k,t.h*k)
    map.image=atlas
    map.needsUpdate=true
  }
}

// The uniform closes under the replacement neck, not across the jaw.
// Fold the last ring inside the collar and lock its centre to the head
// bone so the untextured interior never opens up under seat motion.
function uniform(body){
  const cut=1.614,source=body.geometry,geometry=section(source,cut,false)
  const {position:p,skinIndex,skinWeight}=geometry.attributes
  const head=body.skeleton.getBoneByName('Head').userData.index
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)
    if(y<1.584)continue
    const t=1-T.MathUtils.smoothstep(y,1.584,cut)
    p.setXYZ(i,p.getX(i)*t,1.592+(y-1.592)*t,-.03+(p.getZ(i)+.03)*t)
    if(t===0){
      skinIndex.setXYZW(i,head,0,0,0)
      skinWeight.setXYZW(i,1,0,0,0)
    }
  }
  body.geometry=geometry
  source.dispose()
  const map=body.material.map
  if(typeof document!=='undefined'&&map.image?.width>768){
    const cloth=document.createElement('canvas')
    cloth.width=cloth.height=768
    cloth.getContext('2d').drawImage(map.image,0,0,768,768)
    map.image=cloth
    map.needsUpdate=true
  }
}

function bareHead(source){
  const cut=1.604,geometry=section(source.geometry,cut,true)
  const p=geometry.attributes.position
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),z=p.getZ(i)
    if(y>1.648)continue
    const t=T.MathUtils.smoothstep(y,cut,1.648-.024*T.MathUtils.smoothstep(z,.041,.09))
    p.setXYZ(i,p.getX(i)*t,1.566+(y-1.566)*t,-.03+(z+.03)*t)
  }
  packHead(geometry,source.material)
  const face=new T.Mesh(geometry,source.material)
  face.name=source.name
  source.geometry.dispose()
  source.removeFromParent()
  return face
}

// A light, two-sided aviation headset. Each shell, sliding stirrup,
// cushion, hinge, flex boom and foam windscreen shares one vertex-colour
// draw. Measurements below are in the two source heads' bind coordinates.
function headset(left,material){
  const ear=left?1.735:1.748,depth=left?-.008:-.018
  const lip=left?1.677:1.684,mouth=left?.116:.102
  const vertices=[],normals=[],colors=[],indices=[]
  function part(g,tint){
    const {position,normal}=g.attributes,base=vertices.length/3,c=new T.Color(tint)
    vertices.push(...position.array)
    normals.push(...normal.array)
    for(let i=0;i<position.count;i++)colors.push(c.r,c.g,c.b)
    for(const index of g.index.array)indices.push(base+index)
    g.dispose()
  }
  function tube(path,radius,color,n=10,stretch=1,offset=0){
    const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)))
    const g=new T.TubeGeometry(curve,n,radius,6)
    part(g.scale(1,1,stretch).translate(0,0,offset),color)
  }
  const arch=[[-.121,ear+.026,0],[-.119,1.833,0],[-.099,1.879,0],
    [-.055,1.91,0],[0,1.92,0],[.055,1.91,0],[.099,1.879,0],[.119,1.833,0],[.121,ear+.026,0]]
  tube(arch,.0042,0x595e64,22,2.1,depth)
  tube(arch.slice(2,-2),.011,0x22252a,15,1.58,depth)
  for(const side of [-1,1]){
    function cup(path,color){
      const g=new T.LatheGeometry(path.map(p=>new T.Vector2(...p)),18)
      part(g.rotateZ(-side*Math.PI/2).scale(1,1,.81).translate(side*.086,ear,depth),color)
    }
    cup([[0,0],[.036,0],[.049,.006],[.052,.014],[.048,.023],[0,.023]],0x16181b)
    cup([[.044,.021],[.048,.024],[.048,.028],[.043,.035],[.029,.04],[0,.04]],0x363c45)
    cup([[.0485,.025],[.0485,.027]],0x8d9398)
    cup([[.017,.038],[.016,.045],[.013,.047],[0,.047]],0x191c22)
    tube([[side*.121,ear+.067,depth],[side*.122,ear+.046,depth],
      [side*.13,ear+.024,depth],[side*.13,ear+.005,depth]],.0046,0x282d34,6,1)
  }
  const side=left?1:-1
  // The boom exits on the window side. Leave about 13 mm between the
  // front of the lips and the nearest surface of the foam (A30 guide).
  const tip=mouth+.024
  tube([[side*.13,ear,depth],[side*.127,ear-.022,depth+.024],
    [side*.104,lip+.016,.068],[side*.073,lip+.005,tip-.018],
    [side*.028,lip,tip]],.0036,0x171b21,16)
  part(new T.SphereGeometry(1,12,8).scale(.021,.011,.010).translate(side*.019,lip,tip),0x252628)
  tube([[side*.11,ear-.032,depth],[side*.105,ear-.064,depth-.025],
    [side*.091,1.612,-.071],[side*.082,1.528,-.077]],.0025,0x181b20)
  const g=new T.BufferGeometry()
  for(const [key,data] of [['position',vertices],['normal',normals],['color',colors]])
    g.setAttribute(key,new T.Float32BufferAttribute(data,3))
  g.setIndex(indices)
  const phones=new T.Mesh(g,material)
  phones.name='Aviation headset'
  return phones
}

// Solve shoulder and elbow against the measured palm in the captain rig.
// Yawing the standing scan by pi puts its +X hand on the pilot's left.
// Solve in spine coordinates so the grip doesn't jump as the torso moves.
function handTarget(actor,sign){
  const {model}=actor,elbow=sign>0?actor.scanGrip:actor.grip
  const palm=sign>0?actor.scanHand:actor.hand
  const arm=elbow.parent,spine=arm.parent,hips=spine.parent
  const upper=elbow.position.length(),lower=palm.length()
  const from=elbow.position.clone().normalize(),hand=palm.clone().normalize()
  const target=new T.Vector3(),bend=new T.Vector3(),axis=new T.Vector3()
  const inverse=new T.Quaternion()
  return (x,y,z)=>{
    target.set(model.position.x-x,y,model.position.z-z).divideScalar(model.scale.y)
    target.sub(hips.position).sub(spine.position).applyQuaternion(inverse.copy(spine.quaternion).invert())
    target.sub(arm.position)
    const d=T.MathUtils.clamp(target.length(),Math.abs(upper-lower)+.001,upper+lower-.001)
    axis.copy(target).normalize()
    const along=(upper*upper-lower*lower+d*d)/(2*d)
    bend.set(sign*.47,-1,-.45)
    bend.addScaledVector(axis,-bend.dot(axis)).normalize().multiplyScalar(Math.sqrt(Math.max(0,upper*upper-along*along)))
    bend.addScaledVector(axis,along)
    arm.quaternion.setFromUnitVectors(from,bend.normalize())
    target.copy(axis).multiplyScalar(d).applyQuaternion(inverse.copy(arm.quaternion).invert())
    elbow.quaternion.setFromUnitVectors(hand,target.sub(elbow.position).normalize())
  }
}

// Reproduce the full-size control transforms from cockpit-entry/deck-parts.
// The pilot flying occupies the left seat. The other pilot monitors and
// keeps both hands clear of the controls, especially the second sidestick.
function controls(actor,wide){
  const left=handTarget(actor,1),right=handTarget(actor,-1)
  function grip(reach,x,pitch,c,s,cp,sp){
    const y=x*s+10*c
    reach(-.846+.00145*(x*c-10*s),.879+.00145*(y*cp-23*sp-9*pitch),
      -2.554+.00145*(y*sp+23*cp+24*pitch))
  }
  return (roll,pitch)=>{
    const wheel=-roll*(wide?.34:.95),pivot=pitch*(wide?.39:-.13)
    const c=Math.cos(wheel),s=Math.sin(wheel),cp=Math.cos(pivot),sp=Math.sin(pivot)
    if(wide){
      const y=-16*s+59*c
      left(-1.232+.00142*(-16*c-59*s),.891+.00142*(22+y*cp-2*sp),-2.607+.00142*(10+y*sp+2*cp))
      right(-.57,.903,-2.344)
    }else{
      grip(left,-122,pitch,c,s,cp,sp)
      grip(right,122,pitch,c,s,cp,sp)
    }
  }
}

function sit(actor,scan,material,wide,left){
  const {model,pose}=actor
  model.name=left?'Pilot flying':'Pilot monitoring'
  model.position.set((left?-1:1)*(wide?.823:.846),0,(wide?-2.104:-1.948)-.114)
  model.rotation.y=Math.PI
  model.scale.setScalar(left?.964:.954)
  model.castShadow=model.receiveShadow=false
  pose({sit:1,compact:true,phase:0,blend:0,time:0})
  const head=model.skeleton.getBoneByName('Head'),spine=head.parent
  const mount=new T.Group()
  mount.name='Crew head'
  mount.scale.setScalar(.95)
  mount.position.set(0,-1.57*.95,.009)
  head.add(mount)
  mount.add(bareHead(scan))
  mount.add(headset(left,material))
  const steer=left?controls(actor,wide):null
  return (drop,forward,right,roll,pitch)=>{
    spine.position.y=.124+.36*drop
    spine.rotation.set((left?.031:.019)+1.57*forward,0,1.71*right)
    head.position.y=.505+.52*drop
    head.rotation.set(-.016-.69*forward-.56*drop,0,-.54*right)
    if(steer)steer(roll,pitch)
  }
}

export async function flightCrew(wide){
  const root=new T.Group()
  root.name='Flight crew'
  // Decode only one uniform, plus the two adult heads. No passenger rigs
  // or external caches own the resulting materials, skeletons or maps.
  const loads=await Promise.allSettled([captain(0),person(7),person(2)])
  for(const item of loads)if(item.status==='fulfilled')root.add(item.value.model??item.value)
  try{
    const failed=loads.find(item=>item.status==='rejected')
    if(failed)throw failed.reason
    const [pilot,left,right]=loads.map(l=>l.value)
    uniform(pilot.model)
    const monitor=await captain(0,pilot.model,true)
    root.add(monitor.model)
    monitor.model.material.dispose()
    monitor.model.material=pilot.model.material
    const metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.49,metalness:.13})
    const fly=sit(pilot,left,metal,wide,true)
    const watch=sit(monitor,right,metal,wide,false)
    function update(a){
      const m=a?.seatMotion
      const strength=!m||a.motion==='off'?0:a.motion==='gentle'?.42:1
      const drop=strength*(m?.heave!=null&&m.nod!=null?seatHeight(m,-32):(m?.heave??0)+(m?.nod??0))
      const forward=strength*(m?.forward??0),right=strength*(m?.right??0)
      const roll=a?.system?.yokeX??0,pitch=a?.system?.yokeY??0
      fly(drop,forward,right,roll,pitch)
      watch(drop,forward,right,roll,pitch)
    }
    update()
    return {root,update}
  }catch(error){
    dispose(root)
    throw error
  }
}
