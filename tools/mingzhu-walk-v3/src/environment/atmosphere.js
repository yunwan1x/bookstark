import {waterState} from '../roads/road-water.js';
import {roof,shelterGLSL} from './bridge-weather.js';
export const atmosphere = {
  wet: { value: 0 },
  day: { value: 1 },
  gust: { value: .85 },
  late: { value: 0 },
  sun: { value: new Float32Array([-62,122,84]) },
  time: { value: 0 },
};

// A local surface trial between the western Mingzhu stop and Huiyuan.
// Uses the existing aggregate noise and no additional material/texture fetch.
export const westFanhuaSurface=Object.freeze({x:-345,z:45,radius:116,fade:34});
export function westFanhuaWear(x,z){
  const {x:a,z:b,radius,fade}=westFanhuaSurface;
  const t=Math.min(1,Math.max(0,(Math.hypot(x-a,z-b)-radius+fade)/fade));
  return 1-t*t*(3-2*t);
}
function westFanhuaAsphalt(){
  const {x,z,radius,fade}=westFanhuaSurface;
  return `
          float westFanhuaBlend = (1. - smoothstep(${(radius-fade).toFixed(1)}, ${radius.toFixed(1)},
            length(tileWorld.xz-vec2(${x.toFixed(1)},${z.toFixed(1)})))) * tileDetail * tileFace.y;
          // Sidewalk-facing edges and repair tones are material inference, not a road survey.
          // Use the existing PBR sample; never add a fake lane or sharp painted rectangle.
          float binder = .31 * stains + .12 * clamp(tar,0.,1.);
          diffuseColor.rgb *= mix(vec3(1.), vec3(.88,.885,.887) + vec3(binder),westFanhuaBlend);
 `;
}

