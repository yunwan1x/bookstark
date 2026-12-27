import * as T from 'three'
import {box,group,mesh} from './primitives.js'
import {mat,attach,base} from './deck-parts.js'
import {weld} from './airframe-geometry.js'

// Locations on the same 1672 x 941 reference used to project the cockpit.
// A tilted pane foreshortens the vertical component of the arm's rotation.
const views=[
  [[867,445,145,592,.73],[1324,427,91,468,.74]],
  [[750,346,113,492,.42],[909,346,113,492,.42]]
]
const park=.036,travel=1.41,samples=160,dryTime=2.4
const strokes=[0,.69,.73,.415]
const drives=new WeakMap(),applied=new WeakMap()
function motor(){
  const wiped=new Float64Array(samples)
  wiped.fill(-Infinity)
  return {phase:0,wait:0,wiped,angle:park,mode:0}
}
const angleAt=t=>park+travel*(.5-.5*Math.cos(t*Math.PI))
// Inverse of angleAt at each sample boundary. Date the trailing edge
// of the blade even when a single frame spans an entire return stroke.
const crossing=Float64Array.from({length:samples+1},(_,i)=>Math.acos(1-2*i/samples)/Math.PI)
function wipe(m,a,b,time,stroke){
  const first=Math.max(0,Math.floor((Math.min(a,b)-park)/travel*samples)-1)
  const last=Math.min(samples-1,Math.floor((Math.max(a,b)-park)/travel*samples)+1)
  for(let i=first;i<=last;i++){
    const phase=b>=a?crossing[Math.min(i+2,samples)]:2-crossing[Math.max(i-1,0)]
    m.wiped[i]=time-Math.max(0,m.phase-phase)*stroke
  }
}
function advance(m,mode,powered,dt,time){
  if(!powered)return
  if(mode!==1)m.wait=0
  if(!mode&&!m.phase){m.mode=0;return}
  const stroke=strokes[mode||m.mode]||strokes[2]
  // Keep the mechanical return cam engaged after switching off mid-stroke.
  // Jump over old cycles on re-entering the cockpit after a long flight.
  const period=2*stroke+(mode===1?3.45:0)
  if(mode&&dt>period+dryTime)dt-=Math.floor((dt-dryTime)/period)*period
  if(mode)m.mode=mode
  while(dt>0){
    if(m.wait){
      const idle=Math.min(m.wait,dt)
      m.wait-=idle;dt-=idle
      if(!dt)break
    }
    const end=m.phase<1?1:2
    const duration=Math.min((end-m.phase)*stroke,dt)
    const before=m.angle
    m.phase=Math.min(end,m.phase+duration/stroke)
    if(end-m.phase<1e-9)m.phase=end
    m.angle=angleAt(m.phase)
    dt-=duration
    wipe(m,before,m.angle,time-dt,stroke)
    if(m.phase===2){
      m.phase=0
      if(!mode){m.mode=0;break}
      if(mode===1)m.wait=3.45
    }
  }
}

// Both cameras, both rain layers and the hardware share one drive clock.
// Several renders at one paused instant must never advance a motor twice.
function motion(a){
  const t=a.time
  let state=drives.get(a)
  if(!state||state.time>t){
    state={time:t,motors:[motor(),motor()]}
    drives.set(a,state)
  }
  const dt=t-state.time,sys=a.system
  if(dt>0)for(const [i,m] of state.motors.entries()){
    const mode=sys.instruments?.[i?'wiperR':'wiperL']||0
    advance(m,mode,sys.bus,dt,t)
  }
  state.time=t
  return state.motors
}

