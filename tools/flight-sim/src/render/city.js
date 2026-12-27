import {obstacle} from './ground-obstacles.js'
import * as T from 'three'
import residential from '../../assets/residential.webp'
import airside from '../../assets/airside.webp'
import tails from '../../assets/tails.webp'
import operations from '../../assets/operations.webp'
import office from '../../assets/office.webp'
import roof from '../../assets/roof.webp'
import streets from '../../assets/blocks.webp'
import forest from '../../assets/forest.webp'
import {canvas} from './terrain.js'
import {boxes} from './primitives.js'

export async function cityTextures(loader){
  const sources={residential,office,roof,streets,forest,airside,operations,tails}
  const result={}
  await Promise.all(Object.entries(sources).map(async ([name,url])=>{
    const map=await loader.loadAsync(url)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
    map.wrapS=map.wrapT=name==='streets'?T.MirroredRepeatWrapping:T.RepeatWrapping
    result[name]=map
  }))
  return result
}

// The source photos each span about eleven floors. Vary the UVs by the actual
// width and height of each instance so short buildings do not have tiny windows.
export function elevation(map,glazing,windows=null){
  const options={map,emissiveMap:windows,emissive:windows?0xffdcaa:0x000000}
  const wall=glazing?
    new T.MeshStandardMaterial({...options,roughness:.34,metalness:.29}):
    new T.MeshLambertMaterial(options)
  wall.onBeforeCompile=shader=>{
    shader.vertexShader='varying float level; varying vec2 facade;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      level=.5+position.y;facade=vec2(0.);
      #ifdef USE_INSTANCING
        float across=abs(normal.x)>.6 ? length(instanceMatrix[2].xyz) : length(instanceMatrix[0].xyz);
        float height=length(instanceMatrix[1].xyz);
        float offset=fract(dot(instanceMatrix[3].xz,vec2(.0013,.0085)));
        facade=uv*vec2(across,height);
        vMapUv=uv*vec2(max(.34,across/${glazing?'38.':'31.'}),height/${glazing?'42.':'33.'})+vec2(offset,0.);
        #ifdef USE_EMISSIVEMAP
          vEmissiveMapUv=uv*vec2(max(.3,across/47.),max(.1,height/147.))+offset;
        #endif
      #endif`)
    shader.fragmentShader='varying float level; varying vec2 facade;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 bay=facade/vec2(9.6,3.23);
      vec2 pixel=fwidth(bay);
      float mullion=(1.-smoothstep(.025,.095,abs(fract(bay.x)-.5)))*(1.-smoothstep(.09,.51,pixel.x));
      float edge=(1.-smoothstep(.05,.15,abs(fract(bay.y)-.5)))*(1.-smoothstep(.14,.61,pixel.y));
      diffuseColor.rgb*=mix(.87,1.63,level)*(1.-.24*edge);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.49,.48,.42),mullion*.38);
      float crown=smoothstep(.7,1.,level);
      diffuseColor.rgb+=vec3(.024,.036,.044)*crown;${glazing?`
      diffuseColor.rgb*=mix(vec3(.81,.89,.95),vec3(1.31,1.15,1.03),.5+.5*sin(floor(facade.x*.13)*3.7));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.31,.39),.25*level);`:''}`).replace('#include <opaque_fragment>',`
      outgoingLight*=mix(.59,1.12,smoothstep(.0,.79,level));
      #include <opaque_fragment>`)
  }
  wall.customProgramCacheKey=()=>glazing?'curtain-wall':'apartment'
  return wall
}

// Lower only the foundation. Roof equipment stays at its surveyed height
// when a rotated waterfront block straddles the downhill side of a street.
export function seatBlock(block,surface){
  const [x,y,z,w,h,d,,angle=0]=block
  const c=Math.cos(angle),k=Math.sin(angle)
  let base=y-h/2
  for(const u of [-w/2,w/2])for(const v of [-d/2,d/2]){
    base=Math.min(base,surface(x+c*u+k*v,-z+k*u-c*v)-.4)
  }
  const top=y+h/2
  block[1]=(top+base)/2
  block[4]=top-base
  return block
}

// Keep each district separately cullable. The same façade material is shared by
// the nearby detailed towers and the lower-detail blocks across the harbour.
export function buildingsByDistrict(root,mat,instances,rounded=false){
  const cells=new Map()
  for(const item of instances) {
    // Only the neighbouring districts can be reached on the airfield.
    const [x,y,z,w,h,d,,angle]=item
    if(Math.abs(x)<1600&&z<500&&z> -4500&&h>2)obstacle(root,'building',x,z,w,d,y+h/2,y-h/2,angle)
    const key=Math.floor(item[0]/4100)*256+Math.floor(item[2]/4100)
    if(!cells.has(key))cells.set(key,[])
    cells.get(key).push(item)
  }
  if(!cells.size)return
  const shape=rounded?new T.CylinderGeometry(.52,.55,1,8):new T.BoxGeometry()
  for(const items of cells.values()){
    const parts=boxes(root,mat,items,shape)
    parts.matrixAutoUpdate=false
    parts.computeBoundingSphere()
    parts.userData.district=true
  }
}

