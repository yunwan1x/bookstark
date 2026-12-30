import * as T from 'three'
import {lightPosition} from './light-position.js'
import {showerRange} from '../sim/rain.js'

// The generic Q4559X pattern gives a reference width at 10% intensity.
// The aiming slope agrees with the landing-light footprint in wet-runway.
const horizontal=Math.tan(5.5*Math.PI/180),vertical=Math.tan(3.75*Math.PI/180)
const aim=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.atan(.098))
const extinction=Math.sqrt(-Math.log(.05))
const aperture=.109,reach=203
const spread=[1.7*horizontal,1.7*vertical]
const margin=[.46,.24] // includes the separation and stagger of the two lenses

// Closed, outward-wound frusta. Each back face gives the exit of a view
// ray through one range interval. The intervals share a single draw per
// wing. Each gets its own depth test against the aircraft and scenery.
function volumes(low){
  const xyz=[],ranges=[],indices=[]
  const stops=low?[0,4,13,36,85,reach]:[0,2.6,7,15,30,54,91,141,reach]
  for(let k=1;k<stops.length;k++){
    const first=xyz.length/3,lo=stops[k-1],hi=stops[k]
    for(const s of [lo,hi]){
      const x=margin[0]+spread[0]*s,y=margin[1]+spread[1]*s
      xyz.push(-x,-y,-s,x,-y,-s,x,y,-s,-x,y,-s)
      for(let i=0;i<4;i++)ranges.push(lo,hi)
    }
    for(let i=0;i<4;i++){
      const a=first+i,b=first+(i+1)%4
      indices.push(a,a+4,b+4,a,b+4,b)
    }
    for(const i of [0,1,2,0,2,3,4,6,5,4,7,6])indices.push(first+i)
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  shape.setAttribute('interval',new T.Float32BufferAttribute(ranges,2))
  shape.setIndex(indices)
  shape.computeBoundingSphere()
  return shape
}

function scatter(low){
  return new T.ShaderMaterial({
    transparent:true,depthTest:true,depthWrite:false,side:T.BackSide,blending:T.AdditiveBlending,toneMapped:false,
    uniforms:{
      eye:{value:new T.Vector4()},leftLens:{value:new T.Vector4()},rightLens:{value:new T.Vector4()},
      medium:{value:new T.Vector4()},nearEye:{value:0},flightDeck:{value:false}
    },
    vertexShader:`
      attribute vec2 interval;
      uniform bool flightDeck;
      varying vec4 backPoint;
      varying vec3 limits;
      void main(){
        vec4 p=vec4(position,1.);
        vec4 clip=projectionMatrix*modelViewMatrix*p;
        backPoint=vec4(position.xy,-position.z,(modelMatrix*p).y-.055);
        limits=vec3(interval,clip.w);
        // The deck can set a 45 m near plane for distant terrain. Keep
        // the projected x/y of air between the windscreen and that plane.
        if(flightDeck)clip.z=max(clip.z,-clip.w);
        gl_Position=clip;
      }`,
    fragmentShader:`
      uniform vec4 eye,leftLens,rightLens,medium;
      uniform float nearEye;
      uniform mat4 projectionMatrix;
      varying vec4 backPoint;
      varying vec3 limits;

      // Positive half spaces of the envelope, in the emitter's frame.
      vec4 sides(vec3 p){
        vec2 radius=vec2(${margin})+vec2(${spread})*p.z;
        return vec4(radius-p.xy,radius+p.xy);
      }
      float source(vec3 p,vec4 lamp,float toEye){
        vec3 d=p-lamp.xyz;
        vec2 q=d.xy/(${aperture}+vec2(${horizontal},${vertical})*max(0.,d.z));
        float r2=dot(q,q);
        float falloff=1.-smoothstep(1.9,2.89,r2);
        float taper=smoothstep(.08,1.4,d.z)*(1.-smoothstep(133.,${reach}.,d.z));
        // Combine the Gaussian lobe and both Beer paths in one exponential.
        float range2=dot(d,d);
        float opticalDepth=2.302585*r2+medium.x*sqrt(range2)+toEye;
        return lamp.w*falloff*taper*exp(-opticalDepth)/(2.25+range2);
      }
      void main(){
        // Parameterise the segment from the eye (t=0) to the rasterised
        // exit (t=1). Intersect with all six planes before quadrature.
        vec4 delta=backPoint-eye;
        vec4 wall=sides(eye.xyz);
        vec4 hit=-wall/max(sides(backPoint.xyz)-wall,vec4(.00001));
        float a=max(max(hit.x,hit.y),max(hit.z,hit.w));
        a=max(a,(limits.x-eye.z)/max(.00001,delta.z));
        a=max(a,(eye.z-limits.y)/max(.00001,-delta.z));
        a=max(a,nearEye/max(.00001,limits.z));
        // Clip the in-air path, never project the shaft under the runway.
        float b=backPoint.w<0. ? eye.w/max(.00001,-delta.w) : 1.;
        if(b<=a)discard;

        float range=length(delta.xyz);
        // Henyey-Greenstein in the narrow-beam approximation. The vector
        // leaving the droplet points back to the eye, opposite the view ray.
        float g=medium.w,mu=-delta.z/max(.001,range);
        float phase=1.+g*g-2.*g*mu;
        float gain=medium.z*(1.-g*g)/((4.*3.14159265)*phase*sqrt(phase));
        const int samples=${low?3:5};
        float dt=(b-a)/float(samples),energy=0.,moment=0.;
        for(int i=0;i<samples;i++){
          float t=a+(float(i)+.5)*dt;
          vec3 p=eye.xyz+t*delta.xyz;
          float toEye=medium.y*range*t;
          float radiance=gain*(source(p,leftLens,toEye)+source(p,rightLens,toEye));
          // Compress the intense near-source lobe before summing so that
          // splitting a segment does not produce bright transverse seams.
          float scatter=radiance/(1.+1.35*radiance*(3.+p.z));
          energy+=scatter;
          moment+=scatter*t;
        }
        float flux=energy*dt*range;
        if(flux<.00002)discard;
        float depth=limits.z*moment/energy;
        vec4 clip=projectionMatrix*vec4(0.,0.,-depth,1.);
        // The hardware cockpit mask writes depth zero, including where
        // an emitting lens lies on the camera side of its near plane.
        gl_FragDepth=clamp(.5+.5*clip.z/clip.w,.00002,1.);
        gl_FragColor=vec4(1.,.90,.74,min(.29,flux));
      }`
  })
}

export function landingCones(parent,lamps,quality){
  const low=quality<1,shape=volumes(low)
  const pair=[0,2].map(i=>{
    const beam=new T.Mesh(shape,scatter(low))
    beam.name=i?'Starboard landing light scatter':'Port landing light scatter'
    beam.renderOrder=102
    beam.visible=false
    parent.add(beam)
    return beam
  })
  const rotation=new T.Quaternion(),inverse=new T.Quaternion()
  const eye=new T.Vector3(),left=new T.Vector3(),right=new T.Vector3(),local=new T.Vector3()
  function relative(target,p,origin,w){
    local.subVectors(p,origin).applyQuaternion(inverse)
    target.value.set(local.x,local.y,-local.z,w)
  }
  return function update(aircraft,camera,{density,contact,rain}){
    const moisture=Math.max(contact,rain)
    if(!moisture||!lamps.some(lamp=>lamp.visible)){
      pair[0].visible=pair[1].visible=false
      return
    }
    // Match the scene's Gaussian fog and a homogeneous Beer medium at
    // their 5% ranges. Rain and cloud are already included in scene fog.
    const sigma=extinction*Math.max(density,extinction*rain/showerRange)
    const atLamp=Math.max(sigma,.0049*extinction*contact)
    camera.getWorldPosition(eye)
    aircraft.getWorldQuaternion(rotation).multiply(aim)
    inverse.copy(rotation).invert()
    for(let i=0;i<2;i++){
      const beam=pair[i],l=lamps[i*2],r=lamps[i*2+1]
      beam.visible=false
      if(eye.y<=.055||!l.visible&&!r.visible)continue
      lightPosition(l,left)
      lightPosition(r,right)
      beam.position.lerpVectors(left,right,.5)
      const range=beam.position.distanceTo(eye)
      if(beam.position.y<=.055||range>reach+Math.min(camera.far,9/sigma))continue
      beam.quaternion.copy(rotation)
      const u=beam.material.uniforms
      relative(u.leftLens,left,beam.position,+l.visible)
      relative(u.rightLens,right,beam.position,+r.visible)
      relative(u.eye,eye,beam.position,eye.y-.055)
      // The reference candlepower scales the integral. Exposure and
      // effective forward-scattering asymmetry are visual approximations.
      u.medium.value.set(atLamp,sigma,765000*.4*atLamp*moisture,.58+.1*contact)
      u.flightDeck.value=!aircraft.visible
      u.nearEye.value=aircraft.visible?camera.near:.04
      beam.frustumCulled=aircraft.visible
      beam.visible=true
    }
  }
}
