import * as T from 'three'
import {box,group,mesh} from './primitives.js'
import {mat,attach,base,location} from './deck-parts.js'
import {weld} from './airframe-geometry.js'
import {park,travel,samples,motion,readDrive,recovery,sweepHistory} from './wiper-drive.js'

// Locations on the same 1672 x 941 reference used to project the cockpit.
// A tilted pane foreshortens the vertical component of the arm's rotation.
// Fit the spindle below the photographed lower rails. The Airbus shafts
// are slightly farther apart. The captain's close-up has the runway ahead
// at x=836. Keep its near and far centreline within the swept area even
// on tall screens. Adjust foreshortening with the sill height
// so the far end still reaches the header at full travel. These are screen
// coordinates for the two pilot stations, not aircraft dimensions.
const boeing=[
  [[930,506,145,592,.794],[1324,468,91,468,.82]],
  [[750,384,113,492,.444],[909,391,113,492,.453]]
]
const airbus=[
  [[918,513,145,592,.812],[1341,475,91,468,.846]],
  [[732,400,113,492,.462],[926,407,113,492,.477]]
]
const fit=(a,wide)=>(a.model==='a380'?airbus:boeing)[+wide]
const applied=new WeakMap()

export function wipers(root,wide){
  let view=boeing[+wide]
  const arms=view.map(([x,y,start,end,slope],i)=>{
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
  return a=>{
    const next=fit(a,wide)
    if(view!==next){
      view=next
      for(const [i,arm] of arms.entries()){
        const post=arm.parent
        // Cabin walk mode mounts the same linkage directly in metres.
        if(!post.matrixAutoUpdate)continue
        const [x,y,,,slope]=view[i]
        post.position.set(...location(x,y,-103))
        post.scale.y=post.scale.z*slope
      }
    }
    motion(a).forEach((m,i)=>{arms[i].rotation.z=m.angle})
  }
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
export function sweepRain(a,wide,paths){
  const drive=readDrive(a),{time,motors}=drive,beads=paths.beads
  let cache=applied.get(paths)
  if(!cache||cache.aircraft!==a){
    cache={aircraft:a,original:new Float32Array(beads.length/4)}
    applied.set(paths,cache)
  }
  // rainPaths can also rebuild bead opacity while paused, for instance
  // when the landing lights are turned on. Keep the new unmasked values.
  const pressure=a.air?.q,lit=!!(a.system.bus&&a.system.landing)
  const same=cache.time===a.time&&cache.pressure===pressure&&cache.lit===lit&&cache.revision===paths.revision
  if(same&&cache.wide===wide&&cache.model===a.model&&cache.drive===drive&&cache.wiperTime===time)return false
  cache.model=a.model;cache.drive=drive;cache.wiperTime=time;cache.revision=paths.revision
  cache.time=a.time;cache.wide=wide;cache.pressure=pressure;cache.lit=lit
  for(let k=0;k<beads.length;k+=4){
    if(same)beads[k+3]=cache.original[k/4]
    else cache.original[k/4]=beads[k+3]
    if(paths.swept){
      if(beads[k+3])beads[k+3]*=paths.swept(k,fit(a,wide),drive,pressure,scale)
      continue
    }
    // Static probes and legacy callers have no moving attachment path.
    const px=836+beads[k]/scale,py=470.5-(beads[k+1]+215)/scale
    for(const [i,[x,y,lo,hi,slope]] of fit(a,wide).entries()){
      const dx=(px-x)*(i?1:-1),dy=(y-py)/slope,radius=Math.hypot(dx,dy)
      if(radius<lo||radius>hi)continue
      const u=(Math.atan2(dy,dx)-park)/travel
      // Float32 bead coordinates can round a boundary point past 1.
      if(u>=-1e-6&&u<=1+1e-6){
        const n=Math.min(samples-1,Math.max(0,Math.floor(u*samples)))
        const delay=.08+.29*(beads[k+2]*4.73%1)
        beads[k+3]*=recovery(motors[i],n,drive,pressure,delay)
      }
    }
  }
  return true
}

// The same recent sweep history attenuates the fine, static rain texture.
// The strip stores water recovery since the blade last crossed each azimuth.
export function rainSweepFilm(material,source={paneSize:{value:new T.Vector2()},paneOutside:{value:null}}){
  const {trail,update}=sweepHistory(material)
  const passes=[new T.Vector3(),new T.Vector3()],shifts=[new T.Vector4(),new T.Vector4()]
  const pivots=[new T.Vector4(),new T.Vector4()],flatten=new T.Vector2()
  const before=material.onBeforeCompile
  material.onBeforeCompile=shader=>{
    before.call(material,shader)
    Object.assign(shader.uniforms,source)
    shader.uniforms.sweepMask={value:trail}
    shader.uniforms.wiperPivots={value:pivots}
    shader.uniforms.wiperSlope={value:flatten}
    shader.uniforms.wiperPasses={value:passes}
    shader.uniforms.wiperShift={value:shifts}
    shader.fragmentShader='uniform sampler2D paneOutside; uniform vec2 paneSize; uniform sampler2D sweepMask; uniform vec4 wiperPivots[2]; uniform vec2 wiperSlope; uniform vec3 wiperPasses[2]; uniform vec4 wiperShift[2];\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      // Translate the bead field only where the rubber actually passed.
      // A small fraction of attachment sites stay pinned to the coating.
      // Explicit derivatives avoid a blurred strip at the moving boundary.
      vec2 gradX=dFdx(vMapUv),gradY=dFdy(vMapUv);
      float wipe=0.;
      float wake=0.;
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
          float trace=pow(max(0.,ribs),6.)*trail*.037*opacity;
          // The ends of the rubber leave a broken line of displaced water.
          float rim=1.-smoothstep(.3,2.8,min(r-hinge.z,hinge.w-r));
          float fragments=.48+.34*sin(291.*u+sin(21.*u)*4.)+.18*sin(43.*u);
          trace+=rim*(1.-amount)*fragments*.31*opacity;
          vec3 stroke=wiperPasses[i];
          bool crossed=stroke.z<.5?u<stroke.y:u>stroke.y;
          if(stroke.x>0.||crossed){
            vec2 shift=crossed?wiperShift[i].zw:wiperShift[i].xy;
            // A damp strip left by a section of the rubber favours
            // coalescence along that arc. Bend the newly deposited field
            // into those strips, in glass coordinates. A rigid translation
            // moved whole constellations of highlights from stroke to stroke.
            vec2 radial=ray/max(1.,r)*vec2(i==0?-1.:1.,wiperSlope[i]);
            vec2 pull=radial*(ribs-.5)*.0022;
            vec4 bead=textureGrad(map,vMapUv+vec2(.48,.54)*shift+pull,gradX,gradY);
            // A few attachment sites survive the rubber. Blend their
            // coverage with the new water, not with the RGB of an empty
            // texel. A straight RGBA mix darkens a fresh highlight twice.
            // Retention is local to a few rough sites, not the same weak
            // ghost image laid under every new pass. The original field
            // keeps its position only at those attachment sites.
            float site=.5+.26*sin(.049*glassPx.x+.077*glassPx.y)+.24*sin(.121*glassPx.x-.055*glassPx.y);
            float adhesion=.63*smoothstep(.69,.94,site)*ribs;
            float fraction=contact*(1.-adhesion);
            float held=diffuseColor.a*(1.-fraction);
            // Combining the coverage of a residual lens with a fresh
            // contact keeps the footprint in [0,1] without clipping.
            float remnant=bead.a*(.14+.38*site*ribs);
            float footprint=bead.a+remnant*(1.-bead.a);
            float fresh=opacity*footprint*fraction;
            float coverage=held+fresh;
            diffuseColor=vec4((held*diffuseColor.rgb+fresh*diffuse*bead.rgb)/max(.00001,coverage),coverage);
            // Nucleation varies over the pane. Use the same glass-space
            // coordinate for every camera. Only new rain dose can move an
            // area through this growth curve, including while unpowered.
            // First collect water without forming a lens. Newly exposed
            // contacts need more incident dose than damp ones. A wet
            // contact is independent of the camera and video frame rate.
            float onset=clamp(1.-.64*site-.36*ribs,0.,1.);
            float growth=smoothstep(.27+.38*onset,.73+.27*onset,film);
            trail=contact*(1.-mix(film,growth,.88));
          }
          wipe=trail;
          wake=trace;
        }
      }
      // Screen-space slopes follow the deposited drops as the view moves.
      vec2 slope=vec2(dFdx(diffuseColor.a),dFdy(diffuseColor.a));
      if(paneSize.x>0.&&diffuseColor.a>.025){
        vec2 bend=slope*min(29.,paneSize.y*.03);
        vec3 field=sRGBTransferEOTF(texture2D(paneOutside,(gl_FragCoord.xy+bend)/paneSize)).rgb;
        diffuseColor.rgb+=field*(.22+min(.84,2.7*length(slope)));
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.18,.24),wipe*.38);
      diffuseColor.a=diffuseColor.a*(1.-wipe*.98)+wake;`)
  }
  return (a,wide)=>{
    const motors=motion(a)
    for(const [i,[x,y,lo,hi,slope]] of fit(a,wide).entries()){
      const {cycles=0,phase,angle}=motors[i]
      // Resolve the current and next fields in double precision. Wrapping
      // the cycle count at an integer period used to reset the pane to
      // untouched glass at 4096 cycles. Direction is independent of the
      // precision with which a long-running counter reaches the GPU.
      const returning=Number(phase>=1),pass=2*cycles+returning,offset=.37*i
      passes[i].set(pass,(angle-park)/travel,returning)
      shifts[i].set(
        (pass*.75487766+offset)%1-.5,(pass*.56984029+offset)%1-.5,
        ((pass+1)*.75487766+offset)%1-.5,((pass+1)*.56984029+offset)%1-.5)
      pivots[i].set(x,y,lo,hi)
      flatten.setComponent(i,slope)
    }
    update(a)
  }
}
