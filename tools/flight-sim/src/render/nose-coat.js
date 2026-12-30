// The common 4096 x 512 side atlas spans 76.3 m even on the shorter A380.
// Across the forward 9.54 m all the original stripes fit between local
// heights -2.81 and +1.94 m. Clamp the solid colours above and below them.
// Keeping just that strip costs 512 x 256 texels, including on a repaint.
export function captureNosePaint(sheet,target){
  target.image.getContext('2d').drawImage(sheet,0,192,512,256,0,0,512,256)
  target.needsUpdate=true
}

// A side elevation has projected area |Nx| per unit of hull. At the
// centreline it folds back onto itself, turning latches into arcs. Retain
// the livery at its real Y/Z stations but crossfade the metalwork into
// plain paint as that projection fails. Fade out before the L1 station.
const nose=`
  float noseFace=(1.-smoothstep(.41,.78,abs(noseAcross)))*
    (1.-smoothstep(-31.2,-29.3,metalLocal.z));
  float joinZ=metalLocal.z+mix(36.43,34.85,airbus);
  float capChart=max(noseFace,1.-smoothstep(-.08,.09,joinZ));
  #ifdef USE_MAP
    vec2 paintUv=vec2(vMapUv.x*8.,vMapUv.y*2.-.25);
    vec2 paintDx=dFdx(paintUv),paintDy=dFdy(paintUv);
    if(noseFace>0.){
      vec3 colour=textureGrad(nosePaint,paintUv,paintDx,paintDy).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuse*colour,noseFace);
    }
  #endif

  // One narrow joint around the moulded shell. Its width and contrast
  // are visual estimates. Preserve coverage as the joint drops below a pixel.
  float widthZ=max(.0002,fwidth(joinZ));
  float seal=(1.-smoothstep(.0015,.0037+widthZ,abs(joinZ)))*min(1.,.006/widthZ);
  diffuseColor.rgb*=1.-.14*seal;

  // A signed transverse axis replaces folded Z at the crown. Expand
  // the other axis gently towards the windscreen to follow the slope.
  // This unmarked part of the existing relief sheet has no handles,
  // fasteners or sheet joints. Keep the two sets of derivatives separate.
  float rise=(metalLocal.y+mix(.491,.279,airbus))*(1.+.08*(metalLocal.z+36.));
  float capHeight=0.;
  #ifdef USE_BUMPMAP
    vec2 capUv=vec2(.433,.438)+vec2(.044,.0245)*vec2(metalLocal.x,rise);
    vec2 capDx=dFdx(capUv),capDy=dFdy(capUv);
    if(capChart>0.)capHeight=textureGrad(bumpMap,capUv,capDx,capDy).r-.63;
  #endif

  // Paired flush fasteners continue from the 747 centre post onto the
  // crown, meeting the rails just outside its 2.97 / 3.82 m windscreen.
  // Fit in the transverse chart, with an estimated pitch and head size.
  // The A380 has a different, much cleaner surround.
  if(airbus<.5){
    float footprint=max(fwidth(metalLocal.x),fwidth(rise));
    if(noseFace>0.&&footprint<.022){
      vec2 rail=vec2(abs(metalLocal.x)-.036,max(2.897-metalLocal.y,metalLocal.y-3.882));
      vec2 pitch=.048*(fract(vec2(rise,metalLocal.x)/.048+.5)-.5);
      vec2 radius=sqrt(rail*rail+pitch*pitch);
      float stud=1.-smoothstep(.002,.005+.52*footprint,min(radius.x,radius.y));
      float spine=smoothstep(2.04,2.49,metalLocal.y)*(1.-smoothstep(4.29,4.77,metalLocal.y));
      float contrast=spine*noseFace*(1.-smoothstep(.005,.022,footprint));
      diffuseColor.rgb*=1.-.165*stud*contrast;
    }
  }
`

// Mix slopes instead of interpolating UVs across the cheek. The latter
// sweeps through unrelated rivets between the two islands in the atlas.
const relief=`
  #if defined(USE_BUMPMAP) && !defined(USE_NORMALMAP)
    vec2 capSlope=bumpScale*vec2(dFdx(capHeight),dFdy(capHeight));
    vec2 hullSlope=mix(dHdxy_fwd(),capSlope,capChart);
    normal=perturbNormalArb(-vViewPosition,normal,hullSlope,faceDirection);
  #else
    #include <normal_fragment_maps>
  #endif
`

export function noseCoat(material,paint){
  const before=material.onBeforeCompile
  material.userData.textures.push(paint)
  // Keep the lacquer variant in the program key alongside wetting.
  material.defines.NOSE_COAT=1
  const across='varying float noseAcross;\n'
  material.onBeforeCompile=function(shader,...args){
    before.call(this,shader,...args)
    shader.uniforms.nosePaint={value:paint}
    shader.vertexShader=across+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nnoseAcross=normal.x;')
    shader.fragmentShader=across+'uniform sampler2D nosePaint;\n'+shader.fragmentShader
      .replace('#include <map_fragment>','#include <map_fragment>\n'+nose)
      .replace('float grain=texture2D(grainMap,grainCoord).r;',
        '$&\ngrain=mix(grain,.88+.092*capHeight,capChart);')
      .replace('#include <normal_fragment_maps>',relief)
  }
}
