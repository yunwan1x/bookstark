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
    shader.vertexShader='varying float level;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      level=.5+position.y;
      #ifdef USE_INSTANCING
        float across=abs(normal.x)>.6 ? length(instanceMatrix[2].xyz) : length(instanceMatrix[0].xyz);
        float height=length(instanceMatrix[1].xyz);
        float offset=fract(dot(instanceMatrix[3].xz,vec2(.0013,.0085)));
        vMapUv=uv*vec2(max(.34,across/${glazing?'38.':'31.'}),height/${glazing?'42.':'33.'})+vec2(offset,0.);
        #ifdef USE_EMISSIVEMAP
          vEmissiveMapUv=uv*vec2(1.,max(.1,height/147.))+offset;
        #endif
      #endif`)
    shader.fragmentShader='varying float level;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      diffuseColor.rgb*=mix(1.,1.96,level);`).replace('#include <opaque_fragment>',`
      outgoingLight*=mix(.7,1.13,smoothstep(.0,.79,level));
      #include <opaque_fragment>`)
  }
  wall.customProgramCacheKey=()=>glazing?'curtain-wall':'apartment'
  return wall
}

// Keep each district separately cullable. The same façade material is shared by
// the nearby detailed towers and the lower-detail blocks across the harbour.
export function buildingsByDistrict(root,mat,instances,rounded=false){
  const cells=new Map()
  for(const item of instances) {
    const key=Math.floor(item[0]/4100)*256+Math.floor(item[2]/4100)
    if(!cells.has(key))cells.set(key,[])
    cells.get(key).push(item)
  }
  for(const items of cells.values()){
    const parts=boxes(root,mat,items)
    if(rounded){
      parts.geometry.dispose()
      parts.geometry=new T.CylinderGeometry(.52,.55,1,8)
    }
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
  material.userData.textures=[streets,zones,forest]
  material.onBeforeCompile=shader=>{
    shader.uniforms.streets={value:streets}
    shader.uniforms.forest={value:forest}
    shader.vertexShader='varying vec2 relief;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nrelief=vec2(position.y,normal.y);')
    shader.uniforms.zones={value:zones}
    shader.uniforms.repeats={value:new T.Vector2(proj.width/470,proj.height/470)}
    shader.fragmentShader='uniform sampler2D streets,zones,forest; uniform vec2 repeats; varying vec2 relief;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`
        #include <map_fragment>
        vec3 district=texture2D(zones,vMapUv).rgb;
        vec2 block=vMapUv*repeats;
        vec3 city=texture2D(streets,block).rgb;
        vec2 shift=texture2D(forest,block*.29).rg-.25;
        mat2 wind=mat2(.86,.51,-.51,.86);
        vec3 trees=texture2D(forest,block*1.5+shift*.28).rgb;
        trees=mix(trees,texture2D(forest,wind*block*.681-shift*.17).rgb,.51);
        trees*=mix(.71,1.21,smoothstep(-.23,.007,shift.g));
        float rocky=smoothstep(.012,.086,diffuseColor.g-diffuseColor.r);
        float pavement=smoothstep(.018,.135,diffuseColor.r);
        float hillside=max(smoothstep(48.,147.,relief.x),1.-smoothstep(.92,.998,relief.y));
        float weight=district.r*(1.-.31*rocky)*(.83+.15*pavement)*(1.-hillside);
        float lowland=1.-smoothstep(28.,97.,relief.x);
        weight=max(weight,smoothstep(.16,.85,district.r)*lowland*.91);
        float coast=1.-smoothstep(1.,15.,relief.x+${region.elevation.toFixed(2)});
        vec3 rock=mix(vec3(.067,.084,.08),vec3(.27,.24,.18),trees.g*2.1);
        diffuseColor.rgb=mix(diffuseColor.rgb,rock,coast*(1.-district.r)*.82);
        float vegetation=max(rocky,smoothstep(35.,109.,relief.x))*(1.-weight)*smoothstep(1.,42.,relief.x);
        vegetation=max(vegetation,(1.-weight)*.81*smoothstep(1.,19.,relief.x+${region.elevation.toFixed(2)}));
        // Break up bare low-altitude satellite patches along the shore.
        vec3 gravel=texture2D(forest,block*3.1).rgb;
        vec3 scrub=mix(vec3(.043,.052,.038),vec3(.32,.26,.21),clamp(gravel.g*2.8,.0,1.));
        diffuseColor.rgb=mix(diffuseColor.rgb,scrub,(1.-weight)*lowland*.62);
        diffuseColor.rgb=mix(diffuseColor.rgb,trees*vec3(.64,.69,.89),vegetation*.73);
        float shoreHeight=relief.x+${region.elevation.toFixed(2)};
        city=mix(city,vec3(.125,.13,.13)+city*.15,smoothstep(.036,.19,district.b));
        weight*=smoothstep(1.8,4.32,shoreHeight);
        diffuseColor.rgb=mix(diffuseColor.rgb,city*vec3(.75,.8,.87),weight)*max(.31,district.g*district.g);
        diffuseColor.rgb=mix(diffuseColor.rgb,rock*.61,(1.-smoothstep(.6,2.3,shoreHeight))*.94);`)
  }
}
