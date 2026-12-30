import {consoleHand,consolePad,sidePad,seatOffset} from '../sim/seat-support.js'
import * as T from 'three'
import {person} from './people.js'
import {faceSurface} from './face-surface.js'
import {clamp} from '../sim/aero.js'
import {doorZ,floorHeight,headX,footX} from '../sim/walk.js'
import {stepContact,stepPose} from '../sim/gait.js'
import {movingLight,sillLight} from './cabin-actor.js'

export function captainLight(cabin,model,daylight=0){
  const update=movingLight(cabin,model)
  return (a,w)=>{
    const {x,z,zone}=w
    const through=zone==='bridge'||zone==='stairs'||zone==='cabin'&&Math.abs(z-doorZ)<1
    const inside=w.onboard?1:through?sillLight(x,z):+(zone==='cabin'||zone==='upper'||zone==='internal')
    update(a,daylight,inside,w.onboard?0:floorHeight)
  }
}

// A photographed cuff and a jacket hem can occupy nearly the same X
// coordinate. Diffuse arm influence along triangle edges, across UV seams
// but not across the air gap between the two layers of fabric.
function sleeves(geometry,waist){
  const p=geometry.attributes.position,indices=geometry.index.array
  const shared=new Map(),weld=new Int32Array(p.count).fill(-1)
  const initial=new Float32Array(p.count),sum=new Float32Array(p.count)
  const edges=[],smooth=T.MathUtils.smoothstep
  for(let i=0;i<p.count;i++){
    const x=Math.abs(p.getX(i)),y=p.getY(i)
    if(y<.63||y>1.58||x<.075)continue
    const id=[p.getX(i),y,p.getZ(i)].join(',')
    if(!shared.has(id))shared.set(id,i)
    weld[i]=shared.get(id)
    const centre=waist-(waist-.175)*smooth(y,1.055,1.44)
    initial[i]=smooth(x,centre-.062,centre+.054)*smooth(y,.676,.783)*(1-smooth(y,1.397,1.556))
  }
  for(let j=0;j<indices.length;j++){
    const a=weld[indices[j]],b=weld[indices[j%3===2?j-2:j+1]]
    if(a<0||b<0||a===b)continue
    const w=1/(.000028+(p.getX(a)-p.getX(b))**2+(p.getY(a)-p.getY(b))**2+(p.getZ(a)-p.getZ(b))**2)
    edges.push(a,b,w)
    sum[a]+=w
    sum[b]+=w
  }
  const field=initial.slice(),next=new Float32Array(p.count)
  for(let step=0;step<26;step++){
    next.fill(0)
    for(let j=0;j<edges.length;j+=3){
      const a=edges[j],b=edges[j+1],w=edges[j+2]
      next[a]+=w*field[b]
      next[b]+=w*field[a]
    }
    for(let i=0;i<p.count;i++)if(sum[i]){
      const anchor=initial[i]===0||initial[i]===1?820:64
      field[i]=(next[i]+anchor*initial[i])/(sum[i]+anchor)
    }
  }
  // Limit gradients even at fused sleeve seams where a long triangle
  // can connect nearby but differently weighted parts of the photograph.
  for(let i=0;i<p.count;i++)field[i]=smooth(field[i],.061,.91)
  for(let j=2;j<edges.length;j+=3)edges[j]=Math.sqrt(1/edges[j]-.000028)*4.1
  for(let step=0;step<12;step++)for(let j=0;j<edges.length;j+=3){
    const a=edges[j],b=edges[j+1],limit=edges[j+2]
    const d=field[a]-field[b]
    if(Math.abs(d)>limit){
      const correction=(d-Math.sign(d)*limit)*.5
      field[a]-=correction
      field[b]+=correction
    }
  }
  return i=>weld[i]<0?0:field[weld[i]]
}

