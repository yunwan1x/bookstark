import {markings} from './runway-markings.js'
import {taxiTraffic} from './taxi-traffic.js'
import {windCones} from './windsock.js'
import {splitStaticBatch} from './airport-batches.js'
import {runwayLamps,runwayOptics} from './runway-lights.js'
import * as T from 'three'
import {boxes} from './primitives.js'
import {surfaceBatch} from './structures.js'
import {concourse} from './concourse.js'
import {airfield,wetReflections} from './airfield.js'
import {approachIndicators} from './papi.js'
import {floodOptics} from './apron-flood.js'
export {markings}

export function airfieldLights(root,r,dusk,bulbs) {
  const posts=[]
  runwayLamps(r,dusk,bulbs,posts)
  const indicators=approachIndicators(r,posts)
  const fixtures=boxes(root,new T.MeshLambertMaterial(),posts)
  indicators.align(fixtures)
  fixtures.name='Runway light fixtures'
  fixtures.castShadow=fixtures.receiveShadow=true
  const positions=[],colors=[],powers=[]
  for(const [x,h,s,color,power] of bulbs) {
    positions.push(x,h,-s)
    colors.push(...new T.Color(color).toArray())
    powers.push(power)
  }
  const g=new T.BufferGeometry()
  // PAPI bars sit in the grass. Keep them in the real mirror pass but
  // avoid painting fixed red/white wet-pavement streaks below their pads.
  g.setAttribute('indicator',indicators.emitters(positions,colors,powers))
  const floodAim=new Float32Array(positions.length)
  const runwayFace=new Float32Array(powers.length*4)
  for(const [i,lamp] of bulbs.entries()){
    lamp[5]?.toArray(floodAim,i*3)
    lamp[6]?.toArray(runwayFace,i*4)
  }
  g.setAttribute('floodAim',new T.BufferAttribute(floodAim,3))
  g.setAttribute('runwayFace',new T.BufferAttribute(runwayFace,4))
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('power',new T.Float32BufferAttribute(powers,1))
  const m=new T.ShaderMaterial({
    vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    fog:true,uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),intensity:{value:dusk?1.09:.33},
      beams:{value:indicators.beams}},
    vertexShader:`${floodOptics}
      ${runwayOptics}
      attribute float power,indicator;varying vec3 tint; varying float gain;
      attribute vec3 floodAim;varying vec2 visor;
      uniform vec3 beams[8];
      uniform float intensity;
      uniform float fogDensity;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        float z=max(8.,-v.z);
        // Additive lamps lose radiance through the air column. Use actual
        // slant range, so turning the camera cannot bring back a distant lamp.
        float range=length(v.xyz);
        float path=range*fogDensity;
        gl_Position=projectionMatrix*vec4(v.xyz*(1.-min(2.1/z,.02)),1.);
        float zoom=clamp(projectionMatrix[1][1]*.28,1.,2.18);
        visor=vec2(0.);
        if(indicator>.5){
          tint=beams[int(indicator)-1];
          gain=step(.0001,tint.r);
          gl_PointSize=clamp((4.1+360./max(8.,range))*zoom,4.1,28.);
        }else if(floodAim.y<-.01){
          // Transform the eye ray back into the mast's frame, including
          // when this draw comes from the pavement reflection camera.
          vec3 ray=(-v.xyz*mat3(modelViewMatrix))/max(.01,range);
          float beam=apronBeam(floodAim,ray);
          gl_Position=projectionMatrix*vec4(v.xyz*(1.-min(.046/z,.01)),1.);
          // Project the bar into point-sprite coordinates (downward Y).
          // Reduce the combined flare as all four images merge.
          vec3 bar=mat3(modelViewMatrix)*vec3(0.,0.,1.);
          vec2 across=bar.xy+v.xy*(bar.z/z);
          float spread=length(across);
          visor=across.yx/max(.001,spread);
          float separation=1.86*spread*projectionMatrix[1][1]*360./z;
          float share=mix(.25,1.,smoothstep(.45,2.8,separation));
          tint=color*power*share*apronTransmission(range,fogDensity);
          gain=intensity*.58*beam;
          gl_PointSize=clamp((1.6+1280./z)*zoom,1.8,30.);
          if(beam<.0001)gl_Position=vec4(2.,2.,2.,1.);
        }else if(runwayFace.w>.5){
          // Resolve from this pass's eye, including translated airport
          // groups and the reflected camera. No heading or region switch.
          vec3 ray=-v.xyz*mat3(modelViewMatrix);
          tint=runwayLight(color*power,ray,position.x,range,fogDensity);
          gain=intensity;
          float aperture=max(max(tint.r,tint.g),tint.b);
          float size=clamp(.62+.33*aperture,.63,1.08);
          gl_PointSize=clamp((2.85+615./z)*size*zoom,1.55,19.);
          gl_Position=projectionMatrix*vec4(v.xyz*(1.-min(.21/z,.006)),1.);
          if(aperture<.0001)gl_Position=vec4(2.,2.,2.,1.);
        }else{
          tint=color*power*min(1.,1340./max(8.,range))*exp(-.38*path*path);
          gain=intensity;
          gl_PointSize=clamp((2.91+815./z)*power*zoom,1.55,22.);
        }
      }`,
    fragmentShader:`varying vec3 tint; varying float gain; varying vec2 visor;
      void main(){
        vec2 q=gl_PointCoord.xy-.5;
        float across=dot(q,visor);
        float d2=4.*(dot(q,q)+.85*across*across);
        float a=exp(-4.41*d2)*.56+exp(-22.*d2)*1.36;
        gl_FragColor=vec4(tint,gain*a);
      }`
  })
  const lights=new T.Points(g,m)
  indicators.bind(lights,dusk)
  root.add(lights)
}

// Finish both line networks before creating the runway paint mesh. This
// also lets the reflection pass discover just one opaque paint receiver.
export function airportPavement(root,r,side,tarmac,wet,bulbs,a){
  const paint=surfaceBatch()
  const strip=airfield(root,r,side,tarmac,wet,bulbs,a,paint)
  markings(root,r,wet&&strip,strip.material.map,paint)
  return strip
}

export function airport(root,r,tarmac,dusk,wet,materials,a) {
  const side=r.id==='hk'?-1:1,bulbs=[]
  const strip=airportPavement(root,r,side,tarmac,wet,bulbs,a)
  const first=root.children.length
  concourse(root,r,side,dusk,bulbs,materials)
  for(const batch of root.children.slice(first))splitStaticBatch(batch,660)
  taxiTraffic(root,r,materials,dusk)
  windCones(root,r,side,a,dusk)
  airfieldLights(root,r,dusk,bulbs)
  wetReflections(root,bulbs,wet,r.length)
  return strip
}
