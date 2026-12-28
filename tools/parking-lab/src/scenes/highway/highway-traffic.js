import {receiveHeadlights} from '../../rendering/traffic-lighting.js'
import {taxiDoor} from '../city/taxi-door.js'
import {coachBody,stakeBody,coachWindow,coachOptics,frontPlate} from '../../vehicles/intercity.js'
import {largeBody,heavyHalfTrack} from '../../vehicles/heavy-spec.js'
import {heavyDrivers} from '../../vehicles/heavy-drivers.js'
import * as T from 'three'
import {makeCar,alignContact,vehicleContactGLSL} from '../../vehicles/cars.js'
import {roadsideFleet as trafficFleet} from '../../vehicles/road-fleet.js'
import {streetBody,streetFinish} from '../city/vehicle-lod.js'
import {trafficWipers} from './traffic-wipers.js'
import {installStopLamp} from './traffic-stop-lamp.js'
import {trafficModel,trafficPaint} from './highway-sim.js'
import {siding,doors,cowl,door,tyre as tyreSide,mirror,hardware,lampL,lampR,flap,cabinSkin,cargoSkin,rearFittings} from './highway-freight.js'
import {skySample} from './highway-weather.js'
import {photo} from './highway-texture.js'
import {sceneUniforms,scenerySample} from './highway-environment.js'
import {serviceBay,underbody,chassisUV} from './highway-freight.js'

// Local -Z is forward. Every camera, including the three mirrors, sees the
// same set of instances at the same simulation time. No camera-specific LOD.
const paint=1,glass=2,tail=3,daylight=4,left=5,right=6,plate=7,chrome=8
const white=0xffffff,black=0x15191c,steel=0x92999f,alloy=0xc1c6ca
const red=0x9d1321,amber=0xac4b0b,rubber=0x202123
const tape=20,embeddedTyre=9
const tau=Math.PI*2
const axles=Object.freeze([-4.35,3.22,4.64]),radius=.51
export {axles as freightAxles}

// Simplification depends on the stock shell and the resolution only.
// Keep the immutable CPU templates with the original shell. A new scene
// owns its geometry and attributes, so disposal cannot evict a live batch.
const silhouettes=new WeakMap()
function distanceBody(body,base,density){
  const shell=body.children[0].geometry
  let templates=silhouettes.get(shell)
  if(!templates)silhouettes.set(shell,templates=new Map())
  if(!templates.has(density))templates.set(density,streetBody(body,base,density))
  return templates.get(density).clone()
}

// One indexed surface per LOD. The part attribute selects the finish or
// moving lamp in the shared shader without splitting into material groups.
function surface(){
  const xyz=[],rgb=[],part=[],uv=[],indices=[],c=new T.Color()
  function quad(color,tag,a,b,d,e,mapping){
    const n=part.length
    c.setHex(color)
    for(const p of [a,b,d,e]){
      xyz.push(...p)
      rgb.push(c.r,c.g,c.b)
      part.push(tag)
    }
    if(mapping)uv.push(...mapping)
    else uv.push(0,0,1,0,1,1,0,1)
    indices.push(n,n+1,n+2,n,n+2,n+3)
  }
  function box(color,x,y,z,w,h,l,tag=0){
    const [a,b]=[x-w/2,x+w/2], [d,e]=[y-h/2,y+h/2], [f,g]=[z-l/2,z+l/2]
    quad(color,tag,[a,d,g],[b,d,g],[b,e,g],[a,e,g])
    quad(color,tag,[b,d,f],[a,d,f],[a,e,f],[b,e,f])
    quad(color,tag,[a,d,f],[a,d,g],[a,e,g],[a,e,f])
    quad(color,tag,[b,d,g],[b,d,f],[b,e,f],[b,e,g])
    quad(color,tag,[a,e,g],[b,e,g],[b,e,f],[a,e,f])
    quad(color,tag,[a,d,f],[b,d,f],[b,d,g],[a,d,g])
  }
  // Cross sections from bumper to bumper. A section is [z, bottom, top,
  // half-width at sill, half-width at shoulder].
  function loft(color,tag,sections){
    let last
    for(const [z,y,t,w,v=w] of sections){
      const next=[[-w,y,z],[w,y,z],[v,t,z],[-v,t,z]]
      if(!last)quad(color,tag,...next.slice().reverse())
      else for(let i=0;i<4;i++)quad(color,tag,last[i],last[(i+1)%4],next[(i+1)%4],next[i])
      last=next
    }
    quad(color,tag,...last)
  }
  function build(){
    const geom=new T.BufferGeometry()
    for(const [name,arr,size] of [['position',xyz,3],['color',rgb,3],['trafficPart',part,1],['uv',uv,2]])
      geom.setAttribute(name,new T.Float32BufferAttribute(arr,size))
    geom.setIndex(indices)
    geom.computeVertexNormals()
    return geom
  }
  return {box,quad,loft,build}
}

// Panels have separate vertices at UV seams. Average just the windscreen
// normals there, keeping the seals, pillars and metal creases sharp.
function curvedGlass(geom,kind){
  const {position:p,normal:n,trafficPart:part}=geom.attributes
  const seams=new Map()
  for(let i=0;i<p.count;i++){
    if(part.getX(i)!==kind||Math.abs(p.getZ(i))<5.38||Math.abs(n.getZ(i))<.24)continue
    const key=[p.getX(i),p.getY(i),p.getZ(i)].join(',')
    if(!seams.has(key))seams.set(key,[])
    seams.get(key).push(i)
  }
  const sum=new T.Vector3(),face=new T.Vector3()
  for(const ids of seams.values()){
    sum.set(0,0,0)
    for(const i of ids)sum.addScaledVector(face.fromBufferAttribute(n,i),Math.sign(n.getZ(i)))
    sum.normalize()
    for(const i of ids){
      const sign=Math.sign(n.getZ(i))
      n.setXYZ(i,sum.x*sign,sum.y*sign,sum.z*sign)
    }
  }
  return geom
}

function wheel(m,x,y,z,r,dir,detail){
  // x is the wheel centre. Positive local axle points towards the viewer.
  const n=detail===2?28:detail?16:8
  const side=(u,v,i)=>{
    const a=tau*i/n
    return [x+dir*u*r,y+Math.cos(a)*v*r,z+Math.sin(a)*v*r]
  }
  let last
  function ring(u,v,color,tag=0){
    if(last)for(let i=0;i<n;i++){
      const points=[side(...last,i),side(...last,i+1),side(u,v,i+1),side(u,v,i)]
      const map=tag===tyreSide||tag===embeddedTyre?
        points.flatMap(p=>[(738+dir*(p[2]-z)*405)/1254,1-(1032-(p[1]-y)*405)/1254]):null
      m.quad(color,tag,...points,map)
    }
    last=[u,v]
  }
  ring(-.30,0)
  ring(-.30,.94,rubber)
  ring(-.24,1,rubber)
  if(detail===2)for(const k of [-.15,0,.15]){
    ring(k-.018,1,rubber)
    ring(k,.962,black)
    ring(k+.018,1,black)
  }
  ring(.24,1,rubber)
  if(detail===2){
    ring(.31,.94,white,tyreSide)
    ring(.327,.82,white,tyreSide)
    ring(.32,.59,white,tyreSide)
    ring(.354,.564,white,tyreSide)
    ring(.296,.468,white,tyreSide)
    ring(.319,.33,white,tyreSide)
    ring(.365,.246,white,tyreSide)
    ring(.401,.168,white,tyreSide)
    ring(.407,0,white,tyreSide)
  }else if(detail){
    // Preserve the steel rim and wheel holes from the same atlas when
    // the service area drops the separate rolling wheel instances.
    ring(.31,.94,white,embeddedTyre)
    ring(.32,.59,white,embeddedTyre)
    ring(.30,.34,white,embeddedTyre)
    ring(.405,0,white,embeddedTyre)
  }else{
    ring(.315,.91,rubber)
    ring(.32,.63,rubber)
    ring(.322,0,0x858c90,chrome)
  }
}

