import * as T from 'three'

// Insets keep sampling inside each panel when the mip chain is minified.
// Atlas coordinates run from the lower left of each photograph.
export const panelUV={
  shaft:[.008,.508,.491,.991],cab:[.506,.505,.994,.996],
  roof:[.006,.008,.493,.492],bridge:[.507,.009,.992,.492],
  cabin:[.004,.665,.997,.995],bus:[.004,.351,.996,.656],services:[.004,.005,.996,.34]
}
export function panel(area,u=0,v=0,r=1,t=1) {
  const [x,y,a,b]=panelUV[area]
  const l=x+u*(a-x),h=x+r*(a-x),lo=y+v*(b-y),hi=y+t*(b-y)
  return [l,lo,h,lo,h,hi,l,hi]
}

// The glazing reflects the environment probe. Attenuate transmitted light
// under the eaves, with separate blind and lighting values for each pane.
export function curtainWall(texture,dusk,station){
  const mat=new T.MeshStandardMaterial({map:texture,vertexColors:true,side:T.DoubleSide,
    roughness:.23,metalness:.23,envMapIntensity:.68,
    emissiveMap:texture,emissive:dusk?0xffd29a:0x9bb9c5,emissiveIntensity:dusk?.86:.078})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.litAtNight={value:+dusk}
    shader.uniforms.entrance={value:station+148}
    shader.vertexShader='varying vec3 location;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocation=position;')
    shader.fragmentShader='uniform float litAtNight,entrance;varying vec3 location;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(abs(abs(location.x)-331.)<.03&&abs(location.z+entrance)<1.96&&location.y<3.29)discard;
      vec2 tile=floor(vMapUv*vec2(22.,5.2));
      float blind=fract(sin(dot(tile,vec2(1.922,8.36)))*31.54);
      float lintel=1.-smoothstep(.61,1.,vMapUv.y);
      float raking=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      float glass=smoothstep(.16,.22,vMapUv.y);
      outgoingLight*=mix(.58,.92,lintel)*mix(.62,1.,smoothstep(.0,8.,location.y));
      outgoingLight*=mix(1.,.73+.41*blind,glass);
      float bay=sin((location.x-location.z)*.034+1.3);
      float warm=litAtNight*glass*smoothstep(-.89,.58,bay+.54*blind);
      outgoingLight+=warm*vec3(.26,.08,.014)*(.29+.82*blind)*lintel;
      outgoingLight*=1.+.13*bay;
      outgoingLight+=glass*raking*vec3(.085,.12,.14);
      #include <opaque_fragment>`)
  }
  return mat
}

export function cladding(texture,roughness=.55,metalness=.13,glow=0) {
  return new T.MeshStandardMaterial({map:texture,vertexColors:true,roughness,metalness,
    side:T.DoubleSide,emissiveMap:glow?texture:null,emissive:0xffdcb1,emissiveIntensity:glow})
}
