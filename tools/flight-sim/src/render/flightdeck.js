import {glassDrift} from '../sim/rain.js'
import * as T from 'three'
import {displayFrames,windscreen} from './a380-trim.js'
import { clamp } from '../sim/aero.js'
import {bindInstrumentAtlas} from '../ui/instruments.js'
import { mesh, group, box } from './primitives.js'
import {rounded} from './interior-materials.js'
import { location,deckPaint,contact,hardwarePalette,coatHardware,attach,column,sidestick,mat,surface,label,plate,line,dial,base } from './deck-parts.js'
import {expandedOverhead} from './overhead.js'
import { modePanel,overhead,pedestal,cabinPanel } from './deck-equipment.js'
import {standby} from './standby.js'
import { computer } from './cdu.js'
import { patch,weld } from './airframe-geometry.js'
import {auxiliary} from './avionics.js'
import {wipers,clearParkedWipers,sweepRain,rainSweepFilm} from './wipers.js'
import { rainPaths, dropVertex, dropFragment } from './rain.js'
import {cockpitMist} from './pane-mist.js'
import {linerDepth,pilotLiner} from './pilot-liner.js'
import {deckFrame,deckPinch} from './deck-framing.js'
import {exteriorFraction,glassClip} from './deck-coverage.js'
import {deckSurround} from './deck-surround.js'
import {paneCapture} from './pane-capture.js'

function slidingRain(glass,source){
  const paths=rainPaths()
  const geo=new T.InstancedBufferGeometry()
  geo.setIndex([0,1,2,0,2,3])
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  const beads=new T.InstancedBufferAttribute(paths.beads,4).setUsage(T.DynamicDrawUsage)
  const axes=new T.InstancedBufferAttribute(paths.axes,2).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('bead',beads)
  geo.setAttribute('axis',axes)
  geo.instanceCount=beads.count
  const film=mesh(glass,geo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:source.uniforms,vertexShader:dropVertex,fragmentShader:dropFragment
  }))
  film.frustumCulled=false
  return (a,wide)=>{
    const d=a.system.instruments
    const changed=paths.update(a.time,a.air.q,a.system.bus&&a.system.landing?1:0,d.rainFilm,glassDrift(a),d.rainGap)
    if(sweepRain(a,wide,paths))beads.needsUpdate=true
    if(changed)axes.needsUpdate=true
  }
}