function truck(detail){
  const m=surface(),{box}=m
  box(0x15191c,0,.752,.36,1.41,.542,10.79)
  // The centre stringers are inboard of the flanges and air lines.
  box(0x353638,0,1.04,1.245,detail===2?2.072:2.38,.16,9.17)
  if(detail===2)box(0x36383a,0,1.04,4.247,2.38,.16,3.148)
  cabinSkin(m,detail,paint,chrome,left,right)
  cargoSkin(m,detail,chrome)
  rearFittings(m,detail,chrome)
  box(0x252728,0,.865,5.704,2.367,.331,.239)
  box(0x696d6d,0,.403,5.743,2.318,.155,.22,hardware)
  box(white,0,.883,5.845,.445,.222,.025,plate)
  box(white,0,.574,-5.90,.44,.14,.01,frontPlate)
  for(const d of [-1,1]){
    box(0xb32328,d*1.038,3.792,5.847,.248,.079,.025)
    box(0x28292d,d*.866,.706,1.172,detail===2?.436:.552,.504,2.09)
    box(0x474b4d,d*.688,.59,5.692,.132,.412,.136)
    if(detail<2)for(const z of axles)wheel(m,d*1.064,radius,z,radius,d,detail)
    if(!detail)continue
    serviceBay(m,d,detail)
    // Rolled side rails with a shadowed lower return and a highlight on
    // the top lip. Locate the bolts at the brackets and joint plates.
    for(const y of [.512,.753]){
      if(detail===2){
        const sx=d*1.217
        const edges=[[.0,-.053],[.018,-.049],[.024,-.035],[.024,.032],[.016,.047],[-.015,.051]]
        for(let j=1;j<edges.length;j++){
          const a=edges[j-1],b=edges[j],P=(e,z)=>[sx+e[0]*d,y+e[1],z]
          if(j===3){
            for(let i=0;i<4;i++){
              const start=-3.111+i*1.3185,end=start+1.3185
              m.quad(white,underbody,P(a,start),P(a,end),P(b,end),P(b,start),
                chassisUV(928,y>.6?627:845,1730,y>.6?529:734))
            }
          }else m.quad([0,0x404747,0x777d7b,alloy,0xe2e3dd,0x9b9f9e][j],hardware,
            P(a,-3.111),P(a,2.163),P(b,2.163),P(b,-3.111))
        }
      }else box(alloy,d*1.218,y,-.474,.043,.095,5.275,hardware)
    }
    for(const z of [-2.917,-.573,.767,2.037]){
      box(steel,d*1.179,.762,z,.062,.586,.084,hardware)
      if(detail===2){
        box(0x434849,d*1.166,.827,z,.054,.44,.143)
        for(const y of [.512,.753])for(const dx of [-.031,.031]){
          box(0x313537,d*1.243,y,z+dx,.006,.025,.025)
          box(0x9ea5a4,d*1.249,y+.003,z+dx,.01,.016,.016,chrome)
        }
      }
    }
    box(0x343538,d*.955,1.063,3.938,.546,.068,2.692)
    box(0x393f44,d*1.202,1.095,3.938,.038,.122,2.706)
    for(const z of [axles[0]+.614,axles[2]+.614])box(0x292a2c,d*.981,.535,z,.505,.731,.073,flap)
    for(const z of [-3.157,5.778])box(steel,d*1.215,2.494,z,.064,2.481,.118,chrome)
    for(let i=0;i<8;i++){
      const c=i%2?0xb22327:0xd7ddd3
      box(c,d*1.246,1.195,-2.543+i*1.105,.007,.072,1.083,tape)
      box(c,d*(.077+.143*i),.407,5.859,.142,.09,.017,tape)
    }
    if(detail===2){
      // Fuel tank straps, floor cross-members, battery compartment,
      // chassis suspension hangers and drain fittings behind the rails.
      for(let i=0;i<11;i++){
        const z=-3.09+i*.822
        box(0x454d4e,d*.845,1.021,z,.541,.141,.064,hardware)
      }
      box(0x303434,d*1.151,.982,-2.453,.074,.048,.134,hardware)
      box(0x222728,d*1.162,1.011,-2.454,.078,.028,.106)
      for(const z of [2.524,3.916,5.164]){
        box(0x1e2224,d*1.044,.823,z,.186,.471,.22)
        box(0x4a5154,d*1.148,.815,z,.042,.052,.143,chrome)
      }
      box(0x800d12,d*.891,.641,5.746,.181,.064,.018)
      box(0x43474c,d*.89,.704,5.711,.222,.202,.048)
      for(const z of [-2.981,.711,4.918])box(0xec8026,d*1.249,1.195,z,.006,.041,.108)
      for(let i=0;i<12;i++){
        const z=-2.982+i*.758
        for(const y of [1.275,3.795]){
          box(0x3f4141,d*1.245,y,z,.006,.018,.019)
          box(0xb9bdbc,d*1.249,y+.004,z,.009,.011,.013,chrome)
        }
      }
    }
  }
  return m.build()
}

function truckPlates(){
  if(typeof document==='undefined'){
    const t=new T.DataTexture(new Uint8Array([240,160,6,255]),1,1)
    t.needsUpdate=true
    return t
  }
  const sheet=document.createElement('canvas')
  // Matching registration on a 440 x 140 front plate and a two-row
  // 440 x 220 rear. Both fields share the one traffic plate sampler.
  sheet.width=832;sheet.height=1344
  const ctx=sheet.getContext('2d')
  ctx.fillStyle='#f5b52e';ctx.fillRect(0,0,sheet.width,sheet.height)
  ctx.strokeStyle=ctx.fillStyle='#211c11';ctx.lineWidth=3
  ctx.textAlign='center'
  for(let i=0;i<32;i++){
    const x=(i%4)*208,row=Math.floor(i/4),y=row*104,front=832+row*64
    const prefix='浙沪苏皖鲁豫粤赣'[i%8]+'BDMKC'[i%5]
    const number=String(10000+(3747*i+13543)%90000)
    ctx.strokeRect(x+5,y+5,198,94)
    ctx.font='bold 34px sans-serif'
    ctx.fillText(prefix[0]+'  '+prefix[1],x+104,y+39)
    ctx.font='bold 61px sans-serif'
    ctx.fillText(number,x+104,y+91,178)
    ctx.strokeRect(x+5,front+5,198,54)
    ctx.font='bold 44px sans-serif'
    ctx.fillText(prefix+'·'+number,x+104,front+47,185)
  }
  const t=new T.CanvasTexture(sheet)
  t.colorSpace=T.SRGBColorSpace
  return t
}

// Two projected headlights, three shadow maps and the environment also
// occupy fragment texture units. Pack the four square photographs into
// one sRGB map so even the full reflection path fits WebGL2's 16 units.
const panelSize=1024,gutter=8
function truckPanels(textures){
  if(typeof document==='undefined')return photo(null,4,false)
  const sheet=document.createElement('canvas')
  sheet.width=panelSize*2
  sheet.height=panelSize*3
  const ctx=sheet.getContext('2d')
  const panels=[textures.cargo,textures.cooler,textures.driver,textures.grille,textures.coachwork,textures.stakework]
  for(const [i,image] of panels.entries()){
    if(!image)continue
    // The canvas starts at the upper left, texture UVs at the lower left.
    // Extend edge pixels through the gutter for minification in mirrors.
    const x=(i%2)*panelSize,y=(2-Math.floor(i/2))*panelSize
    const slices=n=>[[0,1,0,gutter],[0,n,gutter,panelSize-2*gutter],[n-1,1,panelSize-gutter,gutter]]
    for(const [sx,w,dx,dw] of slices(image.naturalWidth))
      for(const [sy,h,dy,dh] of slices(image.naturalHeight))
        ctx.drawImage(image,sx,sy,w,h,x+dx,y+dy,dw,dh)
  }
  return photo(sheet,4,false)
}

