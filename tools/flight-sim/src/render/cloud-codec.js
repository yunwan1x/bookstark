// Premultiply AFTER converting to the square-root encoding. A filtered
// covered texel next to clear air must keep its colour as opacity falls.
// Here energy is already a linear integral, so sqrt(energy * opacity)
// is the premultiplied encoding. The fade affects both channels equally.
export const cloudEncoding=`
  vec4 encodeCloud(vec3 energy,float trans,float fade){
    float opacity=1.-trans;
    return vec4(sqrt(max(vec3(0.),energy*opacity)),opacity)*fade;
  }
  vec3 decodeCloud(vec4 sampleColor){
    vec3 encoded=sampleColor.rgb/max(sampleColor.a,.004);
    return encoded*encoded;
  }
  // The RGBA8 colour buffer quantizes coverage. Weight range by that
  // identical byte so even thin cloud edges keep their original depth
  // after interpolation with clear rays. Pack it linearly into RG8.
  vec2 encodeRange(float metres,float opacity){
    float scaled=sqrt(clamp(metres/78000.,0.,1.))*floor(opacity*255.+.5);
    return vec2(floor(scaled)/255.,fract(scaled));
  }
  float decodeRange(vec2 code,float opacity){
    float q=dot(code,vec2(1.,1./255.))/max(1.e-6,opacity);
    return opacity<1.e-6?78000.:78000.*q*q;
  }
  vec4 cloudSample(sampler2D field,vec2 uv){
    // Use the same kernel for coverage, radiance and packed range.
    #ifndef CUMULUS_STRATA
      #define CUMULUS_STRATA 0
    #endif
    #if CUMULUS_STRATA == 5
      // At texel centres a separable three-point kernel with 1/sqrt(5)
      // on each axis puts 1/5 on the centre phase. The four other
      // phases each get one axial and one diagonal neighbour, also 1/5.
      // Interpolate between adjacent kernels, grouping the four weights
      // per axis into two bilinear taps so this holds off-centre too.
      const float middle=.4472135955,side=.5*(1.-middle);
      vec2 size=vec2(textureSize(field,0));
      vec2 f=fract(uv*size-.5);
      vec2 pair=side+middle*f;
      vec2 lo=uv-(f+side*(1.-f)/(1.-pair))/size;
      vec2 hi=uv+(1.-f+side*f/pair)/size;
      return mix(mix(texture(field,lo),texture(field,vec2(hi.x,lo.y)),pair.x),
                 mix(texture(field,vec2(lo.x,hi.y)),texture(field,hi),pair.x),pair.y);
    #else
      #if CUMULUS_STRATA == 4
        // Equal weights for both parities at every fractional UV.
        const vec2 radius=vec2(.5);
        vec4 centre=vec4(0.);
        const float weight=.25;
      #else
        const vec2 radius=vec2(.67);
        vec4 centre=.36*texture(field,uv);
        const float weight=.16;
      #endif
      vec2 stepUV=radius/vec2(textureSize(field,0));
      return centre+weight*(
        texture(field,uv+stepUV)+texture(field,uv-stepUV)+
        texture(field,uv+vec2(stepUV.x,-stepUV.y))+texture(field,uv+vec2(-stepUV.x,stepUV.y)));
    #endif
  }`
