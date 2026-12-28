import {UniformsLib,UniformsUtils} from 'three'

// Passenger cars have their own paint shader. Use the same two projected
// masks, cutoffs and shadow depths as the road's physical spot lights.
// Three supplies these arrays per camera (including the mirror cameras).
// Do not allocate a second light, depth pass, or per-car reflection probe.
const lens=i=>`
  if(spotLights[${i}].color.g>0.){
    vec4 q=spotLightMatrix[${i}]*vec4(point,1.);
    if(q.w>.20 && q.w<spotLights[${i}].distance){
      vec3 uv=q.xyz/q.w;
      if(all(lessThan(abs(2.*uv-1.),vec3(1.)))){
        float beam=textureLod(spotLightMap[${i}],uv.xy,0.).g;
        #if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF) && NUM_SPOT_LIGHT_SHADOWS >= 2
          beam*=texture(spotShadowMap[${i}],vec3(uv.xy,uv.z-.0003));
        #endif
        vec3 ray=spotLights[${i}].position-vPoint;
        float d2=max(.04,dot(ray,ray));
        ray*=inversesqrt(d2);
        // The square projection includes texels *outside* the cone.
        // Match Three's angular falloff on road and body, even when a
        // passing door is only a metre or two in front of the lenses.
        float cosine=dot(ray,spotLights[${i}].direction);
        beam*=smoothstep(spotLights[${i}].coneCos,spotLights[${i}].penumbraCos,cosine);
        float range=spotLights[${i}].distance;
        float reach=max(0.,1.-pow(d2/(range*range),2.));
        float flux=spotLights[${i}].color.g*beam*reach*reach/d2;
        energy.x+=flux*max(0.,dot(ray,vNormal));
        energy.y+=flux*pow(max(0.,dot(ray,vReflection)),46.);
      }
    }
  }
`

const receiver=`
#if NUM_SPOT_LIGHTS >= 2 && NUM_SPOT_LIGHT_MAPS >= 2
struct BeamEmitter {
  vec3 position, direction, color;
  float distance, coneCos, penumbraCos;
};
uniform BeamEmitter spotLights[NUM_SPOT_LIGHTS];
uniform mat4 spotLightMatrix[NUM_SPOT_LIGHT_COORDS];
uniform sampler2D spotLightMap[NUM_SPOT_LIGHT_MAPS];
#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF) && NUM_SPOT_LIGHT_SHADOWS >= 2
  uniform highp sampler2DShadow spotShadowMap[NUM_SPOT_LIGHT_SHADOWS];
#endif
vec3 beamBounce(vec3 point,vec3 axis,vec3 reflection,vec3 pigment,float tag){
  if(spotLights[0].color.g<=0.)return vec3(0.);
  vec3 vPoint=(viewMatrix*vec4(point,1.)).xyz;
  vec3 vNormal=mat3(viewMatrix)*axis,vReflection=mat3(viewMatrix)*reflection;
  vec2 energy=vec2(0.);
  ${lens(0)}
  ${lens(1)}
  // Roll off the diffuse return at short following distances. Glass
  // gets a narrow glint, plates and red reflectors preserve their ink.
  vec2 bounce=energy/(vec2(19.,48.)+energy);
  bool glass=abs(tag-2.)<.5;
  float coat=tag<1.5?.82:glass?.024:abs(tag-8.)<.5?.48:.40;
  vec3 diffuse=min(pigment,vec3(1.))*coat+(glass?.001:.009);
  return vec3(1.,.949,.836)*(diffuse*bounce.x+(tag<2.5?.21:.046)*bounce.y);
}
#endif
`
export function receiveHeadlights(material){
  material.lights=true
  Object.assign(material.uniforms,UniformsUtils.clone(UniformsLib.lights))
  material.fragmentShader=receiver+material.fragmentShader.replace('gl_FragColor.a=trafficMix;',`
    #if NUM_SPOT_LIGHTS >= 2 && NUM_SPOT_LIGHT_MAPS >= 2
      if(!running||abs(kind-8.)<.5)
        gl_FragColor.rgb+=beamBounce(p,normalW,R,base,kind);
    #endif
    gl_FragColor.a=trafficMix;`)
}
