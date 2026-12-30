import * as T from 'three'
import { mesh } from './primitives.js'
import { lathe, patch, tau } from './airframe-geometry.js'

// A centred 1/60 s exposure in simulation time. Keep the visual shaft rate
// in sync with advanceFan, including windmilling and spool-down. No frame
// history is needed when pausing, jumping to replay or rendering a reflection.
export const fanSweep=n1=>Math.max(0,n1)*2.15/60

const markStart=2.59,markSpan=8.42
const markRadius=(u,v)=>.012+.213*v**1.49+Math.min(.021+.28*v,.05-.041*v**6)*(u-.5)

export function spinnerMark(u,v){
  const t=markStart+v*markSpan,r=markRadius(u,v)
  const z=.018-.57*Math.sqrt(1-(r/.378)**2)-.004
  return [r*Math.cos(t),r*Math.sin(t),z]
}

// Invert the actual strip edges just once. Each radius stores its unwrapped
// entry/exit angles as two 16-bit fractions in a filterable RGBA8 lookup.
// Decode after bilinear interpolation, so this also works without float
// texture filtering on phones. All four engines share this 1 KiB strip.
function markIntervals(){
  const data=new Uint8Array(256*4)
  for(const u of [1,0]){
    const edge=Array.from({length:65},(_,i)=>markRadius(u,i/64))
    for(let i=0;i<256;i++){
      const r=(i+.5)/1024
      let j=64
      while(j>0&&edge[j]>r)j--
      const f=j===64||r<edge[j]?0:(r-edge[j])/(edge[j+1]-edge[j])
      const code=Math.round((j+f)*65535/64),k=4*i+2*(1-u)
      data[k]=code>>8
      data[k+1]=code&255
    }
  }
  const tex=new T.DataTexture(data,256,1)
  tex.minFilter=tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

function movingMark(white,intervals,sweep){
  const paint=white.clone()
  paint.transparent=true
  paint.depthWrite=false
  paint.userData.textures=[intervals]
  paint.customProgramCacheKey=()=> 'spinner-exposure'
  paint.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{markIntervals:{value:intervals},shaftSweep:sweep})
    shader.vertexShader='varying vec2 vSpinner;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vSpinner=position.xy;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`
      #include <common>
      varying vec2 vSpinner;
      uniform sampler2D markIntervals;
      uniform float shaftSweep;
      // Angular overlap of the moving paint and the shutter window. Count
      // both sides of the polar seam, even at a full turn of exposure.
      float markCoverage(float r,float theta,float width){
        vec4 packedAngles=texture2D(markIntervals,vec2(4.*abs(r),.5));
        vec2 ends=(packedAngles.rb*256.+packedAngles.ga)*(${markSpan}/257.);
        float arc=max(0.,ends.y-ends.x);
        float delta=theta+(r<0. ? PI : 0.)-${markStart}-.5*(ends.x+ends.y);
        float d=abs(mod(delta+PI,PI2)-PI);
        vec2 overlap=clamp(.5*(arc+width)-vec2(d,PI2-d),0.,min(arc,width));
        return (overlap.x+overlap.y)/width;
      }
    `).replace('#include <color_fragment>',`
      #include <color_fragment>
      float radius=length(vSpinner);
      float angle=radius<.00001?0.:atan(vSpinner.y,vSpinner.x);
      float pixel=length(fwidth(vSpinner));
      float width=min(PI2,max(shaftSweep,pixel/max(.0001,radius)));
      float dr=.32*pixel;
      diffuseColor.a*=.25*(markCoverage(radius-dr,angle,width)
                        +2.*markCoverage(radius,angle,width)
                           +markCoverage(radius+dr,angle,width));
      if(diffuseColor.a<.001)discard;`)
  }
  return paint
}

// Revolve the forward envelope of the twisted airfoil. Use the secant of
// the exposed chord for shading: a flat axial normal would reflect a single
// colour over the entire fan and would miss the blade's change of pitch.
function bladeEnvelope({count,blade,arc,edge}){
  const slices=count*10,spans=15
  const point=(u,v)=>new T.Vector3().fromArray(blade(u,v,0))
  const rows=Array.from({length:spans+1},(_,j)=>{
    const v=j/spans
    const chord=point(.8,v).sub(point(0,v))
    const span=point(.4,v+.001).sub(point(.4,v-.001))
    const normal=chord.cross(span).normalize()
    const z=Math.min(point(0,v).z,point(.125,v).z,point(.25,v).z)-.006
    return {normal,z,offset:.4*arc(v),shield:edge(v)*arc(v)*count/tau}
  })
  const geo=patch(slices,spans,(u,v,i,j)=>{
    const [x,y]=blade(0,v,tau*u)
    return [x,y,rows[j].z,count*u,rows[j].shield]
  })
  for(const [j,{normal:n,offset}] of rows.entries()){
    for(let i=0;i<=slices;i++){
      const a=tau*i/slices-offset,c=Math.cos(a),s=Math.sin(a)
      geo.attributes.normal.setXYZ(j*(slices+1)+i,c*n.x-s*n.y,s*n.x+c*n.y,n.z)
    }
  }
  return geo
}

function movingBlades(edge,passes){
  const film=new T.MeshStandardMaterial({color:edge.color,roughness:.5,metalness:.32,transparent:true})
  film.customProgramCacheKey=()=> 'fan-exposure'
  film.onBeforeCompile=shader=>{
    shader.uniforms.bladePasses=passes
    shader.vertexShader='varying vec3 vBlade;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vBlade=vec3(uv,length(position.xy));`)
    shader.fragmentShader=`
      varying vec3 vBlade;
      uniform float bladePasses;
      // Integral over a periodic pitch. The narrow metal shield has a
      // rectangular profile. A cubic fit to bladeFinish shades the chord
      // from the exposed leading edge into the neighbouring blade's shadow.
      vec2 pitchIntegral(float x,float shield){
        float turns=floor(x),p=fract(x);
        float t=min(1.,(1.-p)/(1.-shield));
        return vec2(turns*shield+min(p,shield),.25*(1.-shield)*(turns+1.-t*t*t*t));
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float pitch=vBlade.x,shield=vBlade.y,passages=max(.001,bladePasses);
      vec2 sampleWeights=(pitchIntegral(pitch+.5*passages,shield)
                         -pitchIntegral(pitch-.5*passages,shield))/passages;
      sampleWeights=mix(sampleWeights,vec2(shield,.25*(1.-shield)),
                        smoothstep(.25,1.,fwidth(pitch)));
      diffuseColor.rgb=diffuseColor.rgb*sampleWeights.x
        +vec3(.0025,.0028,.003)*(1.-sampleWeights.x)+vec3(.080,.073,.070)*sampleWeights.y;`)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor+=.31*sampleWeights.x;
        roughnessFactor-=.17*sampleWeights.x;`)
      .replace('#include <opaque_fragment>',`
        // Recesses behind the spinner flange and the intake liner.
        outgoingLight*=.53+.47*smoothstep(.38,.61,vBlade.z)*(1.-smoothstep(1.23,1.39,vBlade.z));
        #include <opaque_fragment>`)
  }
  return film
}

