import {bayLine,remoteBays,pad} from '../sim/remote-stands.js'
import {countLinks,linkAt,taxiLines,stands,apronEnd,apronX,noseArmFor} from '../sim/taxiways.js'
import {projection} from '../sim/regions.js'
import {runwayWear} from './runway-rubber.js'
import {apronTile,apronJoint,apronPigment} from './runway-surface.js'
import * as T from 'three'
import pavementUrl from '../../assets/apron-pavement.webp'
import grassUrl from '../../assets/grass.webp'
import {canvas} from './terrain.js'
import {boxes,mesh,randomSequence} from './primitives.js'
import {surfaceBatch} from './structures.js'
import {floodOptics} from './apron-flood.js'
import {runwayOptics} from './runway-lights.js'

function tiled(map) {
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  return map
}

// Continuous world-space UVs keep the concrete joints aligned through junctions.
function pavement(root,material,tile,y) {
  const batch=surfaceBatch()
  function quad(points,color) {
    batch.quad(...points.map(([x,s])=>[x,y,-s]),color,points.flatMap(([x,s])=>[x/tile,s/tile]))
  }
  function strip(x,s,width,length,color) {
    const l=x-width/2,r=x+width/2,a=s-length/2,b=s+length/2
    // Break long, grazing strips at regular stations. A millimetre-wide
    // seam running the full runway can collapse below pixel precision.
    const n=Math.ceil((b-a)/72)
    for(let j=0;j<n;j++){
      const from=a+length*j/n,to=a+length*(j+1)/n
      quad([[l,from],[r,from],[r,to],[l,to]],color)
    }
  }
  function finish() {
    const object=mesh(root,batch.geometry(),material)
    object.receiveShadow=true
    return object
  }
  return {quad,strip,finish}
}

