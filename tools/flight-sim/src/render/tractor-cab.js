import * as T from 'three'
import {holdZ,trainOffset} from '../sim/player-turn.js'
import {mesh,attenuateGlow} from './primitives.js'
import {cylinders} from './ramp-parts.js'

// Front pane basis in tractor coordinates. Distances are measured on the
// tilted laminate, keeping the rubber lips just outside the glass.
const rise=.996,run=.197,length=Math.hypot(rise,run)
const park=-.125,limit=.784,stroke=1.54,cycle=3.18
const pivot=.683,base=.026,inner=.207,outer=.898
export const lampX=-2.276,lampY=.7955,lampZ=.682

export function tugState(time,wet){
  // Use the same trajectory as the bogies. Sampling both sides makes a
  // paused replay or a direct seek identical to continuous play.
  const half=.06
  const speed=(trainOffset({seconds:time+half})-trainOffset({seconds:time-half}))/(2*half)
  const reverse=T.MathUtils.smoothstep(speed,0,.19)
  const phase=wet?time%cycle:0
  const angle=park+(limit-park)*.5*(1-Math.cos(2*Math.PI*Math.min(1,phase/stroke)))
  return {reverse,phase,angle}
}

export function blades(angle){
  const parts=[]
  for(const k of [-1,1]){
    const point=(r,depth)=>{
      const y=base+r*Math.cos(angle)
      return [-2.146+(run*y-rise*depth)/length,1.107+(rise*y+run*depth)/length,
        k*(pivot-r*Math.sin(angle))]
    }
    parts.push([point(0,.038),point(.553,.032),.019,0x26313a],
      [point(.442,.022),point(.67,.022),.032,0x1a2126],
      [point(inner,.011),point(outer,.011),.021,0x11161a])
  }
  return parts
}

// Repose the last six cylinders in the existing rail batch. No new draws.
export function bladeDrive(batch,start){
  const frame=new T.Object3D(),up=new T.Vector3(0,1,0),a=new T.Vector3(),b=new T.Vector3()
  let last=park
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return angle=>{
    if(angle===last)return
    last=angle
    for(const [i,[from,to,d]] of blades(angle).entries()){
      a.fromArray(from)
      b.fromArray(to)
      frame.position.lerpVectors(a,b,.5)
      frame.scale.set(d,a.distanceTo(b),d)
      frame.quaternion.setFromUnitVectors(up,b.sub(a).normalize())
      frame.updateMatrix()
      batch.setMatrixAt(start+i,frame.matrix)
    }
    batch.instanceMatrix.needsUpdate=true
  }
}

const film=`
  // Invert the powered swing to find the time since this point was last
  // swept. Side and rear panes never enter either blade's swept arc.
  float load=1.;
  if(cabNormal.x<-.9&&cabPoint.x< -1.8){
    vec2 arm=vec2(${pivot}-abs(cabPoint.z),t*${length}-${base});
    float angle=atan(arm.x,arm.y);
    float arc=smoothstep(${park-.013},${park+.013},angle)*(1.-smoothstep(${limit-.013},${limit+.013},angle));
    float radius=length(arm);
    arc*=smoothstep(${inner-.009},${inner+.009},radius)*(1.-smoothstep(${outer-.009},${outer+.009},radius));
    float fraction=clamp((angle-(${park}))/${limit-park},0.,1.);
    float outTime=acos(1.-2.*fraction)*${stroke/(2*Math.PI)};
    float backTime=${stroke}-outTime;
    float age=bladePhase-(bladePhase>=backTime?backTime:bladePhase>=outTime?outTime:backTime-${cycle});
    load=mix(1.,.05+.78*smoothstep(.08,2.4,age),arc);
  }
  vec2 dropUV=metres*vec2(17.,13.);
  vec2 tile=floor(dropUV);
  vec3 seed=fract(vec3(tile.xyx)*vec3(.1031,.1030,.0973));
  seed+=dot(seed,seed.yzx+33.33);
  seed=fract((seed.xxy+seed.yzz)*seed.zyx);
  vec2 d=(fract(dropUV)-.5-.54*(seed.xy-.5))/vec2(17.,13.);
  float radius=.0015+.0078*seed.z*seed.z;
  float drop=clamp(.5+(radius-length(d*vec2(1.24,.82)))/pixel,0.,min(1.,1.55*radius/pixel));
  float trail=(1.-smoothstep(.001,.002+pixel,abs(d.x)))*smoothstep(.0,.004,d.y)*(1.-smoothstep(.006,.019,d.y));
  float wet=load*(1.-smoothstep(.017,.05,pixel));
  float glint=wet*drop*(.18+.82*smoothstep(-.009,.004,-d.y+.26*d.x));
  outgoingLight=outgoingLight*(1.-wet*(.22*drop+.14*trail))+vec3(.32,.374,.438)*glint;
  diffuseColor.a+=wet*(.22*drop+.07*trail);
`