// Reproject the fixed lining textures on a depth mesh. Two low-detail shells
// share the same set of systems and instrument inputs but have different optics.
function lining(root,atlas,wide) {
  const map=new T.Texture(atlas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  map.needsUpdate=true
  const material=new T.MeshBasicMaterial({map,toneMapped:false,alphaTest:.46,side:T.DoubleSide})
  // Preserve the apertures and projected detail of the fixed lining.
  material.onBeforeCompile=shader=>{
    deckPaint(shader,root.userData.airbus)
    shader.uniforms.deckSun=root.userData.deckSun
    shader.fragmentShader='uniform vec2 deckSun;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 cell=floor(vMapUv*vec2(2820.,1580.));
      float grain=fract(sin(dot(cell,vec2(3.82,23.16)))*13482.)-.5;
      float trim=1.-smoothstep(.09,.28,diffuseColor.r);
      diffuseColor.rgb*=1.+grain*trim*.108;
      diffuseColor.rgb+=vec3(.004,.005,.006)*trim*diffuseColor.a*diffuse.r;
      float side=deckSun.x*(2.*smoothstep(.09,.91,vMapUv.x)-1.);
      vec3 source=mix(vec3(.68,.83,1.),vec3(1.,.67,.39),deckSun.y);
      diffuseColor.rgb*=vec3(1.)+side*source;
    `)
  }
  const geo=patch(72,42,(u,v)=>{
    const x=u*1672,y=(1-v)*941
    const z=linerDepth(x,y)+Math.max(0,y-585)*(wide?.55:.16)
    return [...location(x,y,z),u,v]
  })
  return mesh(root,geo,material)
}

// A tall viewport sees past the original plate. Cull the exterior behind
// the closed roof and footwells as well. The central opening deliberately
// includes the frame lips, both side windows and room for head travel.
// Two opaque rectangles share one draw in the existing hardware pre-pass.
function marginMask(cover,wide){
  const top=wide?-72:-392,bottom=980
  const xyz=[]
  for(const [a,b] of [[-3250,top],[bottom,2800]]){
    xyz.push(...location(-1450,a),...location(-1450,b),...location(3122,b),...location(3122,a))
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setIndex([0,1,2,0,2,3,4,5,6,4,6,7])
  const mask=mesh(cover,geometry,new T.MeshBasicMaterial({colorWrite:false,toneMapped:false}))
  mask.name='Cockpit margin depth mask'
  mask.visible=false
  return {mask,needed:({oy,h})=>oy<top||oy+h>bottom}
}

// All instruments in a station share aircraft-local light directions. Keep
// these separate from the live atlas and the three display dimmers.
function stationLight(){
  const beam=new T.Vector4(0,1,0,0),tint=new T.Color(),lamps=new T.Vector2()
  const uniforms={panelBeam:{value:beam},panelTint:{value:tint},panelLamps:{value:lamps}}
  return {uniforms,update(s,daylight,incident){
    const d=s.instruments
    lamps.set(s.bus?d.dome:0,s.bus?d.flood:0)
    if(daylight){
      const {x,y,z}=daylight.direction
      beam.set(x,y,z,incident*(daylight.day||daylight.warm?1:.26))
    }else beam.set(0,1,0,0)
    tint.setHex(daylight?.warm?0xffb173:daylight?.day?0xfff1dc:0xbac7ff)
  }}
}

const deckLighting=`
  uniform vec4 panelBeam;
  uniform vec3 panelTint;
  uniform vec2 panelLamps;
  // A low source reaches the side windows. A high one lights mostly the
  // coaming. The incident term already accounts for cloud and aft occlusion.
  float windowLight(float lateral){
    float side=clamp(lateral/610.,-1.,1.)*panelBeam.x;
    float wash=smoothstep(-.67,.81,side);
    return panelBeam.w*mix(.68,1.,1.-abs(panelBeam.y))*(.08+.92*wash);
  }
`

// Window light bounces off the sill onto the underside of the overhead.
// Inject it only into the powder coat. Use the undimmed atlas to separate
// the paint from lenses, lettering and lit annunciators, even on a dead bus.
function overheadLight(root,lighting){
  const seen=new Set()
  // Upper console, four light controls and recessed annunciator faces are
  // all mounted above the windshield in the original station coordinates.
  for(const unit of root.children)if(unit.position.y>240)unit.traverse(({material:m})=>{
    if(!m?.isMeshStandardMaterial||!m.map?.isCanvasTexture||m.toneMapped||seen.has(m))return
    seen.add(m)
    const before=m.onBeforeCompile,key=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>key+'-overhead-spill'
    m.onBeforeCompile=shader=>{
      before.call(m,shader)
      Object.assign(shader.uniforms,lighting.uniforms)
      shader.fragmentShader=deckLighting+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 rawCoat=sampledDiffuseColor.rgb;
        float coatMax=max(rawCoat.r,max(rawCoat.g,rawCoat.b));
        float paintMask=smoothstep(.012,.045,coatMax)*(1.-smoothstep(.14,.31,coatMax));
        vec3 coatColor=mix(rawCoat,dot(rawCoat,vec3(.3,.57,.13))*vec3(.82,1.25,1.58),airbusDeck);
        vec3 place=cameraPosition-vViewPosition*mat3(viewMatrix);
        vec3 bounce=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
        float portal=windowLight(place.x+210.*bounce.x);
        float dome=panelLamps.x*(.20+.12*abs(bounce.x));
        // The glareshield hides the flood strip from the upper panels.
        float scatter=panelLamps.y*.033*(1.-smoothstep(260.,530.,place.y));
        outgoingLight+=paintMask*coatColor*(.59*portal*panelTint+vec3(1.,.72,.42)*(dome+scatter));
        #include <opaque_fragment>`)
    }
  })
}