// Several scanned garments are closed across the inside of the sleeve.
// Split those bridges before articulation. Turn the border on each side
// inward to make a dark lining, sharing the fold again at the armpit.
function separateCloth(geometry,sleeve,id){
  const p=geometry.attributes.position,indices=geometry.index.array
  const triangles=[],extra=[],folds=new Map()
  if(![1,2,4,5,7].includes(id))return {sleeve,shade:()=>1}
  const arm=i=>sleeve(i)>.5
  function fold(i,cuff){
    const sign=Math.sign(p.getX(i))||1,y=p.getY(i)
    const side=arm(i)?1:-1
    const band=cuff?0:y<1.046?1:y<1.194?2:3
    const key=[sign,side,band].join()
    if(!folds.has(key)){
      const h=[.144,.996,1.157,1.273][band]
      const x=cuff?.022:band===3?.19:(side>0?.231:.168)
      const n=extra.length
      extra.push({i,position:[sign*x,h,cuff?-.064:-.033],normal:[-sign*(cuff?1:side),0,0],
        weight:cuff?0:band===3?.5:side>0?1:0})
      folds.set(key,p.count+n)
    }
    return folds.get(key)
  }
  for(let k=0;k<indices.length;k+=3){
    const a=indices[k],b=indices[k+1],c=indices[k+2]
    const high=Math.max(p.getY(a),p.getY(b),p.getY(c))
    const cuff=id===1&&high<.35
    const split=cuff?i=>p.getX(i)>0:arm
    const x=split(a),y=split(b),z=split(c)
    if(high>1.296||x===y&&y===z){
      triangles.push(a,b,c)
      // At the armpit the last two border edges meet an unsplit
      // triangle. Close both ends back onto the common top fold.
      if(high>1.296&&high<1.45){
        for(const [j,l] of [[a,b],[b,c],[c,a]]){
          if(Math.max(p.getY(j),p.getY(l))<=1.296&&arm(j)!==arm(l))triangles.push(l,j,fold(j,false))
        }
      }
      continue
    }
    const u=x===y?a:y===z?b:c,v=x===y?b:y===z?c:a
    const start=fold(u,cuff),end=fold(v,cuff)
    triangles.push(u,v,start)
    if(start!==end)triangles.push(start,v,end)
  }
  // A shared fold point can service several UV islands. Copy the UV
  // of the adjacent cloth edge for each face so interpolation never crosses
  // the atlas into trousers, hair or the blank background.
  const lining=new Map()
  for(let k=0;k<triangles.length;k+=3){
    const edge=triangles[k]<p.count?triangles[k]:triangles[k+1]
    if(edge>=p.count)continue
    for(let j=k;j<k+3;j++){
      const corner=triangles[j]
      if(corner<p.count)continue
      const key=corner+':'+edge
      if(!lining.has(key)){
        lining.set(key,p.count+extra.length)
        extra.push({...extra[corner-p.count],i:edge})
      }
      triangles[j]=lining.get(key)
    }
  }
  for(const [name,attr] of Object.entries(geometry.attributes)){
    const n=attr.itemSize,values=new Float32Array((p.count+extra.length)*n)
    values.set(attr.array)
    extra.forEach((point,j)=>{
      const source=point[name]||attr.array.subarray(point.i*n,point.i*n+n)
      values.set(source,(p.count+j)*n)
    })
    geometry.setAttribute(name,new T.BufferAttribute(values,n))
  }
  geometry.setIndex(triangles)
  const amount=i=>1-T.MathUtils.smoothstep(p.getY(i),1.17,1.282)
  return {
    sleeve:i=>i>=p.count?extra[i-p.count].weight:sleeve(i)+(Number(arm(i))-sleeve(i))*amount(i),
    shade:i=>i>=p.count?.52:1-.29*(1-Math.min(1,Math.abs(sleeve(i)-.5)*4))*amount(i)
  }
}

