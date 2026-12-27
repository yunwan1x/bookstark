import * as T from 'three'
import {freightSize,trafficModel} from '../highway/highway-sim.js'
import {freightAxles} from '../highway/highway-traffic.js'
import {coachSpec} from './bus-duty.js'
import {weatherFor,roadCover,sheltered} from './weather.js'
import {waterAt} from './road-water.js'
import {largeBody} from '../../vehicles/heavy-spec.js'

// Two shared batches, independent of traffic density. The camera, mirrors
// and reversing display see the same footprints and wheel positions.
const limit=24
function batch(group,name,geometry,attributes,shader){
  for(const key of attributes){
    const field=new T.InstancedBufferAttribute(new Float32Array(limit*4),4)
    geometry.setAttribute(key,field.setUsage(T.DynamicDrawUsage))
  }
  geometry.instanceCount=0
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    // Preserve the road's coverage mask for the wet lens.
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,...shader
  })
  const mesh=new T.Mesh(geometry,material)
  mesh.visible=mesh.frustumCulled=false
  mesh.name=name
  mesh.raycast=()=>{}
  group.add(mesh)
  return {geometry,attrs:geometry.attributes,flush(count){
    geometry.instanceCount=count
    mesh.visible=count>0
    if(count)for(const key of attributes)geometry.attributes[key].needsUpdate=true
  }}
}

