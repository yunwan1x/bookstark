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
    uniforms:{loads:{value:new T.Vector4()},speed:{value:0},phase:{value:0},elapsed:{value:0}},
    transparent:true,depthWrite:false,
    vertexShader:`attribute vec4 seed;
      uniform float speed,phase,elapsed;
      uniform vec4 loads;
      varying float opacity;
      void main(){
        float age=fract(seed.y+phase)*.76;
        float x=seed.x+(seed.z-.5)*(.84+6.15*age);
        float height=.06+max(0.,age*(seed.w*7.1-8.8*age));
        vec4 p=modelViewMatrix*vec4(x,height,mix(${trucks[1][1]},${trucks[0][1]},step(3.,abs(seed.x)))+age*speed*.87,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp((.77+2.45*age)*750./max(-p.z,8.),.7,30.);
        vec2 side=seed.x<0.?loads.xy:loads.zw;
        float load=abs(seed.x)>3.?side.x:side.y;
        opacity=smoothstep(0.,.11,load)*step(age,elapsed)*smoothstep(11.,71.,speed)*max(0.,.035-age*.043);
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
    const speed=Math.hypot(a.vx,a.vs)
    mist.visible=a.grounded&&a.gear>.99&&speed>10
    mist.position.set(a.x,0,-a.s)
    mist.rotation.y=-a.yaw
    m.uniforms.loads.value.fromArray(a.ground.loads)
    m.uniforms.speed.value=speed
    m.uniforms.phase.value=a.time/.76
    m.uniforms.elapsed.value=a.touch?a.time-a.touch.time:a.time
    streak.visible=a.h<12&&a.system.beacon&&a.system.bus
    streak.material.uniforms.flash.value=clamp(1-a.h/12,0,1)*(a.time%1.24>1.01?1:0)
    const z=1.74*Math.cos(a.pitch)-3.49*Math.sin(a.pitch)+15.5
    streak.rotation.set(-Math.PI/2,-a.yaw,0,'YXZ')
    streak.position.set(a.x-Math.sin(a.yaw)*z,.053,-a.s+Math.cos(a.yaw)*z)
  }
}
