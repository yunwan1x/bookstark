import * as T from 'three'
import {mesh,boxes} from './primitives.js'
import {panelDetail,rounded} from './interior-materials.js'
import {textile} from './cabin-finishes.js'
import {paneRain} from './window-rain.js'

const hardwareMetal=new Set([0xb5b3ad,0xb5b8b6,0x92959b,0x9f9fa4,0xbdbdc4,0x797065,0x54585d])
export function hardwareBatch(deck,finish,parts){
  const batches=new Map()
  for(const item of parts){
    const [,,,w,h,d,color,,specified]=item
    const name=specified||(hardwareMetal.has(color)?'alloy':'polymer')
    const bevel=Math.min(w,h,d)>.045&&Math.max(w,h,d)<2.5
    const id=name+(bevel?' rounded':'')
    if(!batches.has(id))batches.set(id,{name,bevel,items:[]})
    batches.get(id).items.push(item)
  }
  for(const {name,bevel,items} of batches.values()){
    const material=finish(name)
    if(name!=='walnut')panelDetail(material,2)
    boxes(deck,material,items,bevel?rounded(1,1,1,.044):undefined)
  }
}

export function floorCovering(deck,finish,batch){
  const geo=batch.geometry(),{position,uv}=geo.attributes
  for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)*1.36,position.getZ(i)*1.36)
  const rug=finish('carpet',{side:T.DoubleSide,vertexColors:true})
  mesh(deck,geo,rug)
}

export function headliner(deck,finish,arches,lining,trim){
  const shell=finish('polymer',{vertexColors:true,side:T.DoubleSide,emissive:0x171512})
  const geo=arches.geometry()
  const {position:p,normal:n,uv}=geo.attributes
  for(let i=0;i<p.count;i++){
    const vertical=Math.abs(n.getX(i))>.7
    uv.setXY(i,(vertical?p.getY(i):p.getX(i))*1.4,p.getZ(i)*1.4)
  }
  mesh(deck,geo,shell)
  const locker=finish('polymer',{map:trim,side:T.DoubleSide,vertexColors:true,emissiveMap:trim,
    emissive:0xfff0da,emissiveIntensity:.24})
  mesh(deck,lining.geometry(),panelDetail(locker,6))
}

// Both the glazing and opaque finishes read the same three dimmer channels.
export const zoneLight=`
  float level=mix(zoneLevels.x,zoneLevels.y,smoothstep(-10.9,-9.1,roomPoint.z));
  level=mix(level,zoneLevels.z,smoothstep(3.,5.,roomPoint.z));`

export function cabinWindows(deck,batch,trim,levels,daylight){
  // The cut-out and inner pane use exactly the same rounded aperture.
  // Keeping the pane transparent preserves the moving world and wing.
  const aperture=`
    vec2 p=(vMapUv-vec2(.25,.243))/vec2(.098,.151);
    float rim=length(max(abs(p)-vec2(.59,.73),vec2(0.))*vec2(.99,1.51))-.396;`
  const frame=textile(trim,.31)
  frame.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      ${aperture}
      if(rim<0.)discard;
      diffuseColor.rgb*=.72+.28*smoothstep(.0,.084,rim);
      diffuseColor.rgb+=.14*exp(-140.*abs(rim-.036))*max(0.,p.y-.12);
    `)
  }
  const geo=batch.geometry()
  mesh(deck,geo,frame)
  const pane=new T.MeshBasicMaterial({map:trim,side:T.DoubleSide,transparent:true,depthWrite:false})
  pane.forceSinglePass=true
  const cabin=deck.userData.windowRain?deck.userData:deck.parent.userData
  pane.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,cabin.windowRain.uniforms)
    shader.uniforms.cabinSky=cabin.cabinSky
    shader.uniforms.zoneLevels={value:levels}
    shader.uniforms.windowDay={value:daylight}
    shader.vertexShader='varying vec3 roomPoint, viewRay, paneNormal;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      // Undo the camera rotation so looking up does not move the reflection
      // of a fixed light strip. Window batches have unit scale on both decks.
      roomPoint=position;
      viewRay=(-mvPosition.xyz)*mat3(modelViewMatrix);
      paneNormal=normal;
    `)
    shader.fragmentShader=paneRain+'varying vec3 roomPoint, viewRay, paneNormal; uniform vec3 zoneLevels; uniform float windowDay; uniform vec4 cabinSky;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      ${aperture}
      if(rim>=0.)discard;
      ${zoneLight}
      vec3 ray=normalize(viewRay),axis=normalize(paneNormal);
      float fresnel=pow(max(0.,1.-abs(dot(ray,axis))),3.);
      vec3 reflected=reflect(-ray,axis);
      float ribbon=abs(p.y+1.92*reflected.y-.69);
      float strip=exp(-10.*ribbon)+.4*exp(-48.*abs(ribbon-.083));
      float glint=exp(-74.*abs(rim+.037))+.48*exp(-68.*abs(rim+.09));
      float dust=fract(sin(dot(floor(p*378.),vec2(13.19,47.28)))*843.53);
      float scratch=smoothstep(.994,1.,dust)*.05;
      // At night a dark cabin leaves the exterior clear. The lamp and
      // its secondary reflection on the inner pane follow the zone dimmer.
      float side=roomPoint.x<0.?cabinSky.x:cabinSky.y;
      float day=windowDay+side;
      float ambient=.075+.925*day;
      float lamp=strip*level*(1.45-.78*day);
      float rimLight=glint*(.61*ambient+.39*level);
      vec3 tint=mix(vec3(.08,.13,.23),vec3(.32,.55,.69),day);
      tint=mix(tint,vec3(.92,.55,.27),cabinSky.w*smoothstep(-.11,.25,side));
      diffuseColor=vec4(mix(tint,vec3(.98,.9,.77),clamp(lamp+rimLight,0.,1.)),
        (.055+.21*fresnel+scratch)*ambient+.16*lamp+.29*rimLight);
      diffuseColor=wetLaminate(diffuseColor,roomPoint,ray,axis,level,lamp,length(viewRay));
    `)
  }
  const glass=mesh(deck,geo,pane)
  if(deck.userData.windowRain){
    // The atmosphere is composited at order 100. Only this deck has
    // close-up window seats, so upper glazing never copies the screen.
    glass.renderOrder=115
    glass.onBeforeRender=deck.userData.windowRain.capture
    pane.addEventListener('dispose',deck.userData.windowRain.release)
  }
}
