import * as T from 'three'
import raw from '../../assets/captain.glb'
import {clamp} from '../sim/aero.js'
import {headX,footX} from '../sim/walk.js'
import {stepPose} from '../sim/gait.js'

// The CC0 source is a single uncompressed static glTF primitive. Read the
// embedded arrays and PBR maps in memory, with no network dependencies.
async function uniform(){
  const dv=new DataView(raw.buffer,raw.byteOffset,raw.byteLength)
  const length=dv.getUint32(12,true)
  const doc=JSON.parse(new TextDecoder().decode(raw.subarray(20,20+length)))
  const start=28+length
  const attr=(i,size)=>{
    const a=doc.accessors[i],view=doc.bufferViews[a.bufferView]
    const offset=raw.byteOffset+start+view.byteOffset+(a.byteOffset||0)
    const ArrayType=a.componentType===5126?Float32Array:Uint32Array
    return new T.BufferAttribute(new ArrayType(raw.buffer,offset,a.count*size).slice(),size)
  }
  const primitive=doc.meshes[0].primitives[0]
  const geometry=new T.BufferGeometry()
  const a=primitive.attributes
  geometry.setAttribute('position',attr(a.POSITION,3))
  geometry.setAttribute('normal',attr(a.NORMAL,3))
  geometry.setAttribute('uv',attr(a.TEXCOORD_0,2))
  geometry.setIndex(attr(primitive.indices,1))
  geometry.translate(0,-doc.accessors[a.POSITION].min[1],0)
  const [map,pbr,normalMap]=await Promise.all(doc.images.map(async image=>{
    const buffer=doc.bufferViews[image.bufferView]
    const bytes=raw.slice(start+buffer.byteOffset,start+buffer.byteOffset+buffer.byteLength)
    const url=URL.createObjectURL(new Blob([bytes],{type:image.mimeType}))
    try{
      const texture=await new T.TextureLoader().loadAsync(url)
      texture.flipY=false
      texture.anisotropy=8
      return texture
    }finally{URL.revokeObjectURL(url)}
  }))
  map.colorSpace=T.SRGBColorSpace
  const mat=new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(.79,-.79),
    roughnessMap:pbr,metalnessMap:pbr,metalness:.63,roughness:1,envMapIntensity:.64})
  return new T.SkinnedMesh(geometry,mat)
}

// UV seams duplicate vertices. Weld position IDs temporarily to trace each
// hand all the way to the fingertips without drawing in the adjacent jacket.
function handMask(geometry) {
  const p=geometry.attributes.position,idx=geometry.index.array
  const shared=new Map(),parent=new Int32Array(p.count).fill(-1)
  const root=i=>parent[i]===i?i:(parent[i]=root(parent[i]))
  for(let i=0;i<p.count;i++){
    if(p.getY(i)<.69||p.getY(i)>1.015)continue
    const id=[p.getX(i),p.getY(i),p.getZ(i)].join(',')
    if(!shared.has(id))shared.set(id,i)
    parent[i]=shared.get(id)
  }
  for(let j=0;j<idx.length;j++){
    const a=idx[j],b=idx[j%3===2?j-2:j+1]
    if(parent[a]!==-1&&parent[b]!==-1)parent[root(a)]=root(b)
  }
  const hands=new Set()
  for(let i=0;i<p.count;i++)if(parent[i]!==-1&&Math.abs(p.getX(i))>.27)hands.add(root(i))
  return i=>parent[i]!==-1&&hands.has(root(i))
}