export function turf(root,map,r,side) {
  const width=910+pad.outer,center=(910-pad.outer)/2,length=r.length+180
  const geo=new T.PlaneGeometry(width,length,60,155)
  const color=[],rand=randomSequence(963),pos=geo.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)+center*side,s=pos.getY(i)+r.length/2
    const tone=Math.sin(x*.08+Math.sin(s*.024))*.14+Math.sin(s*.036+x*.076)*.11
    const tint=.75+tone+rand()*.19,brown=Math.sin(.056*x+.094*s)*.11
    color.push(tint*(1.02+brown),tint*.92,tint*(.93-brown))
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
  map.repeat.set(width/41,length/41)
  const land=root.children.find(m=>m.userData.landHeight)
  // Rotate a second cut of the same grass and vary the dry patches over
  // several tiles. The gravel verge follows the actual paved strip widths.
  const material=new T.MeshLambertMaterial({map,vertexColors:true})
  material.onBeforeCompile=shader=>{
    shader.uniforms.turfOrigin={value:new T.Vector3(center*side-width/2,r.length/2-length/2,side)}
    shader.fragmentShader='uniform vec3 turfOrigin;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 groundMetres=vMapUv*41.+turfOrigin.xy;
      float edgeX=abs(groundMetres.x);
      float shoulder=min(abs(edgeX-39.215),abs(abs(edgeX-116.)-17.));
      if(groundMetres.x*turfOrigin.z>133.)shoulder=min(shoulder,abs(edgeX-154.));
      vec2 cut=mat2(.61,.83,-.83,.61)*vMapUv;
      float soil=texture2D(map,cut*.214+vec2(.26,.53)).g;
      vec3 crossCut=texture2D(map,cut*1.37+vec2(.11,.23)).rgb;
      float swath=.5+.5*sin(groundMetres.x*.52+.14*sin(groundMetres.y*.023));
      vec3 grassColor=mix(diffuseColor.rgb,crossCut*vColor.rgb,clamp(.27+soil,.32,.76));
      grassColor*=mix(.94,1.04,swath)*clamp(.77+1.45*soil,.8,1.2);
      float verge=1.-smoothstep(.08,.75+4.1*crossCut.g,shoulder);
      vec3 dirt=vec3(.24,.177,.102)*(.52+crossCut.g*2.3);
      diffuseColor.rgb=mix(grassColor,dirt,.78*verge);
    `)
    // The edge of the mown strip blends into the georeferenced shoreline
    // on a high overview. Keep its full contrast at walking and taxi height.
    if(land?.material.userData.atlasMix){
      const proj=projection(r)
      const uv=(x,s)=>{const [a,b]=proj.uv(x,s);return new T.Vector2(a,1-b)}
      const origin=uv(0,0)
      shader.uniforms.atlasMix=land.material.userData.atlasMix
      shader.uniforms.atlas={value:land.material.map}
      shader.uniforms.atlasOrigin={value:origin}
      shader.uniforms.atlasX={value:uv(1,0).sub(origin)}
      shader.uniforms.atlasS={value:uv(0,1).sub(origin)}
      shader.fragmentShader='uniform sampler2D atlas;uniform float atlasMix;uniform vec2 atlasOrigin,atlasX,atlasS;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',`
        #include <color_fragment>
        vec2 photoUV=atlasOrigin+atlasX*groundMetres.x+atlasS*groundMetres.y;
        vec3 satellite=texture2D(atlas,photoUV).rgb;
        float side=groundMetres.x*turfOrigin.z;
        float endDistance=min(groundMetres.y,${r.length.toFixed(1)}-groundMetres.y);
        if(atlasMix>.15&&side>203.&&side<906.&&endDistance>58.5)discard;
        float border=min(endDistance+90.,min(side+${pad.outer.toFixed(1)},910.-side));
        float feather=1.-smoothstep(0.,131.,border);
        diffuseColor.rgb=mix(diffuseColor.rgb,satellite*vec3(.78,.87,.93),feather*atlasMix);`)
    }
  }
  const grass=mesh(root,geo,material,side*center,-.115,-r.length/2)
  grass.rotation.x=-Math.PI/2
  grass.receiveShadow=true
  return grass
}

// Share the transverse edge at each joint so the outside of a bend
// cannot open between adjacent paint quads.
export function lineRibbon(path,half){
  const pts=path.filter(([x,s],i)=>!i||Math.hypot(x-path[i-1][0],s-path[i-1][1])>.01)
  const angles=pts.slice(1).map(([x,s],i)=>Math.atan2(s-pts[i][1],x-pts[i][0]))
  const edges=pts.map(([x,s],i)=>{
    const a=angles[i-1]??angles[0],b=angles[i]??a
    const delta=Math.atan2(Math.sin(b-a),Math.cos(b-a))*.5
    const d=half/Math.cos(delta),dx=Math.sin(a+delta)*d,ds=Math.cos(a+delta)*d
    return [[x-dx,s+ds],[x+dx,s-ds]]
  })
  return edges.slice(1).map(([a,b],i)=>[...edges[i],b,a])
}

// A turning ribbon can straddle the asphalt / concrete joint even when
// its centre is still on one side. Share the exact cut points between the
// two finishes, including the case where only a corner crosses the joint.
function splitGuide(corners,concrete,asphalt){
  if(corners.every(([x])=>Math.abs(x)>=30))return concrete(corners)
  if(corners.every(([x])=>Math.abs(x)<=30))return asphalt?.(corners)
  const inside=[],outside=[]
  let prev=corners[3],d=Math.abs(prev[0])-30
  for(const p of corners){
    const distance=Math.abs(p[0])-30
    if(distance*d<0){
      const edge=[Math.sign(p[0]+prev[0])*30,prev[1]+(p[1]-prev[1])*d/(d-distance)]
      inside.push(edge)
      outside.push(edge)
    }
    if(distance<=0)inside.push(p)
    if(distance>=0)outside.push(p)
    prev=p
    d=distance
  }
  function emit(points,draw){
    if(!draw||points.length<3)return
    if(points.length===4)return draw(points)
    // A clipped convex quad can also be a triangle or a pentagon.
    if(points.length===5)draw(points.slice(0,4))
    draw([points[0],points.at(-2),points.at(-1),points[0]])
  }
  emit(outside,concrete)
  emit(inside,asphalt)
}

export function taxiway(root,r,side,map,bulbs,wet,a,runwayPaint) {
  const length=r.length
  const count=countLinks(r)
  const paving=new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetUnits:-3,polygonOffsetFactor:-.125,
    roughness:wet?.43:.82,metalness:wet?.14:.03,roughnessMap:wet?map:null})
  if(map)paving.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      // Expansion joints between pours and broad patches of weathering.
      ${apronJoint}
      float stain=texture2D(map,vMapUv*.183+vec2(.31,.76)).r;
      vec2 cell=floor(block);
      float slabTint=fract(sin(dot(cell,vec2(36.8,72.1)))*2452.6);
      float highView=smoothstep(18.,175.,cameraPosition.y);
      float patina=texture2D(map,vMapUv*.049+vec2(.57,.29)).g;
      float slabBatch=fract(sin(dot(floor(block/vec2(5.,7.)),vec2(93.1,47.3)))*3721.9);
      diffuseColor.rgb*=clamp(.73+.63*stain+.13*slabTint,.61,1.24)*(1.-joint*(1.-.73*highView));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.84,.88,.92)*(.77+.47*patina+.135*slabBatch),highView);
      `)
  }
  // All three wet receivers use the same concrete program. Keep dry
  // stripes on their Lambert pass with the underlying slab's UVs.
  function lineMaterial(color,units,factor){
    const m=wet?paving.clone():new T.MeshLambertMaterial({map:map||null,vertexColors:true,side:T.DoubleSide})
    if(wet)m.onBeforeCompile=paving.onBeforeCompile
    else if(map)m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        #ifdef USE_MAP
          ${apronJoint}
          float grain=sampledDiffuseColor.g;
          ${apronPigment}
        #endif`)
    }
    m.color.setHex(color)
    return Object.assign(m,{polygonOffset:true,polygonOffsetUnits:units,polygonOffsetFactor:factor})
  }
  const concrete=pavement(root,paving,apronTile,0)
  const paint=pavement(root,lineMaterial(0xffffff,-6,-.28),apronTile,.002)
  const backing=pavement(root,lineMaterial(0x383633,-4,-.19),apronTile,.001)
  const golden=0xffc633,white=0xe5e4d6
  function guideStrip(x,s,w,d){
    backing.strip(x,s,w+.22,d+.16)
    paint.strip(x,s,w,d,golden)
  }
  const signs=[]
  // One atlas for the holding-position boards and both exit directions.
  // Row numbers follow linkAt; only the A links lead to the passenger apron.
  const labels=surfaceBatch(),sheet=canvas(896,count*2*96),ctx=sheet.getContext('2d')
  ctx.font='bold 71px sans-serif'
  ctx.textAlign='center'
  for(let row=0;row<2*count;row++){
    const y=row*96,id=(row<count?'A':'B')+(row%count+1)
    ctx.fillStyle='#ffce24'
    ctx.fillRect(0,y,178,96)
    ctx.fillRect(384,y,512,96)
    ctx.fillStyle='#121419'
    ctx.fillRect(5,y+5,168,86)
    ctx.fillText('← '+id,512,y+74,234)
    ctx.fillText(id+' →',768,y+74,234)
    ctx.fillStyle='#ffce24'
    ctx.fillText(id,89,y+74)
    ctx.fillStyle='#b21819'
    ctx.fillRect(178,y,206,96)
    ctx.fillStyle='#fffaf2'
    ctx.fillText(r.runway,281,y+74,192)
  }
  function board(row,x,z,nx,nz,u,width){
    const w=width/96*.64
    const yaw=Math.atan2(nx,nz)
    const part=(offset,h,depth,dx,dy,dz,color)=>signs.push([
      x+nx*depth+nz*offset,h,z+nz*depth-nx*offset,dx,dy,dz,color,yaw])
    part(0,1,0,2*w+.16,1.42,.42,0x41464a)
    // A dull aluminium service cover faces traffic leaving the runway.
    part(0,1,-.226,2*w-.04,1.24,.05,0x989d99)
    part(0,1.71,0,2*w+.22,.064,.54,0xb1b4ad)
    for(const sign of [-1,1]){
      const u=w*.67*sign
      part(u,.158,0,.14,.46,.15,0x53595b)
      part(u,-.044,0,.54,.154,.59,0xaca99c)
      part(u,1,-.26,.068,1.23,.064,0x666d6c)
    }
    const point=(dx,y)=>[x+nx*.23+nz*dx,y,z+nz*.23-nx*dx]
    const hi=1-(row*96+1)/sheet.height,lo=hi-94/sheet.height
    const left=(u+1)/sheet.width,right=(u+width-1)/sheet.width
    labels.quad(point(-w,.36),point(w,.36),point(w,1.64),point(-w,1.64),
      0xffffff,[left,lo,right,lo,right,hi,left,hi])
  }
  // B-side remote stands share the taxi simulation's main gear turn.
  concrete.strip(-side*(pad.inner+pad.outer)/2,(pad.start+pad.end)/2,
    pad.outer-pad.inner,pad.end-pad.start,0xc2c3c3)
  for(const bay of remoteBays){
    guideStrip(-side*191,bay.s,.45,8)
    for(const k of [-1,1]){
      paint.strip(-side*174,bay.s+k*32,58,.32,0xc85341)
      paint.strip(-side*216,bay.s+9+k*2.7,24,.19,white)
    }
    for(let v=-30;v<=30;v+=5)paint.strip(-side*204,bay.s+v,.26,2.8,white)
    for(let i=0;i<9;i++)paint.strip(-side*(207+i*2.5),bay.s-11,.48,6,golden)
    // Paint R1/R2 facing the inbound crew. Letter rows run along the stand.
    const glyphs=['11100111','10100001','11100111','11000100','10100111']
    if(bay.id==='R1')glyphs.splice(0,5,'11100010','10100110','11100010','11000010','10100111')
    glyphs.forEach((row,i)=>[...row].forEach((v,j)=>{
      if(v==='1')paint.strip(-side*(202-i*.7),bay.s+side*(j-3.5)*.7,.71,.71,golden)
    }))
    for(const x of [154,169,182])bulbs.push([-side*x,.07,bay.s,0x35cf91,.55])
  }
  // The light concrete needs contrast edging. On the dark strip the
  // yellow pigment lies directly over the asphalt (AC 150/5340-1M §1.4).
  // Keep the original 2 mm datum below the 4 mm white bars and arrows.
  const guide=corners=>paint.quad(corners,golden)
  const lead=corners=>runwayPaint.quad(...corners.map(([x,s])=>[x,.002,-s]),golden)
  // Japan MLIT 3.14.5, figs 3.14.8–10. Retain the training nose-wheel
  // path and use a 150 mm centre stripe at the junction. The hold markings
  // interrupt the stripe (CS ADR-DSN.L.555). Allow one bar of clearance
  // on each side of this model's pair of dashed and solid bars.
  const tokyo=r.id==='tokyo'&&!!runwayPaint
  const dashed=[71.3,71.9],solid=[72.5,73.1],bar=.30
  const before=dashed[0]-1.5*bar,after=solid[1]+1.5*bar
  for(const path of [...taxiLines(r,a),...remoteBays.map(b=>bayLine(-side,b))]){
    const crossing=runwayPaint&&path.some(([x])=>Math.abs(x)<30)
    const narrow=tokyo&&crossing
    let line=path
    if(narrow){
      // Keep the bend and its mitre unchanged, shortening only the
      // straight approach. Leave the lamp stations on the original path.
      const points=path[0][0]===0?path.slice().reverse():path
      const [x,s]=points[0]
      line=[[Math.sign(x)*before,s],...points.slice(1)]
    }
    for(const corners of lineRibbon(line,narrow?.225:.30)){
      if(crossing)splitGuide(corners,backing.quad)
      else backing.quad(corners)
    }
    for(const corners of lineRibbon(line,narrow?.075:crossing?.15:.19)){
      if(crossing)splitGuide(corners,guide,lead)
      else guide(corners)
    }
    for(let i=5;i<path.length-1;i+=6){
      const [x,s]=path[i]
      if(Math.abs(x)>33)bulbs.push([x,.08,s,0x35cf91,.72])
    }
  }
  concrete.strip(side*173.5,length/2,39,length-117,0xb3b4b3)
  concrete.strip(side*198,length/2,10,length-117,0x7c8185)
  concrete.strip(side*554.5,length/2,703,length-117,0xd4d5d4)
  guideStrip(side*173.5,length/2,.36,length-146)
  paint.strip(side*193,length/2,.29,length-146,white)
  paint.strip(side*203,length/2,.29,length-146,white)
  for(const [x,w,color] of [[230,.56,0xc44935],[231,.39,white]]){
    const start=apronEnd+10,end=length-73
    paint.strip(side*x,(start+end)/2,w,end-start,color)
  }
  for(const stand of stands){
    const stop=apronX+noseArmFor(a)
    guideStrip(side*stop,stand.s,.44,5.5)
    for(const off of [-1,1]){
      paint.strip(side*307,stand.s+off*41,113,.31,0xba4634)
      for(let k=0;k<5;k++)guideStrip(side*(stop-8-9*k),stand.s+off*2,.22,1.65)
    }
    const c=canvas(256,192),p=c.getContext('2d')
    p.fillStyle='#333334';p.fillRect(0,0,256,192)
    p.fillStyle='#f1c14e';p.font='bold 150px sans-serif';p.textAlign='center'
    p.fillText(stand.id,128,150)
    const map=new T.CanvasTexture(c)
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
    const marker=mesh(root,new T.PlaneGeometry(8,6),new T.MeshLambertMaterial({map}),side*(stop+9),.012,-stand.s)
    marker.rotation.set(-Math.PI/2,-side*Math.PI/2,0,'YXZ')
    marker.receiveShadow=true
  }
  for(let s=90;s<length-85;s+=12)if(stands.every(p=>Math.abs(s-p.s)>21))paint.strip(side*198,s,.37,6,white)
  for(const sign of [-1,1]) {
    const towardGates=side===sign
    concrete.strip(sign*116,length/2,34,length-89,0xa9abad)
    backing.strip(sign*116,length/2,.51,length-106)
    for(const delta of [-14.4,-13.8,0,13.8,14.4]) {
      if(!towardGates&&delta>0){
        for(const [lo,hi] of [[53,pad.start],[pad.end,length-53]])
          paint.strip(sign*(116+delta),(lo+hi)/2,.16,hi-lo,golden)
        continue
      }
      paint.strip(sign*(116+delta),length/2,delta?.16:.29,length-106,golden)
    }
    for(let s=60;s<length-50;s+=30) {
      bulbs.push([sign*116,.07,s,0x2cff99,.52])
      if(s%60===0)for(const edge of [-1,1])if(towardGates||edge<0||s<pad.start||s>pad.end)bulbs.push([sign*(116+edge*17),.43,s,0x577dff,.84])
    }
    for(let i=0;i<count;i++) {
      const s=linkAt(r,i,sign)
      const points=[[30,s-48],[61,s-16],[87,s-16],[99,s-39],
        [99,s+39],[87,s+16],[61,s+16],[30,s+48]]
      for(let j=0;j<points.length;j++){
        const a=points[j],b=points[(j+1)%points.length]
        concrete.quad([[68*sign,s],[a[0]*sign,a[1]],[b[0]*sign,b[1]],[68*sign,s]],0xb6b7b6)
      }
      // The two curves share one straight connector past the holding
      // position. Ease into the existing through-line or apron branch.
      if(tokyo){
        const taper=(a,b)=>[[sign*after,s-sign*a],[sign*116,s-sign*b],
          [sign*116,s+sign*b],[sign*after,s+sign*a]]
        backing.quad(taper(.225,towardGates?.30:.255))
        guide(taper(.075,towardGates?.19:.145))
      }
      // Approach the solid pair from the taxiway and dashes from the runway.
      for(const x of solid)paint.strip(sign*x,s,bar,29,golden)
      for(const x of dashed)for(let k=-8;k<=8;k++)
        paint.strip(sign*x,s+k*1.7,bar,.91,golden)
      if(towardGates) {
        for(const offset of [-1,1]){
          const a=143.5*sign,b=(143.5+offset*10.5)*sign
          concrete.quad([[a,s-27],[a,s+27],[b,s+39.6],[b,s-39.6]],0xb6b7b6)
        }
      }
      for(const off of [-1,1]){
        const row=i+(towardGates?0:count)
        board(row,sign*72,-s+off*24,sign,0,0,384)
        // The exit sign faces approaching traffic just before the turn.
        if(off>0?i>0:i<count-1)
          board(row,sign*46,-s+off*64,0,off,sign*off<0?384:640,256)
        for(const d of [62,80,98]){
          const x=sign*d,z=-s-off*17
          signs.push([x,.07,z,.117,.39,.117,0xe4ab38],[x,.287,z,.186,.11,.186,0x4867c8])
          bulbs.push([x,.32,-z,0x546bff,.66])
        }
      }
    }
  }
  concrete.finish()
  const edging=backing.finish(),lines=paint.finish()
  edging.name='Taxiway contrast'
  lines.name='Taxiway markings'
  if(wet)paving.userData.paint=[edging.material,lines.material]
  const hardware=boxes(root,new T.MeshLambertMaterial(),signs)
  hardware.castShadow=hardware.receiveShadow=true
  hardware.name='Taxiway signs and edge lights'
  const atlas=new T.CanvasTexture(sheet)
  atlas.colorSpace=T.SRGBColorSpace
  atlas.anisotropy=4
  mesh(root,labels.geometry(),new T.MeshBasicMaterial({map:atlas,color:wet?0xb9ab85:0xffffff}))
  return paving
}

