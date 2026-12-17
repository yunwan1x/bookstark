function __mzFanhuaVisibleRimTone(material){
  const compile=material.onBeforeCompile;
  const baseKey=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>baseKey+'|fanhua-visible-rim-1';
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    const joint='diffuseColor.rgb*=1.+fade*(.068*tint-.19*joint);';
    shader.fragmentShader=shader.fragmentShader.replace(joint,joint+`
      vec2 rimPoint=stoneXZ-vec2(-184.546,-1.0715);
      vec2 rimAxis=normalize(vec2(-5.988,6.719));
      float rimWeight=smoothstep(0.,1.45,4.5-abs(dot(rimPoint,rimAxis)))*
          smoothstep(0.,.26,.60-abs(dot(rimPoint,vec2(rimAxis.y,-rimAxis.x))));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.986,1.009,1.095),rimWeight);
    `);
  };
}