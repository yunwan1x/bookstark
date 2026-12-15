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

// Public street view of the pink tower (Hefei Metro, photo 4 above).
// Keep the packed spire's full height and footprint. The drum, proportions
// and number of supports are illustrative, not a measured reconstruction.
function openBelfry(part){
  const stone=part.parent?.children.find(m=>m.userData.name==='Carved limestone')?.material;
  if(!stone||part.geometry?.attributes.position.count!==56)return;
  // Work inside the original quantized node, where the base and tip are -1/+1.
  function skin(profile,columns=false){
    const points=[],indices=[],ring=(x,z,h,r,i)=>({
      x:x+r*Math.cos(i*Math.PI/4),y:h,z:z+r*Math.sin(i*Math.PI/4)
    });
    for(let j=0;j<(columns?6:1);j++){
      const x=columns ? .215*Math.cos(j*Math.PI/3):0,z=columns ? .215*Math.sin(j*Math.PI/3):0;
      for(let k=1;k<profile.length;k++){
        const [b,r]=profile[k-1],[t,s]=profile[k];
        if(!r&&!s)continue;
        for(let i=0;i<8;i++){
          const a=points.length;
          points.push(ring(x,z,b,r,i),ring(x,z,t,s,i),s?ring(x,z,t,s,i+1):ring(x,z,b,r,i+1));
          indices.push(a,a+1,a+2);
          if(r&&s){
            points.push(ring(x,z,b,r,i+1));
            indices.push(a,a+2,a+3);
          }
        }
      }
    }
    const g=new part.geometry.constructor().setFromPoints(points);
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  const lower=-.47,upper=.033;
  part.geometry=skin([[-1,0],[-1,.9054],[-.904,.92765],[-.58,.27],[lower,.27],
    [lower,0],[upper,0],[upper,.33],[upper+.033,.33],[1,.041],[1,0]]);
  const shafts=new part.constructor(skin([[lower,.028],[upper,.028]],true),stone);
  shafts.name='Belfry colonnade';
  part.add(shafts);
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
  if(name==='Spire tile')openBelfry(part);
  if(name==='Roof tile'){
    part.material.onBeforeCompile=chapelTiles;
    part.material.customProgramCacheKey=()=>'chapel-tiles';
  }
  part.receiveShadow=part.castShadow=true;
}
