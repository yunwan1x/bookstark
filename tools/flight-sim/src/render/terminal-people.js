import {motion} from './terminal-traffic.js'
import * as T from 'three'
import {group} from './primitives.js'
import {rounded} from './interior-materials.js'

const pi=Math.PI,tau=pi*2,levels=[-4.8,0,5.6],limit=20
const smooth=T.MathUtils.smoothstep
const coats=[0x39677a,0xb7764c,0xbda88a,0x57877e,0x82475b,0x385571,0x8a8972]
const bags=[0x733d30,0x2c5264,0x896042,0x474953,0x29416b]
const sizes=[.884,.947,.86,.976,.895,.933,.913,.942]

// Two opposing streams joined by semicircular turns. Measure phase in
// metres along the loop: neither the feet nor the case jump on wrapping.
function circuit(p,time){
  const [mid,depth,length,r,offset,pace]=p.route
  const span=2*length+tau*r
  let m=(time*pace+offset)%span
  const away=m>=span/2
  if(away)m-=span/2
  const s=away?-1:1,turn=Math.max(0,(m-length)/r)
  p.x=mid+s*(Math.min(m,length)-length/2+r*Math.sin(turn))
  p.d=depth-s*r*Math.cos(turn)
  p.yaw=pi/2+turn+(away?pi:0)
}

function population(){
  const crowd=[[],[],[]]
  function person(level,x,d,yaw,role,id,bag=false,route){
    const index=crowd[level].length
    crowd[level].push({x,d,yaw,id,index,role,bag,route,level})
  }
  for(const side of [-1,1]){
    const left=side<0
    // Leave the central lanes free for the player and boarding traffic.
    person(2,side*49,2.2,pi,'agent',left?7:1)
    for(let j=0;j<3;j++)person(2,side*45-.543,4.5+j*1.49,0,'line',(j*2+2+side)%7,j!==1)
    for(const [x,d,i] of [[40.345,7.92,0],[49.655,12.66,5],[25.69,5.87,4],[10.31,5.87,1]])
      person(2,x*side,d,pi,'seated',(i+side+7)%7)
    for(const x of [2.7,7.5,17.7]){
      person(2,x*side,61.02,pi,'agent',x===7.5?(left?1:7):(left?7:1))
      for(let i=0;i<3;i++)person(2,side*x,63.47+i*1.38,0,'line',(i+Math.floor(x)+side)%7,i!==1)
    }
    person(2,side*3.65,47.1,pi,'security',left?3:7)
    person(2,side*2.9,35.3,pi,'security',left?7:3)
    for(let j=0;j<3;j++)person(2,side*12,51.36+j*1.46,0,'line',(j+5+side)%7,j===2)
    person(2,side*12,37.98,0,'line',left?6:4)
    for(const d of [38.85,66.9])person(1,side*5.65,d,0,'security',left?7:1)
    for(let j=0;j<3;j++)person(1,side*5.65,36.72-j*1.64,pi,'line',(j+2+side)%7,j===1)
    person(1,side*22.7,91.45,0,'agent',left?7:1)
    for(let j=0;j<4;j++)person(1,side*(9.3+j*4.47),j%2?55.96:48.07,j%2?0:pi,'waiting',(j+3+side)%7,j===0)
    person(1,side*4.14,73.1,left?pi/2:-pi/2,'waiting',left?1:4)
    person(1,side*12.346,79.333,pi,'seated',left?6:5)
    person(0,side*17.8,66.24,0,'seated',left?2:6)
    person(0,side*3.406,79.16,0,'line',left?0:5,true)
    person(0,side*3.406,80.51,0,'line',left?3:1)
    person(0,side*5.9,48.9,0,'waiting',left?5:1)
  }
  for(const [u,d,id] of [[-45,23.8,7],[-23,29.8,1],[12.5,30.4,3]])
    person(2,u,d,0,'agent',id)
  for(const [x,d,id] of [[-22,27.55,2],[-8.7,22.57,5],[10.57,27.91,6],[-42.39,21.74,0]])
    person(2,x,d,pi,'waiting',id)
  // Seat diners on opposite sides of the table, offset for the cutlery.
  for(const [u,d,id,yaw] of [[6.72,21.74,5,pi],[8.18,27.31,4,0],
    [16.82,25.39,2,pi],[16.82,27.31,0,0],[18.28,27.31,6,0]])
    person(2,u,d,yaw,'seated',id)
  person(2,-49.88,26.5,pi/2,'seated',4)
  person(2,-32.62,30,-pi/2,'seated',2)
  person(1,40.8,52.8,0,'agent',7)
  person(1,40.8,50.52,pi,'line',2,true)
  for(const [x,d,id] of [[-39,101.9,3],[-35.28,101.33,1],[-23.7,101.85,7],[-22.76,101.61,0],
    [6.42,101.56,5],[20.26,101.71,4],[35.7,101.66,2],[36.81,101.43,3],[47.63,101.89,0]]){
    person(1,x,d,pi+.45*Math.sin(x),'waiting',id,id!==2)
  }
  for(const [x,id] of [[-44.2,0],[-25.48,5],[6.49,1],[22.61,7],[38.45,4]])
    person(2,x,101.17,pi+.46,'waiting',id,true)
  // Walkers share the same pace within each circuit to avoid overtaking.
  function stream(level,x,d,len,r,n,pace){
    const spacing=(2*len+tau*r)/n
    for(let i=0;i<n;i++){
      const cleaner=i===0,offset=(i+.32)*spacing+len*.392
      person(level,0,0,0,cleaner?'cleaner':'walking',cleaner?3:[0,6,2,4,1,5][(i+level)%6],
        !cleaner&&i%3!==0,[x,d,len,r,offset,pace])
    }
  }
  stream(2,0,17,89,.916,17,1.09)
  stream(2,8,85.93,66,1.24,13,1.18)
  stream(1,0,17,87,.95,12,1.14)
  stream(1,8,86,67,1.16,13,1.11)
  stream(0,0,86,57,1,10,1.08)
  stream(0,0,61.17,68,1.035,12,1.12)
  // Keep the aisle and the approach to the carts free. People waiting for
  // a bag look along its travel, in small clusters rather than a uniform row.
  for(const [x,d,yaw,id,bag] of [
    [13.2,48.02,3.36,6],[16.91,47.79,2.94,1],[22.24,48.29,3.39,5],
    [25.37,47.92,3.21,2,true],[9.82,56.24,-.28,2],[16.28,56.14,.44,0],
    [26.59,56.33,-.39,3,true],[-11.43,47.92,2.95,4],[-16.76,48.23,3.29,0],
    [-23.69,47.91,2.78,3],[-9.66,56.27,.16,5],[-21.38,56.19,-.32,1]
  ])person(1,x,d,yaw,'waiting',id,!!bag)
  return crowd
}