function panelScreens(parent,{map,prepare},wide,bind,lighting){
  const data=wide?[
    [432,434,114,109,574,620,222,202],[1123,434,115,109,574,620,222,202],
    [557,434,111,109,814,620,219,202],[1003,434,111,109,814,620,219,202],
    [738,434,128,109,1185,620,236,202],[878,434,115,109,1443,620,196,202]]:
    [[574,620,222,202],[814,620,219,202],[1185,620,236,202],[1443,620,196,202]]
  displayFrames(parent,data,wide)
  const channels={}
  for(const key of ['dimPfd','dimNd','dimSys'])channels[key]=new T.MeshBasicMaterial({map,toneMapped:false,transparent:true,depthWrite:false})
  const lip=mat(0x363330,.56,.08,'rubber')
  const edge=mat(0x62584c,.49,.44)
  const glass=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{strength:{value:1},airbus:parent.userData.airbus,...lighting.uniforms},
    vertexShader:`
      varying vec2 coord,station;
      varying vec3 sight;
      void main(){
        coord=uv;
        vec4 point=modelMatrix*vec4(position,1.);
        // The captain crop enlarges and offsets the same display bank.
        // Register its PFD and ND centres in the wide station coordinates.
        station=${wide?'point.xy':'point.xy*.55+vec2(-268.,112.)'};
        sight=reflect(point.xyz-cameraPosition,normalize(mat3(modelMatrix)*normal));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      ${deckLighting}
      varying vec2 coord,station;
      varying vec3 sight;
      uniform float strength,airbus;
      void main(){
        // Approximate the side windows and their lower sills in the
        // reflected view. The field is continuous across the whole bank.
        vec3 ray=normalize(sight);
        vec2 hit=station+1100.*ray.xy/max(.2,ray.z);
        float outboard=smoothstep(292.,785.,abs(hit.x));
        float opening=outboard*smoothstep(-265.,77.,hit.y);
        float sill=outboard*exp(-.024*abs(hit.y+85.));
        float side=windowLight(hit.x);
        // Frontal sun cannot appear directly on rear-facing glass.
        float alignment=max(0.,dot(panelBeam.xyz,ray));
        float direct=panelBeam.w*opening*pow(alignment,48.);
        float natural=max(0.,strength-dot(panelLamps,vec2(.24,.16)));
        float sky=natural*(.007+.026*opening+.009*sill);
        float sunlight=side*(.012+.034*opening+.014*sill)+.047*direct;
        // Diffuse dome wash and the recessed flood strip have different
        // angular extents. The latter grazes the top edge under the hood.
        float dome=panelLamps.x*(.008+.014*smoothstep(-345.,230.,hit.y));
        float flood=panelLamps.y*.053*exp(-5.4*(1.-coord.y));
        float sum=sky+sunlight+dome+flood;
        vec3 colour=(sky*vec3(.29,.43,.59)+sunlight*panelTint+
          dome*vec3(1.,.76,.49)+flood*vec3(1.,.56,.24))/max(.0001,sum);
        float fresnel=pow(max(0.,1.-ray.z),5.);
        // Limit veiling glare over the FMA and scales. The narrow gasket
        // only darkens the outside border and never adds a luminous line.
        float glaze=min(.073,(sum+.56*fresnel)*mix(1.,.82,airbus));
        vec2 inset=min(coord,1.-coord);
        float seal=mix(.19,.31,airbus)*exp(-121.*min(inset.x,inset.y));
        float opacity=seal+glaze*(1.-seal);
        gl_FragColor=vec4(colour,opacity);
        #include <colorspace_fragment>
        // Match the actual framebuffer's alpha blend at the dark seal.
        gl_FragColor.rgb*=glaze*(1.-seal)/max(.0001,opacity);
      }`})
  parent.userData.glass=glass.uniforms.strength
  for(const [x,y,w,h,s=x,t=y,sw=w,sh=h] of data){
    const panel=attach(parent,x+w/2,y+h/2,wide?0:62)
    const kind=({574:'pfd',814:'nd',1185:'engines',1443:'status'})[s]
    const material=channels[kind==='pfd'?'dimPfd':kind==='nd'?'dimNd':'dimSys']
    bind(panel,0,0,0,w,h,'screen:'+kind,({pfd:'主飞行仪表',nd:'导航显示器',engines:'发动机显示器',status:'系统显示器'})[kind])
    // The two-seat apertures have slightly different bezel dimensions.
    // A uniform fit preserves the horizon circle, engine arcs and glyphs.
    // The whole glass still opens the close-up, while the individual
    // read-only hot spots follow the actual lit area inside the bezel.
    const fit=Math.min(w/sw,h/sh)
    const zone=(l,t,r,b,id)=>bind(panel,((l+r)/2-s-sw/2)*fit,(620+sh/2-(t+b)/2)*fit,0,
      (r-l)*fit,(b-t)*fit,'info:'+id)
    if(kind==='pfd'){
      zone(574,620,796,651,'fma')
      zone(574,651,626,796,'ias')
      zone(742,651,796,796,'altitude')
      zone(730,666,742,784,'glide')
      zone(641,782,728,797,'course')
      zone(574,797,796,822,'rate')
    }else if(kind==='engines'){
      for(let i=0;i<4;i++)zone(1187+i*54,651,1241+i*54,784,'n1-'+i)
    }else if(kind==='status'){
      for(let i=0;i<6;i++)zone(1443,625+i*30,1639,655+i*30,'system-'+i)
    }
    const b=wide?2.4:3.15
    mesh(panel,rounded(w+b*2.8,h+b*2.8,3.8,1.8),edge,0,0,-2.67)
    mesh(panel,rounded(w+b*1.85,h+b*1.85,2.42,1.17),lip,0,0,-1.48)
    box(panel,mat(0x030507),0,0,-.16,w+.3,h+.3,.22)
    const face=mesh(panel,patch(1,1,(u,v)=>[(u-.5)*sw*fit,(v-.5)*sh*fit,0,
      (s-574+sw*u)/1065,1-(t-620+sh*(1-v))/202]),material)
    face.onBeforeRender=prepare
    const pane=mesh(panel,new T.PlaneGeometry(w,h),glass,0,0,.12)
    pane.renderOrder=2
  }
  const screens=Object.entries(channels)
  return s=>{for(const [key,material] of screens)material.color.setScalar(s.bus?s.lamps*s.instruments[key]:0)}
}

