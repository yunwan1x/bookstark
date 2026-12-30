import * as T from 'three'
import {surfaceWind} from '../sim/wind.js'
import {runwayOptics} from './runway-lights.js'
import {floodOptics} from './apron-flood.js'

// The material and its glints must see the same crests, including when
// a paused camera moves or reduced resolution selects a coarser mip.
export const seaWaves=`
  uniform sampler2D waves;
  uniform float time;
  uniform vec3 seaFlow;
  vec2 waveAxes(vec2 p){
    return mat2(.8,.6,-.6,.8)*(p-seaFlow.xy);
  }
  float waveHeight(float sampleHeight){
    float gain=seaFlow.z>0.?clamp(.3+3.7*seaFlow.z,.5,1.27):1.;
    return .5+(sampleHeight-.5)*gain;
  }
  float seaSwell(vec2 wind){
    return waveHeight(texture2D(waves,wind*vec2(.00013,.00053)+time*.0008).g);
  }
  float seaChop(vec2 wind,float swell){
    return waveHeight(texture2D(waves,wind*vec2(.00061,.0023)+vec2(.00012,-.00019)*time*6.+swell*.002).g);
  }
  vec2 seaSlope(float chop,float swell){
    return vec2(.33*(chop-.5),.41*(swell-.5));
  }`

// Cox–Munk mean square slope for open water (wind in m/s). The reduced
// spread in the sheltered bay and the advection speed are visual estimates.
// Accept an independent weather clock for walks, including the time spent
// on the ramp before returning to the flight.
export function bayFlow(value){
  let last,dx=0,dz=0
  value.z=Math.sqrt(.003)
  return (a,time=a.time)=>{
    if(a.windLayer||a.route||Number.isFinite(a.wind)||Number.isFinite(a.crosswind)){
      const {head,cross}=surfaceWind(a)
      const speed=Math.min(18,Math.hypot(head,cross))
      value.z=Math.sqrt(.003+.00512*speed)
      dx=.24*cross
      dz=.24*head
    }
    if(last===undefined||time<last)value.set(time*dx,time*dz,value.z)
    else if(time!==last){
      value.x+=dx*(time-last)
      value.y+=dz*(time-last)
    }
    last=time
  }
}