export function cabGlass(wet,station,phase){
  const mat=new T.MeshPhysicalMaterial({color:0x324b5c,roughness:wet?.148:.103,clearcoat:.55,
    clearcoatRoughness:.13,transparent:true,depthWrite:false,side:T.DoubleSide})
  mat.forceSinglePass=true
  mat.customProgramCacheKey=()=>wet?'tractor-pane-wet':'tractor-pane'
  mat.onBeforeCompile=shader=>{
    shader.uniforms.cabStation=station
    shader.uniforms.bladePhase=phase
    const vary='varying vec3 cabPoint,cabNormal,cabEye;\n'
    shader.vertexShader=vary+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      cabPoint=position;
      cabNormal=normal;
      cabEye=-mvPosition.xyz*mat3(modelViewMatrix);`)
    shader.fragmentShader=vary+'uniform vec2 cabStation; uniform float bladePhase;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
      float t=(cabPoint.y-1.107)/.996;
      bool end=abs(cabNormal.x)>.9;
      vec2 metres=vec2(end?cabPoint.z:cabPoint.x,cabPoint.y);
      float pixel=max(.0003,max(length(dFdx(metres)),length(dFdy(metres))));
      float lateral=end?mix(.916,.857,t)-abs(cabPoint.z):min(cabPoint.x+2.146-.197*t,-.302-cabPoint.x);
      float edge=min(lateral,min(t,1.-t));
      float seal=1.-smoothstep(.017,.047+pixel*.5,edge);
      vec3 eye=normalize(cabEye);
      vec3 ray=reflect(-eye,normalize(cabNormal));
      float grazing=pow(1.-abs(dot(eye,cabNormal)),3.);
      // The aircraft sits to the right of the service lane. A soft angular
      // mask approximates the shared lower-fuselage envelope of the two
      // models, tapering toward the radome as the tug leaves the stand.
      float reach=(cabStation.y-cabPoint.z)/max(.04,ray.z);
      float longitudinal=cabStation.x+cabPoint.x+reach*ray.x;
      float shell=smoothstep(-38.,-29.,longitudinal);
      float y=cabPoint.y+reach*ray.y;
      float blocked=smoothstep(.1,.32,ray.z)*shell*(1.-smoothstep(2.9,3.8,abs(y-5.7)));
      #if NUM_HEMI_LIGHTS > 0
        vec3 sky=mix(hemisphereLights[0].groundColor,hemisphereLights[0].skyColor,smoothstep(-.11,.29,ray.y));
        outgoingLight=(outgoingLight*.74+sky*(.109+.22*grazing))*(1.-.77*blocked);
      #endif
      diffuseColor.a=.31+.32*grazing;
      ${wet?film:''}
      outgoingLight=mix(outgoingLight,vec3(.009,.013,.016),seal);
      diffuseColor.a=mix(diffuseColor.a,.93,seal);
      #include <opaque_fragment>`)
  }
  return mat
}

