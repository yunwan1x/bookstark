import * as T from 'three'

// The static alloy and enamel photographs each contain their own panel
// boundaries. On a moving flap the two sets crossed both the real edges
// and one another. Keep a quiet patch of the alloy for paint variation and
// locate the fasteners in the undeformed flap's own coordinates instead.
const finishes=new WeakMap()
const vary='varying vec2 panelStation; varying float panelFace;\n'
const paint=`
  vec2 panel=panelStation;
  float broad=panel.x;
  vec2 pitch=vec2(panel.y/1.465,broad);
  vec2 footprint=max(fwidth(pitch),vec2(.00002));
  vec2 grainUV=vec2(panel.y*.683,broad*1.73);
  vec2 grain=vec2(.243,.375)+vec2(.41,.238)*abs(fract(grainUV*.5)*2.-1.);
  #ifdef USE_MAP
    vec3 base=textureGrad(map,grain,dFdx(grainUV)*vec2(.41,.238),dFdy(grainUV)*vec2(.41,.238)).rgb;
    diffuseColor.rgb*=mix(vec3(.653,.674,.698),base,.76);
  #endif
  // Fine rows become a low-contrast continuous seam as a pixel grows
  // larger than a fastener. The edge bead catches raking light.
  float brace=abs(fract(pitch.x+.5)-.5);
  float chordLine=min(min(abs(broad-.13),abs(broad-.946)),abs(broad-.696));
  vec2 channel=vec2(brace,chordLine);
  vec2 width=vec2(.0017,.00125);
  vec2 contrast=min(vec2(1.),width*2./footprint);
  vec2 joint=(1.-smoothstep(width*.3,width+footprint*.69,channel))*contrast;
  vec2 edge=(1.-smoothstep(width*.38,width+footprint*.86,abs(channel-width*2.4)))*contrast;
  vec2 studs=vec2(fract(panel.y/.084)-.5,(chordLine-.012)*31.);
  vec2 dots=vec2((brace-.013)*17.,fract(broad*26.)-.5);
  float peel=min(length(studs),length(dots));
  float blur=max(footprint.x*17.,footprint.y*31.);
  float rivet=(1.-smoothstep(.027,.064+.58*blur,peel))*(1.-smoothstep(.085,.61,blur));
  float join=max(joint.x,joint.y);
  float face=1.-smoothstep(1.,1.02,broad);
  float nose=1.-smoothstep(-.18,.024,broad);
  float coat=1.-nose*.29;
  float dull=.78+.22*smoothstep(-.24,.08,broad);
  float satin=.5+.5*cos(73.*broad+1.8*sin(8.4*panel.y));
  float wiped=smoothstep(.005,.056,broad)*(1.-smoothstep(.074,.138,broad));
  float clear=face*smoothstep(-.005,.033,broad);
  float bay=abs(broad-2.5);
  // x=2..3 follows a rolled lip into the shaded flap well. x=4
  // denotes the inset end rib, whose paint is protected from polishing.
  if(broad>1.5){
    float lip=smoothstep(.375,.494,bay);
    coat=broad>3.5?.36:.076+.76*lip;
    dull=1.23;
  }
  float paintFilm=(.22*join+.20*rivet-.048*max(edge.x,edge.y))*clear;
  diffuseColor.rgb*=coat*(1.-paintFilm+(.021+.042*satin)*wiped);
  diffuseColor.rgb*=mix(vec3(.75,.773,.80),vec3(1.),smoothstep(-.76,.03,panelFace));
`

function finish(mat){
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\npanelStation=uv;panelFace=normal.y;')
    shader.fragmentShader=vary+shader.fragmentShader
      .replace('#include <map_fragment>',paint)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor*dull+.095*paintFilm-.059*wiped,.2,.58);`)
  }
  mat.customProgramCacheKey=()=>'flap-paint-1'
  return mat
}

export function flapFinish(m){
  let mat=finishes.get(m)
  if(!mat){
    mat=finish(new T.MeshPhysicalMaterial({
      color:0xd2d5d9,roughness:.356,metalness:.28,clearcoat:.29,clearcoatRoughness:.203,
      map:m.wing.map||null
    }))
    mat.name='Trailing-edge enamel'
    mat.userData.flapSkin=true
    if(m.spoiler.isMeshStandardMaterial)finish(m.spoiler)
    finishes.set(m,mat)
  }
  return mat
}