function fascia(root,x,y,z,w,h){
  const part=attach(root,x,y,z)
  part.userData.model='b748'
  surface(part,w,h,2,-17)('fascia',c=>{
    line(c,0,h*.15,w,h*.15,'#231911',1)
    for(let i=0;i<Math.floor(w/72);i++){
      const left=19+72*i
      plate(c,left,h*.29,44,Math.min(21,h*.32))
      line(c,left+7,h*.4,left+25,h*.4,'#d2bf9f',1)
    }
  })
}
// Cover the old lining placards between the two ND bezels and the pedestal.
// Recess the grille behind the display lip and ahead of the sliding tables.
function ndGrilles(root){
  const panel=attach(root,836,569,-4)
  const trim=mat(0x473b33,.72),edge=mat(0x62584c,.55,.3)
  const gasket=mat(0x201a18,.84),slot=mat(0x121316,.96)
  for(const side of [-1,1]){
    const x=side*223
    mesh(panel,rounded(116,51,6,2),gasket,x,0,-4)
    mesh(panel,rounded(113,48,4,2),trim,x,0,-1)
    mesh(panel,rounded(83,30,3,2),slot,x,1,1)
    for(let i=-2;i<=2;i++)box(panel,edge,x,1+5.3*i,3,79,2.5,2).rotation.x=.48
    for(const d of [-1,1]){
      const pin=mesh(panel,new T.CylinderGeometry(2,2.2,1,10),edge,x+d*48,1,1.5)
      pin.rotation.x=Math.PI/2
      box(panel,gasket,x+d*48,1,2.1,3,.65,.4).rotation.z=d*.61
    }
  }
  weld(panel)
}
// The overview lining rises towards the camera at floor level. Recess the
// floor under its own shadowed sill, clear of the old column all the way down.
export function footwell(root,side,bind,model='a380'){
  const wideWheel=model==='b748'
  const well=attach(root,836+side*(wideWheel?420:417),801,149)
  well.userData.model=model
  const floor=mat(0x222d37,.92,0,'rubber'),steel=mat(0x687580,.55,.38)
  const rubber=mat(0x141b23,.89,0,'rubber')
  const surround=group(well)
  mesh(surround,rounded(233,306,8,2),floor,0,0,-5)
  for(const sign of [-1,1]){
    mesh(surround,rounded(12,295,10,2),rubber,sign*109,0,2)
    mesh(surround,rounded(4,293,8,1),steel,sign*113,0,3)
    mesh(surround,rounded(79,146,3,4),rubber,sign*54,-87,0)
    for(let i=0;i<12;i++)box(surround,floor,sign*54,-31-i*11,2,72,4,1)
  }
  mesh(surround,rounded(228,35,14,3),rubber,0,134,5)
  weld(surround)
  const pedals=[-1,1].map(sign=>{
    const pedal=group(well,sign*(wideWheel?61:54),48,12)
    mesh(pedal,rounded(25,102,12,3),steel,0,45,-5)
    mesh(pedal,rounded(66,103,9,4),rubber)
    mesh(pedal,rounded(61,96,6,3),steel,0,1,5)
    for(let i=-4;i<=4;i++)box(pedal,rubber,0,i*9,9,55,4,4)
    for(const end of [-1,1])mesh(pedal,rounded(64,6,9,2),steel,0,end*46,9)
    const hinge=mesh(pedal,new T.CylinderGeometry(6,6,70,16),steel,0,57,1)
    hinge.rotation.z=Math.PI/2
    for(const edge of [-1,1]){
      mesh(pedal,rounded(5,99,11,2),steel,edge*31,0,6)
      for(const y of [-45,45,57]){
        const bolt=mesh(pedal,new T.CylinderGeometry(2.8,3.5,3,6),rubber,edge*27,y,y===57?6:14)
        bolt.rotation.x=Math.PI/2
      }
    }
    bind?.(pedal,0,0,10,66,101,'pedal:'+(sign>0?1:0),sign>0?'右脚蹬':'左脚蹬')
    return weld(pedal)
  })
  return a=>pedals.forEach((pedal,i)=>{
    pedal.rotation.x=-.24-.33*a.ground.brake[i]
    pedal.position.y=48+(i?1:-1)*a.system.rudder*12
  })
}

