// Keep the existing palette, with warm tile on the pink tower as seen in
// 合肥轨道's 欧风街 photo set (https://weibo.com/2/detail/5338270042161404).
const colors={
  'Aged cornice':0xdfc9ad,'Carved limestone':0xf2e1c5,'Courtyard LED':0xf4dfac,
  'Dark granite':0x786f68,'Dark oak':0x664b40,'Dusty rose render':0xcd988a,
  'Evergreen interior':0x445a44,'Evergreen tips':0x73945d,'Lead glass':0x7996a1,
  'Patinated bronze':0x776d57,Paving:0xcfc3b4,'Paving accent':0xa1978e,
  'Planted soil':0x82705b,'Recess shadows':0x68635e,'Roof tile':0x9e5042,'Spire tile':0x983e38,
};

// UV-less, double-sided clay roof. Keep the courses on the local pitch.
// The low-resolution view sees about one pixel per course. Fade from fine
// laps to pairs, then four-row shadows anchored to the same clay edges.
function chapelTiles(shader){
  const varying='varying vec3 chapelTile;\n';
  shader.vertexShader=varying+shader.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    vec3 roofN=abs(normal);
    bool nave=roofN.x>roofN.z;
    vec2 roofMetres=vec2(nave?position.z:position.x,position.y/max(.1,length(roofN.xz)))*length(modelMatrix[0].xyz);
    float slope=step(.4,roofN.y)*(1.-step(.96,roofN.y));
    chapelTile=vec3(roofMetres/vec2(.265,.36),slope*(nave?2.:1.));
  `);
  shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 roofPixel=max(abs(dFdx(chapelTile.xy)),abs(dFdy(chapelTile.xy)));
    vec2 broad=cos(6.2831853*chapelTile.xy*vec2(.5,.25));
    vec2 midBand=1.-2.*broad*broad;
    vec2 tileBand=vec2(midBand.x,1.-2.*midBand.y*midBand.y);
    vec2 fine=1.-smoothstep(vec2(.18),vec2(.42),roofPixel);
    vec2 paired=1.-smoothstep(vec2(.18),vec2(.42),roofPixel*.5);
    vec2 bevel=(1.-2.*tileBand*tileBand)*(1.-smoothstep(vec2(.09),vec2(.21),roofPixel));
    float relief=dot(vec2(.117,.135),tileBand*fine+vec2(.24,.28)*bevel);
    float four=1.-smoothstep(.18,.42,roofPixel.y*.25);
    float laps=midBand.y*(paired.y-fine.y)+broad.y*(four-paired.y);
    float grouped=.054*broad.x*(paired.x-fine.x)+.135*laps*(1.-smoothstep(.8,1.18,roofPixel.x));
    diffuseColor.rgb*=1.+step(.5,chapelTile.z)*relief+step(1.5,chapelTile.z)*grouped;
  `);
}

export function finishChapel(part){
  if(!part.isMesh)return;
  // The packed GLB kept its node names, but several meshes now reference the
  // same cornice material. Only separate finishes that were coalesced.
  const name=part.userData.name;
  if(Object.hasOwn(colors,name)&&part.material.name!==name){
    part.material=part.material.clone();
    part.material.name=name;
  }
  part.material.color.setHex(colors[part.material.name]??14340033);
  if(name==='Roof tile'){
    part.material.onBeforeCompile=chapelTiles;
    part.material.customProgramCacheKey=()=>'chapel-tiles';
  }
  part.receiveShadow=part.castShadow=true;
}