export async function captain(){
  const model=await uniform()
  const bones=[]
  function joint(name,parent,x,y,z){
    const node=new T.Bone()
    node.name=name
    node.position.set(x,y,z)
    node.userData.index=bones.length
    bones.push(node)
    parent.add(node)
    return node
  }
  const hips=joint('Pelvis',model,0,.934,-.037)
  const torso=joint('Spine',hips,0,.124,0)
  const head=joint('Head',torso,0,.505,.033)
  const limbs=[-1,1].map(sign=>{
    const thigh=joint('Thigh'+sign,hips,.103*sign,0,0)
    const knee=joint('Knee'+sign,thigh,.017*sign,-.434,.011)
    const ankle=joint('Foot'+sign,knee,.013*sign,-.415,-.026)
    const arm=joint('Shoulder'+sign,torso,.195*sign,.409,0)
    const elbow=joint('Elbow'+sign,arm,.061*sign,-.306,0)
    return {sign,thigh,knee,ankle,arm,elbow}
  })
  const geometry=model.geometry,pos=geometry.attributes.position
  const ids=[],weights=[],tones=[],palm=handMask(geometry)
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),r=Math.abs(x),y=pos.getY(i)
    const {arm,elbow,thigh,knee,ankle}=limbs[+(x>0)]
    const smooth=(lo,hi)=>T.MathUtils.smoothstep(y,lo,hi)
    // Gentle occlusion under the peak, collar and sleeves.
    const visor=smooth(1.671,1.764)*(1-smooth(1.765,1.813))*T.MathUtils.smoothstep(pos.getZ(i),.016,.091)
    const skin=smooth(1.552,1.607)*(1-smooth(1.726,1.797))
    const shade=(.54+.46*smooth(.038,.091))*(1-.44*visor-.27*smooth(1.523,1.565)*(1-smooth(1.582,1.626)))
    tones.push(shade*(1+.046*skin),shade*(1-.081*skin),shade*(1-.16*skin))
    const sleeve=.222-.049*smooth(1.05,1.5)
    const a=palm(i)?1:y<1.012?0:(1-smooth(1.396,1.56))*T.MathUtils.smoothstep(r,sleeve-.019,sleeve+.01)
    const leg=(1-smooth(.766,1.002))*(1-a)
    const hand=1-smooth(1.08,1.24),foot=1-smooth(.084,.16),upper=smooth(.396,.588)
    const spine=smooth(.94,1.255),neck=smooth(1.535,1.612)
    const body=1-leg-a
    const influence=[[ankle,leg*foot],[knee,leg*(1-upper-foot)],[thigh,leg*upper],
      [elbow,a*hand],[arm,a*(1-hand)],[hips,body*(1-spine)],[torso,body*(spine-neck)],[head,body*neck]]
      .sort((one,two)=>two[1]-one[1]).slice(0,4)
    const total=influence.reduce((s,j)=>s+j[1],0)
    for(const [node,weight] of influence){ids.push(node.userData.index);weights.push(weight/total)}
  }
  model.material.vertexColors=true
  geometry.setAttribute('color',new T.Float32BufferAttribute(tones,3))
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4))
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  model.bind(new T.Skeleton(bones))
  model.scale.setScalar(.964)
  model.castShadow=model.receiveShadow=true
  model.frustumCulled=false
  // Stride phase is measured in travelled metres. The straight support
  // leg carries the body while the trailing ankle clears the ground.
  function pose(walk){
    const t=walk.phase,b=walk.blend,run=walk.running?1:0
    const sway=Math.sin(t)*b,idle=1-b,breath=Math.sin(walk.time*1.95+.77)
    const stair=walk.zone==='stairs'?clamp(Math.min((walk.x-footX)*6,(headX-walk.x)*5+.16),0,1)*
      clamp(Math.abs(Math.sin(walk.facing))*2-1,0,1):0
    hips.position.y=.934-(.049+.037*run)*sway*sway*(1-stair)-.011*stair
    hips.position.x=.016*Math.cos(t)*b+idle*(.009+.009*Math.sin(walk.time*.89))
    hips.rotation.y=-.093*sway
    torso.rotation.set(.012+.056*b+.094*run*b+.049*stair+.009*breath,.187*sway+.084*idle,
      .017*b*Math.cos(t)+.023*idle)
    torso.position.y=.124+.003*breath
    head.rotation.y=-.064*sway+.075*Math.sin(walk.time*.91)-.137*idle
    head.rotation.x=.009*breath+.064*stair+.017*idle
    for(const {sign,arm,elbow,thigh,knee,ankle} of limbs){
      const swing=sign*sway,raise=Math.max(0,Math.cos(t)*sign)*b
      const flex=raise*(walk.zone==='stairs'?.94:.56+run*.45)
      thigh.rotation.x=-(.37+.12*run)*swing-flex*.46
      knee.rotation.x=flex
      ankle.rotation.x=-(knee.rotation.x+thigh.rotation.x)*.79
      if(stair>0){
        const leg=stepPose(walk.x,walk.height,Math.sin(walk.facing)>0,+(sign>0))
        thigh.rotation.x+=(leg.pitch-thigh.rotation.x)*stair
        knee.rotation.x+=(leg.bend-knee.rotation.x)*stair
        ankle.rotation.x+=(leg.sole-ankle.rotation.x)*stair
      }
      arm.rotation.x=(.316+run*.178)*swing+.054+idle*(sign*.055+.012*breath)
      arm.rotation.z=sign*(.008+.027*b+.009*Math.sin(walk.time*2.1))
      elbow.rotation.x=-.094+idle*(sign*.044-.061)-b*(.074+run*.38)-.16*Math.max(0,-swing)
    }
  }
  return {model,pose}
}