// Reuse all scanned buffers, portrait maps and bind matrices. The source
// controller closes over its own joints; never pose it to move a clone.
function rig(root,template){
  const model=template.clone()
  const {bones,boneInverses}=template.skeleton
  model.bind(new T.Skeleton(bones.map(b=>model.getObjectByName(b.name)),
    boneInverses.map(m=>m.clone())),template.bindMatrix)
  model.castShadow=false
  model.frustumCulled=true
  model.boundingSphere=new T.Sphere(new T.Vector3(0,.9,0),1.28)
  root.add(model)
  const joint=name=>model.skeleton.getBoneByName(name)
  const limbs=[-1,1].map(s=>({
    s,thigh:joint('Thigh'+s),knee:joint('Knee'+s),ankle:joint('Foot'+s),
    arm:joint('Shoulder'+s),elbow:joint('Elbow'+s),hand:new T.Vector3()
  }))
  return {model,limbs,hips:joint('Pelvis'),torso:joint('Spine'),head:joint('Head')}
}

function garment(source,role,tint,night){
  const mat=source.clone()
  mat.color.setScalar(1)
  mat.opacity=1
  mat.transparent=false
  const uniform=role==='ramp'||role==='cleaner'||role==='agent'||role==='security'
  const hue=role==='cleaner'?0x296d69:role==='agent'?0x163957:role==='security'?0x345472:tint
  mat.customProgramCacheKey=()=>night?'concourse-clothes-night':'concourse-clothes'
  mat.onBeforeCompile=shader=>{
    source.onBeforeCompile(shader)
    shader.uniforms.jacket={value:new T.Color(hue)}
    shader.uniforms.uniformMix={value:uniform?.87:.34}
    shader.uniforms.safety={value:role==='ramp'?2:role==='cleaner'?1:0}
    shader.vertexShader='varying vec3 garmentPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      garmentPosition=position;`)
    shader.fragmentShader='varying vec3 garmentPosition;uniform vec3 jacket;uniform float uniformMix,safety;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 gp=garmentPosition;
      // Follow the shoulder seam; retain the scanned shirt and highlights.
      float shoulder=1.548-.48*max(0.,abs(gp.x)-.124);
      float cloth=smoothstep(.966,1.002,gp.y)*(1.-smoothstep(shoulder,shoulder+.039,gp.y));
      float grain=dot(diffuseColor.rgb,vec3(.299,.587,.114));
      float shirt=smoothstep(.42,.79,grain)*(1.-smoothstep(.044,.113,abs(gp.x)));
      vec3 dye=jacket*(.079+grain*2.53);
      float stripe=min(1.,safety)*(1.-smoothstep(.011,.014,abs(gp.y-1.165)));
      if(safety>1.5){
        shirt=0.;
        dye=vec3(.88,1.,.034)*(.57+grain);
        stripe=max(stripe,1.-smoothstep(.018,.027,min(abs(gp.y-1.26),abs(abs(gp.x)-.12)+max(0.,1.26-gp.y))));
      }
      dye=mix(dye,vec3(.74,.85,.72)*(.59+grain),stripe);
      diffuseColor.rgb=mix(diffuseColor.rgb,dye,cloth*uniformMix*(1.-shirt));
      // Project an identity badge in the bind pose so it bends with the jacket.
      vec2 posCard=abs(gp.xy-vec2(.104,1.336));
      vec2 edge=vec2(.044,.029)-posCard;
      float plate=smoothstep(-.003,.002,min(edge.x,edge.y))*step(.04,gp.z)*step(.8,uniformMix);
      vec3 card=gp.y>1.349?vec3(.83,.43,.075):vec3(.85,.89,.87);
      if(length((gp.xy-vec2(.08,1.329))*vec2(1.,.72))<.012)card=vec3(.11,.19,.24);
      if(gp.x>.1&&gp.x<.141&&abs(gp.y-1.33)<.003)card=vec3(.13);
      diffuseColor.rgb=mix(diffuseColor.rgb,card,plate);`).replace('#include <opaque_fragment>',`
      outgoingLight+=diffuseColor.rgb*vec3(1.,.935,.832)*${night?'.33':'.16'};
      #include <opaque_fragment>`)
  }
  return mat
}