// The atlas contains both lamp assemblies. Restrict emission to the
// projector lens, the red tail strip and the white reversing section.
export function lampLenses(map,night,reverse){
  const mat=new T.MeshStandardMaterial({map,roughness:.19,metalness:.17,side:T.DoubleSide})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.tugNight={value:+night}
    shader.uniforms.tugReverse=reverse
    shader.fragmentShader='uniform float tugNight,tugReverse;\n'+shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',`
      vec2 px=vec2(vMapUv.x,1.-vMapUv.y)*1254.;
      float lens=length((px-vec2(789.,173.))/vec2(77.,73.));
      float core=(1.-smoothstep(.51,1.,lens))*(.51+3.6*exp(-4.*lens*lens));
      float tail=step(326.,px.y)*(1.-smoothstep(989.,1024.,px.x));
      float work=smoothstep(1010.,1057.,px.x)*(1.-smoothstep(1194.,1226.,px.x))
        *smoothstep(443.,467.,px.y)*(1.-smoothstep(525.,552.,px.y));
      totalEmissiveRadiance+=vec3(1.,.853,.65)*(core*tugNight+work*tugReverse*1.07)
        +tail*sampledDiffuseColor.rgb*vec3(1.6,.2,.13)*tugNight;`)
  }
  return mat
}

// Local dipped beams fall on the pavement only, outside the front bumper.
// Reuse the site's aggregate for breakup. No shadow light or new texture.
export function dippedBeams(root){
  let scene=root
  while(scene.parent)scene=scene.parent
  const aggregate=scene.userData.aggregate
  const mat=new T.MeshBasicMaterial({color:0xffe5ba,opacity:.255,transparent:true,depthWrite:false,
    toneMapped:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetUnits:-5})
  mat.customProgramCacheKey=()=>aggregate?'tug-beams-grain':'tug-beams'
  mat.onBeforeCompile=shader=>{
    attenuateGlow(shader)
    shader.uniforms.tugGround={value:aggregate}
    const vary='varying vec2 beamUV,beamGround;\n'
    shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      beamUV=uv;
      beamGround=(modelMatrix*vec4(position,1.)).xz/18.;`)
    shader.fragmentShader=vary+'uniform sampler2D tugGround;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
      float ahead=11.*(1.-beamUV.x);
      float side=10.*(beamUV.y-.5);
      vec2 across=(side-vec2(-${lampZ},${lampZ}))/(.17+.272*ahead);
      float down=(${lampY}-.211*ahead)/(.154+.19*ahead);
      vec2 lobes=exp(-1.85*across*across-down*down);
      float cone=(lobes.x+lobes.y)*10./(5.+ahead*ahead);
      float grit=${aggregate?'texture2D(tugGround,beamGround).r':'.098'};
      diffuseColor.a*=cone*smoothstep(.29,1.13,ahead)*(1.-smoothstep(7.1,10.9,ahead))
        *clamp(.58+4.3*grit,.63,1.55);
      #include <opaque_fragment>`)
  }
  const face=mesh(root,new T.PlaneGeometry(11,10).rotateX(-Math.PI/2),mat,lampX-5.5,.019)
  face.name='Tractor low beams'
  return face
}

// A rotating reflector sweeps one lobe across the amber lens. The local
// roof response follows that lobe even when viewed from the opposite side.
export function warningBeacon(root,roof,wet){
  const bearing={value:new T.Vector2(1,0)}
  const cover=new T.MeshStandardMaterial({color:0xe18417,roughness:.27,metalness:.14})
  const section=[[0,-.065],[.093,-.065],[.099,-.059],[.099,-.045],[.087,-.039],
    [.081,.038],[.076,.052],[.066,.061],[.044,.066],[0,.068]]
  const lens=mesh(root,new T.LatheGeometry(section.map(([r,y])=>new T.Vector2(r,y)),24),cover,-.453,2.414)
  lens.name='Tractor amber beacon'
  function mount(shader){
    shader.uniforms.tugBearing=bearing
    shader.vertexShader='varying vec3 housing;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      housing=position;`)
    shader.fragmentShader='varying vec3 housing;uniform vec2 tugBearing;\n'+shader.fragmentShader
  }
  cover.onBeforeCompile=shader=>{
    mount(shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      vec2 radial=housing.xz/max(.001,length(housing.xz));
      float sweep=pow(max(0.,dot(radial,tugBearing)),13.);
      float flange=smoothstep(-.047,-.035,housing.y);
      diffuseColor.rgb=mix(vec3(.013,.016,.018),diffuseColor.rgb,flange);
      float band=exp(-650.*housing.y*housing.y);
      totalEmissiveRadiance+=vec3(1.,.22,.012)*flange*(.16+(.11+3.4*sweep)*band);`)
  }
  if(wet)roof.onBeforeCompile=shader=>{
    mount(shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 d=housing.xz-vec2(.696,0.);
      float radius=length(d);
      float lobe=pow(max(0.,dot(tugBearing,d/max(.001,radius))),6.);
      float spill=(.045+.32*lobe)*exp(-4.1*radius)*smoothstep(.019,.07,housing.y);
      outgoingLight+=vec3(1.,.254,.036)*spill;
      #include <opaque_fragment>`)
  }
  return time=>bearing.value.set(Math.cos(time*6.3),Math.sin(time*6.3))
}

export function cabEquipment(root,glass,lamps,gear,wet,rails){
  const station={value:new T.Vector2()},phase={value:0},reverse={value:0}
  const panes=mesh(root,glass.geometry(),cabGlass(wet,station,phase))
  panes.name='Tractor glazing'
  const lenses=mesh(root,lamps.geometry(),lampLenses(gear.map,wet,reverse))
  lenses.name='Tractor lamp clusters'
  if(wet)dippedBeams(root)
  const start=rails.length
  rails.push(...blades(park))
  const supports=cylinders(root,rails)
  supports.name='Tractor fittings and wipers'
  const drive=wet&&bladeDrive(supports,start)
  return (distance,time)=>{
    const state=tugState(time,wet)
    station.value.set(holdZ+distance+root.position.x,root.parent.position.x)
    phase.value=state.phase
    reverse.value=state.reverse
    if(drive)drive(state.angle)
    return state.reverse
  }
}
