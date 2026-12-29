import {sprayHz,sprayTicks} from '../sim/wet-trail.js'
import * as T from 'three'
import {randomSequence,mesh} from './primitives.js'
import {trucksFor} from '../sim/runway.js'
import {clamp} from '../sim/aero.js'

// A fan of droplets thrown from each main gear truck. Particle age controls
// spreading and settling so the plume ends at the actual touchdown station.
export function wheelSpray(scene,a) {
  const trucks=trucksFor(a)
  const rand=randomSequence(20),samples=[]
  for(const [wheel] of trucks.slice(0,4)){
    for(let i=0;i<1240;i++)samples.push(wheel,rand(),rand(),rand())
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(samples.length/4*3),3))
  g.setAttribute('seed',new T.Float32BufferAttribute(samples,4))
  const m=new T.ShaderMaterial({
    uniforms:{poses:{value:null},loads:{value:null},head:{value:0},phase:{value:0},wind:{value:new T.Vector2()}},
    transparent:true,depthWrite:false,
    vertexShader:`attribute vec4 seed;
      uniform float phase;
      uniform int head;
      uniform vec4 poses[${sprayTicks}],loads[${sprayTicks}];
      uniform vec2 wind;
      varying float opacity;
      void main(){
        float age=fract(seed.y+phase)*.76;
        float ticks=age*${sprayHz}.;
        int slot=(head+${sprayTicks}-int(ticks))%${sprayTicks};
        vec4 pose=poses[slot],pressure=loads[slot];
        float speed=pose.w;
        float x=seed.x+(seed.z-.5)*(.84+6.15*age);
        float lift=smoothstep(10.,76.,speed);
        float height=.12+max(0.,age*((.28+.72*seed.w)*10.2*lift-9.8*age));
        float z=mix(${trucks[1][1]},${trucks[0][1]},step(3.,abs(seed.x)));
        z+=speed*(fract(ticks)/${sprayHz}.-.13*age);
        float c=cos(pose.z),s=sin(pose.z);
        vec2 at=pose.xy+mat2(c,s,-s,c)*vec2(x,z)+wind*age*.45;
        vec4 p=modelViewMatrix*vec4(at.x,height,at.y,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp((.77+2.45*age)*750./max(-p.z,8.),.7,30.);
        vec2 side=seed.x<0.?pressure.xy:pressure.zw;
        float load=abs(seed.x)>3.?side.x:side.y;
        opacity=smoothstep(0.,.11,load)*lift*max(0.,.071-age*.091);
      }`,
    fragmentShader:`varying float opacity;
      void main(){
        float d=length(gl_PointCoord-.5);
        gl_FragColor=vec4(.63,.69,.76,opacity*(1.-smoothstep(.05,.5,d)));
      }`
  })
  const mist=new T.Points(g,m)
  mist.frustumCulled=false
  scene.add(mist)
  const streak=mesh(scene,new T.PlaneGeometry(2.71,31),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{flash:{value:0}},
    vertexShader:`varying vec2 pos;
      void main(){pos=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float flash;varying vec2 pos;
      void main(){
        float grain=fract(sin(dot(floor(pos*vec2(40.,170.)),vec2(54.123,31.721)))*3124.);
        float fade=1.-smoothstep(.04,.5,length(pos-.5));
        gl_FragColor=vec4(1.,.064,.02,flash*fade*(.23+grain));
      }`
  }))
  streak.rotation.x=-Math.PI/2
  return a=>{
    const trail=a.ground.trail
    mist.visible=!!trail&&Math.round(a.time*sprayHz)-trail.last<sprayTicks
    if(mist.visible){
      m.uniforms.poses.value=trail.poses
      m.uniforms.loads.value=trail.loads
      m.uniforms.head.value=trail.head
      m.uniforms.phase.value=(a.time/.76)%1
      m.uniforms.wind.value.set(a.crosswind,a.wind)
    }
    streak.visible=a.h<12&&a.system.beacon&&a.system.bus
    streak.material.uniforms.flash.value=clamp(1-a.h/12,0,1)*(a.time%1.24>1.01?1:0)
    const z=1.74*Math.cos(a.pitch)-3.49*Math.sin(a.pitch)+15.5
    streak.rotation.set(-Math.PI/2,-a.yaw,0,'YXZ')
    streak.position.set(a.x-Math.sin(a.yaw)*z,.053,-a.s+Math.cos(a.yaw)*z)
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