export function airfield(root,r,side,road,wet,bulbs,a,runwayPaint) {
  const loader=new T.TextureLoader()
  if(r.id==='tokyo'){
    // Ground the approach lights on a quay with a sharp waterline. Its face is
    // at the same station as the lamp reflections traced by the water shader.
    const quay=[[358,-r.elevation-.35,24-r.length/2,1228,r.elevation*2,r.length+228,0x777976]]
    for(let i=0;i<64;i++){
      const x=-256+(i+.5)*1228/64
      quay.push([x,-3,138,19.13,5.9,1.3,i%3?0xaaaa9e:0x908e89])
    }
    for(let i=-2;i<=8;i++){
      if(Math.abs(i)<2||i===5)continue
      for(const dx of [-9,0,9])quay.push([i*112+dx,1.66,138,.26,3.84,.26,0xbdb8a8])
    }
    // Riprap beneath a segmented seawall breaks up the silhouette of the
    // platform. Service road, drainage verge and piers stay on the same datum.
    const rubble=[],rand=randomSequence(389)
    for(const x of [-242,940]){
      quay.push([x,-.29,-r.length*.5,x<0?27:63,.35,r.length+175,0x626956],
        [x,-.06,-r.length*.5,11,.22,r.length+212,0x5c5e5b])
      for(let s=0;s<r.length;s+=23)quay.push([x,.075,-s,.33,.034,10,0xb6b3a3])
    }
    for(let i=0;i<191;i++){
      const x=-254+i*6.42
      const edge=139.5+rand()*.9
      quay.push([x,-1.54,edge,6.39,2.87,3.22,i%3?0x8c8982:0x716c68])
      if(Math.abs(x)>28){
        quay.push([x,.19,edge-.44,6.29,.66,1.68,0xafaaa1])
        if(i%5===0)quay.push([x,-1.8,edge+2.41,1.24,3.74,1.35,0x353d3e])
      }
      for(let j=0;j<4;j++){
        const dz=2.34+j*2.26+rand()*2
        rubble.push([x+rand()*4,-1.87-dz*.37,edge+dz,4+rand()*4,2.3+rand()*1.2,5.27,
          [0x696964,0x5a6061,0x464745][i%3],rand()*3.14])
      }
    }
    for(const side of [-1,1]){
      const x=side===1?972:-256
      for(let i=0;i<150;i++){
        const z=137-i*6.4
        rubble.push([x+side*(4+rand()*4),-4.05,z,9.6,4.35,8.52,i%2?0x6a6962:0x797b76,rand()])
      }
    }
    const blocks=boxes(root,new T.MeshLambertMaterial({flatShading:true}),rubble)
    blocks.geometry.dispose()
    blocks.geometry=new T.DodecahedronGeometry(.72)
    boxes(root,new T.MeshLambertMaterial(),quay)
  }
  const grass=turf(root,tiled(loader.load(grassUrl)),r,side)
  const apronMaterial=taxiway(root,r,side,tiled(loader.load(pavementUrl)),bulbs,wet,a,runwayPaint)
  const tarmac=tiled(road)
  const runway=pavement(root,new T.MeshStandardMaterial({map:tarmac,vertexColors:true,
    polygonOffset:true,polygonOffsetUnits:-4,polygonOffsetFactor:-.16,
    roughness:wet?.37:.71,metalness:wet?0:.026,
    bumpMap:tarmac,bumpScale:wet?.056:.084}),18,0)
  const length=r.length
  for(let x=-30,j=0;x<30;x+=5,j++) {
    const color=[0xe4e4e0,0xedeeea,0xdfdfdc,0xd3d5d4,0xe0e2e0,0xd1d3d3][j<6?j:11-j]
    runway.strip(x+2.5,length/2,5,length,color)
  }
  for(const sign of [-1,1]) {
    // Follow the same 45-degree flare as the concrete at each turn-off.
    // Terminate the shoulders at the mouth instead of paving over the exit.
    for(const [inner,outer,color] of [[30,37.4,0xb6b8b9],[37.4,39.215,0xf0e4cd]]){
      const w=outer-inner
      let start=0
      for(let i=0;i<=countLinks(r);i++){
        const s=i===countLinks(r)?length+(78-inner):linkAt(r,i,sign),end=s-(78-inner)
        runway.strip(sign*(inner+outer)/2,(start+end)/2,w,end-start,color)
        if(i===countLinks(r))break
        for(const off of [-1,1]){
          const a=s+off*(78-inner)
          const tri=[[inner*sign,a],[outer*sign,a],[outer*sign,a-off*w]]
          if(sign===off)tri.reverse()
          runway.quad([...tri,tri[0]],color)
        }
        start=s+(78-inner)
      }
    }
  }
  const strip=runway.finish()
  if(wet){
    strip.userData.apronMaterial=apronMaterial
    strip.userData.turf=grass
  }
  runwayWear(root,r,strip,wet)
  return strip
}

