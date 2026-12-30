// Local coordinates remain near the aircraft even after a 3,000 km
// flight. The high part is an integral number of metres, exactly
// representable in float on this route. Reduce it by each texture's own
// period before adding the fraction. Sampling and filtering still wrap.
export const weatherFrameShader=`
  uniform vec2 weatherOrigin;
  vec2 weatherUV(vec2 metres,float period){
    return (metres+mod(weatherOrigin,vec2(period)))/period;
  }
  vec3 weatherUVW(vec3 metres,float period){
    return vec3(weatherUV(metres.xz,period),metres.y/period).xzy;
  }`