export function wipers(root,wide){
  const arms=views[+wide].map(([x,y,start,end,slope],i)=>{
    // Behind the sill and pillars, in front of the rain plane at z = -120.
    const post=attach(root,x,y,-103)
    post.scale.x*=i?1:-1
    post.scale.y*=slope
    const arm=group(post)
    const rubber=mat(0x12151a,.81),metal=mat(0x353a42,.46,.52),edge=mat(0x858c95,.32,.56)
    const size=wide?.78:1
    // Every crossbar uses local coordinates of the rotating assembly.
    // Its contact strip is centred at y=0, the same ray used by both
    // water masks. The control rod and articulated bridge sit above it.
    const span=(u,h,v,k,width,material,z=0)=>{
      const rise=(k-h)*size
      const rail=box(arm,material,(u+v)/2,(h+k)*size*.5,z,
        Math.hypot(v-u,rise),width*size,2*size)
      rail.rotation.z=Math.atan2(rise,v-u)
    }
    const pin=(u,v,r,finish,z)=>{
      mesh(arm,new T.CylinderGeometry(r*size,r*size,2.5,12),finish,u,v*size,z).rotation.x=Math.PI/2
    }
    const length=end-start,middle=start+length*.49
    span(start,0,end,0,6.1,rubber)
    span(start+2,2.7,end-2,2.7,2.4,metal,.9)
    span(0,7,middle*.36,20,10.5,metal,2)
    span(middle*.36,20,middle,11,8.1,metal,2)
    span(0,11,middle*.36,24,1.85,edge,3)
    span(middle*.36,24,middle,14,1.45,edge,3)
    span(0,-3,middle*.35,7,4.4,rubber,1)
    span(middle*.35,7,middle,4,3.7,rubber,1)
    for(const sign of [-1,1]){
      const knuckle=middle+sign*length*.242
      span(middle,11,knuckle,7,4.8,metal,1.5)
      span(middle,13,knuckle,9,1.35,edge,2.65)
      for(const q of [.087,.434]){
        const foot=middle+sign*length*q
        span(knuckle,7,foot,2.1,3.45,metal,1.1)
        span(foot-4,2,foot+4,2,6,rubber,2)
      }
      pin(knuckle,7,3.8,edge,3.3)
    }
    span(middle,3,middle,13,14,metal,3)
    pin(0,0,15.4,rubber,2)
    pin(0,0,9.3,metal,3.6)
    pin(0,0,5.2,edge,5.1)
    pin(middle,9,5.4,edge,5)
    pin(middle,9,2.5,rubber,6.5)
    weld(arm)
    arm.name=i?'Right windshield wiper':'Left windshield wiper'
    return arm
  })
  return a=>motion(a).forEach((m,i)=>{arms[i].rotation.z=m.angle})
}

