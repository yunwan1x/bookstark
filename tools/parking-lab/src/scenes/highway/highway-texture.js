import * as T from 'three'

// All photographic maps are decoded sRGB, including those used by custom
// shaders. Keeping the conversion here prevents double-gamma in mirror feeds.
export function photo(image,anisotropy=4,repeat=true){
  const map=image?new T.Texture(image):new T.DataTexture(new Uint8Array([160,160,160,255]),1,1)
  if(repeat)map.wrapS=map.wrapT=T.RepeatWrapping
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=anisotropy
  map.needsUpdate=true
  return map
}

// RG stores tangent-space normal XY, B roughness, A ambient visibility.
// Keep data linear even when the source image has the same format as albedo.
export function surfaceMap(image){
  const map=image?new T.Texture(image):new T.DataTexture(new Uint8Array([128,128,220,255]),1,1)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.colorSpace=T.NoColorSpace
  map.anisotropy=4
  map.needsUpdate=true
  return map
}

// Construct the tangent frame from the actual projection, including banked
// ramps and faces with mirrored UVs. Fade microrelief before the horizon.
export const relief=`
  vec3 reliefNormal(vec3 n,vec2 uv,vec2 encoded,float intensity){
    vec3 p=-vViewPosition;
    vec3 a=cross(dFdy(p),n),b=cross(n,dFdx(p));
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    vec3 t=a*dx.x+b*dy.x,s=a*dx.y+b*dy.y;
    float inv=inversesqrt(max(max(dot(t,t),dot(s,s)),1.e-14));
    vec2 slope=encoded*2.-1.;
    float fade=1.-smoothstep(24.,91.,abs(p.z));
    return normalize(n+(slope.x*t+slope.y*s)*inv*intensity*fade);
  }
`