function pose(r,p,time){
  const {model,hips,torso,head,limbs}=r
  const sitting=p.role==='seated',cleaner=p.role==='cleaner'
  const t=time+p.index*2.18,scale=model.scale.y
  const look=p.route||sitting?0:.5+.5*Math.sin(t*.52)
  const phase=p.route?(time*p.route[5]+p.index)*tau/(1.48*scale):0
  const swing=Math.sin(phase),breath=Math.sin(1.92*t)
  const lift=sitting?.47/scale+.099:.934-.046*swing*swing
  hips.position.set(.012*(p.route?Math.cos(phase):Math.sin(.79*t)),lift,-.037)
  hips.rotation.set(0,-.09*swing,0)
  torso.position.y=.124+.003*breath
  torso.rotation.set((sitting?.039:p.route?.067:.014)+.009*breath+.036*look,.162*swing-.079*look,.012*Math.sin(t))
  head.rotation.set(.025+.024*breath+(sitting?.13:0)+look*.158,.185*Math.sin(t*.713)-swing*.08,.024*breath)
  for(const {s,thigh,knee,ankle,arm,elbow} of limbs){
    const step=s*swing
    const bend=p.route?.56*Math.max(0,s*Math.cos(phase)):0
    const pitch=sitting?Math.atan2(.011,.434)-Math.acos((lift-.085-Math.hypot(.415,.026))/Math.hypot(.434,.011)):
      -.37*step-.46*bend
    thigh.rotation.set(pitch,0,0)
    knee.rotation.set(sitting?Math.atan2(-.026,.415)-pitch:bend,0,0)
    ankle.rotation.set(-(pitch+knee.rotation.x)*(sitting?1:.79),0,0)
    const luggage=s<0&&p.bag
    arm.rotation.set(sitting?-.14:cleaner?-.364:luggage?.19:.147*step+.019,0,
      luggage?-.109:cleaner?-.035*s:s*.03)
    elbow.rotation.set(sitting?-1.066:cleaner?-.608:luggage?-.078:-.11-.082*Math.max(0,-step)-look*(s===1?.44:.198),0,0)
  }
}