// Fold-out work surfaces and the shrouded knee wells cover the wheel
// silhouettes baked into the shared lining. Keep them behind live displays.
export function worktable(root,wide,side){
  const desk=attach(root,wide?836+side*420:692,wide?598:905,wide?-13:21,wide?1:2.41)
  const trim=mat(0x404f5e,.67),seal=mat(0x151d26,.81,.02,'rubber')
  const edge=mat(0x667786,.53,.23)
  const panel=group(desk)
  // The stepped cheek sits outboard of the PFD and ends under its bezel.
  const wing=wide?76:105
  mesh(panel,rounded(322,123,8,4),seal,0,0,-5)
  mesh(panel,rounded(316,117,6,3),trim,0,0,-2)
  mesh(panel,rounded(wide?168:109,79,7,3),seal,side*wing,62,-5)
  mesh(panel,rounded(wide?163:104,74,5,2),trim,side*wing,62,-1)
  for(const sign of [-1,1]){
    mesh(panel,rounded(6,106,3,1),seal,sign*151,-1,1)
    mesh(panel,rounded(2,106,2,.7),edge,sign*150,-1,3)
  }
  // Recess, top rail and release handle of a stowed sliding table.
  mesh(panel,rounded(286,54,6,3),seal,0,-23,1)
  mesh(panel,rounded(280,46,4,2),trim,0,-23,4)
  mesh(panel,rounded(270,4,2,.8),edge,0,-3,6)
  mesh(panel,rounded(109,21,4,2),seal,0,-26,6)
  mesh(panel,rounded(92,7,5,2),edge,0,-24,8)
  mesh(panel,rounded(79,3,3,1),trim,0,-28,8)
  mesh(panel,rounded(316,8,5,2),seal,0,-56,2)
  mesh(panel,rounded(308,1.4,2,.5),edge,0,-54,5)
  weld(panel)
  contact(desk,0,-10,6.3,283,25,.69)
  contact(desk,0,-32,6.4,142,28,.55)
  contact(desk,-side*51,47,3,211,39,.63)
  const fascia=group(desk,0,24,2)
  surface(fascia,292,34,3,-20)('fascia',c=>{
    for(const x of [101,191]){
      line(c,x-.7,0,x-.7,34,'#a0b6c855',.8)
      line(c,x,0,x,34,'#09131b',1.1)
    }
    plate(c,108,6,76,21)
    label(c,'A380-800',146,16.5,6.8,'#cdd4d4')
    for(const x of [113,179])for(const y of [10,23]){
      c.beginPath();c.arc(x,y,1.13,0,7);c.fillStyle='#748190';c.fill()
      line(c,x-.62,y+.35,x+.62,y-.35,'#090e13',.45)
    }
    for(const x of [16,205]){
      plate(c,x,8,71,18)
      if(x===(side<0?16:205)){
        label(c,'STOW TABLE',x+35,13,6.3,'#fff3d8')
        label(c,'FOR T/O & LDG',x+35,20,6.3,'#fff3d8')
      }else for(let j=0;j<13;j++)line(c,x+6+j*5,11,x+4+j*5,23,'#434e59',2.3)
    }
  })
  const cover=group(desk,side*wing,71,3)
  const w=wide?147:99
  surface(cover,w,48,3,-21)('placard',c=>{
    if(wide){
      // Only the inboard end of the cover clears the ventilation block.
      const x=side<0?w-23:23
      plate(c,x-20,5,40,38)
      label(c,side<0?'CAPT':'F/O',x,14,7,'#c1d9e9')
      for(let j=0;j<4;j++)line(c,x-12,22+j*5,x+12,22+j*5,'#43536a',2)
      return
    }
    // In the front seat the navigation selector occupies the lower section.
    plate(c,6,2,w-12,9)
    label(c,side<0?'CAPT':'F/O',w/2,6.6,6.6,'#c1d9e9')
    for(let j=0;j<5;j++)line(c,w-18,18+j*6,w-7,18+j*6,'#43536a',2)
  })
  const tray=group(desk,0,-23,6.3)
  const screws=group(desk)
  for(const sign of [-1,1]){
    const plateRoot=group(tray,sign*97,0,.1)
    surface(plateRoot,63,30,3,-10,0)('latch',c=>{
      c.fillStyle='#414e5b'
      c.fillRect(0,0,63,30)
      line(c,0,0,0,30,'#121e29',2)
      line(c,62,0,62,30,'#99a9b6',1)
      if(sign===side){
        label(c,'TABLE',32,11,7.4,'#eff4f7')
        label(c,'PULL',32,21,6.2,'#b9c8d3')
      }else{
        plate(c,10,7,43,16)
        for(let i=0;i<7;i++)line(c,16+5*i,11,16+5*i,19,'#62778a',2)
      }
    })
    for(const v of [-1,1])for(const [x,y,z] of [[151,v*45,4],[134,v*16-23,6.5]]){
      mesh(screws,new T.CylinderGeometry(2,2.4,1.7,12),edge,sign*x,y,z).rotation.x=Math.PI/2
      box(screws,seal,sign*x,y,z+.9,2.85,.7,.3).rotation.z=v*.54
    }
  }
  weld(screws)
  const shelf=mesh(desk,rounded(276,54,1.8,.8),trim,0,-64,9.98)
  mesh(shelf,rounded(271,4,1.2,.5),edge,0,-24,1)
  shelf.rotation.x=-.04
  desk.userData.tray=shelf
  shelf.visible=false
  return desk
}
export const stickMount=(root,wide,side)=>attach(root,wide?836+side*670:127,wide?705:931,282,wide?1:1.28)
function station(scene,wide,bind,gauges,background,finish,airbus){
  const root=group(scene)
  root.userData.finish=finish
  root.userData.airbus=airbus
  root.userData.deckSun={value:new T.Vector2()}
  const cover=lining(root,background,wide),shell=cover.material
  const margin=marginMask(cover,wide)
  const header=wide?null:pilotLiner(root,cover.geometry)
  const surround=deckSurround(root,wide,shell)
  const lighting=stationLight()
  const screens=panelScreens(root,gauges,wide,bind,lighting)
  clearParkedWipers(shell,wide)
  const effects=[standby(root,wide,bind),wipers(root,wide),auxiliary(root,wide,bind),windscreen(root,cover,gauges,wide)]
  const controls=(wheel,side)=>{
    const stick=stickMount(root,wide,side)
    wheel.userData.model='b748'
    stick.userData.model='a380'
    const yoke=column(wheel,bind,-side),move=sidestick(stick,bind,side)
    effects.push(a=>a.model==='a380'?move(a):yoke(a))
  }
  if(wide){
    ndGrilles(root)
    // A downward camera sees the kick panel or carpet below the pedestal.
    const floor=attach(root,836,1052,-48)
    mesh(floor,rounded(1730,258,8,3),mat(0x1b1817,.94,.01,'leather'))
    const baseFrame=attach(root,836,943,211)
    const walls=mat(0x382f2b,.71,.12),border=mat(0x5f5044,.54,.32)
    mesh(baseFrame,rounded(603,201,14,4),walls,0,0,-13)
    mesh(baseFrame,rounded(576,107,8,3),mat(0x1e1c1b,.76),0,-55,-5)
    for(const side of [-1,1]){
      mesh(baseFrame,rounded(12,192,16,3),border,side*295,0,-4)
      mesh(baseFrame,rounded(3,191,14,1),mat(0x938169,.46,.54),side*290,0,-3)
    }
    for(let i=-17;i<=17;i++)box(baseFrame,walls,15.9*i,-54,2,8,56,4)
    weld(baseFrame)
    const moulding=attach(root,836,26,91)
    mesh(moulding,rounded(1430,85,6,2),mat(0x342c27,.75),0,0,-7)
    const labelEdge=attach(root,700,535,23)
    surface(labelEdge,51,21,4,-24,1)('placard',c=>label(c,'STANDBY',25.5,10.5,6.65))
    effects.push(modePanel(attach(root,834,366,0,1),bind))
    // Keep the lower mounting edge above the forward switches. A wider
    // rack gives the electrical and bleed panels the full overhead rail
    // span without cropping the outboard reading lamps or windshield heat.
    const crown=attach(root,836,-297,112,1.215)
    const extension=expandedOverhead(crown,bind)
    effects.push((a,light,up)=>{
      crown.visible=up
      if(up)extension(a,light*a.system.instruments.overhead)
    })
    const switches=overhead(attach(root,836,74,112),bind)
    effects.push((a,light)=>switches(a,light*a.system.instruments.overhead))
    effects.push(cabinPanel(attach(root,836,172,112,.87),bind))
    const consoleRoot=attach(root,836,716,190)
    consoleRoot.rotation.x=-.37
    consoleRoot.scale.y*=.98
    // The sides continue beneath the key panels down to the radio stack.
    mesh(consoleRoot,rounded(591,287,84,6),mat(0x40342f,.65,.15),0,-2,-47)
    mesh(consoleRoot,rounded(583,278,18,4),mat(0x201a18,.74,.09),0,0,-12)
    const end=mat(0x5c4739,.54,.16),band=mat(0x938976,.5,.57)
    for(const side of [-1,1]){
      mesh(consoleRoot,rounded(9,278,27,3),end,side*290,-2,-9)
      mesh(consoleRoot,rounded(2,274,5,.72),band,side*286,0,1)
    }
    mesh(consoleRoot,rounded(579,9,24,3),end,0,-136,-9)
    mesh(consoleRoot,rounded(572,1.4,4,.6),band,0,-132,1)
    effects.push(pedestal(consoleRoot,bind))
    effects.push(computer(group(consoleRoot,-213),bind))
    effects.push(computer(group(consoleRoot,213),bind,true))
    for(const side of [-1,1]){
      const boeingPedals=footwell(root,side,bind,'b748'),airbusPedals=footwell(root,side,bind)
      effects.push(a=>a.model==='a380'?airbusPedals(a):boeingPedals(a))
      const x=836+420*side
      fascia(root,x,595,70,278,87)
      fascia(root,x+side*116,539,70,57,54)
      // Old wheel grips sat on the very bottom row of the outboard screen.
      controls(attach(root,x,601,258,.97),side)
    }
  }else{
    effects.push(modePanel(attach(root,1314,500,50,1.5),bind))
    fascia(root,698,890,58,746,124)
    fascia(root,392,815,70,119,53)
    // Recess the 747 standby trim behind the ND bezel (face at z=62).
    fascia(root,1054,829,52,72,66)
    const brightness=attach(root,180,817,82)
    const knob=dial(brightness,0,0,18,mat(0xbca681))
    bind(brightness,0,0,20,65,75,'dial:brightness','仪表亮度 · 滚轮或拖动调整')
    effects.push(a=>knob.rotation.z=2.6-a.system.lamps*3.9)
    // At the pilot eye point the raised 747 hub crossed the last row of
    // the PFD. Seat the complete column slightly lower. Keep the grips,
    // hub and both pick surfaces on their original common pivot.
    controls(attach(root,699,983,266,2.53),-1)
  }
  const desks=(wide?[-1,1]:[-1]).map(side=>worktable(root,wide,side))
  desks.forEach((desk,i)=>{
    desk.userData.model='a380'
    const key=i?'trayR':'trayL'
    bind(desk,0,-24,11,261,41,'aux:'+key,i?'副驾驶折叠桌':'机长折叠桌')
    effects.push(a=>{desk.userData.tray.visible=a.system.instruments[key]})
  })
  const variants=root.children.filter(child=>child.userData.model)
  effects.push(a=>{for(const part of variants)part.visible=part.userData.model===a.model})
  effects.push(hardwarePalette(root))
  coatHardware(root,finish)
  if(wide)overheadLight(root,lighting)
  return {root,cover,header,surround,margin,refresh(a,light,up,reference,daylight,incident){
    lighting.update(a.system,daylight,incident)
    root.userData.glass.value=light
    const lateral=daylight ? .39*daylight.side/Math.max(.001,light) : 0
    root.userData.deckSun.value.set(lateral,daylight?.warm ? 1 : daylight?.day ? .39 : 0)
    shell.color.setScalar(light)
    screens(a.system)
    const backlight=a.system.bus?Math.min(1.3,(.62+.38*reference)*a.system.lamps*a.system.instruments.backlight):light*.42
    for(const fn of effects)fn(a,backlight,up)
  }}
}

