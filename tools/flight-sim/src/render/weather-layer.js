import * as T from 'three'
import {randomSequence} from './primitives.js'

// Seamless multi-octave density, horizontal gradients and fine turbulence.
// The same density field shades the ground and the cloud deck overhead.
export function weatherNoise(){
  const n=512,count=n*n,rng=randomSequence(67011)
  const values=new Float32Array(count),pixels=new Uint8Array(count*4)
  const smooth=t=>t*t*(3-2*t)
  for(let freq=4;freq<=n;freq*=2){
    const seeds=Float32Array.from({length:freq*freq},rng)
    const weight=.395*Math.pow(4/freq,.675),mask=freq-1
    for(let j=0;j<n;j++){
      const y=j*freq/n,k=Math.floor(y),f=smooth(y-k)
      for(let i=0;i<n;i++){
        const x=i*freq/n,l=Math.floor(x),t=smooth(x-l)
        const at=q=>seeds[q*freq+l]*(1-t)+seeds[q*freq+((l+1)&mask)]*t
        values[j*n+i]+=weight*(at(k)*(1-f)+at((k+1)&mask)*f)
      }
    }
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=y*n+x
    const at=(i,j)=>values[((y+j)&511)*n+((x+i)&511)]
    pixels[4*k]=Math.round(255*values[k])
    pixels[4*k+1]=Math.max(0,Math.min(255,128+820*(at(2,1)-at(-2,-1))))
    pixels[4*k+2]=Math.max(0,Math.min(255,128+560*(values[k]-at(-9,-6))))
    pixels[4*k+3]=rng()*255
  }
  const tex=new T.DataTexture(pixels,n,n,T.RGBAFormat)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipMapLinearFilter
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
}

export const airMass=`
  uniform vec3 origin;
  uniform sampler2D weatherMap;
  vec2 earthUV(vec2 m){return origin.xy+m*origin.z;}
  vec3 cumulus(vec2 m){
    vec2 p=earthUV(m)-time*vec2(.00006103515625,.0000244140625);
    vec3 sheet=texture2D(weatherMap,p).rgb;
    vec3 local=texture2D(weatherMap,p*4.+sheet.rr*.146).rgb;
    vec3 small=texture2D(weatherMap,p*16.-local.rr*.18).rgb;
    float cover=.59*sheet.r+.28*local.r+.13*small.r;
    float cloud=smoothstep(.538,.641,cover);
    return vec3(cloud,.54*local.g+.46*small.g,.55*sheet.b+.45*local.b);
  }
`

// The top of each cloud varies in altitude. Use a second sample along the
// viewing ray to soften the underside and keep the puffs from reading flat.
export function cloudLayer(scene,uniforms){
  const mat=new T.ShaderMaterial({uniforms,side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`
      uniform sampler2D weatherMap;
      uniform vec3 origin;
      uniform float time;
      attribute float height;
      varying vec2 metres;
      varying vec3 relative;
      void main(){
        metres=uv;
        vec3 point=position;
        vec2 p=origin.xy+uv*origin.z-time*vec2(.00006103515625,.0000244140625);
        point.y+=2680.-height+smoothstep(.42,.69,texture2D(weatherMap,p).r)*1350.;
        vec4 v=modelViewMatrix*vec4(point,1.);
        relative=v.xyz;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      uniform float time,dark,dusk,density,cloudAlpha;
      uniform vec3 haze;
      uniform vec2 eyeMap;
      varying vec2 metres;
      varying vec3 relative;
      ${airMass}
      void main(){
        vec3 c=cumulus(metres);
        vec3 base=cumulus(metres+(metres-eyeMap)*.045);
        float t=length(relative)*density;
        vec2 wind=time*vec2(.00006103515625,.0000244140625);
        float fine=texture2D(weatherMap,(earthUV(metres)-wind)*48.+c.y*.086).g;
        float light=.38+.88*(c.y-.5)+.49*(c.z-.5)+.28*c.x+.57*(fine-.5);
        vec3 color=mix(vec3(.14,.22,.33),vec3(1.01,1.,.97),clamp(light,0.,1.));
        color*=mix(vec3(1.),vec3(1.,.73,.57),dusk);
        float alpha=clamp(c.x*.86+base.x*.21,0.,.96);
        gl_FragColor=vec4(mix(color,haze,1.-exp(-t*t)),alpha*cloudAlpha*exp(-t*t*.27));
        #include <colorspace_fragment>
      }`})
  const layer=new T.Mesh(new T.BufferGeometry(),mat)
  layer.name='Cumulus layer'
  layer.renderOrder=-5
  layer.frustumCulled=false
  layer.matrixAutoUpdate=false
  scene.add(layer)
  return layer
}
