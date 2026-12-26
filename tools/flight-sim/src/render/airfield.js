import {countLinks,linkAt,taxiLines,stands,apronX,noseArm} from '../sim/taxiways.js'
import * as T from 'three'
import pavementUrl from '../../assets/apron-pavement.webp'
import grassUrl from '../../assets/grass.webp'
import {canvas} from './terrain.js'
import {boxes,mesh,randomSequence} from './primitives.js'
import {surfaceBatch} from './structures.js'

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

function turf(root,map,r,side) {
  const width=1090,length=r.length+180
  const geo=new T.PlaneGeometry(width,length,60,155)
  const color=[],rand=randomSequence(963),pos=geo.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)+365*side,s=pos.getY(i)+r.length/2
    const tone=Math.sin(x*.08+Math.sin(s*.024))*.14+Math.sin(s*.036+x*.076)*.11
    const tint=.75+tone+rand()*.19,brown=Math.sin(.056*x+.094*s)*.11
    color.push(tint*(1.02+brown),tint*.92,tint*(.93-brown))
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
  map.repeat.set(width/41,length/41)
  const grass=mesh(root,geo,new T.MeshLambertMaterial({map,vertexColors:true}),side*365,-.115,-r.length/2)
  grass.rotation.x=-Math.PI/2
  grass.receiveShadow=true
}