// The airport installs its point batches after the water. Read the actual
// optical channels once, on the first update. Only the over-water approach
// bars and the small groups on the seawall can light this inlet.
export function bayLights(root,region,uniforms){
  const positions=[],tints=[],faces=[],uv=[],indices=[]
  for(const source of root.children){
    if(!source.isPoints)continue
    const {position,color,power,runwayFace}=source.geometry.attributes
    if(!color||!position||(!runwayFace&&!source.material.isPointsMaterial))continue
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),h=position.getY(i),z=position.getZ(i)
      if(runwayFace){
        if(runwayFace.getW(i)!==4||z<=138)continue
      }else if(z!==138||Math.abs(h-3.6)>.01||x< -256||x>972)continue
      const gain=runwayFace?power.getX(i):source.material.opacity
      const start=positions.length/3
      for(let j=0;j<4;j++){
        positions.push(x,h,z)
        tints.push(color.getX(i)*gain,color.getY(i)*gain,color.getZ(i)*gain)
        if(runwayFace)faces.push(runwayFace.getX(i),runwayFace.getY(i),runwayFace.getZ(i),runwayFace.getW(i))
        else faces.push(0,0,0,0)
      }
      uv.push(-1,0,1,0,1,1,-1,1)
      indices.push(start,start+1,start+2,start,start+2,start+3)
    }
  }
  if(!indices.length)return null
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  geometry.setAttribute('runwayFace',new T.Float32BufferAttribute(faces,4))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeBoundingSphere()
  // The projected patch can extend towards the viewer beyond the fixtures.
  geometry.boundingSphere.radius+=4000
  const material=new T.ShaderMaterial({
    uniforms,vertexColors:true,side:T.DoubleSide,forceSinglePass:true,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`${floodOptics}
      ${runwayOptics}
      uniform float density;
      uniform vec3 seaFlow;
      varying vec3 radiance;
      varying vec4 path;
      varying vec2 wavePoint,local,along,edge;
      void main(){
        const float level=-${region.elevation};
        vec3 eyeRay=-(modelViewMatrix*vec4(position,1.)).xyz*mat3(modelViewMatrix);
        float range=max(.01,length(eyeRay.xz));
        along=eyeRay.xz/range;
        float lamp=position.y-level;
        float eye=max(.01,lamp+eyeRay.y);
        // Reflect the eye across sea level. The line to the virtual eye
        // meets the water at peak, and both path legs contribute to haze.
        float peak=range*lamp/(lamp+eye);
        vec3 bounce=vec3(eyeRay.x,-lamp-eye,eyeRay.z);
        float slant=length(bounce);
        float fade=smoothstep(.1,1.,eye)*(1.-smoothstep(2150.,3950.,slant));
        if(runwayFace.w>.5){
          vec3 reflected=runwayLight(color,bounce,position.x,slant,density);
          vec3 scatter=runwayLight(color,eyeRay,position.x,slant,density);
          radiance=(.28*reflected+.093*scatter)*smoothstep(26.,135.,range);
        }else{
          // The seawall shields the landward side of the harbour poles.
          float fog=slant*density;
          radiance=color*.66*exp(-.72*fog*fog)*smoothstep(.02,.27,along.y)*min(1.,940./slant);
        }
        radiance*=fade*(1.-smoothstep(147.,365.,eye));
        if(max(radiance.r,max(radiance.g,radiance.b))<.0001){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        float spread=.019+.31*seaFlow.z;
        float end=min(.99*range,peak+min(354.,range*(.11+spread)));
        float u=mix(.13*peak,end,uv.y);
        float halfWidth=.74+.00065*range+3.*spread*mix(lamp,eye,u/range);
        local=vec2(uv.x*halfWidth,u);
        edge=uv;
        path=vec4(lamp,eye,range,spread);
        wavePoint=position.xz+along*u+vec2(along.y,-along.x)*local.x;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(wavePoint.x,level+.008,wavePoint.y,1.);
      }`,
    fragmentShader:`
      ${seaWaves}
      varying vec3 radiance;
      varying vec4 path;
      varying vec2 wavePoint,local,along,edge;
      void main(){
        vec2 wind=waveAxes(wavePoint);
        float swell=seaSwell(wind);
        float chop=seaChop(wind,swell);
        vec2 tilt=seaSlope(chop,swell)*(.38/path.w);
        // At grazing incidence the required along-track facet slope
        // approaches half the difference of the two ray slopes.
        float u=local.y;
        float longitudinal=.5*(path.x/max(.1,u)-path.y/max(.1,path.z-u));
        float width=.17+path.w*mix(path.x,path.y,u/path.z);
        float pixel=.36*fwidth(local.x);
        float filtered=sqrt(width*width+pixel*pixel);
        float across=(local.x+width*dot(tilt,vec2(along.y,-along.x)))/filtered;
        float slope=longitudinal/path.w-dot(tilt,along);
        float facet=exp(-.5*(across*across+slope*slope))*width/filtered;
        float mask=smoothstep(0.,.12,edge.y)*(1.-smoothstep(.61,1.,edge.y));
        mask*=(1.-smoothstep(.74,1.,abs(edge.x)))*smoothstep(138.,142.,wavePoint.y);
        float sparkle=.12+1.91*smoothstep(.46,.87,.71*chop+.53*swell);
        gl_FragColor=vec4(radiance,facet*sparkle*mask);
      }`
  })
  const glints=new T.Mesh(geometry,material)
  glints.name='34L bay reflections'
  glints.renderOrder=2
  root.add(glints)
  return glints
}