// Keep one value per car across the full body, wheels and reflected views.
// A detailed vehicle owns its material. The fleet proxy shares one draw.
function instanceLight(shader,passenger=false){
  const varying='flat varying float vehicleExposure;\n'+(passenger?'flat varying vec3 vehicleLamp;\n':'')
  const type=passenger?'vec4':'float'
  const assign=passenger?'vehicleExposure=trafficLight.x;vehicleLamp=trafficLight.yzw;':'vehicleExposure=trafficLight;'
  shader.vertexShader=varying+'attribute '+type+' trafficLight;\n'+shader.vertexShader
    .replace(/void main\(\)\s*\{/, '$&\n '+assign)
  shader.fragmentShader=varying+shader.fragmentShader
}
// Free driving already draws this panorama, with its own north and wind.
// Glossy panels can reuse the same mip chain without another cube capture.
// Only the upper hemisphere is sky. The lower half of the source is water.
const streetSky=skySample+`
  uniform sampler2D fleetSky;
  uniform float fleetRotation;
  vec3 streetRadiance(vec3 ray,float rough,float cloud){
    float slope=ray.y;
    vec3 road=mix(vec3(.068,.077,.087),vec3(.256,.241,.218),smoothstep(-.68,-.07,slope));
    if(slope<-.08)return road;
    // A broad diffuse return below the skyline softens the boundary
    // between the dark road and the high-luminance overhead reflection.
    float blur=clamp(rough*12.,.27,3.);
    vec2 uv=atmosphereUV(ray,fleetRotation);
    uv.y=max(uv.y,.526);
    vec3 cloudscape=textureLod(fleetSky,uv,1.24+blur).rgb;
    vec3 clear=cloudscape*(vec3(1.25,1.31,1.38)+.42*cloudscape*cloudscape);
    vec3 grey=vec3(.66,.73,.79)*(.37+.47*min(dot(clear,vec3(.21,.72,.07)),1.));
    vec3 sky=mix(clear,grey,cloud);
    sky*=mix(vec3(.246,.32,.46),vec3(1.),smoothstep(.17,.81,vehicleExposure));
    float rim=smoothstep(-.08,.046,slope);
    vec3 horizon=mix(road,vec3(.124,.151,.172),rim);
    return mix(horizon,sky,smoothstep(.022,.193+.044*blur,slope));
  }
`
function passengerLight(material,instanced,panorama){
  if(panorama){
    Object.assign(material.uniforms,panorama)
    material.defines.JOURNEY_SKY=1
    material.fragmentShader=streetSky+material.fragmentShader
  }
  if(instanced)instanceLight(material,true)
  else{
    material.uniforms.vehicleExposure={value:1}
    material.uniforms.vehicleLamp={value:new T.Vector3()}
    material.fragmentShader='uniform float vehicleExposure;uniform vec3 vehicleLamp;\n'+material.fragmentShader
  }
  // This body shader includes baked sky, paint and glass reflections.
  // Preserve plates, running lamps, brakes and the amber overlay below.
  material.fragmentShader='uniform vec4 trafficProjector;\n'+material.fragmentShader.replace('gl_FragColor.a=trafficMix;',`
    // Reverse lenses and low red bumper reflectors are passive even
    // when the driver is present. Never turn them into running lights.
    bool rearGuide=abs(kind-5.)<.5&&pos.z>.35&&pos.y>.40;
    bool frontGuide=abs(kind-4.)<.5&&pos.z<-.33&&pos.y>.30;
    bool running=litLamp>.5&&(kind>7.5||(occupied>.5&&(frontGuide||rearGuide)));
    if(!running){
      vec3 tint=mix(vec3(.82,1.,1.24),vec3(1.),vehicleExposure);
      gl_FragColor.rgb*=vehicleExposure*tint;
      // The same warm source that lights the paving travels across
      // varnish and glass. A parked car has no self-lit paint or lamps.
      if(kind<2.5&&vehicleLamp.y>.0001){
        float power=length(vehicleLamp);
        vec3 light=vehicleLamp/power;
        float diffuse=max(dot(normalW,light),0.);
        float glint=pow(max(dot(R,light),0.),kind<1.5?48.:96.);
        vec3 bounce=kind<1.5?.47*base+.026:vec3(.009);
        gl_FragColor.rgb+=vec3(1.,.715,.426)*power*(diffuse*bounce+glint*(.27+.42*gloss));
      }
    }
    // Imported cars have the projector and reflector on different
    // surface tags. Restrict the light to the existing optical inserts,
    // leaving parked cars, brake lights and the amber overlay independent.
    float night=1.-smoothstep(.47,.76,vehicleExposure);
    if(occupied>.5&&night>0.&&pos.z<-.33&&abs(pos.x)>.205&&pos.y>.245&&pos.y<.63){
      float wing=abs(pos.x);
      if(frontGuide){
        // The narrow day guide remains distinct from the low beam.
        gl_FragColor.rgb+=vec3(.61,.69,.78)*night;
      }else if(kind>9.5&&kind<12.5){
        vec2 lens=(vec2(wing,pos.y)-trafficProjector.xy)/trafficProjector.zw;
        float radius=dot(lens,lens);
        float core=1.-smoothstep(.05,1.05,radius);
        float bowl=1.-smoothstep(.52,4.15,radius);
        // The secondary insert still catches light on split stacks.
        // No emission over paint or across the central grille.
        float insert=kind>11.5?.56:0.;
        float aim=smoothstep(-.12,.89,-normalize(eyeLocal).z);
        float source=core*1.54+.38*bowl+insert+.055+.25*base.g;
        #ifdef PASSING_CABIN
          // Scatter a little of the hotspot into the wet optical cover.
          // The same distance fade as the windscreen removes it before LOD.
          source+=trafficWater.y*trafficWater.z*(.078*(1.-smoothstep(.44,6.,radius))-.206*core);
        #endif
        gl_FragColor.rgb+=vec3(.91,.974,1.)*night*source*(.32+.68*aim);
      }
    }
    // Leave headlamps, bumper reflectors and the later amber overlay
    // alone. A dim marker may run across the whole car, but the outer
    // red segments carry the conspicuous increase on a brake demand.
    if(occupied>.5&&rearGuide){
      float red=smoothstep(.026,.136,base.r-base.g);
      if(brakeLamp>.5){
        float wing=smoothstep(.176,.33,abs(pos.x));
        gl_FragColor.rgb+=vec3(.67,.008,.002)*red*wing;
      }else{
        gl_FragColor.rgb*=1.-.37*night;
        gl_FragColor.rgb+=vec3(.127,.003,.001)*night*red;
      }
    }
    gl_FragColor.a=trafficMix;`)
  receiveHeadlights(material)
}

// Fade at subpixel coverage. The coarse body is a continuous, opaque
// backing in the transition band so there are no open checkerboard pixels
// through either silhouette. The near model owns the contact shadow.
function trafficFinish(plates,sky,rotation,atlas,exposureAt){
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.52,metalness:.16})
  if(exposureAt)mat.defines.JOURNEY_LIGHT=1
  mat.onBeforeCompile=shader=>{
    const common='flat varying float part; flat varying vec4 state;flat varying vec3 truckPaint; varying vec2 decalUV; varying float hubY;\n'
    Object.assign(shader.uniforms,atlas)
    shader.uniforms.trafficPlates={value:plates}
    shader.uniforms.roadSky={value:sky}
    shader.uniforms.roadRotation={value:rotation}
    shader.vertexShader=common+'attribute float trafficPart; attribute vec4 trafficState;\n'+shader.vertexShader
      .replace('#include <color_vertex>',`
        #include <color_vertex>
        hubY=trafficPart==${embeddedTyre}.?position.y:(instanceMatrix*vec4(position,0.)).y+.51;
        part=trafficPart; state=trafficState; decalUV=uv; truckPaint=instanceColor;
        if(trafficPart!=${paint}.)vColor.rgb=color.rgb;`)
    shader.fragmentShader=scenerySample+skySample+common+'uniform sampler2D trafficPlates,roadSky,freightWall,truckPanels,tailLenses,reflectedForest,chassisMap;uniform float station;uniform float roadRotation;\n'+`
      vec3 panelColor(vec2 cell,vec2 uv){
        vec2 p=mix(vec2(${gutter/panelSize}),vec2(${1-gutter/panelSize}),clamp(uv,0.,1.));
        return texture2D(truckPanels,(cell+p)/vec2(2.,3.)).rgb;
      }
    `+shader.fragmentShader
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        if(state.w<0.&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))))>1.+state.w)discard;
        if(part==${tail}.)totalEmissiveRadiance=vec3(.138+1.2*state.y,.002,.003);
        if(part==${daylight}.)totalEmissiveRadiance=vec3(.90,.92,1.);
        if((part==${left}. && (state.x<-.5||state.x>2.))||(part==${right}. && state.x>.5))
          totalEmissiveRadiance=vec3(2.28,.4,.003);
        if(part==${plate}.||part==${frontPlate}.){
          vec2 cell=vec2(mod(state.z,4.),7.-floor(mod(state.z,32.)/4.));
          vec2 q=cell+decalUV;
          q.y=part==${frontPlate}.?64.*q.y:512.+104.*q.y;
          diffuseColor.rgb=texture2D(trafficPlates,q/vec2(4.,1344.)).rgb;
        }
        if(part==${chrome}.){metalnessFactor=.75;roughnessFactor=.29;}
        if(part==${underbody}.){
          vec3 metal=texture2D(chassisMap,decalUV).rgb;
          bool rail=decalUV.x>.5&&decalUV.y<.5;
          bool tank=decalUV.x<.5&&decalUV.y>.5;
          diffuseColor.rgb=metal*(rail?.82:tank?.79:.66);
          roughnessFactor=rail?.38:tank?.47:.68;
          metalnessFactor=rail?.41:tank?.27:.14;
          vec3 r=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          vec3 point=cameraPosition-inverseTransformDirection(normalize(vViewPosition),viewMatrix)*length(vViewPosition);
          totalEmissiveRadiance+=metal*landscapeLight(point,r,3.3,vec3(.28))*(rail?.46:.21);
        }
        if(part==${tape}.){
          vec2 q=decalUV;
          float trim=min(min(q.x,1.-q.x)*9.,min(q.y,1.-q.y));
          vec3 grime=texture2D(freightWall,q*vec2(.712,.29)+vec2(.21,.019)).rgb;
          float seal=smoothstep(.001,.101,trim);
          float strip=.5+.5*sin(q.x*260.);
          diffuseColor.rgb*=mix(vec3(.37),.55+.49*grime,seal);
          roughnessFactor=.31+(.47-grime.r)*.238;
          metalnessFactor=.322;
          totalEmissiveRadiance+=diffuseColor.rgb*.033*(.81+.13*strip)*seal;
        }
        if(part==${glass}.){
          // Recessed rubber seal and the far side of a tinted cabin behind
          // the moving reflection. All coordinates come from this pane.
          vec2 q=decalUV;
          float rim=min(min(q.x,1.-q.x),min(q.y,1.-q.y));
          float seal=smoothstep(.017,.049,rim);
          vec3 V=normalize(vViewPosition);
          vec3 R=inverseTransformDirection(reflect(-V,normal),viewMatrix);
          vec2 skyUv=atmosphereUV(R,roadRotation);
          vec3 cloud=texture2D(roadSky,skyUv,1.5).rgb;
          float line=.18+.041*sin(26.*R.x+7.*R.z)+.02*sin(77.*R.z);
          float edge=smoothstep(line-.04,line+.012,R.y);
          float fresnel=pow(1.-abs(dot(normal,V)),3.);
          float visor=smoothstep(.57,.96,q.y);
          float pillar=smoothstep(.009,.022,abs(q.x-.23));
          vec3 image=mix(vec3(.019,.043,.033),cloud,edge);
          image=landscapeLight(cameraPosition-inverseTransformDirection(V,viewMatrix)*length(vViewPosition),R,1.19,image);
          vec3 under=mix(vec3(.018,.032,.038),vec3(.003,.008,.012),visor);
          diffuseColor.rgb=mix(vec3(.006,.009,.01),under,seal);
          totalEmissiveRadiance=image*seal*pillar*(.13+.37*fresnel)*(1.-.57*visor);
          metalnessFactor=.47;roughnessFactor=.19;
        }
        if(part==${lampL}.||part==${lampR}.){
          vec3 lens=texture2D(tailLenses,decalUV).rgb;
          float blink=state.x>2.?1.:step(.5,state.x*(part==${lampL}.?-1.:1.));
          float amber=smoothstep(.652,.678,decalUV.x);
          float stop=(1.-amber)*smoothstep(.016,.08,lens.r-lens.g);
          diffuseColor.rgb=lens*.53;
          totalEmissiveRadiance=lens*(.075+stop*state.y*4.7+amber*blink*3.9);
          metalnessFactor=.18;roughnessFactor=.183;
        }
        if(part==${flap}.){
          float t=decalUV.x*28.;
          float grooves=.5+.5*cos(6.283185*t)*(1.-smoothstep(.25,.5,fwidth(t)));
          diffuseColor.rgb*=.57+.55*grooves+.29*(1.-smoothstep(0.,.53,decalUV.y));
          roughnessFactor=.89;metalnessFactor=.014;
        }
        if(part>=${embeddedTyre}. && part<=${hardware}.){
          vec3 V=normalize(vViewPosition);
          vec3 R=inverseTransformDirection(reflect(-V,normal),viewMatrix);
          vec3 world=cameraPosition-inverseTransformDirection(V,viewMatrix)*length(vViewPosition);
          vec2 p=vec2(decalUV.x,1.-decalUV.y)*1254.;
          float fresnel=pow(1.-min(1.,abs(dot(normal,V))),4.);
          float pane=0.;
          if(part==${siding}.){
            vec3 surface=texture2D(freightWall,decalUV).rgb;
            float alt=mod(state.z,4.);
            float grime=1.-smoothstep(.015,.38,decalUV.y);
            vec3 base=alt==0.?vec3(.72,.77,.775):alt==1.?vec3(.52,.62,.715):vec3(.78,.77,.73);
            vec3 stripe=alt==3.?vec3(.28,.036,.024):vec3(.04,.099,.21);
            float row=alt==2.?0.:1.-smoothstep(.012,.016,abs(decalUV.y-.113));
            if(alt<2.){
              row=1.-smoothstep(.041,.047,abs(decalUV.y-.19));
              stripe=mix(stripe,vec3(.22,.54,.79),smoothstep(.223,.235,decalUV.y));
              row=max(row,1.-smoothstep(.005,.009,abs(decalUV.y-.246)));
            }
            // Logistics liveries and a segmented retroreflective strip.
            // Filter the narrow strips before they become sub-pixel.
            float roll=decalUV.y;
            float edge=.002+.57*fwidth(roll);
            if(alt==3.||alt==1.){
              float sweep=smoothstep(.24,.81,decalUV.x+.075*roll);
              float gap=roll-.201-sweep*(alt==3.?.241:.388);
              float broad=1.-smoothstep(.077,.077+edge,abs(gap));
              float pin=1.-smoothstep(.018,.018+edge,abs(gap-.122));
              row=max(broad,pin);
              stripe=mix(alt==3.?vec3(.562,.048,.023):vec3(.031,.166,.31),
                alt==3.?vec3(.97,.392,.037):vec3(.081,.467,.586),pin);
            }
            float tape=1.-smoothstep(.009,.009+edge,abs(roll-.052));
            tape*=1.-smoothstep(.006,.044,edge);
            row=max(row,tape);
            stripe=mix(stripe,mix(vec3(.74,.038,.022),vec3(.83,.855,.777),
              smoothstep(.473,.527,fract(decalUV.x*19.))),tape);
            float x=decalUV.x*8.;
            float seam=1.-smoothstep(.004,.011+fwidth(x)*.64,abs(fract(x+.5)-.5));
            float close=1.-smoothstep(.023,.13,fwidth(x));
            float blotch=texture2D(freightWall,vec2(decalUV.x*.7+.13,.021+.15*decalUV.y)).g;
            float lip=1.-smoothstep(.0,.018,min(decalUV.y,1.-decalUV.y));
            float ribs=alt==2.?sin(roll*147.)*(1.-smoothstep(.004,.022,edge)):0.;
            float occlusion=1.-.276*close*seam-lip*.25-.14*grime+.068*ribs;
            diffuseColor.rgb=surface*mix(base,stripe,row)*(.79+.31*blotch)*occlusion;
            float highlight=(1.-smoothstep(.0,.009,abs(fract(x+.5)-.516)));
            diffuseColor.rgb+=vec3(.066,.068,.061)*close*highlight;
            roughnessFactor=.46+.24*grime;metalnessFactor=.24;
          }else if(part==${doors}.){
            // Match each pair of rods to the same 3D latch locations.
            float offset=abs(decalUV.x-.5);
            float sx=offset<.29?offset*.897:.5-(.5-offset)*1.142;
            vec2 q=vec2(.5+sign(decalUV.x-.5)*sx,decalUV.y);
            float alt=mod(state.z,4.);
            vec3 rear=alt<2.?panelColor(vec2(1.,0.),q):panelColor(vec2(0.),decalUV);
            float hardware=1.-smoothstep(.005,.023,min(abs(offset-.093),abs(offset-.29)));
            diffuseColor.rgb=rear*mix(alt==1.?.71:.89,.84,hardware);
            metalnessFactor=.21+.41*hardware;roughnessFactor=.48-.18*hardware;
          }else if(part==${tyreSide}.||part==${embeddedTyre}.){
            vec3 wheel=panelColor(vec2(0.,1.),decalUV);
            float rim=1.-smoothstep(112.,130.,distance(p,vec2(738.,1032.)));
            // Tyre and steel disk share the rotating hub transform, while
            // light, wheel-well occlusion and tread contact remain vertical.
            diffuseColor.rgb=wheel*mix(.46,.92,rim)*(.52+.48*smoothstep(.04,.47,hubY))*(1.-.55*smoothstep(.78,1.036,hubY));
            metalnessFactor=.07+.60*rim;roughnessFactor=.85-.41*rim;
          }else if(part==${hardware}.){
            vec3 alloy=texture2D(freightWall,vec2(.127+.68*decalUV.x,.176+.11*decalUV.y)).rgb;
            float rib=smoothstep(.0,.06,decalUV.y)*(1.-smoothstep(.87,.98,decalUV.y));
            diffuseColor.rgb*=alloy*(.41+.43*rib+.18*decalUV.y);
            metalnessFactor=.58;roughnessFactor=.45;
          }else if(part==${mirror}.){
            pane=.84;
          }else{
            bool side=part==${door}.;
            vec3 detail=side?panelColor(vec2(0.,1.),decalUV):panelColor(vec2(1.),decalUV);
            float paintMask=smoothstep(.121,.47,min(detail.r,min(detail.g,detail.b)));
            vec3 tint=truckPaint/max(.74,max(truckPaint.g,truckPaint.r));
            diffuseColor.rgb=detail*mix(vec3(.71),tint,paintMask);
            metalnessFactor=.22;roughnessFactor=mix(.71,.294,paintMask);
            // Preserve the rubber gaskets and door trim. Daylight entering
            // the opposite window is dimmer than the outside environment.
            if(side){
              float bottom=497.-.243*(p.x-340.);
              float left=318.+93.*pow(clamp((460.-p.y)/355.,0.,1.),1.6);
              float inner=min(min(p.x-left,915.-.034*p.y-p.x),min(p.y-101.,bottom-p.y));
              pane=smoothstep(0.,15.,inner)*(1.-smoothstep(.11,.33,detail.r));
              pane=max(pane,smoothstep(1.,17.,inner)*smoothstep(.024,.11,detail.b-detail.r));
            }else{
              vec2 rel=abs(p-vec2(627.,390.))/vec2(427.,166.);
              pane=(1.-smoothstep(.91,1.,max(rel.x,rel.y)))*(1.-smoothstep(.09,.26,detail.r));
              if(p.y>951.&&p.y<1045.&&abs(p.x-627.)>288.)
                totalEmissiveRadiance+=detail*vec3(.44,.4,.34);
            }
            diffuseColor.rgb=mix(diffuseColor.rgb,detail*vec3(.11,.15,.18),pane);
          }
          if(pane>.005){
            vec2 uv=atmosphereUV(R,roadRotation);
            vec3 skyLight=texture2D(roadSky,uv,1.).rgb;
            vec2 canopyUV=vec2((station-world.z)*.009+R.z*.47,R.y*.84+.173);
            vec3 forest=texture2D(reflectedForest,canopyUV,1.5).rgb;
            float treeLine=.26+.051*sin(25.*R.z+5.*R.x)+.037*sin(43.*R.x)+.32*forest.g;
            float light=smoothstep(treeLine-.021,treeLine+.018,R.y);
            vec3 reflection=mix(forest*.52+vec3(.016,.017,.018),skyLight,light);
            reflection=mix(vec3(.066,.074,.084),reflection,smoothstep(-.052,.004,R.y));
            reflection=landscapeLight(world,R,.69,reflection);
            totalEmissiveRadiance+=reflection*pane*(.124+.55*fresnel);
            metalnessFactor=.38;roughnessFactor=.154;
          }
        }
        ${coachOptics}
        if(part==${paint}.)roughnessFactor=.24;`)
    if(exposureAt){
      instanceLight(shader)
      // The sun and hemisphere are already live on the truck. Only the
      // fixed daylight environment and reflected sky need attenuation.
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_maps>',`
        #include <lights_fragment_maps>
        iblIrradiance*=vehicleExposure;
        radiance*=vehicleExposure;
        if(part==${glass}.||part==${mirror}.||part==${door}.||part==${underbody}.||part==${cowl}.)
          totalEmissiveRadiance*=vehicleExposure;`)
    }
  }
  return mat
}

function contactFinish(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 p;
      attribute vec4 trafficState;
      flat varying vec4 tyres,axles;
      void main(){
        p=position.xz;
        vec2 span=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz));
        axles=trafficState*span.xyxy;
        tyres=vec4(vec2(span.x*.075),span);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 p;
      flat varying vec4 tyres,axles;
      ${vehicleContactGLSL}
      void main(){
        if(axles.x>0.){
          gl_FragColor=vec4(.002,.004,.006,vehicleContact(p,tyres,axles,vec2(0.)));
          #include <colorspace_fragment>
          return;
        }
        vec2 edge=max(abs(p)-vec2(.265,.355),vec2(0.));
        float occlusion=1.-smoothstep(0.,.16,length(edge*vec2(.83,1.34)));
        float opacity=.60*occlusion;
        if(axles.x<0.){
          // Large rigid vehicles use the same wheel centres as the visible
          // tyres, including the second steering axle and the rear bogie.
          vec2 ground=vec2(abs(p.x),p.y)*tyres.zw;
          vec2 gap=abs(ground.yy-axles.yw);
          if(axles.y< -4.){
            gap.x=min(gap.x,abs(ground.y+2.25));
            gap.y=abs(gap.y-.675);
          }
          vec2 front=vec2(ground.x+axles.x,gap.x)/vec2(.35,.48);
          vec2 rear=vec2(ground.x-axles.z,gap.y)/vec2(.54,.49);
          float footprint=min(dot(front,front),dot(rear,rear));
          opacity=max(opacity,.89*(1.-smoothstep(.06,1.,footprint)));
        }
        gl_FragColor=vec4(.025,.027,.035,opacity);
      }`
  })
}