// A single set of instance buffers serves all three floors. Accessories
// and shadow stamps use the actor's unscaled frame; wrist offsets from the
// skinned model already include the individual actor's scale.
function accessories(root,disc){
  const paint=new T.MeshStandardMaterial({roughness:.51,metalness:.2})
  function batch(name,geo,mat,count){
    const mesh=new T.InstancedMesh(geo,mat,count)
    mesh.name=name
    mesh.frustumCulled=false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    root.add(mesh)
    return mesh
  }
  const kit=batch('Terminal luggage and housekeeping',rounded(1,1,1,.128),paint,limit*32)
  const rubber=batch('Spinner wheels',new T.CylinderGeometry(.5,.5,1,10).rotateZ(pi/2),paint,limit*4)
  const shade=batch('Terminal contacts',new T.PlaneGeometry().rotateX(-pi/2),new T.MeshBasicMaterial({
    map:disc,color:0x0b1421,transparent:true,opacity:.67,depthWrite:false}),limit*3)
  const frame=new T.Matrix4(),part=new T.Matrix4(),tint=new T.Color(),v=new T.Vector3()
  const dark=0x24282d,steel=0xc6c8cb
  function draw(batch,x,y,z,w,h,d,c,shear=0,tilt=0){
    const i=batch.count++
    part.set(w,shear,0,x,0,h,0,y,0,tilt,d,z,0,0,0,1).premultiply(frame)
    batch.setMatrixAt(i,part)
    if(c!==undefined)batch.setColorAt(i,tint.setHex(c))
  }
  const box=(...args)=>draw(kit,...args)
  function roller(x,z,w,r){draw(rubber,x,r,z,w,r*2,r*2,0x171a1f)}
  function luggage(hand,col){
    const x=-.411,z=-.144
    box(x,.312,z,.219,.489,.343,col)
    box(x,.315,z,.022,.496,.347,dark)
    for(const s of [-1,1]){
      for(let i=-2;i<=2;i++)box(x+s*.109,.311,z+i*.056,.012,.368,.021,col)
      for(const end of [-1,1])roller(x+s*.064,z+end*.12,.042,.036)
      // Twin telescoping rails have fixed lower sockets and a shared grip.
      box((x+hand.x)/2,(.554+hand.y)/2,(z+hand.z)/2+s*.057,.017,hand.y-.554,.016,
        steel,hand.x-x,hand.z-z)
    }
    box(hand.x,hand.y,hand.z,.034,.034,.169,dark)
    box(x-.115,.471,z-.085,.009,.074,.058,0xffebbd)
    draw(shade,x,.013,z,.59,1,.705)
  }
  function cart(limbs){
    const aqua=0x187a75,warning=0xf1b947
    box(0,.151,.859,.643,.097,.866,dark)
    box(0,.469,.852,.575,.594,.685,aqua)
    box(0,.768,.852,.599,.055,.735,dark)
    box(0,.53,1.198,.346,.201,.025,warning)
    for(const s of [-1,1]){
      for(const j of [-1,1])roller(s*.24,.86+j*.306,.053,.062)
      box(.283*s,.507,.836,.041,.574,.596,warning)
      box(.19*s,.861,.901,.152,.153,.257,0xe9ebdb)
      box(.19*s,.966,.922,.071,.073,.074,aqua)
      box(.19*s,.995,.885,.092,.035,.147,dark)
    }
    const left=limbs[0].hand,right=limbs[1].hand
    for(const p of [left,right])
      box(p.x,(p.y+.48)/2,(p.z+.55)/2,.033,p.y-.48,.035,steel,0,p.z-.55)
    // Fit a crossbar through the two current hand positions.
    v.lerpVectors(left,right,.5)
    const i=kit.count++
    part.set(right.x-left.x,.0,0,v.x,right.y-left.y,.038,0,v.y,
      right.z-left.z,0,.038,v.z,0,0,0,1).premultiply(frame)
    kit.setMatrixAt(i,part)
    kit.setColorAt(i,tint.setHex(dark))
    draw(shade,0,.013,.88,.96,1,1.302)
  }
  const toBody=new T.Matrix4()
  function actor(r,p,source){
    const {model,limbs}=r
    frame.makeRotationY(p.yaw).setPosition(model.position)
    model.updateMatrixWorld(true)
    toBody.copy(model.matrixWorld).invert()
    for(const {s,ankle,elbow,hand} of limbs){
      v.set(0,-.085,.081).applyMatrix4(ankle.matrixWorld).applyMatrix4(toBody).multiplyScalar(model.scale.y)
      const contact=1-.73*smooth(v.y,.004,.111)
      draw(shade,v.x,.012,v.z,.258*contact,1,.408*contact)
      if(p.bag||p.role==='cleaner')
        hand.copy(s===-1?source.hand:source.scanHand).applyMatrix4(elbow.matrixWorld).applyMatrix4(toBody).multiplyScalar(model.scale.y)
    }
    if(p.bag)luggage(limbs[0].hand,bags[p.index%bags.length])
    if(p.role==='cleaner')cart(limbs)
  }
  return {
    actor,
    onDispose(fn){paint.addEventListener('dispose',fn)},
    reset(){kit.count=rubber.count=shade.count=0},
    finish(){
      for(const pool of [kit,rubber,shade]){
        pool.visible=pool.count>0
        // Each active prefix is rewritten from zero, including after a floor
        // change. Do not stream unused luggage slots or queue stale ranges.
        for(const attr of [pool.instanceMatrix,pool.instanceColor]){
          if(!attr)continue
          attr.clearUpdateRanges()
          if(!pool.visible)continue
          attr.addUpdateRange(0,pool.count*attr.itemSize)
          attr.needsUpdate=true
        }
      }
    }
  }
}