// Prismatic sheeting looks brightest head-on. Keep the effect smooth when
// a single screen pixel covers many cells of the reflective film.
export function signMaterial(options){
  const mat=new T.MeshStandardMaterial({...options,roughness:.6})
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      float headOn=max(0.,dot(normal,normalize(vViewPosition)));
      totalEmissiveRadiance+=diffuseColor.rgb*.082*pow(headOn,12.);
    `)
  }
  return mat
}

// Original images have different margins. Copy only the occupied rectangle
// to each atlas cell, leaving a transparent gutter for filtering at a distance.
// Each 512-pixel cell has a gutter before its mip chain is built.
const regions=[
  [0,0,705,618],[778,0,366,621],[0,622,652,629],[651,621,603,631],
  [0,32,663,572],[669,0,585,633],[0,666,623,559],[626,633,628,612],
  [0,54,626,566],[627,18,627,608],[0,746,625,412],[628,751,626,397],
  [2,0,621,622],[631,0,623,622],[1,631,620,623],[632,629,622,625]
]
export function canopyAtlas({forest,thicket,copse,sprays}){
  if(!forest||!thicket)return photo(null)
  const sheet=document.createElement('canvas')
  sheet.width=2048;sheet.height=2048
  const c=sheet.getContext('2d')
  c.imageSmoothingQuality='high'
  for(const [i,rect] of regions.entries()){
    const img=i<4?forest:i<8?thicket:i<12?(copse??thicket):(sprays??thicket)
    // The regions are measured in the original 1254 by 1254 photos.
    // WebP encoders can choose a different size per source sheet.
    const sx=(img.naturalWidth||img.width)/1254,sy=(img.naturalHeight||img.height)/1254
    const [x,y,w,h]=rect
    c.drawImage(img,x*sx,y*sy,w*sx,h*sy,(i%4)*512+6,Math.floor(i/4)*512+6,500,500)
  }
  return photo(sheet,4,false)
}

export function leafMaterial(atlas){
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,
    map:atlas,alphaTest:.32,alphaToCoverage:true,shadowSide:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 leaves=texture2D(map,vMapUv);
      // Leaf gaps remain transparent. Roll off the silhouettes of upper
      // crowns where the source photograph ran up to its top edge.
      vec2 leafCell=fract(vMapUv*vec2(4.));
      float tip=smoothstep(.80,.992,leafCell.y);
      float rim=abs(leafCell.x-.5);
      if(vMapUv.y>.75&&vMapUv.x<.5)leaves.a*=1.-tip*smoothstep(.032,.62,rim+tip*.55);
      float facing=abs(dot(normalize(vNormal),normalize(vViewPosition)));
      bool tree=vMapUv.y>.75||(vMapUv.y>.25&&vMapUv.y<.5&&vMapUv.x<.5);
      float shape=tree?smoothstep(.285,.716,facing):smoothstep(.128,.54,facing);
      float margin=smoothstep(.0,.042,min(min(leafCell.x,1.-leafCell.x),leafCell.y));
      float alpha=leaves.a*shape*margin;
      // Preserve partial coverage as neighbouring mip texels gather a spray
      // of narrow leaves. Stabilise the transparent fringe against the sky.
      diffuseColor.a*=min(1.,alpha*(1.+.28*(1.-alpha)));
      leaves.rgb*=1.+.31*(1.-leaves.a);
      // A cool sky fills deep leaf shadows. Subdue green saturation in the
      // sun while preserving the light/dark structure of the source bough.
      float y=dot(leaves.rgb,vec3(.21,.715,.075));
      vec3 pigment=mix(leaves.rgb,vec3(y),.225)*vec3(.92,.815,.70);
      float ground=tree?.43+.57*smoothstep(.024,.32,leafCell.y):.73+.27*smoothstep(.05,.53,leafCell.y);
      diffuseColor.rgb*=(pigment+vec3(.0025,.003,.0035))*(.72+.38*leafCell.y)*ground;
    `).replace('#include <alphatest_fragment>',`
      // Centre the MSAA coverage ramp on the leaf boundary instead of
      // eroding a fine stem by a whole alpha derivative every frame.
      float coverage=diffuseColor.a;
      float filterWidth=clamp(.72*fwidth(coverage),.086,.402);
      float level=mix(.477,.39,smoothstep(3.,13.,length(vViewPosition)));
      diffuseColor.a=smoothstep(level-filterWidth,level+filterWidth,coverage);
      if(diffuseColor.a<.034)discard;
    `).replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      // The normal follows a cluster of leaves rather than either face of
      // its supporting polygon. Turning one's head must not relight a tree.
      vec3 leafNormal=vec3((leafCell.x-.5)*.78,.57+.6*leafCell.y,.16);
      normal=normalize(mat3(viewMatrix)*leafNormal);
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(.069,.078,.085);
    `)
  }
  return material
}

export function hillsideMaterial(textures,shade){
  const grass=photo(textures.verge,8),trees=photo(textures.hill,6)
  const m=new T.MeshLambertMaterial({map:grass,vertexColors:true,side:T.DoubleSide})
  const cut=photo(textures.cut,12)
  m.userData.cut=cut
  m.userData.turfSurface=surfaceMap(textures.vergeSurface)
  m.userData.cliffSurface=surfaceMap(textures.cutSurface)
  const strata=photo(textures.strata,12,false)
  strata.wrapS=T.MirroredRepeatWrapping
  m.userData.strata=strata
  m.userData.paddy=photo(textures.paddy,12)
  m.userData.canopy=trees
  m.onBeforeCompile=shader=>{
    shader.uniforms.canopy={value:trees}
    shader.uniforms.cliff={value:cut}
    shader.uniforms.cliffSurface={value:m.userData.cliffSurface}
    shader.uniforms.turfSurface={value:m.userData.turfSurface}
    shader.uniforms.strata={value:strata}
    shader.uniforms.fields={value:m.userData.paddy}
    shader.vertexShader='attribute vec3 rock; varying vec3 faceRock,terrainN;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      faceRock=rock;terrainN=normal.xzy;
    `)
    shader.uniforms.rootShade={value:shade}
    shader.fragmentShader='varying vec3 faceRock,terrainN; uniform sampler2D canopy,rootShade,cliff,fields,strata,cliffSurface,turfSurface;\n'+shader.fragmentShader.replace('void main() {',relief+'void main() {').replace('#include <map_fragment>',`
      // Each strip spans 180 m, so integral along-axis repeats are required.
      vec2 st=vMapUv*7.5;
      vec2 turfUv=st/3.75;
      vec3 c;
      float soil=1.,reliefAmount=0.;
      vec4 surface=vec4(.5,.5,1.,1.);
      vec2 detailUv=turfUv;
      if(faceRock.z<-.5){
        vec3 privet=texture2D(canopy,vec2(st.y,faceRock.y)/vec2(3.,1.82)).rgb;
        // The inside of the hedge is seen through pinholes in several
        // layers of leaves. Keep diffuse bounce there even in rail shadow.
        c=(vec3(.014,.026,.009)+privet*vec3(.43,.49,.317))*(.56+.61*faceRock.y);
        if(faceRock.z<-1.5){
          vec2 shoot=vec2(st.y,st.x+faceRock.y*.79);
          vec3 tea=texture2D(canopy,shoot/vec2(9.,5.25)).rgb;
          vec3 leaf=texture2D(canopy,shoot/vec2(3.,1.94)+.43).rgb;
          c=(vec3(.032,.048,.013)+mix(tea,leaf,.41)*vec3(1.23,1.07,.71))*(.52+.67*faceRock.y);
        }
      }else{
        vec3 turf=texture2D(map,turfUv).rgb;
        vec3 clumps=texture2D(map,st/vec2(19.,30.)+vec2(.32,.517)).rgb;
        // Project steep banks along their contour. XY alone compresses the
        // bedrock vertically, then stretches it into streaks on an escarpment.
        vec3 geom=vec3(st,faceRock.y);
        // The shared grid smooths the junction slope across triangle boundaries.
        vec3 weights=faceRock.z>1.5?normalize(terrainN):normalize(cross(dFdx(geom),dFdy(geom)));
        weights*=weights;
        vec3 trees=texture2D(canopy,st/vec2(57.,54.)).rgb*weights.z
          +texture2D(canopy,geom.yz/vec2(54.,26.)).rgb*weights.x
          +texture2D(canopy,geom.xz/vec2(47.,28.)).rgb*weights.y;
        float edge=smoothstep(9.,38.,abs(st.x)+10.*clumps.g);
        vec3 blades=mix(turf,clumps,.26);
        vec3 wood=trees*vec3(.70,.66,.79)+vec3(.006,.009,.015);
        float exposed=dot(vec2(abs(st.x)-4.,faceRock.y),vec2(.605,.796));
        vec3 broken=texture2D(cliff,vec2(-st.y/18.+.056*exposed,exposed/11.81+st.y/45.)+.291).rgb;
        vec2 outcrop;
        float coverage;
        if(faceRock.z>1.5){
          // Use the two cliff projections in proportion to the horizontal
          // normal. Keep grass on benches, not mixed into the exposed stone.
          vec2 face=geom.yz/8.,flank=geom.xz/8.;
          outcrop=weights.x>weights.y?face:flank;
          float side=weights.x/max(.001,weights.x+weights.y);
          vec3 chips=mix(texture2D(cliff,flank).rgb,texture2D(cliff,face).rgb,side);
          vec3 ledge=mix(chips,broken,.23)*vec3(.83,.81,.76)*clamp(.69+broken.g*1.25,.69,1.31);
          coverage=smoothstep(.12,.53,faceRock.x+.7*(broken.g-.22))*smoothstep(.05,.39,1.-weights.z);
          edge=smoothstep(.2,8.,geom.z);
          float dry=smoothstep(.14,.34,clumps.r+.37*broken.g);
          blades*=mix(vec3(.71,.79,.76),vec3(1.18,1.,.95),dry);
          c=mix(mix(blades,wood,edge),ledge,coverage);
        }else{
          c=mix(blades,wood,edge);
          // A scar is roughly 52 degrees above the horizontal. Project its
          // height along the slope in metres, with an exposed face and separate
          // close fissures. Anchor the crown and toe even at the edge of a tile.
          outcrop=vec2(st.y/7.5+.023*exposed,exposed/7.5);
          vec3 rock=texture2D(cliff,outcrop).rgb;
          vec2 bed=vec2(st.y/36.+.01*exposed,clamp(.014+exposed/16.9+.096*(broken.r-.205),.003,.992));
          vec3 slabs=texture2D(strata,bed).rgb;
          coverage=smoothstep(.092,.62,abs(faceRock.x)+.78*(broken.r-.179));
          // Cross-bedding and shorter transverse fractures break up continuous
          // vertical streaks. Use equal metres per texel on both axes.
          vec3 stone=mix(slabs,rock,.73)*clamp(.53+.56*rock+.84*broken,.46,1.29);
          float uphill=abs(st.x);
          float lattice=smoothstep(.32,.405,-faceRock.x)*(1.-smoothstep(14.2,14.7,uphill));
          float post=abs(mod(st.y+2.843,6.)-3.);
          float course=1.61*min(min(abs(uphill-7.11),abs(uphill-10.11)),abs(uphill-13.89));
          float contact=min(post,course);
          float erosion=1.-smoothstep(.142,.79,contact+.163*(broken.r-.17));
          float joint=1.-smoothstep(.14,.323,min(post,course));
          stone*=1.-lattice*(.35*erosion+.32*joint);
          c=mix(c,stone*vec3(1.065,.998,.993),coverage);
          float ditch=abs(st.x);
          float farmland=smoothstep(.46,.94,faceRock.z)*smoothstep(4.3,9.8,ditch)*(1.-smoothstep(91.,129.,ditch));
          vec2 survey=vec2(ditch/102.,st.y/108.);
          vec3 farm=texture2D(fields,survey).rgb;
          float rows=smoothstep(.3,.7,sin(ditch*7.27+st.y*.13));
          float rib=.97+.11*rows*(1.-smoothstep(.041,.27,fwidth(ditch)));
          // The higher terraces are dry, with exposed paths between the
          // plants. Preserve the fine grass even when the field is edge-on.
          float arable=smoothstep(24.,35.,ditch);
          vec3 dry=mix(farm*vec3(.76,.73,.63),blades*vec3(1.09,.92,.82),.42)
            *(vec3(.68)+.92*clumps);
          c=mix(c,mix(farm*vec3(1.18,1.21,.912)*rib,dry,arable),farmland);
          c*=.66+.34*smoothstep(0.,1.04,abs(ditch-1.9));
          soil=texture2D(rootShade,vec2(.5+st.x/256.,st.y/2160.)).r;
        }
        surface=mix(texture2D(turfSurface,turfUv),texture2D(cliffSurface,outcrop),coverage);
        detailUv=coverage>.5?outcrop:turfUv;
        reliefAmount=mix(.39*(1.-edge),.86,coverage);
      }
      // Lambertian terrain only needs cavity shading and microrelief.
      soil*=mix(1.,surface.a,reliefAmount);
      diffuseColor.rgb*=mix(c,vec3(dot(c,vec3(.21,.72,.07))),.24)*soil;
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=reliefNormal(normal,detailUv,surface.rg,reliefAmount);
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      if(faceRock.z<-.5&&faceRock.z>-1.5){
        totalEmissiveRadiance+=vec3(.0042,.0086,.0035)+diffuseColor.rgb*.14;
      }
      if(faceRock.z<-1.5)totalEmissiveRadiance+=vec3(.006,.008,.004)+diffuseColor.rgb*.24;
    `)
  }
  return m
}