export function asphaltWeather(material, surfaceType) {
  const landscape={
    soil:`float groundMix=.5+.5*sin(tileWorld.x*.84+sin(tileWorld.z*.73))*sin(tileWorld.z*.39);
      diffuseColor.rgb*=mix(vec3(.91,.91,.84),vec3(1.07,1.08,1.02),groundMix);`,
    bark:`float furrow=sin(tileUV.x*61.+3.*sin(tileUV.y*3.8+sin(tileUV.x*16.)));
      diffuseColor.rgb*=1.-.13*smoothstep(.26,.93,furrow);`,
    leaf:`float mottling=sin(tileWorld.x*1.9+tileWorld.z*.74)*sin(tileWorld.y*2.4);
      diffuseColor.rgb*=vec3(1.+mottling*.068,1.+mottling*.034,1.-mottling*.023);`
  }[surfaceType];
  if(landscape){
    const prior=material.onBeforeCompile.bind(material);
    material.onBeforeCompile=(shader,renderer)=>{
      prior(shader,renderer);
      shader.fragmentShader=shader.fragmentShader.replace('vec4 tileSample=', 'if(tileDetail>.2){'+landscape+'} vec4 tileSample=');
    };
    return;
  }
  if (!['asphalt', 'stone', 'granite', 'pavers'].includes(surfaceType)) return;
  const prior = material.onBeforeCompile.bind(material);
  const programKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => programKey + '|wet-paving';
  material.onBeforeCompile = (shader, renderer) => {
    prior(shader, renderer);
    Object.assign(shader.uniforms,{roofLine:roof.line,roofSize:roof.size,gateLevel:roof.gate});
    shader.uniforms.mzWet=waterState.open;shader.uniforms.mzShade=waterState.shade;shader.uniforms.mzRain=atmosphere.wet;
    shader.uniforms.mzWeatherTime = atmosphere.time;
    shader.fragmentShader = `
      ${shelterGLSL}
      uniform float mzWet,mzShade,mzRain;
      uniform float mzWeatherTime;
      float mzPaverHash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * .1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float mzGroundNoise(vec2 point) {
        vec2 basis = floor(point);
        vec2 factor = fract(point);
        factor = factor*factor*(3. - 2.*factor);
        float floorX = mix(mzPaverHash(basis), mzPaverHash(basis+vec2(1.,0.)), factor.x);
        float ceilX = mix(mzPaverHash(basis+vec2(0.,1.)), mzPaverHash(basis+1.), factor.x);
        return mix(floorX, ceilX, factor.y);
      }
    ` + shader.fragmentShader
      // The tile shader supplies world position and normals for the existing PBR pavement.
      .replace('vec4 tileSample=', `
        vec2 wetUv = tileWorld.xz * .84;
        float wetLay = sin(wetUv.x*1.3 + sin(wetUv.y*.82)) * sin(wetUv.y*1.78) * .32
          + sin(dot(wetUv, vec2(.38, .47))) * .37;
        vec2 deckDelta=tileWorld.xz-roofLine.xy;
        float bridgeSide=abs(dot(deckDelta,vec2(roofLine.w,-roofLine.z)));
        float edgeWet=smoothstep(roofSize.y-2.6,roofSize.y,bridgeSide)*(1.-smoothstep(roofSize.y,roofSize.y+3.5,bridgeSide))*step(abs(dot(deckDelta,roofLine.zw)),roofSize.x)*step(tileWorld.y,roofSize.z);
        float wetness = max(mzWet * (1.-sheltered(tileWorld)),edgeWet*mzShade*.78) * smoothstep(.65, .96, tileFace.y);
        float puddled = wetness * smoothstep(.03, .51, wetLay);
        float stains = 0.;
        if (tileFace.y > .75 && tileDetail > .02) {
          float patchwork = mzGroundNoise(tileWorld.xz * .73);
          float pepper = mzGroundNoise(tileWorld.xz * 16.);
          stains = smoothstep(.43,.79,patchwork)*.65 + pepper*.35;
          diffuseColor.rgb *= 1. + tileDetail * (.072 - stains*.29);
        }
        ${surfaceType==='asphalt'?`
          float seam=abs(fract((tileWorld.x+tileWorld.z*.32+sin(tileWorld.z*.61)*.073)/7.35)-.47)*7.35;
          float tar=(1.-smoothstep(.008,.036+fwidth(seam),seam))*smoothstep(.22,.57,sin(tileWorld.z*.21));
          diffuseColor.rgb*=1.-.33*tar*tileDetail*tileFace.y;
          ${westFanhuaAsphalt()}` : `
          {
            vec2 slabs=tileWorld.xz/${surfaceType==='pavers'?'vec2(.62,.38)':'vec2(1.18,.76)'};
            ${surfaceType==='pavers'?'slabs.x+=mod(floor(slabs.y),2.)*.5;':''}
            vec2 edge=abs(fract(slabs+.5)-.5);
            vec2 falloff=max(fwidth(tileWorld.xz)*.95,vec2(.004));
            float joint=(1.-min(smoothstep(.006,.017+falloff.x,edge.x),smoothstep(.006,.016+falloff.y,edge.y)))
              *(1.-smoothstep(.014,.10,max(falloff.x,falloff.y)));
            float brickTone=mzPaverHash(floor(slabs+.016))-.5;
            diffuseColor.rgb*=1.+tileDetail*tileFace.y*(brickTone*.105-joint*.24);
          }`}
        diffuseColor.rgb *= 1.0 - wetness * .22 - puddled * .22;
        vec4 tileSample=`)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        if (mzRain>.25 && puddled > .08 && vViewPosition.z < 27.) {
          vec2 dropGrid = tileWorld.xz * 3.3;
          vec2 cell = floor(dropGrid);
          vec2 focal = vec2(mzPaverHash(cell), mzPaverHash(cell + 21.));
          vec2 offset = fract(dropGrid) - mix(vec2(.22), vec2(.78), focal);
          float radius = length(offset);
          float phase = fract(mzWeatherTime * (1.6 + focal.x) + focal.y);
          float ripple = (1. - smoothstep(.0, .052, abs(radius - phase*.38))) * (1.-phase);
          vec3 perturb = mat3(viewMatrix) * vec3(offset.x, 0., offset.y);
          normal = normalize(normal + puddled * ripple * 1.2 * perturb);
        }`)
      .replace('roughnessFactor=mix(roughnessFactor,tileSample.b,tileDetail*.82);', `
        roughnessFactor=mix(roughnessFactor,tileSample.b,tileDetail*.82);
        roughnessFactor=mix(roughnessFactor,.29,wetness*.74);
        roughnessFactor=mix(roughnessFactor,.11,puddled*.91);`);
  };
}

export function contactTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  const falloff = g.createRadialGradient(32, 32, 1, 32, 32, 31);
  falloff.addColorStop(0, '#ffffffdc');
  falloff.addColorStop(.27, '#ffffffb8');
  falloff.addColorStop(.57, '#ffffff4c');
  falloff.addColorStop(1, '#ffffff00');
  g.fillStyle = falloff;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

// One footprint per family, reused by the fleet. Alpha comes from the
// chassis and four wheel wells, rather than a scaled circular light.
const vehicleContacts=new WeakMap();
function tyreContact(T){
  if(vehicleContacts.has(T))return vehicleContacts.get(T);
  const c=document.createElement('canvas');c.width=96;c.height=160;
  const g=c.getContext('2d'),im=g.createImageData(96,160);
  for(let j=0;j<160;j++)for(let i=0;i<96;i++){
    const x=Math.abs((i+.5)/48-1),z=Math.abs((j+.5)/80-1);
    const edge=Math.hypot(Math.max(0,x-.42)*2,Math.max(0,z-.53)*2.35);
    const wheel=Math.hypot((x-.49)*7,(z-.44)*7);
    const under=Math.max(.84*Math.exp(-edge*edge*3.4),Math.exp(-wheel*wheel*.97));
    im.data.set([255,255,255,Math.round(255*under)],4*(j*96+i));
  }
  g.putImageData(im,0,0);
  const map=new T.CanvasTexture(c);vehicleContacts.set(T,map);return map;
}
export function groundShadow(THREE, texture, width, length, opacity) {
  if(length>4.4&&width>2)texture=tyreContact(THREE);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x221d17, map: texture, transparent: true, opacity, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false,
    }),
  );
  shadow.renderOrder = 3;
  return shadow;
}

export function puddleMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { wet: waterState.open, raining:atmosphere.wet, rippleClock: atmosphere.time },
    vertexShader: `
      varying vec2 wetUV;
      varying vec3 wetWorld;
      void main() {
        wetUV = uv;
        vec4 p = vec4(position, 1.);
        #ifdef USE_INSTANCING
          p = instanceMatrix*p;
        #endif
        vec4 world = modelMatrix*p;
        wetWorld = world.xyz;
        gl_Position = projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader: `
      uniform float wet;
      uniform float rippleClock,raining;
      varying vec2 wetUV;
      varying vec3 wetWorld;
      void main() {
        vec2 p = (wetUV-.5)*2.;
        float wobble = sin(p.x*6.3+p.y*4.)*.10 + sin(p.y*11.8-p.x*3.4)*.057 + sin(p.y*5.-p.x*10.5)*.033;
        float edge = 1.-smoothstep(.60, .94, length(p) + wobble);
        if (edge < .004 || wet < .012) discard;
        vec3 eye = normalize(cameraPosition - wetWorld);
        float fresnel = .23 + pow(1. - max(0.,eye.y),4.0)*.55;
        float angle = atan(eye.z,eye.x);
        float light = smoothstep(.56,.96,sin(angle*1.9+wetWorld.z*.035));
        float ripple = sin(length(fract(wetWorld.xz*2.4)-.5)*43.-rippleClock*12.);
        vec3 colour = mix(vec3(.095,.14,.19),vec3(.36,.41,.445),fresnel);
        colour += light * (vec3(.41,.29,.15)+vec3(.075)*ripple*raining) * fresnel;
        gl_FragColor = vec4(colour,edge*(fresnel+.15)*wet*.69);
      }`,
  });
}
