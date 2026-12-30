import {sprayHz,sprayTicks} from '../sim/wet-trail.js'
import {beaconPulse} from '../sim/beacon.js'
import * as T from 'three'
import {randomSequence} from './primitives.js'
import {trucksFor,axlesFor} from '../sim/runway.js'
import {a380} from '../sim/models.js'
import {clamp} from '../sim/aero.js'

// A fan of droplets thrown from each main gear truck. Particle age controls
// spreading and settling so the plume ends at the actual touchdown station.
export function wheelSpray(scene,a) {
  const trucks=trucksFor(a)
  const wide=a.model==='a380',track=wide?a380.mainHalfTrack:.595,width=wide?a380.mainHalfWidth:.2667
  const rand=randomSequence(20),count=1240
  const positions=new Float32Array(4*count*3),seeds=new Float32Array(4*count*4)
  for(let i=0;i<4;i++){
    const [wheel,z]=trucks[i]
    // Use the last axle as the visible origin of each pair's wake. The
    // simulation measures normal loads per truck, not per individual tyre.
    const rear=z+axlesFor(a,wheel).at(-1)
    for(let j=0;j<count;j++){
      const tyre=j&1?1:-1,edge=j&2?1:-1,index=i*count+j
      positions[3*index]=wheel+tyre*track+edge*width
      positions[3*index+1]=.08
      positions[3*index+2]=rear
      seeds[4*index]=i
      seeds[4*index+1]=(j+rand())/count
      seeds[4*index+2]=edge*(.12+.88*rand())*(edge===tyre?1:.61)
      seeds[4*index+3]=rand()
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(positions,3))
  g.setAttribute('seed',new T.BufferAttribute(seeds,4))
  const flash={value:0}
  const m=new T.ShaderMaterial({
    uniforms:{poses:{value:null},loads:{value:null},head:{value:0},phase:{value:0},wind:{value:new T.Vector2()},
      viewportHeight:{value:1},flash},
    transparent:true,depthWrite:false,
    vertexShader:`attribute vec4 seed;
      uniform float phase,viewportHeight,flash;
      uniform int head;
      uniform vec4 poses[${sprayTicks}],loads[${sprayTicks}];
      uniform vec2 wind;
      varying float opacity,blink;
      void main(){
        float age=fract(seed.y+phase)*.76;
        float ticks=age*${sprayHz}.;
        int slot=(head+${sprayTicks}-int(ticks))%${sprayTicks};
        vec4 pose=poses[slot],pressure=loads[slot];
        float speed=pose.w;
        float lift=smoothstep(10.,76.,speed);
        // Split side jets merge behind the bogie. Ballistic rise, initial
        // momentum loss and entrainment are visual approximations in metres.
        float drag=age/(1.+2.65*age);
        float x=position.x+seed.z*drag*(3.2+10.6*lift);
        float height=position.y+age*((1.55+5.9*seed.w)*lift-5.85*age);
        float z=position.z+speed*(fract(ticks)/${sprayHz}.-.28*drag);
        float c=cos(pose.z),s=sin(pose.z);
        vec2 at=pose.xy+mat2(c,s,-s,c)*vec2(x,z)+wind*(age-drag);
        vec4 p=modelViewMatrix*vec4(at.x,height,at.y,1.);
        gl_Position=projectionMatrix*p;
        // The same physical puff must not change size relative to a tyre
        // when changing lens, resolution or rendering the wet mirror.
        // Avoid a row of equally bright beads wherever the high, wide
        // droplets used to coincide. Broaden the initial cone without
        // multiplying the optical coverage of the same volume of water.
        float scatter=fract(83.73*seed.z+57.41*seed.y);
        float diameter=(.58+2.32*age)*(.84+.39*scatter);
        float coverage=(.36+2.53*age)/diameter;
        float pixels=diameter*viewportHeight*.5*projectionMatrix[1][1]/max(-p.z,1.);
        gl_PointSize=clamp(pixels,1.,48.);
        float load=pressure[int(seed.x)];
        float settle=smoothstep(.0,.08,height);
        float fade=(1.-age/.76)*settle*min(1.,pixels*pixels);
        opacity=sqrt(smoothstep(0.,.21,load))*lift*fade*coverage*coverage*.105;
        blink=flash*(1.-smoothstep(0.,.33,age))*(1.-smoothstep(2.,8.,abs(x)));
        if(opacity<.001)gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader:`varying float opacity,blink;
      void main(){
        float d=length(gl_PointCoord-.5);
        vec3 tint=mix(vec3(.217,.263,.331),vec3(1.06,.104,.059),blink);
        gl_FragColor=vec4(tint,opacity*(1.-smoothstep(.02,.5,d)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const mist=new T.Points(g,m),viewport=new T.Vector4()
  mist.name='Main gear spray'
  // Render the same particles into the existing linear pavement mirror.
  // The direct camera encodes the colour only on the final output pass.
  mist.layers.enable(1)
  mist.frustumCulled=false
  mist.onBeforeRender=renderer=>{m.uniforms.viewportHeight.value=renderer.getCurrentViewport(viewport).w}
  scene.add(mist)
  return a=>{
    const trail=a.ground.trail
    const age=trail?Math.round(a.time*sprayHz)-trail.last:Infinity
    mist.visible=age>=0&&age<sprayTicks
    if(mist.visible){
      m.uniforms.poses.value=trail.poses
      m.uniforms.loads.value=trail.loads
      m.uniforms.head.value=trail.head
      m.uniforms.phase.value=(a.time/.76)%1
      m.uniforms.wind.value.set(a.crosswind,a.wind)
    }
    flash.value=beaconPulse(a,true)?clamp(1-a.h/12,0,1):0
  }
}

// One fixed buffer for all five trucks. Reconstruct the short emission path
// from contact velocity so a slow frame cannot drag the puff along the runway.
export function tyreSmoke(scene){
  const rand=randomSequence(712),count=96
  const seeds=Array.from({length:count},(_,i)=>({
    t:i/count,x:rand()*2-1,z:rand()*2-1,rise:rand(),size:.7+.6*rand()
  }))
  const geometry=new T.BufferGeometry()
  const positions=new T.BufferAttribute(new Float32Array(5*count*3),3).setUsage(T.DynamicDrawUsage)
  const style=new T.BufferAttribute(new Float32Array(5*count*2),2).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',positions)
  geometry.setAttribute('style',style)
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{viewportHeight:{value:1}},
    vertexShader:`attribute vec2 style;
      uniform float viewportHeight;
      varying float opacity;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(style.x*viewportHeight*.5*projectionMatrix[1][1]/max(1.,-p.z),1.,160.);
        opacity=style.y;
      }`,
    fragmentShader:`varying float opacity;
      void main(){
        float d=length(gl_PointCoord-.5);
        gl_FragColor=vec4(.84,.85,.86,opacity*(1.-smoothstep(.02,.5,d)));
      }`
  })
  const cloud=new T.Points(geometry,material),viewport=new T.Vector4()
  cloud.frustumCulled=false
  cloud.onBeforeRender=renderer=>{material.uniforms.viewportHeight.value=renderer.getCurrentViewport(viewport).w}
  scene.add(cloud)
  return a=>{
    let n=0
    for(const [i,c] of a.ground.contacts.entries()){
      if(!c?.strength||a.time-c.time>c.duration+1.8)continue
      for(const seed of seeds){
        const t=.55*seed.t,age=a.time-c.time-t
        if(t>c.duration||age<0||age>=1.8)continue
        const spread=.71+age*2.15
        const lift=.26+age*(.68+seed.rise*2.9)
        positions.setXYZ(n,c.x+c.vx*t+a.crosswind*age+seed.x*spread,lift,
          -c.s-c.vs*t+a.wind*age+seed.z*spread)
        const fade=(1-age/1.8)**2*(1-.86*seed.t)
        style.setXY(n++,seed.size*(1.35+age*3.1),fade*c.strength*(i===4?.07:.22))
      }
    }
    cloud.visible=n>0
    if(n){
      geometry.setDrawRange(0,n)
      positions.needsUpdate=style.needsUpdate=true
    }
  }
}