// Trim only the original photographed blades; the overview already has
// transparent windshield apertures. Preserve the centre pillar and glareshield.
export function clearParkedWipers(shell,wide){
  if(wide)return
  const before=shell.onBeforeCompile,id=shell.customProgramCacheKey()
  shell.customProgramCacheKey=()=>id+'-clear-parked'
  shell.onBeforeCompile=shader=>{
    before.call(shell,shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
      vec2 panePx=vec2(vMapUv.x*1672.,(1.-vMapUv.y)*941.);
      float x=panePx.x,y=panePx.y;
      if(y>392.&&(
        (x>262.&&x<887.&&y<442.+max(0.,378.-x)*.155)||
        (x>1048.&&x<1170.&&y<424.)||
        (x>1339.&&y<423.&&y>422.-(x-1339.)*1.20))) discard;
      #include <alphatest_fragment>`)
  }
}

const scale=(base+120)/base
// After the blade passes, first a clear strip, then small deposits
// coalescing into visible beads. A faster airstream brings fresh rain.
function recovery(m,index,time,pressure=0,delay=0){
  const age=time-m.wiped[index]
  const duration=dryTime*(1-.27*pressure/(pressure+3600))
  const t=Math.min(1,Math.max(0,(age-delay)/(duration-delay)))
  return t*t*(3-2*t)
}
export function sweepRain(a,wide,paths){
  const motors=motion(a),beads=paths.beads
  let cache=applied.get(paths)
  if(!cache||cache.aircraft!==a){
    cache={aircraft:a,original:new Float32Array(beads.length/4)}
    applied.set(paths,cache)
  }
  // rainPaths can also rebuild bead opacity while paused, for instance
  // when the landing lights are turned on. Keep the new unmasked values.
  const pressure=a.air?.q,lit=!!(a.system.bus&&a.system.landing)
  const same=cache.time===a.time&&cache.pressure===pressure&&cache.lit===lit
  if(same&&cache.wide===wide)return false
  cache.time=a.time;cache.wide=wide;cache.pressure=pressure;cache.lit=lit
  for(let k=0;k<beads.length;k+=4){
    if(same)beads[k+3]=cache.original[k/4]
    else cache.original[k/4]=beads[k+3]
    const px=836+beads[k]/scale,py=470.5-(beads[k+1]+215)/scale
    for(const [i,[x,y,lo,hi,slope]] of views[+wide].entries()){
      const dx=(px-x)*(i?1:-1),dy=(y-py)/slope,radius=Math.hypot(dx,dy)
      if(radius<lo||radius>hi)continue
      const u=(Math.atan2(dy,dx)-park)/travel
      // Float32 bead coordinates can round a boundary point past 1.
      if(u>=-1e-6&&u<=1+1e-6){
        const n=Math.min(samples-1,Math.max(0,Math.floor(u*samples)))
        const delay=.08+.29*(beads[k+2]*4.73%1)
        beads[k+3]*=recovery(motors[i],n,a.time,pressure,delay)
      }
    }
  }
  return true
}

// The same recent sweep history attenuates the fine, static rain texture.
// A 160 x 2 strip stores seconds since the blade last visited each azimuth.
export function rainSweepFilm(material){
  const pixels=new Uint8Array(samples*2).fill(255)
  const trail=new T.DataTexture(pixels,samples,2,T.RedFormat)
  trail.minFilter=trail.magFilter=T.LinearFilter
  trail.needsUpdate=true
  material.userData.textures=[...(material.userData.textures||[]),trail]
  const pivots=[new T.Vector4(),new T.Vector4()],flatten=new T.Vector2()
  const before=material.onBeforeCompile
  material.onBeforeCompile=shader=>{
    before.call(material,shader)
    shader.uniforms.sweepMask={value:trail}
    shader.uniforms.wiperPivots={value:pivots}
    shader.uniforms.wiperSlope={value:flatten}
    shader.fragmentShader='uniform sampler2D sweepMask; uniform vec4 wiperPivots[2]; uniform vec2 wiperSlope;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 glassPx=vec2(836.,470.5)-vec2((.5-vMapUv.x)*2090.,(vMapUv.y-.5)*1930.+215.)/${scale};
      for(int i=0;i<2;i++){
        vec4 hinge=wiperPivots[i];
        vec2 ray=(glassPx-hinge.xy)*vec2(i==0?-1.:1.,-1./wiperSlope[i]);
        float u=(atan(ray.y,ray.x)-${park})/${travel};
        float r=length(ray);
        if(u>=0.&&u<=1.&&r>=hinge.z&&r<=hinge.w){
          float amount=texture2D(sweepMask,vec2(u,i==0?.25:.75)).r;
          // Preferential wetting along the blade leaves fine arcs which
          // fade into the underlying texture as fresh droplets collect.
          float ribs=.5+.27*sin(.29*r+sin(6.*u))+.23*sin(.103*r+u*2.);
          float film=clamp(amount+(ribs-.5)*amount*(1.-amount)*1.24,0.,1.);
          float contact=smoothstep(0.,4.,min(r-hinge.z,hinge.w-r));
          float trail=contact*(1.-film);
          float trace=pow(max(0.,ribs),6.)*trail*.034;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.18,.24),trail*.38);
          diffuseColor.a=diffuseColor.a*(1.-trail*.98)+trace;
        }
      }`)
  }
  return (a,wide)=>{
    const motors=motion(a)
    let changed=false
    for(const [i,[x,y,lo,hi,slope]] of views[+wide].entries()){
      pivots[i].set(x,y,lo,hi)
      flatten.setComponent(i,slope)
      for(let j=0;j<samples;j++){
        const k=i*samples+j,value=Math.round(255*recovery(motors[i],j,a.time,a.air?.q))
        if(value!==pixels[k]){pixels[k]=value;changed=true}
      }
    }
    if(changed)trail.needsUpdate=true
  }
}