export function streetsAndShadows(region,geo,{streets,forest},districts,buildings,night,sunset){
  const {photo,proj,ground}=geo
  const mask=canvas(photo.width,photo.height),c=mask.getContext('2d',{willReadFrequently:true})
  c.fillStyle='#00ff00'
  c.fillRect(0,0,mask.width,mask.height)
  const scale=mask.width/proj.width
  const coord=(x,s)=>{
    const [u,v]=proj.uv(x,s)
    return [u*mask.width,v*mask.height]
  }
  for(const [x,s,n] of districts){
    const [u,v]=coord(x,s)
    const r=(n>360?1840:1320)*scale
    const fade=c.createRadialGradient(u,v,r*.45,u,v,r)
    fade.addColorStop(0,'#ffff00')
    fade.addColorStop(1,'#ffff0000')
    c.fillStyle=fade
    c.fillRect(u-r,v-r,r*2,r*2)
  }
  // Red is the urban blend, green is ambient visibility.
  for(const [x,y,z,w,h,d] of buildings) {
    const [u,v]=coord(x,-z)
    const [a,b]=coord(x+(sunset?1.8:-.63)*h,-z-(sunset?.97:.43)*h)
    c.lineWidth=(w+d)*.63*scale
    c.lineCap='round'
    c.strokeStyle=night?'#ff000023':'#ff000067'
    c.beginPath();c.moveTo(u,v);c.lineTo(a,b);c.stroke()
    // The blue channel masks the aerial roof mosaic beneath actual buildings.
    c.fillStyle='#ff008844'
    c.fillRect(u-w*scale*.94,v-d*scale*.94,w*scale*1.88,d*scale*1.88)
  }
  const zones=new T.CanvasTexture(mask)
  const material=ground.material
  const atlasMix=material.userData.atlasMix={value:0}
  material.userData.textures=[streets,zones,forest]
  material.onBeforeCompile=shader=>{
    shader.uniforms.streets={value:streets}
    shader.uniforms.atlasMix=atlasMix
    shader.uniforms.forest={value:forest}
    shader.vertexShader='varying vec2 relief;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nrelief=vec2(position.y,normal.y);')
    shader.uniforms.zones={value:zones}
    shader.uniforms.repeats={value:new T.Vector2(proj.width/470,proj.height/470)}
    shader.fragmentShader='uniform sampler2D streets,zones,forest; uniform float atlasMix; uniform vec2 repeats; varying vec2 relief;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`
        #include <map_fragment>
        vec3 atlas=diffuseColor.rgb;
        vec3 district=texture2D(zones,vMapUv).rgb;
        vec2 block=vMapUv*repeats;
        // Vary roof blocks by neighbourhood, keeping each patch aligned
        // with the street grid. A narrow blend avoids a visible tile edge.
        vec3 city=texture2D(streets,block).rgb;
        vec3 across=texture2D(streets,vec2(-block.y,block.x)*.91+vec2(.29,.17)).rgb;
        float zone=sin(dot(block,vec2(2.41,.87)))+cos(dot(block,vec2(-1.38,2.17)));
        city=mix(city,across,smoothstep(-.36,.36,zone));
        city=mix(city,vec3(.142,.152,.148),.32);
        city=mix(city,city*clamp(.68+diffuseColor.rgb*1.8,.62,1.42),.51);
        // Crossfade two canopy scales on irregular drainage lines rather
        // than colouring every low, non-urban point like bare gravel.
        vec2 shift=texture2D(forest,block*.213).rg-.105;
        mat2 wind=mat2(.86,.51,-.51,.86);
        vec3 canopy=texture2D(forest,block*1.61+shift*.15).rgb;
        vec3 grove=texture2D(forest,wind*block*.714-shift*.11).rgb;
        vec3 stone=texture2D(forest,block*4.37+shift*.18).rgb;
        float shoreHeight=relief.x+${region.elevation.toFixed(2)};
        float slope=1.-clamp(relief.y,0.,1.);
        float aspect=smoothstep(.03,.19,shift.g+grove.r*.56);
        float granite=smoothstep(.09,.29,slope+canopy.r*.39+stone.r*.32);
        vec3 trees=mix(canopy,grove,.28+.39*aspect);
        trees*=mix(vec3(.67,.87,.84),vec3(1.11,1.06,.94),aspect);
        float ridges=smoothstep(90.,410.,shoreHeight+shift.r*170.);
        trees=mix(trees,trees*vec3(1.38,1.12,.92)+vec3(.013,.012,.006),ridges);
        vec3 scree=mix(vec3(.046,.042,.036),vec3(.42,.36,.285),clamp(stone.g*1.47+canopy.r*.7,.0,1.));
        float verge=smoothstep(1.2,6.4,shoreHeight+shift.g*17.+grove.g*9.+stone.g*5.);
        vec3 rock=mix(scree*.45,scree,smoothstep(.08,3.6,shoreHeight+stone.r*4.));
        vec3 brush=mix(rock,trees,verge*(1.-.86*granite));
        float vegetation=clamp(.94-.26*smoothstep(28.,186.,shoreHeight),0.,1.);
        diffuseColor.rgb=mix(diffuseColor.rgb,brush,vegetation);
        // Preserve high ground between residential clusters; fall off on
        // slopes and let plant cover through at street and waterfront edges.
        float districtLimit=1.-smoothstep(29.,115.,shoreHeight+shift.g*80.);
        float weight=district.r*districtLimit*(1.-smoothstep(.028,.145,slope));
        weight=max(weight,smoothstep(.012,.135,district.b));
        weight*=smoothstep(1.3,5.1,shoreHeight+stone.g*2.3);
        city=mix(city,vec3(.104,.105,.097)+city*.24,smoothstep(.035,.19,district.b));
        diffuseColor.rgb=mix(diffuseColor.rgb,city*vec3(.81,.84,.86),weight)*max(.32,district.g*district.g);
        diffuseColor.rgb=mix(diffuseColor.rgb,atlas*vec3(.78,.87,.93)*max(.62,district.g),atlasMix);`)
    if(night){
      // The terrain and sea-level atlas touch at the reclaimed shoreline.
      // Match their radiance instead of illuminating a daylight photograph.
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        outgoingLight=mix(outgoingLight,atlas*vec3(.034,.051,.102),atlasMix);
        #include <opaque_fragment>`)
    }
  }
}