export function fanShutter(m,profile){
  const envelope=bladeEnvelope(profile),intervals=markIntervals()
  const cap=lathe(profile.cone.slice(0,9),24)
  return blades=>{
    const sweep={value:0},passes={value:0}
    const find=material=>blades.children.find(part=>part.material===material)
    const fan=find(m.fan),edge=find(m.fanEdge),paint=find(m.white)
    const blur=mesh(blades,envelope,movingBlades(m.fanEdge,passes))
    const spiral=mesh(blades,cap,movingMark(m.white,intervals,sweep),0,0,-.004)
    blur.receiveShadow=spiral.receiveShadow=true
    blur.visible=spiral.visible=false
    return {blur,spiral,expose(angle,n1){
      blades.rotation.z=angle
      sweep.value=fanSweep(n1)
      passes.value=sweep.value*profile.count/tau
      // Preserve the full blade and shield at low speed. Only the short
      // transition needs both representations. At idle and above the
      // integrated surface writes depth and casts the intake shadow.
      const blend=T.MathUtils.smoothstep(passes.value,.04,.55)
      blur.material.opacity=blend
      blur.visible=blend>0
      blur.castShadow=blur.material.depthWrite=blend===1
      fan.visible=edge.visible=blend<1
      spiral.visible=sweep.value>.006
      paint.visible=!spiral.visible
    }}
  }
}