function roadLight(group){
  const geometry=new T.InstancedBufferGeometry()
  // A front and rear patch in one instance. Their longitudinal axes point
  // away from the two bumpers. Neither patch extends under the chassis.
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    -1,0,1, 1,0,1, -1,1,1, 1,1,1, -1,0,-1, 1,0,-1, -1,1,-1, 1,1,-1
  ],3))
  geometry.setIndex([0,1,2,2,1,3,4,5,6,6,5,7])
  return batch(group,'Traffic · road lighting',geometry,['origin','axis','power'],{
    blendDst:T.OneFactor,
    vertexShader:`
      attribute vec4 origin,axis,power;
      varying vec4 patchUV;
      varying vec2 aggregate;
      varying vec3 radiance;
      void main(){
        vec2 right=axis.xy;
        vec2 forward=vec2(right.y,-right.x);
        bool front=position.z>0.;
        float span=front?power.w:mix(2.25,5.1,power.z);
        float along=position.y*span;
        float halfWidth=axis.w+(front?.69+.275*along:.58+.19*along);
        float lateral=position.x*halfWidth;
        float station=position.z*(origin.w+along);
        vec3 p=origin.xyz;
        p.xz+=right*lateral+forward*station;
        p.y+=.031+axis.z*station;
        vec3 eye=normalize(cameraPosition-origin.xyz);
        float alignment=max(0.,dot(eye.xz,forward)*position.z);
        // As the observer moves across a lane the narrow wet streak
        // shifts towards the observer while the broad diffuse pool stays.
        float drift=clamp(dot(eye.xz,right),-.5,.5)*along*.35;
        radiance=vec3(front?power.x:power.y,power.z*alignment*alignment,drift);
        patchUV=vec4(lateral,along,axis.w,position.y*position.z);
        aggregate=p.xz;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec4 patchUV;
      varying vec2 aggregate;
      varying vec3 radiance;
      void main(){
        float x=patchUV.x,z=patchUV.y;
        float d=abs(x)-patchUV.z;
        float t=abs(patchUV.w);
        bool front=patchUV.w>0.;
        float width=front?.47+.214*z:.32+.16*z;
        float beam=1.-smoothstep(.0,1.24,abs(d)/width);
        float envelope=1.-smoothstep(.17,1.,t);
        float onset=smoothstep(.0,front?.85:.23,z);
        float trace=abs(abs(x-radiance.z)-patchUV.z)/(.18+.045*z);
        float filament=1.-smoothstep(.03,1.,trace);
        // Break the specular tail into shorter streaks on the aggregate.
        // Sample in world space so the grit stays fixed under moving lights.
        vec2 grain=mat2(.93,.37,-.37,.93)*aggregate;
        vec3 chip=fract(floor(grain.xyx*109.)*vec3(.1031,.1030,.0973));
        chip+=dot(chip,chip.yzx+33.33);
        float rough=fract((chip.x+chip.y)*chip.z);
        float resolved=1.-smoothstep(.003,.082,length(fwidth(aggregate)));
        float fleck=.72+resolved*(rough-.5)*.47;
        float energy=beam*(front?.53:.54)*(.56+.65*fleck)+filament*fleck*radiance.y;
        vec3 hue=front?vec3(.86,.947,1.):vec3(1.,.041,.014);
        gl_FragColor=vec4(hue*radiance.x*energy*envelope*onset,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

function wheelMist(group,clock,day){
  const geometry=new T.InstancedBufferGeometry(),vertices=[],seed=[],indices=[],bursts=[]
  let n=46
  const rand=()=>((n=Math.imul(n,1664525)+1013904223)>>>0)/4294967296
  // Store a stable random phase per particle, not four new random phases
  // per corner. Each burst starts from the wheel that actually hit water.
  for(const side of [-1,1]){
    for(let i=0;i<42;i++){
      const j=vertices.length/3,a=rand(),b=rand(),c=rand()
      const axle=i<16?0:i<29?1:2
      for(const y of [-1,1])for(const x of [-1,1]){
        vertices.push(x,y,side)
        seed.push(a,b,c,axle)
      }
      const target=axle===0?indices:bursts
      target.push(j,j+1,j+2,j+2,j+1,j+3)
    }
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('seed',new T.Float32BufferAttribute(seed,4))
  // Draw only the rear mist when all tyres are between pools.
  geometry.setIndex(indices.concat(bursts))
  geometry.userData.mistIndices=indices.length
  return batch(group,'Traffic · tyre spray',geometry,['hub','motion','wheel','splash'],{
    uniforms:{clock,day},
    vertexShader:`
      uniform float clock,day;
      attribute vec4 seed,hub,motion,wheel,splash;
      varying vec2 disc;
      varying vec4 droplet;
      void main(){
        bool mist=seed.w<.5;
        bool front=seed.w>1.5;
        float side=position.z;
        float hit=front?(side<0.?splash.z:splash.w):(side<0.?splash.x:splash.y);
        if(!mist&&hit<.005){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec2 right=motion.xy,forward=vec2(right.y,-right.x);
        float speed=motion.w;
        float rate=clamp(speed*.045,0.,1.);
        float heavy=smoothstep(2.5,4.25,wheel.y);
        // The wake of the box body keeps the two tyre plumes suspended
        // for longer behind a moving truck. Avoid a screen-wide veil.
        float life=mist?.22+seed.x*.26:.085+(.098+.24*rate)*seed.x;
        float t=fract(clock/life+seed.y+hub.w);
        float trail=speed*life*t*(mist?.19+.40*seed.z:.085+.245*seed.z);
        float station=(front?wheel.y:wheel.x)-trail;
        float h=.045+4.905*life*life*t*(1.-t);
        if(mist)h+=rate*(.28+.41*heavy)*t;
        float spread=mist?(seed.z-.16)*(.17+rate*.63):(.24+seed.y)*(.46+rate*.77);
        float track=side*(wheel.z+spread*t*(1.+.44*heavy));
        vec3 p=hub.xyz;
        p.xz+=forward*station+right*track;
        p.y+=h+station*motion.z;
        vec4 view=viewMatrix*vec4(p,1.);
        // Elongate droplets along their projected velocity. The broad mist
        // is advected along the tyre track closer to the ground.
        vec2 dx=side*right*spread-forward*speed*life*(mist?.54:.29);
        vec2 dv=(mat3(viewMatrix)*vec3(dx.x,4.905*life*life*(1.-2.*t),dx.y)).xy;
        vec2 axis=dv*inversesqrt(max(dot(dv,dv),.00001));
        float radius=mist?.077+t*(.24+.39*rate)*(.67+.54*seed.x):.005+.016*seed.z;
        if(mist)radius*=1.+.44*heavy;
        float lengthwise=mist?radius*(1.28+seed.y)+.16:radius+min(.064,length(dv)*.029);
        view.xy+=axis*position.x*lengthwise+vec2(-axis.y,axis.x)*position.y*radius*.71;
        vec3 tint=mix(vec3(.073,.087,.11),vec3(.57,.61,.63),day);
        float alpha=mist?(.05+.065*rate)*(.69+.82*hit):.57*hit;
        alpha*=wheel.w*(1.+.42*heavy)*smoothstep(.0,.19,t)*(1.-smoothstep(.25,1.,t));
        disc=position.xy;
        droplet=vec4(tint*(mist?.85:1.16),alpha);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying vec2 disc;
      varying vec4 droplet;
      void main(){
        float opacity=max(0.,1.-dot(disc,disc));
        gl_FragColor=vec4(droplet.rgb,droplet.a*opacity*opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

function smooth(x){
  x=Math.max(0,Math.min(1,x))
  return x*x*(3-2*x)
}
function strike(road,s,x,weather,trail){
  const pool=waterAt(road,s,x,weather)
  // A high-speed wheel leaves the short depression before the droplets
  // land. Sample its path behind the hub to let that plume fall away.
  if(pool>.92||Math.abs(trail)<.25)return pool
  return Math.max(pool,.67*waterAt(road,s-trail,x,weather),.28*waterAt(road,s-trail*2,x,weather))
}

// Reuse traffic's small collision neighbourhood to stop a low beam at the
// next vehicle in the queue, while allowing light alongside a turning car.
function lightReach(v,road,c,t){
  let reach=road?.kind==='highway'?16:road?.kind==='alley'?9:12.5
  if(v.near)for(const o of v.near){
    if(!(o.w>=1&&o.l>=2&&Number.isFinite(o.yaw)))continue
    const dx=o.x-v.x,dz=o.z-v.z
    const z=dx*t-dz*c
    if(z<=0||Math.abs(dx*c+dz*t)>.46*o.w)continue
    const a=v.yaw-o.yaw
    const span=Math.abs(Math.cos(a))*o.l+Math.abs(Math.sin(a))*o.w
    reach=Math.min(reach,Math.max(.25,z-(v.l+span)*.5+.45))
  }
  return reach
}

export function trafficWeather(net,exposureAt){
  const group=new T.Group(),clock={value:0},day={value:1}
  const lights=roadLight(group),mist=wheelMist(group,clock,day)
  const beams=lights.attrs,spray=mist.attrs
  let nLights,nMist,film,weather,burst
  function add(v,d2,driver){
    if(d2>94*94||v.parked||v.type==='cycle')return
    const player=!!driver,vehicle=driver?.vehicle
    const speed=player?(vehicle.gear==='R'?0:vehicle.v):v.v
    const road=player?driver.info?.road:v.road
    if(road?.kind==='garage'||(!film&&day.value>=.72&&road?.kind!=='highway'))return
    const exposure=player?1:exposureAt(v,day.value)
    const night=1-smooth((exposure-.47)/.29)
    // The player's headlights already use their own lamp projection.
    const brake=player?(driver.footBrake??vehicle.braking):v.brake
    const lit=player?(brake?1-day.value:0):night
    const moving=film>0&&speed>1.6&&d2<67*67&&nMist<limit
    if(!(lit>.001&&nLights<limit)&&!moving)return
    const shape=player?driver.car:v.type==='truck'?(largeBody(v.heavy)||freightSize):v.type==='bus'?coachSpec:v.body||trafficModel(v.id)
    const c=Math.cos(v.yaw),t=Math.sin(v.yaw)
    const s=player?driver.info?.s:v.local
    const slope=Math.tan(v.gradeAngle||0)
    const roof=road&&Number.isFinite(s)?roadCover(road.id,s):0
    let wet=film*(1-roof)
    if(wet&&(player||!road||road.oneWay||road.custom)){
      const station=player?driver.info:net.nearest(v.x,v.z,v.y)
      if(sheltered(net,v,station))wet=0
    }
    const distance=Math.sqrt(d2)
    if(lit>.001&&nLights<limit){
      const fade=lit*(1-smooth((distance-55)/39))
      const front=player?0:.072*fade
      const back=(brake?.129:.012)*fade
      const reach=player?0:lightReach(v,road,c,t)
      beams.origin.setXYZW(nLights,v.x,v.y||0,v.z,shape.l*.5-.12)
      beams.axis.setXYZW(nLights,c,t,slope,shape.w*.366)
      beams.power.setXYZW(nLights,front,back,wet,reach)
      nLights++
    }
    if(!moving||wet<.01)return
    // The truck's handling model uses the tandem bogie centre. Spray
    // leaves the last tyre, behind that centre and beside the flap.
    const truck=v.type==='truck'
    const rear=truck?-(shape.axles||freightAxles).at(-1):shape.rear-shape.l*.5
    const front=truck?-(shape.axles||freightAxles)[0]:rear+shape.wb,track=.5*shape.track
    const a=player?v.yaw-driver.info.yaw:0
    const dir=player?Math.cos(a):v.leg?.dir||1
    const shift=player?Math.sin(a):0
    const x=player?driver.info.offset:v.offset*dir
    const along=s+dir*rear,across=x+shift*rear
    const ahead=s+dir*front,cross=x+shift*front
    const trail=speed*.047*dir
    const rl=strike(road,along+shift*track,across-dir*track,weather,trail)
    const rr=strike(road,along-shift*track,across+dir*track,weather,trail)
    const fl=strike(road,ahead+shift*track,cross-dir*track,weather,trail)
    const fr=strike(road,ahead-shift*track,cross+dir*track,weather,trail)
    // Crawling through a puddle throws a small fan; a thin film alone
    // does not form a suspended wake at parking speeds.
    const hit=Math.max(rl,rr,fl,fr)
    const lift=Math.max(smooth((speed-5.35)/5.2),hit*smooth((speed-1.6)/4.8))
    const opacity=wet*lift*(1-smooth((distance-39)/28))
    if(opacity<.015)return
    if(hit>.004)burst=true
    spray.hub.setXYZW(nMist,v.x,v.y||0,v.z,player?.403:(v.id*.314159)%1)
    spray.motion.setXYZW(nMist,c,t,slope,speed)
    spray.wheel.setXYZW(nMist,rear,front,track,opacity)
    spray.splash.setXYZW(nMist,rl,rr,fl,fr)
    nMist++
  }
  return {group,begin(p,state){
    nLights=nMist=0
    burst=false
    day.value=state.day
    clock.value=state.time
    weather=state.weather
    film=weatherFor(weather).film
    const ego=state.vehicle?.pose
    if(ego&&!state.walker&&state.car)add(ego,(p.x-ego.x)**2+(p.z-ego.z)**2,state)
  },add,finish(){
    lights.flush(nLights)
    const geometry=mist.geometry
    geometry.setDrawRange(0,burst?geometry.index.count:geometry.userData.mistIndices)
    mist.flush(nMist)
  }}
}