// A makeCar body and the rubber geometry are shared with parking mode.
// Only the finish and add-on plate belong to this vehicle.
function passenger(base,color,id,environment,l,w,stockTraffic=false){
  const body=makeCar({...base,l,w,color,wb:base.wb*l/base.l,rear:base.rear*l/base.l,
    track:base.track*w/base.w,rearTrack:base.rearTrack*w/base.w},{stockTraffic})
  body.name='Highway car '+id
  body.traverse(mesh=>{if(mesh.isMesh&&mesh.name!=='Wheel contact')mesh.castShadow=true})
  const {signal,left,right,rearLeft,rearRight}=body.userData
  const lamps={value:0},mix={value:1}
  const finish=signal&&body.children[0].material
  if(finish){
    Object.assign(finish.uniforms,environment)
    finish.uniforms.id.value=(base.ev||base.phev?32:0)+1+id%31
    finish.uniforms.trafficBlink=lamps
    finish.uniforms.trafficMix=mix
    finish.uniforms.occupied.value=1
    finish.alphaToCoverage=true
    // Restrict the amber light to the outer lamp lenses of the existing car.
    finish.fragmentShader=scenerySample+'uniform float trafficBlink,trafficMix;\n'+finish.fragmentShader
      .replace('vec3 opposite=probe(-viewW,.09);',
        'vec3 opposite=landscapeLight(p,-viewW,1.14,probe(-viewW,.09));')
      .replace('vec3 env=probe(R,rough);',`
        vec3 env=landscapeLight(p,R,rough*12.+.18,probe(R,rough));
        float shade=deckShade(p,sDir);
        float sideView=smoothstep(.362,.461,abs(pos.x));
        if(kind<1.5){
          // The scanned, procedural and taxi shells already have door
          // cuts. A shared second set of seams crosses the actual handles
          // and breaks up into dots during a close pedestrian fly-by.
          gloss=.49+.23*sideView;
          float trace=smoothstep(.25,.62,pos.y);
          L*=.88+.14*trace;
        }else if(kind<2.5){
          // Less reflection at normal incidence keeps the transmission
          // through both panes and the edges of the seats legible.
          float header=smoothstep(.683,.942,pos.y);
          float across=smoothstep(.45,.92,abs(normalize(eyeLocal).x));
          // The opposite pane is brightest looking squarely through
          // both front doors. Keep seat backs and the near driver in
          // shadow under the roof, including during the LOD crossfade.
          float transmission=across*sideView*(1.-smoothstep(.034,.128,pos.z));
          base*=vec3(.96,1.,1.02)*(1.+.28*transmission-.16*header);
          gloss=.366+.154*sideView+.24*F+.069*header;
          env*=vec3(.87,.979,1.);
        }else if(kind>4.5&&kind<5.5){
          L*=.84+.24*smoothstep(.376,.58,pos.y);
        }
      `)
      .replace('#include <tonemapping_fragment>',`
      float litLamp=(kind>3.5&&kind<5.5||kind>7.5&&kind<8.5)?1.:0.;
      gl_FragColor.rgb*=mix(vec3(.41,.48,.57),vec3(1.),max(shade,litLamp));
      gl_FragColor.a=trafficMix;
      if(occupied>.5&&trafficBlink*pos.x>.294&&pos.y>.32&&pos.y<.70){
        // Keep the white projector and red brake cells visible around
        // the flashing element. Do not flash parked cars on stale input.
        float indicator=turnLens(pos,kind,lampFamily);
        if(lampFamily==3.||lampFamily==5.||(lampFamily>=7.&&lampFamily<=12.)){
          bool front=pos.z<-.34&&(abs(kind-4.)<.5||abs(kind-10.)<.5||abs(kind-11.)<.5);
          bool rear=pos.z>.35&&abs(kind-5.)<.5&&pos.y>.42;
          float outboard=smoothstep(.338,.395,abs(pos.x));
          if(front)indicator=outboard*smoothstep(.397,.455,pos.y);
          if(rear)indicator=outboard;
        }
        gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(2.28,.4,.003),indicator);
      }
      #include <tonemapping_fragment>`)
    installStopLamp(finish,base)
  }
  const wheels=[left,right,rearLeft,rearRight].filter(Boolean)
  let door
  return {body,canBlend:!!finish,update(v,blink,travel,coverage){
    if(finish)finish.uniforms.occupied.value=v.parked&&!v.taxi?0:v.fare?2:1
    if(base.id==='b17'&&(v.taxi&&v.rearDoor||v.leftDoor))door??=taxiDoor(body,v.leftDoor?-1:1)
    door?.update(v.leftDoor||v.rearDoor||0)
    mix.value=coverage
    alignContact(body,v)
    // On the sloped driveway a single compression plane at body height
    // would cut off the downhill tyre before it touched the road.
    if(v.wheelOffsets)body.userData.contactPlane.w-=Math.min(...v.wheelOffsets)
    body.position.set(v.x,v.y||0,v.z)
    body.rotation.set(v.gradeAngle||0,-v.yaw,v.bankAngle||0,'YXZ')
    lamps.value=blink
    signal?.(false,v.brake)
    for(const [i,wheel] of wheels.entries()){
      if(v.resident)wheel.position.y=base.tireRadius+(v.wheelOffsets?.[i]||0)
      const half=(i<2?base.track:base.rearTrack)*w/base.w/2
      const right=i%2?half:-half
      const spin=-(travel-(v.turnTravel??0)*right)/base.tireRadius%tau
      const k=v.steerCurve??0
      const steer=i<2?Math.atan2(k*base.wb*l/base.l,1-k*right):0
      wheel.rotation.set(spin,-steer,0,'YXZ')
    }
  },dispose(){
    body.removeFromParent()
    door?.dispose()
    if(finish)finish.dispose()
    // Optional registration inserts share the module-owned body cache.
  }}
}