export function terminalPeople(parent,sources,disc,a){
  const root=group(parent),crowd=population(),gear=accessories(root,disc)
  root.name='Concourse people'
  root.visible=false
  const actors=Array.from({length:limit},()=>rig(root,sources[0].model))
  const clothes=sources.map(()=>new Map())
  // Material variants not currently on display must also be released.
  gear.onDispose(()=>{
    const attached=new Set(actors.concat(drivers).map(r=>r.model.material))
    for(const palette of clothes)for(const mat of palette.values())if(!attached.has(mat))mat.dispose()
  })
  const nearby=[],drivers=Array.from({length:6},()=>rig(root,sources[0].model))
  for(const {model} of drivers){model.name='Road driver';model.visible=false}
  return (w,level,cars=[])=>{
    root.visible=!!crowd[level]&&!w.airborne
    if(!root.visible)return
    const time=w.time??a?.time??0,x=w.x+12,d=-92-w.z
    nearby.length=0
    for(const p of crowd[level]){
      if(p.route)circuit(p,time)
      const range=Math.hypot(x-p.x,d-p.d)
      if(range>36||range<(w.first?.69:.43))continue
      if(w.first&&range>5&&Number.isFinite(w.yaw)&&
        Math.sin(w.yaw)*(p.x-x)+Math.cos(w.yaw)*(p.d-d)<-range*.21)continue
      const staffed=p.role==='agent'||p.role==='security'
      p.score=range*(staffed?.79:1)
      nearby.push(p)
    }
    nearby.sort((a,b)=>a.score-b.score)
    gear.reset()
    for(let i=0;i<limit;i++){
      const actor=actors[i],model=actor.model,p=nearby[i]
      model.visible=!!p
      if(!p)continue
      const source=sources[p.id],key=p.role==='agent'||p.role==='security'||p.role==='cleaner'?p.role:p.index%coats.length
      const palette=clothes[p.id]
      if(!palette.has(key))palette.set(key,garment(source.model.material,p.role,coats[p.index%coats.length],a?.wet))
      model.geometry=source.model.geometry
      model.material=palette.get(key)
      model.name='Terminal '+p.role
      model.position.set(p.x,levels[level],-p.d)
      model.scale.setScalar(sizes[p.id]+.012*((p.index%3)-1))
      model.rotation.set(0,p.yaw,0)
      pose(actor,p,time)
      gear.actor(actor,p,source)
    }
    gear.finish()
    const close=[]
    if(d>80)for(const car of cars){
      const at=motion(car,time),distance=Math.hypot(x-at.u,d-car.d)
      if(distance<21&&Math.abs(at.u)<65)close.push({at,car,distance})
    }
    close.sort((a,b)=>a.distance-b.distance)
    for(const [i,actor] of drivers.entries()){
      const model=actor.model
      model.visible=!!close[i]
      if(!model.visible)continue
      const {at,car}=close[i],id=[1,4,2,7,0,6][car.index%6]
      const source=sources[id],palette=clothes[id]
      if(!palette.has('driver'))palette.set('driver',garment(source.model.material,'driver',0x1d2731,a?.wet))
      model.geometry=source.model.geometry
      model.material=palette.get('driver')
      model.position.set(at.u+.178,levels[level]+at.y,-car.d+.394)
      model.rotation.set(0,pi/2,0)
      model.scale.setScalar(car.wagon?.87:.825)
      pose(actor,{role:'seated',index:car.index},time)
      actor.head.rotation.x-=.13
      // A car seat lifts the knees and angles the shins toward the
      // pedal box. The upright lounge pose puts the shoes below the chassis.
      for(const {thigh,knee,ankle,arm,elbow,s} of actor.limbs){
        thigh.rotation.x=-1.765
        knee.rotation.x=1.048
        ankle.rotation.x=.57
        arm.rotation.set(-1.035,0,-s*.195)
        elbow.rotation.x=-1.065
      }
    }
  }
}

