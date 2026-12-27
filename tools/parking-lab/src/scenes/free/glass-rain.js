import * as T from 'three'
import {raining} from './weather.js'
import {windscreenPoint} from '../../vehicles/front-shell.js'

// Sweep between poses in the front elevation of the pane. At 30 Hz
// testing the current blade alone would miss beads near the tips.
function triangle(x,y,a,b,c){
  const ab=(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0])
  const bc=(c[0]-b[0])*(y-b[1])-(c[1]-b[1])*(x-b[0])
  const ca=(a[0]-c[0])*(y-c[1])-(a[1]-c[1])*(x-c[0])
  if(Math.abs(ab+bc+ca)<1e-10)return false
  return Math.min(ab,bc,ca)>=0||Math.max(ab,bc,ca)<=0
}
export function swept(x,y,a,b,c,d){
  return triangle(x,y,a,b,c)||triangle(x,y,b,c,d)
}
export function glassRain(car){
  const count=1750,g=new T.BufferGeometry()
  const pos=new Float32Array(count*3),seed=new Float32Array(count),cleared=new Float32Array(count)
  let value=53
  const rand=()=>((value=Math.imul(value,1664525)+1013904223)>>>0)/4294967296
  for(let i=0;i<count;i++){
    pos.set(windscreenPoint(car,(rand()*2-1)*.986,.052+rand()*.91),i*3)
    seed[i]=rand()
  }
  g.setAttribute('position',new T.BufferAttribute(pos,3))
  g.setAttribute('seed',new T.BufferAttribute(seed,1))
  const wiped=new T.BufferAttribute(cleared,1).setUsage(T.DynamicDrawUsage)
  g.setAttribute('cleared',wiped)
  const clock={value:0},day={value:1},wet={value:0},resolution={value:0}
  const material=new T.ShaderMaterial({
    uniforms:{clock,day,wet,resolution,depositTime:{value:2.75}},depthWrite:false,transparent:true,
    vertexShader:`
      attribute float seed,cleared;
      uniform float clock,wet,resolution,depositTime;
      varying float alpha;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        float size=fract(207.13*seed);
        float deposit=smoothstep(.0,.34,clock-cleared-seed*depositTime);
        float cycle=fract(clock*(.11+.22*seed)+seed*11.7);
        float fade=smoothstep(.0,.046,cycle)*(1.-smoothstep(.78,1.,cycle));
        gl_PointSize=clamp((.00165+.0044*size*size)*resolution/max(.27,-p.z),1.25,10.);
        alpha=wet*deposit*fade*(.45+.55*size);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`varying float alpha;
      uniform float day;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        p.x*=1.19;
        float r=length(p);
        if(r>=1.||alpha<.002)discard;
        float glint=1.-smoothstep(.09,.35,length(p-vec2(-.26,-.44)));
        float crest=smoothstep(.36,.71,p.y);
        float rim=smoothstep(.37,.83,r);
        vec3 light=vec3(.78,.88,1.)*(.21+.79*day);
        vec3 col=mix(vec3(.004,.009,.012),light,.015+glint+crest*.65);
        float a=(.12+.28*rim+.56*glint+.32*crest)*(1.-smoothstep(.76,1.,r));
        gl_FragColor=vec4(col,alpha*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Points(g,material)
  mesh.name='Front glass beads'
  mesh.renderOrder=9
  mesh.raycast=()=>{}
  const viewport=new T.Vector2()
  mesh.onBeforeRender=(renderer,scene,camera)=>{
    resolution.value=renderer.getDrawingBufferSize(viewport).y*camera.projectionMatrix.elements[5]*.5
  }
  let last,lastRain=-Infinity
  function update(state,blades){
    const now=state.time
    material.uniforms.depositTime.value=state.weather==='storm'?.88:2.75
    clock.value=now
    day.value=state.day
    if(state.rain){
      if(now-lastRain>4){cleared.fill(now-.56);wiped.needsUpdate=true}
      lastRain=now
    }
    wet.value=raining(state.weather)?Math.max(0,1-(now-lastRain)/3.4):0
    mesh.visible=wet.value>0
    if(!mesh.visible){last=null;lastRain=-Infinity;return}
    if(!blades)return
    if(!last){last=blades.map(p=>p.slice());return}
    for(let k=0;k<4;k+=2){
      const a=last[k],b=last[k+1],c=blades[k],d=blades[k+1]
      if(a[0]===c[0]&&a[1]===c[1])continue
      for(let i=0;i<count;i++)if(swept(pos[i*3],pos[i*3+1],a,b,c,d))cleared[i]=now
      a[0]=c[0];a[1]=c[1];b[0]=d[0];b[1]=d[1]
      wiped.needsUpdate=true
    }
  }
  return {mesh,update}
}