export function makeHighwayTraffic(sky=null,rotation=0,textures={},forest=null,skyDrift={value:new T.Vector2()},environment=sceneUniforms(),exposureAt){
  const group=new T.Group(),plates=truckPlates()
  group.name='Highway traffic'
  const maps={freightWall:photo(textures.aluminium,4,false),truckPanels:truckPanels(textures),
    chassisMap:photo(textures.chassis,8,false),tailLenses:photo(textures.lamps,4,false)}
  const atlas={...environment,skyDrift,reflectedForest:{value:forest},station:{value:0}}
  const panorama=sky&&exposureAt?{skyDrift,fleetSky:{value:sky},fleetRotation:{value:rotation}}:null
  for(const [key,value] of Object.entries(maps))atlas[key]={value}
  const finish=trafficFinish(plates,sky,rotation,atlas,exposureAt),shadow=contactFinish()
  const batches=[],nearby=new Map(),fleetModels=new Map()
  // The colour-pass coverage fade does not cut holes in opaque vehicle
  // shadows. Reuse a depth program instead of creating a private depth
  // material every time a car crosses the near-detail boundary.
  const depth=new T.MeshDepthMaterial()
  let variants
  const representatives=[]
  // Shared by all three truck LODs. Journey mode schedules these same
  // uniforms individually, without creating a second set of textures.
  const freightMaps=[plates,...Object.values(maps)]
  group.userData.prepare=renderer=>{
    // Truck panels are custom shader uniforms, outside the material's
    // usual .map slot. Upload them before the first delivery vehicle.
    for(const map of freightMaps)renderer.initTexture(map)
    return group.userData.prepareCars()
  }
  group.userData.prepareCars=()=>{
    if(variants)return variants
    // Hold a program reference per shader variant for this trip, never
    // an extra car in the scene. Its geometry belongs to the stock cache.
    variants=new T.Group()
    const seen=new Set()
    for(const base of new Set(trafficFleet)){
      const car=passenger(base,0xffffff,1,environment,base.l,base.w,true)
      const shell=car.body.children[0],key=JSON.stringify(shell.material.defines)
      if(seen.has(key)){car.dispose();continue}
      if(exposureAt){
        passengerLight(shell.material,false,panorama)
        trafficWipers(shell.material)
      }
      seen.add(key)
      representatives.push(base)
      variants.add(shell)
    }
    return variants
  }
  const root=new T.Object3D(),local=new T.Object3D(),world=new T.Matrix4(),lamp=new T.Vector3()
  const palette=new Map()
  let tint=new T.Color()
  let exposure=1
  function batch(name,geom,count,material=finish,cast=false){
    const mesh=new T.InstancedMesh(geom,material,count)
    mesh.name=name
    mesh.count=0
    mesh.visible=false
    mesh.castShadow=cast
    mesh.receiveShadow=material===finish
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    geom.setAttribute('trafficState',new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage))
    if(material!==shadow){
      if(exposureAt){
        const width=material===finish?1:4
        geom.setAttribute('trafficLight',new T.InstancedBufferAttribute(new Float32Array(count*width),width).setUsage(T.DynamicDrawUsage))
      }
      mesh.setColorAt(0,tint)
      mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    }
    batches.push(mesh)
    group.add(mesh)
    return mesh
  }
  // One batch per detail level, regardless of the number of directions,
  // paint finishes, plates, brake lights or turning signals on screen.
  const wheels=surface()
  wheel(wheels,0,0,0,radius,1,2)
  const tyre=batch('Truck wheel',wheels.build(),240,finish,true)
  const trucks=[0,1,2].map(i=>batch('Truck LOD '+i,truck(i),96,finish,i===2))
  const largeMeshes=new Map(),neutral=new T.Color(0xffffff)
  let paneMaterial,operators
  group.userData.attachDrivers=models=>{
    if(models.kenji)operators??=heavyDrivers(group,models)
  }
  function travelGlass(){
    const material=new T.MeshStandardMaterial({color:0x111f29,transparent:true,opacity:.73,
      roughness:.14,metalness:.32,side:T.DoubleSide,depthWrite:false,forceSinglePass:true})
    if(exposureAt)material.defines.JOURNEY_LIGHT=1
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{skyDrift,windowSky:{value:sky},windowTurn:{value:rotation},windowPrint:atlas.truckPanels})
      const paneVars='varying vec2 paneUv;flat varying float visibility,glassPart;\n'
      shader.vertexShader=paneVars+'attribute float trafficPart;attribute vec4 trafficState;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\npaneUv=uv;glassPart=trafficPart;visibility=trafficState.w;')
      shader.fragmentShader=skySample+paneVars+'uniform sampler2D windowSky,windowPrint; uniform float windowTurn;\n'+shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',`
        if(visibility<0.&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))))>1.+visibility)discard;
        vec3 V=normalize(vViewPosition);
        vec3 R=inverseTransformDirection(reflect(-V,normal),viewMatrix);
        float fresnel=pow(max(0.,1.-abs(dot(V,normal))),3.);
        float horizon=smoothstep(.062,.124,R.y+.04*sin(33.*R.z+11.*R.x));
        vec3 sky=texture2D(windowSky,atmosphereUV(R,windowTurn),1.).rgb;
        vec2 q=mix(vec2(${gutter/panelSize}),vec2(${1-gutter/panelSize}),paneUv);
        bool coach=glassPart==${coachWindow}.;
        bool doorGlass=glassPart==${door}.;
        // The door photo includes its own steering wheel. Keep the
        // moving cab and the reflected sky visible through this opening.
        vec2 cell=coach?vec2(0.,2.):vec2(1.);
        vec3 inside=doorGlass?vec3(0.):texture2D(windowPrint,(cell+q)/vec2(2.,3.)).rgb;
        float side=coach?1.-step(.18,paneUv.y):float(doorGlass);
        float front=coach?(1.-side)*(1.-step(.51,paneUv.x)):1.-side;
        float visor=front*(coach?smoothstep(.827,.939,paneUv.y):smoothstep(.765,.831,paneUv.y));
        float curtain=mix(.035,.27,smoothstep(.863,.878,paneUv.y));
        diffuseColor.rgb+=inside*(coach?mix(mix(curtain,.115,front),.46,side):.074);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.38,.67,.81),visor);
        totalEmissiveRadiance=mix(vec3(.015,.025,.028),sky,horizon)*(.078+.315*fresnel);
        diffuseColor.a=min(.966,.827-.143*front+.174*visor+.22*fresnel);`)
      if(exposureAt){
        instanceLight(shader)
        shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_maps>',`
          #include <lights_fragment_maps>
          iblIrradiance*=vehicleExposure;
          radiance*=vehicleExposure;
          totalEmissiveRadiance*=vehicleExposure;`)
      }
    }
    return material
  }
  function heavyMesh(spec,lod){
    const key=spec.heavy+lod
    if(!largeMeshes.has(key)){
      const m=surface(),coach=spec.heavy==='coach',pane=lod===2?surface():null
      if(coach)coachBody(m,pane,lod)
      else stakeBody(m,lod,pane)
      if(lod<2)for(const [i,z] of spec.axles.entries())for(const dir of [-1,1])
        wheel(m,dir*heavyHalfTrack(spec,i),radius,z,radius,dir,lod)
      const shape=m.build()
      if(lod&&(!coach||!pane))curvedGlass(shape,coach?coachWindow:cowl)
      const solid=batch((coach?'Intercity coach':'Stake truck')+' LOD '+lod,shape,96,finish,lod===2)
      let glazing
      if(pane){
        paneMaterial??=travelGlass()
        const window=curvedGlass(pane.build(),coach?coachWindow:cowl)
        glazing=batch(coach?'Coach glazing':'Stake glazing',window,96,paneMaterial)
      }
      largeMeshes.set(key,{solid,glazing})
    }
    return largeMeshes.get(key)
  }
  group.userData.prepareCoach=()=>heavyMesh(largeBody('coach'),2).glazing
  // The driven vehicle needs its own door transforms and clear windscreen,
  // while keeping the fleet's atlas, exposure and tyre calibration.
  group.userData.cabParts=()=>{
    const rim=surface()
    wheel(rim,0,0,0,radius,1,2)
    return {surface,radius,finish,shadow,rim:rim.build()}
  }
  group.userData.prepareFreight=enqueue=>{
    // Priority tasks are inserted at the head. Upload the atlas before
    // compiling the glass that shares it, on separate warm-up frames.
    enqueue(group.userData.prepareCoach(),{priority:true})
    enqueue(trucks[0],{maps:freightMaps,priority:true})
  }
  const shade=batch('Traffic contact',new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),192,shadow)
  // Derive every passenger silhouette from its actual body, including
  // parked cars and vehicles on other carriageways. One draw per model
  // at each distance keeps the fleet affordable in all three mirrors.
  function fleetModel(base,city,d){
    const far=!city&&d>=210
    const key=(city?'City ':'Car LOD '+(far?0:1)+' ')+base.id
    if(!fleetModels.has(key)){
      const car=passenger(base,0xffffff,1,environment,base.l,base.w,true)
      // Align the clustering grid to each thin tail light strip. A denser
      // grid alone can bury a strip in the boot (especially on the SU7).
      const density=city?(base.id==='m03'?1.06:1)
        :far?(base.id==='et5'?.89:.61)
        :base.id==='su7'?1.14:1.236
      const geometry=distanceBody(car.body,base,density)
      const material=streetFinish(car.body.children[0].material,base,geometry)
      if(exposureAt)passengerLight(material,true,panorama)
      const mesh=batch(key,geometry,96,material,!far)
      geometry.setAttribute('trafficSpin',new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count*4),4)
        .setUsage(T.DynamicDrawUsage))
      fleetModels.set(key,mesh)
    }
    return fleetModels.get(key)
  }
  // Instancing changes the shader key even for the same paint. Use real
  // zero-count traffic batches. The priority queue inserts at its head.
  group.userData.prepareStreet=enqueue=>{
    group.userData.prepareCars()
    for(let i=representatives.length-1;i>=0;i--)
      enqueue(fleetModel(representatives[i],true,0),{priority:true})
  }
  function instance(mesh,mat,v,blink,coverage=0,ev=false,street=false){
    const i=mesh.count++
    mesh.setMatrixAt(i,mat)
    if(mesh.instanceColor){
      mesh.setColorAt(i,tint)
      if(exposureAt){
        const light=mesh.geometry.attributes.trafficLight
        if(street)light.setXYZW(i,exposure,lamp.x,lamp.y,lamp.z)
        else light.setX(i,exposure)
      }
      const parked=(street||v.heavy)&&v.parked&&!v.taxi
      // Plate atlas rows occupy six low bits. Keep the rear taxi
      // passenger with the driver through the detail transition.
      const serial=(street?1+v.id%31:v.id%32)+(ev?32:0)+(parked?64:street&&v.fare?128:0)
      mesh.geometry.attributes.trafficState.setXYZW(i,blink,+!!v.brake,serial,v.visibility<1?v.visibility-1:coverage)
    }
  }
  // All live instances are densely rewritten from zero every update. This
  // survives sorting, respawns and missed draws: replace (don't append to)
  // a pending range. Three still allocates the full array for new GL buffers.
  function activePrefix(attribute,count){
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(0,count*attribute.itemSize)
    attribute.needsUpdate=true
  }
  function place(x,y,z,rx,ry){
    local.rotation.set(rx,ry,0,'YXZ')
    local.position.set(x,y,z)
    local.updateMatrix()
    return world.multiplyMatrices(root.matrix,local.matrix)
  }
  // Contact decals only scale the two horizontal axes and lift along
  // the vehicle's local up axis. Keep its bank, grade and body scaling.
  function contact(h,w,l,base){
    // Normalise the axle positions before applying the instance transform.
    // The same four floats follow a compacted mirror stream. Trucks retain
    // their long chassis footprint and cannot inherit a previous car's row.
    const axles=shade.geometry.attributes.trafficState
    if(base?.heavy){
      axles.setXYZW(shade.count,-base.track*.5/w,base.axles[0]/l,base.rearTrack*.5/w,(base.l*.5-base.rear)/l)
    }else if(base){
      const rear=base.l*.5-base.rear
      axles.setXYZW(shade.count,base.track*.5/w,(rear-base.wb)/l,base.rearTrack*.5/w,rear/l)
    }else axles.setXYZW(shade.count,0,0,0,0)
    const e=world.copy(root.matrix).elements
    for(let i=0;i<3;i++){
      e[i]*=w
      e[i+8]*=l
      e[i+12]+=h*e[i+4]
    }
    return world
  }
  // In a dense parking row preserve cars within touching distance and
  // graduate the others to their instanced, model-specific silhouettes.
  // Using the fifth distance as the fade edge keeps the transition smooth
  // when two neighbours change order, including with a detached camera.
  const row=[]
  function parkedLimit(cars,focus){
    row.length=0
    for(const v of cars){
      if(v.type!=='car'||!v.detailRange)continue
      const dx=v.x-focus.x,dz=v.z-focus.z
      if(Math.abs(dx)>=v.detailRange||Math.abs(dz)>=v.detailRange)continue
      const d=Math.hypot(dx,dz)
      if(d<v.detailRange)row.push(d)
    }
    return row.length<5?Infinity:Math.max(8,row.sort((a,b)=>a-b)[4])
  }
  group.userData.batches=batches
  group.userData.update=(sim,observer,width)=>{
    atlas.station.value=sim.ego.s
    for(const m of batches)m.count=0
    for(const car of nearby.values())car.body.visible=false
    const focus=observer||sim.ego
    // Switch to the instanced silhouette at roughly the same apparent
    // size. Keep close inspections and parked-vehicle overrides intact.
    const range=sim.city?29:76
    // Free-drive streets pass an observer as well as the camera budget.
    // Keep the same transition across 560/672 px changes during braking.
    const detail=observer&&sim.city&&width?Math.min(range,Math.max(17,width/41)):
      width&&!observer?Math.min(range,Math.max(sim.city?22:40,width/(sim.city?41:21))):range
    const limit=sim.stops?.parked?.length?parkedLimit(sim.stops.parked,focus):Infinity
    for(const v of sim.traffic){
      if(v.type==='bus'||v.visibility===0)continue
      const isTruck=v.type==='truck'
      const d=observer||sim.city||sim.network?.current||v.detailRange!==undefined?
        Math.hypot(v.x-focus.x,v.z-focus.z):Math.abs(v.s-sim.ego.s)
      const travel=v.travel??(v.opposite?-v.s:v.s)
      const blink=v.signal&&((sim.time*1.5+v.id*.37)%1)<.5?v.signal:0
      const heavy=isTruck&&largeBody(v.heavy)
      const color=heavy?.heavy==='stake'?0xa32b26:heavy?.heavy==='coach'?
        [0x7d252b,0x196080,0x11695e][Math.floor(v.id/5)%3]:trafficPaint(v.id,isTruck)
      const base=trafficModel(v.id)
      if(exposureAt){
        exposure=exposureAt(v,sim.day)
        if(!isTruck){
          lamp.set(0,0,0)
          if(sim.day<.72&&d<95)group.userData.streetLampLight?.(v,lamp,(.72-sim.day)*Math.min(1,(95-d)/16))
        }
      }
      let coverage=0
      // The fixed shell cannot swing the rear door. Keep a boarding taxi
      // on its normal approach range even in a small driving image.
      const approach=observer&&sim.city&&v.taxi&&v.rearDoor?range:detail
      const close=v.detailRange&&v.parked?Math.min(limit,v.detailRange):v.detailRange??approach
      if(!isTruck&&d<close){
        let car=nearby.get(v.id)
        if(!car){
          car=passenger(base,color,v.id,environment,v.l,v.w,true)
          if(exposureAt){
            const material=car.body.children[0].material
            passengerLight(material,false,panorama)
            car.wipe=trafficWipers(material)
          }
          for(const mesh of car.body.children)if(mesh.castShadow)mesh.customDepthMaterial=depth
          nearby.set(v.id,car)
          group.add(car.body)
        }
        car.body.visible=true
        if(exposureAt){
          const uniforms=car.body.children[0].material.uniforms
          uniforms.vehicleExposure.value=exposure
          uniforms.vehicleLamp.value.copy(lamp)
          car.wipe(v,sim,d)
        }
        const fade=v.detailRange&&v.parked?Math.min(6,Math.max(2.8,close-5.2)):sim.city||v.detailRange||v.crossing?6:Math.min(18,close*.25)
        coverage=car.canBlend?Math.min(1,(close-d)/fade):1
        car.update(v,blink,travel,coverage)
        if(coverage===1)continue
      }
      // trafficPaint selects from a finite palette. Instance attributes
      // copy the linear RGB values, so they never retain a mutable tint.
      if(!palette.has(color))palette.set(color,new T.Color(color))
      tint=palette.get(color)
      root.position.set(v.x,v.y||0,v.z)
      root.rotation.set(v.gradeAngle||0,-v.yaw,v.bankAngle||0,'YXZ')
      if(isTruck)root.scale.setScalar(1)
      else root.scale.set(v.w/base.w,(v.h??base.h)/base.h,v.l/base.l)
      root.updateMatrix()
      if(!isTruck){
        const proxy=fleetModel(base,!!sim.city,d)
        // Match the near car's YXZ rotation, including differential
        // travel on bends. Reduce the large common phase before upload.
        const k=v.steerCurve??0,half=base.track*v.w/base.w/2,lever=k*base.wb*v.l/base.l
        proxy.geometry.attributes.trafficSpin.setXYZW(proxy.count,-travel/base.tireRadius%tau,
          (v.turnTravel??0)*v.w/base.w/base.tireRadius,
          k?-Math.atan2(lever,1+k*half):0,k?-Math.atan2(lever,1-k*half):0)
        instance(proxy,root.matrix,v,blink,coverage,base.ev||base.phev,true)
        if(!coverage&&!(v.visibility<.5))instance(shade,contact(.012,v.w*1.57,v.l*1.27,base),v)
        continue
      }
      const closeTruck=heavy&&v.truckRange!=null?v.truckRange+heavy.l/2:(v.truckRange??88)
      const lod=d<closeTruck?2:d<210?1:0
      if(heavy){
        const {solid,glazing}=heavyMesh(heavy,lod)
        instance(solid,root.matrix,v,blink)
        if(glazing){
          instance(glazing,root.matrix,v,blink)
          glazing.setColorAt(glazing.count-1,neutral)
          if(!v.parked&&d<34&&!(v.visibility<1))operators?.draw(v,root.matrix,sim.time,d)
        }
      }else instance(trucks[lod],root.matrix,v,blink)
      if(!(v.visibility<.5))instance(shade,contact(.005,v.w*1.54,v.l*1.25,heavy),v)
      if(lod===2)for(const [i,z] of (heavy?heavy.axles:axles).entries())for(const dir of [-1,1]){
        const spin=x=>-dir*(travel-(v.turnTravel??0)*dir*x)/radius%tau
        const k=v.steerCurve??0
        const turning=heavy?i<heavy.steering:z<0,half=heavy?heavyHalfTrack(heavy,i):1.064
        const lever=heavy?heavy.l*.5-heavy.rear-z:8.28
        const steer=turning?Math.atan2(lever*k,1-dir*half*k):0
        instance(tyre,place(dir*half,radius,z,spin(half),(dir<0?Math.PI:0)-steer),v,0)
        if(!turning){
          const inner=heavy?half-.306:.724
          instance(tyre,place(dir*inner,radius,z,spin(inner),dir<0?Math.PI:0),v,0)
        }
      }
    }
    operators?.finish()
    for(const [id,car] of nearby)if(!car.body.visible){
      car.dispose()
      nearby.delete(id)
    }
    for(const m of batches){
      m.visible=m.count>0
      if(!m.visible)continue
      activePrefix(m.instanceMatrix,m.count)
      activePrefix(m.geometry.attributes.trafficState,m.count)
      const spin=m.geometry.attributes.trafficSpin
      if(spin)activePrefix(spin,m.count)
      if(m.instanceColor){
        activePrefix(m.instanceColor,m.count)
        if(exposureAt)activePrefix(m.geometry.attributes.trafficLight,m.count)
      }
      m.boundingSphere=null
    }
  }
  group.userData.dispose=()=>{
    operators?.dispose()
    if(variants)for(const shell of variants.children)shell.material.dispose()
    variants=null
    representatives.length=0
    depth.dispose()
    for(const car of nearby.values())car.dispose()
    nearby.clear()
    for(const m of fleetModels.values())m.material.dispose()
    fleetModels.clear()
    paneMaterial?.dispose()
    largeMeshes.clear()
    for(const m of batches){m.dispose();m.geometry.dispose()}
    for(const map of Object.values(maps))map.dispose()
    plates.dispose();finish.dispose();shadow.dispose()
    group.clear()
  }
  return group
}