export async function captain(id=0,source,shared=false){
  const model=source?new T.SkinnedMesh(shared?source.geometry:source.geometry.clone(),source.material.clone()):await person(id)
  if(source)model.name=source.name
  if(id)await faceSurface(model.material,id)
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
  const geometry=model.geometry
  function skinBody(){
    const waist=[.222,.213,.201,.232,.21,.217,.24,.205,.211][id]
    const {sleeve,shade:lining}=separateCloth(geometry,sleeves(geometry,waist),id)
    const pos=geometry.attributes.position,ids=[],weights=[],tones=[]
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i)
      const {arm,elbow,thigh,knee,ankle}=limbs[+(x>0)]
      const smooth=(lo,hi)=>T.MathUtils.smoothstep(y,lo,hi)
      // Gentle occlusion under the peak, collar and sleeves.
      const visor=id?0:smooth(1.671,1.764)*(1-smooth(1.765,1.813))*T.MathUtils.smoothstep(pos.getZ(i),.016,.091)
      const skin=smooth(1.552,1.607)*(1-smooth(1.726,1.797))
      // Tone down the pale scan on the captain's shoes in all scenes.
      const shoes=id?1:.065+.935*smooth(.10,.17)
      const shade=shoes*lining(i)*(.54+.46*smooth(.038,.091))*(1-.44*visor-.27*smooth(1.523,1.565)*(1-smooth(1.582,1.626)))
      const face=skin*T.MathUtils.smoothstep(pos.getZ(i),-.006,.071)
      tones.push(shade*(1+.026*skin-.068*face),shade*(1-.058*skin-.075*face),shade*(1-.112*skin-.061*face))
      const a=sleeve(i)
      const leg=(1-smooth(.766,1.002))*(1-a)
      const hand=1-smooth(1.08,1.24),foot=1-smooth(.084,.16),upper=smooth(.396,.588)
      const spine=smooth(.94,1.255),neck=smooth(1.535,1.612)
      const body=1-leg-a
      // Share the centre seam between both thighs. A hard split at
      // x=0 opens a zigzag in the trousers during the longest stride.
      const seam=.5*(1-T.MathUtils.smoothstep(Math.abs(x),0,.08))*smooth(.55,.693)
      const opposite=limbs[+(x<=0)].thigh
      const influence=[[ankle,leg*foot],[knee,leg*(1-upper-foot)],
        [thigh,leg*upper*(1-seam)],[opposite,leg*upper*seam],
        [elbow,a*hand],[arm,a*(1-hand)],[hips,body*(1-spine)],[torso,body*(spine-neck)],[head,body*neck]]
        .sort((one,two)=>two[1]-one[1]).slice(0,4)
      const total=influence.reduce((s,j)=>s+j[1],0)
      for(const [node,weight] of influence){ids.push(node.userData.index);weights.push(weight/total)}
    }
    model.material.vertexColors=true
    geometry.setAttribute('color',new T.Float32BufferAttribute(tones,3))
    geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4))
    geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  }
  if(!source)skinBody()
  const pos=geometry.attributes.position
  model.bind(new T.Skeleton(bones))
  model.scale.setScalar(.964)
  model.castShadow=model.receiveShadow=true
  model.frustumCulled=false
  // Palm anchors are in elbow space. Keep them independent of the
  // actor's world placement and of other instances sharing the same maps.
  for(const limb of limbs){
    const palm=limb.palm=new T.Vector3()
    let count=0
    for(let i=0;i<pos.count;i++){
      if(pos.getX(i)*limb.sign<.229||Math.abs(pos.getY(i)-.867)>.038)continue
      palm.x+=pos.getX(i)
      palm.y+=pos.getY(i)
      palm.z+=pos.getZ(i)
      count++
    }
    if(count)palm.divideScalar(count).applyMatrix4(model.skeleton.boneInverses[limb.elbow.userData.index])
    else palm.set(0,-.29,.04)
  }
  // Solve in spine space. Use a lowered elbow pole so the wrist travels
  // toward a reader or lap without forcing the elbow through the body.
  const target=new T.Vector3(),axis=new T.Vector3(),bend=new T.Vector3(),from=new T.Vector3()
  const rotation=new T.Quaternion(),upper=new T.Quaternion()
  function reach({arm,elbow,palm,sign},x,y,z,amount){
    target.set(x,y,z).divideScalar(model.scale.y)
    for(const joint of [hips,torso])target.sub(joint.position).applyQuaternion(rotation.copy(joint.quaternion).invert())
    target.sub(arm.position)
    const a=elbow.position.length(),b=palm.length(),d=clamp(target.length(),Math.abs(a-b)+.001,a+b-.001)
    axis.copy(target).normalize()
    const along=(a*a+d*d-b*b)/(2*d)
    bend.set(sign*.54,-1,-.48)
    bend.addScaledVector(axis,-bend.dot(axis)).normalize().multiplyScalar(Math.sqrt(Math.max(0,a*a-along*along)))
    bend.addScaledVector(axis,along)
    upper.setFromUnitVectors(from.copy(elbow.position).normalize(),bend.normalize())
    arm.quaternion.slerp(upper,amount)
    target.copy(axis).multiplyScalar(d).applyQuaternion(upper.invert()).sub(elbow.position)
    rotation.setFromUnitVectors(from.copy(palm).normalize(),target.normalize())
    elbow.quaternion.slerp(rotation,amount)
  }

  // The palm centre is a grip anchor. Find the underside of the actual
  // hand in bind space, then project it along the seat normal. Only
  // seated business passengers need these points.
  const normal=new T.Vector3(),orientation=new T.Quaternion()
  const rotationStart=new T.Quaternion(),elbowStart=new T.Quaternion()
  function restPalm(limb,walk){
    const {sign,arm,elbow}=limb
    const inner=consoleHand(walk.seat??walk.x,walk.upper)===sign
    const pad=inner?consolePad:sidePad
    const x=sign*(inner?seatOffset(walk.upper)-pad.offset:pad.offset)
    const y=pad.y+pad.height/2
    const z=inner?.166:.202
    if(!limb.contact){
      const points=limb.contact=[]
      const inverse=model.skeleton.boneInverses[elbow.userData.index]
      for(let i=0;i<pos.count;i++){
        if(sign*pos.getX(i)<.229||pos.getY(i)<.75||pos.getY(i)>.905)continue
        points.push(new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(inverse).sub(limb.palm))
      }
    }
    // Solve once at nominal thickness and refine for the current wrist
    // angle. Blend in as the passenger lowers into the seat.
    const startingArm=rotationStart.copy(arm.quaternion)
    const startingElbow=elbowStart.copy(elbow.quaternion)
    reach(limb,x,y+.05,z,1)
    orientation.copy(hips.quaternion).multiply(torso.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion)
    normal.set(0,1,0).applyQuaternion(orientation.invert())
    let bottom=0
    for(const point of limb.contact)bottom=Math.min(bottom,point.dot(normal))
    arm.quaternion.copy(startingArm)
    elbow.quaternion.copy(startingElbow)
    reach(limb,x,y-bottom*model.scale.y,z,walk.sit)
  }

  // Stride phase is measured in travelled metres. The straight support
  // leg carries the body while the trailing ankle clears the ground.
  function pose(walk){
    const t=walk.phase,b=walk.blend,run=walk.running?1:0
    const scan=walk.scan||0,sit=walk.sit||0,seat=walk.bench?.47:.55
    const sway=Math.sin(t)*b,idle=1-b,breath=Math.sin(walk.time*1.95+.77)
    const stair=walk.zone==='stairs'?clamp(Math.min((walk.x-footX)*6,(headX-walk.x)*5+.16),0,1)*
      clamp(Math.abs(Math.sin(walk.facing))*2-1,0,1):0
    // stepPose targets a foot centred on a tread with vertical rest bones.
    // The GLB sole centre is 81 mm forward of the ankle and 85 mm below it.
    // Keep the pelvis square to the stairs so yaw cannot shift the planted toe.
    hips.position.y=.934-(.049+.037*run)*sway*sway*(1-stair)-.029*stair
    hips.position.y+=(seat/model.scale.y+.099-hips.position.y)*sit
    hips.position.z=-.037-.044*stair+(walk.bench?0:.045)*sit
    hips.position.x=.016*Math.cos(t)*b+idle*(1-sit)*(.009+.009*Math.sin(walk.time*.89))
    hips.rotation.y=-.093*sway*(1-stair)
    torso.rotation.set(.012+.056*b+.094*run*b+.049*stair+.009*breath,.187*sway+.084*idle,
      .017*b*Math.cos(t)+.023*idle)
    torso.position.y=.124+.003*breath
    head.rotation.y=-.064*sway+.075*Math.sin(walk.time*.91)-.137*idle
    head.rotation.x=.009*breath+.064*stair+.017*idle
    if(id){
      const gaze=Math.sin(walk.time*.48+id*2.87)
      torso.rotation.y+=.213*scan-.083*sit
      torso.rotation.x+=.048*scan+.25*sit*(1-sit)-.056*sit
      head.rotation.y+=.41*scan+.204*gaze*sit
      head.rotation.x+=.51*scan+(.055+.087*gaze)*sit
    }
    head.rotation.z=0
    if(walk.ride&&sit){
      const {lean,tilt,dip,alert}=walk.ride
      torso.position.y-=dip*.38
      torso.rotation.x+=lean
      torso.rotation.z+=tilt
      head.rotation.x+=lean*.51+dip*2.7-alert*.055
      head.rotation.z=-tilt*.38
      head.rotation.y+=alert*(.15*Math.sign(walk.x)-head.rotation.y)
    }
    for(const limb of limbs){
      const {sign,arm,elbow,thigh,knee,ankle}=limb
      const swing=sign*sway,raise=Math.max(0,Math.cos(t)*sign)*b
      const flex=raise*(walk.zone==='stairs'?.94:.56+run*.45)
      thigh.rotation.x=-(.37+.12*run)*swing-flex*.46
      knee.rotation.x=flex
      ankle.rotation.x=-(knee.rotation.x+thigh.rotation.x)*.79
      if(stair>0){
        // A shoe spans most of one tread. Give the swinging toe clearance
        // before its centre crosses the next riser, in either direction.
        const parity=+(sign>0),{lift}=stepContact(walk.x,parity)
        const clearance=.17*T.MathUtils.smoothstep(lift,0,.25)*(1-.61*lift)
        const leg=stepPose(walk.x,walk.height-clearance,Math.sin(walk.facing)>0,parity)
        const thighBias=Math.atan2(.011,.434),shinBias=Math.atan2(-.026,.415)
        thigh.rotation.x+=(leg.pitch+thighBias-thigh.rotation.x)*stair
        knee.rotation.x+=(leg.bend+shinBias-thighBias-knee.rotation.x)*stair
        ankle.rotation.x+=(leg.sole-shinBias-ankle.rotation.x)*stair
      }
      arm.rotation.x=(.316+run*.178)*swing+.054+idle*(sign*.055+.012*breath)
      arm.rotation.z=sign*(.008+.027*b+.009*Math.sin(walk.time*2.1))
      elbow.rotation.x=-.094+idle*(sign*.044-.061)-b*(.074+run*.38)-.16*Math.max(0,-swing)
      elbow.rotation.y=elbow.rotation.z=arm.rotation.y=0
      if(id){
        arm.rotation.x*=.43
        elbow.rotation.x*=.53
      }
      if(walk.bag&&sign<0){
        arm.rotation.x=(id<3?.179:.211)+.018*sway
        arm.rotation.z=-.107+.142*(walk.open||0)
        elbow.rotation.x=-.078
      }
      if(scan&&sign>0)reach(limb,.49,1.145,.145,scan)
      if(sit){
        // Feet stay level. Solve the vertical projection of the thigh
        // from the actual seat and actor height, including bind offsets.
        const shin=Math.atan2(-.026,.415)
        const drop=hips.position.y-.085-Math.hypot(.415,.026)
        const pitch=Math.atan2(.011,.434)-Math.acos(clamp(drop/Math.hypot(.434,.011),-1,1))
        const weight=T.MathUtils.smoothstep(sit,0,.34)
        thigh.rotation.x+=(pitch-thigh.rotation.x)*weight
        knee.rotation.x+=(shin-pitch-knee.rotation.x)*weight
        ankle.rotation.x+=(-shin-ankle.rotation.x)*weight
        if(walk.compact)reach(limb,sign*.133,seat+.18,.306,sit)
        else if(walk.bench)reach(limb,sign*.316,seat+.285,.238,sit)
        else restPalm(limb,walk)
      }
    }
  }
  return {model,pose,grip:limbs[0].elbow,hand:limbs[0].palm,
    scanGrip:limbs[1].elbow,scanHand:limbs[1].palm}
}