export function flightdeck(gaugeCanvas,pilot,overview,input,finish) {
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1672/941,10,2500)
  const map=new T.CanvasTexture(gaugeCanvas)
  map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter
  const paint=bindInstrumentAtlas(gaugeCanvas)
  const gauges={map,prepare(){if(paint?.())map.needsUpdate=true}}
  const env=document.createElement('canvas')
  env.width=384;env.height=192
  const ctx=env.getContext('2d')
  ctx.fillStyle='#ddd9cf';ctx.fillRect(0,0,384,192)
  ctx.drawImage(overview,0,0,384,192)
  const reflection=new T.CanvasTexture(env)
  reflection.mapping=T.EquirectangularReflectionMapping
  reflection.colorSpace=T.SRGBColorSpace
  scene.environment=reflection
  const sky=new T.HemisphereLight(0xfffffa,0x78706b,1.82)
  const key=new T.DirectionalLight(0xffe1bf,2.27)
  key.position.set(-4,7,5)
  const fill=new T.DirectionalLight(0xc5deff,1.14)
  fill.position.set(4,3,2)
  scene.add(sky,key,fill)
  const airbus={value:0}
  const seats=group(scene)
  const captain=station(seats,false,input.register(false),gauges,pilot,finish,airbus)
  const full=station(seats,true,input.register(true),gauges,overview,finish,airbus)
  // Three updates world matrices even under invisible parents. Keep both
  // sets of controls registered, but attach only the selected station.
  let active=captain
  full.root.visible=false
  full.root.removeFromParent()
  // Extend the static film to the side panes without rescaling a single
  // drop in the swept area. Wiper recovery reads these same plate UVs.
  const film=new T.PlaneGeometry(3540,1930)
  const uv=film.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setX(i,.5+(uv.getX(i)-.5)*3540/2090)
  const drops=mesh(scene,film,new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,toneMapped:false,opacity:.52
  }),0,215,-120)
  const outsideRain=paneCapture('Windshield refraction')
  const slide=slidingRain(drops,outsideRain),wipeFilm=rainSweepFilm(drops.material,outsideRain.uniforms)
  const mist=cockpitMist(base,captain.cover.geometry)
  scene.add(mist.glass)
  const glass=glassClip(new T.Vector4(),drops,...drops.children,mist.glass)
  const lamps=[-1,1].map(sign=>{
    const light=new T.PointLight(0xffcf89,0,631)
    scene.add(light);light.position.set(sign*521,47,186);return light
  })
  let dusk=false
  let mode='pilot',zoom=1,panX=0,panY=0,pinch
  function select(id){
    mode=id;zoom=1;panX=panY=0
    input.hide()
  }
  let screenW=1672,screenH=941,liner=0,upper=false,margins=false,sideGlass=false
  return {select,uploadRoots:[scene,captain.root,full.root,captain.cover,full.cover],
    lighting(weather,model){dusk=weather==='sunset';airbus.value=+(model==='a380')},
    rain(canvas){
      const map=new T.CanvasTexture(canvas)
      map.wrapS=T.MirroredRepeatWrapping
      map.colorSpace=T.SRGBColorSpace
      drops.material.map=map
      drops.material.needsUpdate=true
    },
    pan(dx,dy){panX-=dx*screenW;panY-=dy*screenH},
    zoom(f){zoom=clamp(zoom*f,1,2.85)},
    pinch(change){
      if(change.begin||!pinch)pinch={zoom,panX,panY}
      const next=deckPinch(mode,airbus.value,pinch.zoom,pinch.panX,pinch.panY,change)
      zoom=next.zoom
      panX=next.frame.panX;panY=next.frame.panY
      screenW=next.frame.w;screenH=next.frame.h
    },
    optics(el,motion){
      const frame=deckFrame(mode,el.clientWidth,el.clientHeight,airbus.value,zoom,panX,panY)
      const {wide,focused,ox,oy,shift}=frame
      screenW=frame.w;screenH=frame.h
      panX=frame.panX;panY=frame.panY
      liner=frame.liner
      upper=mode==='ceiling'||wide&&oy<0
      if(!wide)captain.header(liner)
      const station=wide?full:captain
      station.surround(frame)
      sideGlass=ox<0||ox+screenW>1672
      margins=station.margin.needed(frame)
      // The same camera drives the lining, the depth mask and hit projection.
      // Keep magnified instruments still and retain the edge of the panel.
      const moving=motion&&!focused&&zoom===1
      const dx=moving?motion.x*580:0,dy=moving?motion.y*710:0
      const dz=moving?-motion.forward*610:0
      const margin=Math.max(0,Math.abs(dx)/836,Math.abs(dy)/470.5)
      const crop=Math.max(1,(1+dz/base)*(1+margin))
      camera.position.set(shift+dx,dy,base+dz)
      camera.fov=Math.atan(470.5/(base*crop))*360/Math.PI
      camera.setViewOffset(1672,941,ox-shift,oy,screenW,screenH)
      const exterior=exteriorFraction(frame,base,dx,dy,dz,crop,el.height)
      return {wide,ox,oy,w:screenW,h:screenH,moving:!!moving,exterior}
    },
    outside(renderer,world,eye){
      // Reuse the actual lining, including its alpha cutouts and wiper mask.
      // Depth zero rejects hidden scenery without changing projection or
      // depth precision in the windows. The final deck pass clears depth.
      const {cover,margin:{mask}}=mode==='pilot'?captain:full
      const gl=renderer.getContext(),clear=renderer.autoClear
      gl.depthRange(0,0)
      mask.visible=margins
      try{renderer.render(cover,camera)}
      finally{mask.visible=false;gl.depthRange(0,1)}
      renderer.autoClear=false
      try{renderer.render(world,eye)}
      finally{renderer.autoClear=clear}
    },
    releaseRain:outsideRain.release,
    draw(renderer,a,daylight=null,refract=false,exterior=1){
      const wide=mode!=='pilot'
      const {clientWidth:width,clientHeight:height}=renderer.domElement
      const s=a.system,d=s.instruments
      // Only the render is skipped. The motors, climate and rainfall
      // integrate on the flight clock even with a completely closed view.
      glass.set(exterior)
      drops.visible=exterior>0&&d.rainFilm>.001
      if(refract&&drops.visible)outsideRain.capture(renderer)
      else outsideRain.release()
      drops.material.opacity=.77*d.rainFilm
      if(exterior>0)mist.update(a,wide,daylight,dusk,liner>0,sideGlass)
      else mist.glass.visible=false
      if(drops.visible){slide(a,wide);wipeFilm(a,wide)}
      lamps.forEach((lamp,i)=>{
        const k=i?'R':'L'
        lamp.position.y=42+192*d['read'+k]
        lamp.intensity=s.bus?(d['read'+k]+d['map'+k])*129000:0
      })
      const selected=wide?full:captain
      if(selected!==active){
        active.root.visible=false
        active.root.removeFromParent()
        active=selected
        seats.add(active.root)
        active.root.visible=true
      }
      const dome=s.bus?d.dome:0,flood=s.bus?d.flood:0
      const lit=dome*.24+flood*.16
      const base=a.wet?.44:dusk?.78:1
      const natural=daylight?.forward??base
      const ratio=natural/base
      if(!paint)map.needsUpdate=true
      const airframe=a.model==='a380'
      key.color.setHex(dusk&&!daylight?0xffb173:airframe?0xfff6eb:0xffe1bf)
      key.position.set(airframe?-6:-4,dusk?1.9:7,airframe?3:5)
      // The dome and flood remain fixed to the panel. Only the exterior
      // source moves with the aircraft heading and traverses the cloud.
      key.intensity=(a.wet?.96:dusk?2.32:2.64)*ratio+lit*3.5
      let incident=1
      if(daylight){
        const {x,z}=daylight.direction
        // The aft bulkhead blocks light directly behind the pilots.
        incident=daylight.through*Math.min(1,Math.max(0,-z)+.9*Math.abs(x))
        fill.position.copy(daylight.direction)
      }else fill.position.set(4,3,2)
      active.refresh(a,Math.min(1.3,natural+lit),upper,Math.min(1.3,base+lit),daylight,incident)
      fill.color.setHex(daylight?.warm?0xffb173:daylight?.day?0xfff1dc:0xc5deff)
      fill.intensity=(a.wet?.69:dusk?.86:1.24)*incident
      scene.environmentIntensity=(a.wet?.46:dusk?.77:1.12)*ratio
      // Most flood light stays below the glareshield. The dome illuminates
      // the station broadly, including the ceiling and side consoles.
      sky.intensity=(a.wet?.82:dusk?1.31:1.76)*ratio+.624*dome+.074*flood
      const clear=renderer.autoClear
      renderer.autoClear=false
      try{
        renderer.clearDepth()
        renderer.render(scene,camera)
        input.project(camera,wide,width,height)
      }finally{
        glass.restore()
        renderer.autoClear=clear
      }
    }}
}