// A camera-facing specular streak on the wet pavement for each recessed
// runway light and high-mast flood. All of them share one additive draw.
export function wetReflections(root,bulbs,wet,apronLength) {
  const positions=[],tints=[],aims=[],faces=[],uv=[],indices=[]
  for(const [x,h,s,color,power,aim,face] of bulbs) {
    if(s<0||h>40||(face?(!wet||s>apronLength):power<.7))continue
    const base=positions.length/3,tint=new T.Color(color).multiplyScalar(power)
    for(let j=0;j<4;j++){
      positions.push(x,h,-s)
      tints.push(tint.r,tint.g,tint.b)
      if(aim)aims.push(aim.x,aim.y,aim.z)
      else aims.push(0,0,0)
      if(face)faces.push(face.x,face.y,face.z,face.w)
      else faces.push(0,0,0,0)
    }
    uv.push(-1,0,1,0,1,1,-1,1)
    indices.push(base,base+1,base+2,base,base+2,base+3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  geo.setAttribute('floodAim',new T.Float32BufferAttribute(aims,3))
  geo.setAttribute('runwayFace',new T.Float32BufferAttribute(faces,4))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  const material=new T.ShaderMaterial({
    fog:true,uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),damp:{value:wet?1:.57},
      apronLength:{value:apronLength}},
    vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false,
    polygonOffset:true,polygonOffsetUnits:-11,polygonOffsetFactor:-.6,
    blending:T.AdditiveBlending,
    vertexShader:`${floodOptics}
      ${runwayOptics}
      uniform float damp,fogDensity;attribute vec3 floodAim;
      varying float mast,runway;varying vec3 tint; varying vec2 local,point;
      void main(){
        vec3 eyeRay=-(modelViewMatrix*vec4(position,1.)).xyz*mat3(modelViewMatrix);
        vec2 ray=eyeRay.xz;
        float range=max(.1,length(ray));
        ray/=range;
        float fade=1.-smoothstep(320.,1450.,range);
        mast=step(.01,-floodAim.y);
        runway=step(.5,runwayFace.w);
        if(mast>.5){
          // Intersect the line to the reflected eye with the wet floor.
          // Evaluate the fixture in that direction, using both path legs.
          float eye=max(.1,cameraPosition.y);
          vec3 path=vec3(ray.x*range,-(position.y+eye),ray.y*range);
          float distanceToEye=length(path);
          float beam=apronBeam(floodAim,path/distanceToEye);
          float peak=range*position.y/(position.y+eye);
          float halfSpan=min(42.,.15*range+3.);
          float width=min(8.,.8+.042*range);
          local=vec2(uv.x,uv.y*2.-1.);
          point=position.xz+ray*(peak+local.y*halfSpan)+vec2(ray.y,-ray.x)*uv.x*width;
          tint=color*beam*apronTransmission(distanceToEye,fogDensity)*.13*damp*damp*
            fade*(1.-smoothstep(50.,140.,eye));
        }else if(runway>.5){
          // A low inset optic meets its reflected sightline much closer
          // to the housing than a raised edge light. Spread the glint past
          // that intersection instead of starting every tail at full power.
          float eye=max(.1,eyeRay.y+position.y);
          float slant=length(vec2(range,eye+position.y));
          float peak=range*position.y/(eye+position.y);
          float trail=min(24.,.14+.84*range/(eye+.84+position.y));
          float u=uv.y*(peak+trail);
          float width=clamp(.12+.006*range,.15,1.36)*(.8+uv.y);
          local=vec2(uv.x,(u-peak)/trail);
          point=position.xz+ray*u+vec2(ray.y,-ray.x)*uv.x*width;
          // Specular return uses the lower edge of the beam, directed
          // towards the reflected eye. A dimmer rough-surface scatter
          // follows the visible aperture, never its blank opposite side.
          vec3 bounce=vec3(eyeRay.x,-eye-position.y,eyeRay.z);
          vec3 specular=runwayLight(color,bounce,position.x,slant,fogDensity);
          vec3 scattered=runwayLight(color,eyeRay,position.x,slant,fogDensity);
          tint=(.41*specular+.24*scattered)*fade*(1.-smoothstep(14.,103.,eye));
        }else{
          float tall=step(5.,position.y);
          float height=max(2.,cameraPosition.y);
          float span=min(36.+81.*tall,range*(position.y+2.7)/(height+position.y+2.7));
          float width=(.33+min(1.6,range*.006)+tall*4.)*(.8+uv.y);
          point=position.xz+ray*(uv.y*span)+vec2(ray.y,-ray.x)*uv.x*width;
          local=uv;
          tint=color*fade*damp*max(0.,1.-height/113.)*mix(.79,.16,tall);
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(point.x,.022,point.y,1.);
        if(mast+runway>.5&&max(max(tint.r,tint.b),tint.g)<.0001)gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader:`uniform float apronLength;
      varying float mast,runway;varying vec3 tint; varying vec2 local,point;
      void main(){
        vec2 grid=point*vec2(9.,19.);
        float footprint=max(length(dFdx(grid)),length(dFdy(grid)));
        vec2 cell=floor(grid);
        float glint=fract(sin(dot(cell,vec2(13.15,84.41)))*3773.83);
        float detail=1.-max(mast,runway)*smoothstep(.43,1.5,footprint);
        float grain=mix(.5433,.21+glint*glint,detail);
        float x=local.x+(glint-.5)*.23*detail;
        float tail=(1.-local.y)*(1.-local.y);
        if(mast>.5){
          float edge=min(min(abs(point.x)-203.,906.-abs(point.x)),
            min(-point.y-58.5,apronLength-58.5+point.y));
          tail=smoothstep(0.,.6,edge)*exp(-4.*local.y*local.y);
        }else if(runway>.5){
          float edge=min(39.2-abs(point.x),min(-point.y,apronLength+point.y));
          tail=smoothstep(0.,.14,edge)*min(1.,tail)*exp(-14.*min(0.,local.y)*min(0.,local.y));
        }
        float strength=grain*exp(-10.*x*x)*tail;
        gl_FragColor=vec4(tint,strength);
      }`
  })
  material.forceSinglePass=true
  mesh(root,geo,material)
}