function taxiway(root,r,side,map,bulbs,wet) {
  const length=r.length
  const count=countLinks(r)
  const paving=new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetUnits:-3,polygonOffsetFactor:-.125,
    roughness:wet?.43:.82,metalness:wet?.14:.03,roughnessMap:wet?map:null})
  paving.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      // Expansion joints between pours and broad patches of weathering.
      vec2 block=vMapUv*3.;
      vec2 seam=abs(fract(block+.5)-.5);
      vec2 aa=max(fwidth(block),vec2(.001));
      vec2 cut=1.-smoothstep(vec2(.003),aa+.003,seam);
      float joint=max(cut.x*min(.42,.014/aa.x),cut.y*min(.42,.014/aa.y));
      float stain=texture2D(map,vMapUv*.183+vec2(.31,.76)).r;
      vec2 cell=floor(block);
      float slabTint=fract(sin(dot(cell,vec2(36.8,72.1)))*2452.6);
      diffuseColor.rgb*=clamp(.73+.63*stain+.13*slabTint,.61,1.24)*(1.-joint);
      `)
  }
  const concrete=pavement(root,paving,19,-.048)
  const paint=pavement(root,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetUnits:-6,polygonOffsetFactor:-.28}),12,.002)
  const golden=0xefbc45,white=0xe5e4d6
  const signs=[]
  const labels=surfaceBatch(),sheet=canvas(384,count*96),ctx=sheet.getContext('2d')
  ctx.font='bold 71px sans-serif'
  ctx.textAlign='center'
  for(let i=0;i<count;i++) {
    const y=i*96
    ctx.fillStyle='#ffce24'
    ctx.fillRect(0,y,178,96)
    ctx.fillStyle='#121419'
    ctx.fillText('A'+(i+1),86,y+74)
    ctx.fillStyle='#aa2420'
    ctx.fillRect(180,y,204,96)
    ctx.fillStyle='#fffaf2'
    ctx.fillText(r.runway,282,y+74)
  }
  for(const path of taxiLines(r)){
    for(let i=1;i<path.length;i++){
      const [x,s]=path[i-1],[x2,s2]=path[i]
      if(Math.hypot(x-x2,s-s2)<.01)continue
      const theta=Math.atan2(s2-s,x2-x),dx=.18*Math.sin(theta),ds=.18*Math.cos(theta)
      paint.quad([[x-dx,s+ds],[x+dx,s-ds],[x2+dx,s2-ds],[x2-dx,s2+ds]],golden)
      if(i%6===0&&Math.abs(x)>33)bulbs.push([x,.08,s,0x35cf91,.72])
    }
  }
  concrete.strip(side*173.5,length/2,39,length-117,0xb3b4b3)
  concrete.strip(side*198,length/2,10,length-117,0x7c8185)
  concrete.strip(side*554.5,length/2,703,length-117,0xd4d5d4)
  paint.strip(side*173.5,length/2,.32,length-146,golden)
  paint.strip(side*193,length/2,.29,length-146,white)
  paint.strip(side*203,length/2,.29,length-146,white)
  for(const [x,w,color] of [[230,.56,0xc44935],[231,.39,white]]){
    paint.strip(side*x,(length+402)/2,w,length-548,color)
  }
  for(const [i,stand] of stands.entries()){
    const stop=apronX+noseArm
    paint.strip(side*stop,stand.s,.44,5.5,golden)
    for(const off of [-1,1]){
      paint.strip(side*307,stand.s+off*41,113,.31,0xba4634)
      for(let k=0;k<5;k++)paint.strip(side*(stop-8-9*k),stand.s+off*2,.22,1.65,golden)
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
    for(const delta of [-14.4,-13.8,0,13.8,14.4]) {
      paint.strip(sign*(116+delta),length/2,delta?.16:.29,length-106,golden)
    }
    for(let s=60;s<length-50;s+=30) {
      bulbs.push([sign*116,.07,s,0x2cff99,.52])
      if(s%60===0)for(const edge of [-1,1])bulbs.push([sign*(116+edge*17),.43,s,0x577dff,.84])
    }
    for(let i=0;i<count;i++) {
      const s=linkAt(r,i,sign)
      const points=[[30,s-48],[61,s-16],[87,s-16],[99,s-39],
        [99,s+39],[87,s+16],[61,s+16],[30,s+48]]
      for(let j=0;j<points.length;j++){
        const a=points[j],b=points[(j+1)%points.length]
        concrete.quad([[68*sign,s],[a[0]*sign,a[1]],[b[0]*sign,b[1]],[68*sign,s]],0xb6b7b6)
      }
      for(const x of [71,72,73.5])paint.strip(sign*x,s,.28,29,golden)
      if(towardGates) {
        for(const offset of [-1,1]){
          const a=143.5*sign,b=(143.5+offset*10.5)*sign
          concrete.quad([[a,s-27],[a,s+27],[b,s+39.6],[b,s-39.6]],0xb6b7b6)
        }
      }
      for(const off of [-1,1]){
        const x=sign*65,z=-s+off*24
        signs.push([x,.86,z,4.66,1.37,.56,0x252425])
        for(const face of [-1,1]){
          const a=x-face*2.23,b=x+face*2.23,f=z+face*.32
          const hi=1-i/count,lo=hi-1/count
          labels.quad([a,.3,f],[b,.3,f],[b,1.42,f],[a,1.42,f],0xffffff,[0,lo,1,lo,1,hi,0,hi])
        }
        for(const x of [62,80,98])bulbs.push([sign*x,.32,s+off*17,0x546bff,.66])
      }
    }
  }
  concrete.finish()
  paint.finish()
  boxes(root,new T.MeshLambertMaterial(),signs).castShadow=true
  const atlas=new T.CanvasTexture(sheet)
  atlas.colorSpace=T.SRGBColorSpace
  mesh(root,labels.geometry(),new T.MeshBasicMaterial({map:atlas,color:wet?0xb9ab85:0xffffff}))
}

// A single feathered decal, mirrored at the opposite end. The darkest
// deposits occur in paired tracks at the first part of each touchdown zone.
function tireWear(root,r) {
  const paper=canvas(768,2048),ctx=paper.getContext('2d')
  const rand=randomSequence(372)
  ctx.scale(32,2)
  for(let i=0;i<1970;i++) {
    const sign=rand()>.5?1:-1
    const x=12+(i%4===0?0:sign*(1.4+(rand()+rand()+rand())*1.53))+(rand()-.5)*2.4
    const s=(rand()**1.77)*782+rand()*75,h=16+rand()**2*210,w=.06+rand()*.36
    const grad=ctx.createLinearGradient(0,s,0,s+h)
    const opacity=(.016+rand()*.057)*(sign>0?.93:1.1)
    grad.addColorStop(0,'rgba(17,19,21,0)')
    grad.addColorStop(.13,'rgba(17,19,21,'+opacity+')')
    grad.addColorStop(1,'rgba(17,19,21,0)')
    ctx.fillStyle=grad
    ctx.save()
    ctx.translate(x,s)
    ctx.transform(1,0,(rand()-.5)*.013,1,0,0)
    ctx.translate(-x,-s)
    ctx.fillRect(x,s,w,h)
    ctx.restore()
  }
  const map=tiled(new T.CanvasTexture(paper))
  const mat=new T.MeshBasicMaterial({map,opacity:.8,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetUnits:-9,polygonOffsetFactor:-.42})
  const geometry=new T.PlaneGeometry(24,1024).rotateX(-Math.PI/2)
  for(const reverse of [false,true]){
    const s=reverse?r.length-639:r.threshold+639
    mesh(root,geometry,mat,reverse?-.34:.27,.017,-s).rotation.y=reverse?0:Math.PI
  }
}

export function airfield(root,r,side,road,wet,bulbs) {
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
    for(const x of [-216,940]){
      quay.push([x,-.29,-r.length*.5,63,.35,r.length+175,0x626956],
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
  turf(root,tiled(loader.load(grassUrl)),r,side)
  taxiway(root,r,side,tiled(loader.load(pavementUrl)),bulbs,wet)
  const tarmac=tiled(road)
  const runway=pavement(root,new T.MeshStandardMaterial({map:tarmac,vertexColors:true,
    polygonOffset:true,polygonOffsetUnits:-4,polygonOffsetFactor:-.16,
    roughness:wet?.37:.71,metalness:wet?.11:.026,
    bumpMap:tarmac,bumpScale:wet?.12:.084}),18,0)
  const length=r.length
  for(let x=-30,j=0;x<30;x+=5,j++) {
    const color=[0xe4e4e0,0xedeeea,0xdfdfdc,0xd3d5d4,0xe0e2e0,0xd1d3d3][j<6?j:11-j]
    runway.strip(x+2.5,length/2,5,length,color)
  }
  for(const sign of [-1,1]) {
    runway.strip(sign*33.7,length/2,7.4,length,0xb6b8b9)
    runway.strip(sign*38.3,length/2,1.83,length,0xf0e4cd)
  }
  const strip=runway.finish()
  if(!wet){
    strip.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        float x=vMapUv.x*18.;
        float dist=abs(fract(x*.2+.5)-.5)*5.;
        float aa=max(fwidth(x),.001);
        float joint=(1.-smoothstep(.007,.011+aa,dist))*min(1.,.022/aa);
        diffuseColor.rgb*=1.-.41*joint*step(2.,abs(x))*step(abs(x),29.);
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        // Dark aggregate must still be rough asphalt at grazing angles.
        float mineral=texture2D(map,vMapUv*.35).r;
        roughnessFactor=clamp(.62+.53*mineral,.64,.81);`)
    }
  }
  tireWear(root,r)
  return strip
}