// Share the gate's geometry and maps. Each stand actor owns its pose and
// material, so walking on the apron does not animate a boarding clone.
export function standActor(parent,sources,index,night,driver=false){
  const id=driver?7:index%7,source=sources[id].model
  const actor=rig(parent,source),{model,limbs,hips}=actor
  const scale=driver?.93:sizes[id]
  model.scale.setScalar(scale)
  model.material=garment(source.material,driver?'agent':'walking',coats[(index*3)%7],night)
  model.visible=false
  if(driver){
    model.visible=true
    const seat=driver===true?[5.38,.58,.61,pi/2]:driver
    model.position.set(...seat.slice(0,3))
    model.rotation.y=seat[3]
    pose(actor,{role:'seated',index:0},0)
    actor.head.rotation.x-=.14
    for(const {thigh,knee,ankle,arm,elbow,s} of limbs){
      thigh.rotation.x=-1.66
      knee.rotation.x=1.32
      ankle.rotation.x=.34
      arm.rotation.set(-.79,0,-s*.14)
      elbow.rotation.x=-.89
    }
    return
  }
  return (p,x,time)=>{
    model.visible=!!p
    if(!p)return
    model.position.set(x,p.y,p.z)
    model.rotation.y=p.yaw??0
    pose(actor,{index,role:'waiting'},time)
    const moving=p.motion??1
    const swing=moving*Math.sin(p.phase)
    hips.position.set(0,.934-.042*swing*swing,-.037)
    actor.torso.rotation.x=p.step===undefined?.05:.11
    for(const {s,thigh,knee,ankle,arm,elbow} of limbs){
      const foot=p.feet[s>0?1:0]
      // Two-link solve in the sagittal plane. Keep the shoe level while
      // the pelvis drops from one stair tread to the next.
      const dy=hips.position.y-.085-(foot.y-p.y)/scale
      const dz=(foot.z-p.z)/scale
      const angle=Math.atan2(dz,dy)
      const length=T.MathUtils.clamp(Math.hypot(dy,dz),.14,.849)
      const bend=Math.acos((length*length-.434**2-.415**2)/(2*.434*.415))
      const pitch=-angle-Math.atan2(.415*Math.sin(bend),.434+.415*Math.cos(bend))
      thigh.rotation.x=pitch
      knee.rotation.x=bend
      ankle.rotation.x=-pitch-bend
      arm.rotation.x=.24*s*swing
      elbow.rotation.x=-.18-.1*Math.max(0,-s*swing)
    }
  }
}

// Reuse the terminal skeleton and reflective workwear. The last stride
// ends beside the outboard nose tyre before the handler kneels.
export function rampAgent(parent,sources,night){
  const source=sources[7].model,r=rig(parent,source),{model,hips,torso,limbs}=r
  model.material=garment(source.material,'ramp',0,night)
  model.castShadow=true
  return (seconds,x,z,heading,walk,bend)=>{
    model.position.set(x,0,z)
    model.rotation.y=heading
    pose(r,{index:0,role:'agent',route:[0,0,0,0,0,1]},walk)
    hips.position.y-=bend*.31
    torso.rotation.x+=bend*1.01
    for(const {arm,elbow,knee,thigh,ankle} of limbs){
      thigh.rotation.x-=bend*.88
      knee.rotation.x+=bend*1.66
      ankle.rotation.x-=bend*.78
      arm.rotation.x-=bend*1.04
      elbow.rotation.x-=bend*.35
    }
    r.head.rotation.y=.12*Math.sin(seconds)
  }
}