// A camera-facing specular streak on the wet pavement for each recessed
// runway light and high-mast flood. All of them share one additive draw.
export function wetReflections(root,bulbs,wet) {
  const positions=[],tints=[],uv=[],indices=[]
  for(const [x,h,s,color,power] of bulbs) {
    if(s<0||h>40||power<.7)continue
    const base=positions.length/3,tint=new T.Color(color).multiplyScalar(power)
    for(let j=0;j<4;j++){
      positions.push(x,h,-s)
      tints.push(tint.r,tint.g,tint.b)
    }
    uv.push(-1,0,1,0,1,1,-1,1)
    indices.push(base,base+1,base+2,base,base+2,base+3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  const material=new T.ShaderMaterial({
    uniforms:{damp:{value:wet?1:.57}},
    vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false,
    polygonOffset:true,polygonOffsetUnits:-11,polygonOffsetFactor:-.6,
    blending:T.AdditiveBlending,
    vertexShader:`uniform float damp;varying vec3 tint; varying vec2 local,point;
      void main(){
        vec2 ray=cameraPosition.xz-position.xz;
        float range=max(.1,length(ray));
        ray/=range;
        float tall=step(5.,position.y);
        float fade=1.-smoothstep(320.,1450.,range);
        float height=max(2.,cameraPosition.y);
        float span=min(36.+81.*tall,range*(position.y+2.7)/(height+position.y+2.7));
        float width=(.33+min(1.6,range*.006)+tall*4.)*(.8+uv.y);
        point=position.xz+ray*(uv.y*span)+vec2(ray.y,-ray.x)*uv.x*width;
        local=uv;
        tint=color*fade*damp*max(0.,1.-height/113.)*mix(.79,.16,tall);
        gl_Position=projectionMatrix*viewMatrix*vec4(point.x,.022,point.y,1.);
      }`,
    fragmentShader:`varying vec3 tint; varying vec2 local,point;
      void main(){
        vec2 cell=floor(point*vec2(9.,19.));
        float glint=fract(sin(dot(cell,vec2(13.15,84.41)))*3773.83);
        float x=local.x+(glint-.5)*.23;
        float strength=(.21+glint*glint)*exp(-10.*x*x)*pow(1.-local.y,2.);
        gl_FragColor=vec4(tint,strength);
      }`
  })
  material.forceSinglePass=true
  mesh(root,geo,material)
}
