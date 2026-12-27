import * as T from 'three'
import {height,span,roof,facade,filterBattens} from './gate-envelope.js'
import shopsUrl from '../../assets/gate-shops.webp'
import {fittings,waiting} from './gate-fittings.js'
import {storefronts} from './gate-envelope-shops.js'
import {group,mesh,boxes,randomSequence} from './primitives.js'
import {surfaceBatch} from './structures.js'
import {wayfinding} from './gate-signs.js'
import {gateFloor,shadeConcourse} from './gate-floor.js'

const enamel=0xe2e1db,steel=0x899499,carbon=0x23313a,black=0x11191c,light=0xffefcf
function envelope(parts){
  const {root,solid,lit,rod,night}=parts
  const lining=surfaceBatch(),girders=surfaceBatch()
  roof({...parts,lining,girders})
  // Retain relief, grain and roughness from the cabin atlas, neutralising
  // the dark walnut stain before applying the blond veneer tints.
  const veneer=roomMaterial(parts.maps[3]('walnut',{vertexColors:true,roughness:.59}),night)
  const compile=veneer.onBeforeCompile
  veneer.customProgramCacheKey=()=>night?'veneerNight':'veneerDay'
  veneer.onBeforeCompile=shader=>{
    compile(shader)
    filterBattens(shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float grain=clamp(.57+diffuseColor.r*1.65,.64,1.16);
      float endDistance=min(vMapUv.y,2.-vMapUv.y);
      diffuseColor.rgb=vec3(grain*(.71+.29*smoothstep(.036,.15,endDistance)));`)
  }
  const ceiling=mesh(root,lining.geometry(),veneer)
  ceiling.name='Acoustic lining'
  ceiling.renderOrder=-2
  const paint=parts.maps[3]('alloy',{vertexColors:true,roughness:.57,metalness:.28,side:T.DoubleSide})
  mesh(root,girders.geometry(),roomMaterial(paint,night)).name='Painted arch sections'
  for(let i=0;i<=3;i++){
    const x=-44+i*span
    solid(x,7.32,-73,.28,.43,38,enamel)
    for(let j=0;j<6;j++){
      const z=-92+(j+.5)*38/6
      solid(x,7.1,z,.215,.045,5.42,carbon)
      lit(x,7.07,z,.105,.036,4.99,light)
    }
  }
  facade(parts)
  for(let i=0;i<=3;i++){
    const x=-44+i*span
    for(const z of [-54,-92]){
      rod([x,-5.58,z],[x,7.3,z],.39,enamel)
      for(const s of [-1,1]){
        const u=x+3.4*s
        if(u>-44&&u<24)rod([x,5.7,z],[u,height(u)-.09,z],.147,enamel)
      }
    }
  }
  // Service level, flush slab apron and recessed service bays.
  solid(-10,-.42,-73,68,.79,38,0xb5b6b1)
  solid(-10,-.57,-53.94,68,.09,.17,carbon)
  solid(-10,-3.21,-73.5,67.7,4.82,36.94,0x4e5f69)
  serviceLevel(root,solid,lit,night)
  // The rear vault returns to the back wall behind the shops. A run of
  // acoustic blades, a shadow gap and a cove break up the uninterrupted wall.
  solid(-10,5.62,-91.71,67.8,.38,.46,0x4c5962)
  for(let i=0;i<144;i++){
    const x=-43.76+i*.472,h=height(x)-5.95
    solid(x,5.79+h*.5,-91.91,.074,h,.17,i%6===0?steel:0x9ba5a5)
  }
}

// Paint the recessed spandrels in one sheet. The bands account for the
// shelter of the overhang, runoff under seams and dirt at pavement level.
// The numbered door heads and ribs share it across all five loading bays.
function serviceLevel(root,solid,lit,night){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=512
  const c=canvas.getContext('2d'),rng=randomSequence(1538),walls=surfaceBatch()
  function rect(x,y,w,h,color){
    c.fillStyle=color;c.fillRect(x,y,w,h)
  }
  for(let i=0;i<4;i++){
    const x=i*256
    const gradient=c.createLinearGradient(0,0,0,512)
    const mid=['#93a2a6','#7a8d95','#9eaeae','#80939a'][i]
    for(const [t,col] of [[0,'#273746'],[.18,'#536470'],[.275,'#394856'],[.30,mid],[.86,mid],[.95,'#576970'],[1,'#24313b']])gradient.addColorStop(t,col)
    rect(x,0,256,512,gradient)
    for(let n=0;n<290;n++){
      rect(x+rng()*255,132+rng()*280,1+rng()*2,15+rng()*115,rng()>.5?'#e7f0e811':'#1f2b340c')
    }
    for(let j=2;j<255;j+=9){
      rect(x+j,141,2,311,'#2737422f')
      rect(x+j+2,141,1,311,'#e7f0eb38')
    }
    for(const y of [226,333,441]){
      rect(x,y,256,2,'#2a3945aa')
      rect(x,y+2,256,1,'#cad1ce')
    }
    for(let j=0;j<18;j++){
      const tint='rgba(20,33,46,'+(18-j)*.023+')'
      rect(x+j,0,1,512,tint)
      rect(x+255-j,0,1,512,tint)
    }
    for(const y of [143,250,357,449])for(const dx of [8,245])rect(x+dx,y,3,3,'#4b565b')
  }
  for(let i=0;i<5;i++){
    const x=6+i*201
    rect(x,6,192,83,'#1e3446')
    rect(x,6,10,83,'#ffc24e')
    c.fillStyle='#e8f1f2'
    c.font='bold 59px Arial, sans-serif'
    c.fillText('S0'+(i+1),x+38,69)
  }
  const panel=(x,y,z,w,h,u,v,r,t)=>{
    const l=x-w/2,q=x+w/2,b=y-h/2,d=y+h/2
    walls.quad([l,b,z],[q,b,z],[q,d,z],[l,d,z],0xffffff,
      [u,1-t,r,1-t,r,1-v,u,1-v])
  }
  solid(-10,-.795,-54.44,67.7,.09,.87,carbon)
  solid(-10,-.316,-53.966,67.9,.07,.147,steel)
  for(let i=0;i<20;i++){
    const x=-44+i*3.4,u=x+1.7
    if(i)solid(x,-3.21,-54.71,.23,4.82,1.15,0xb4b7b8)
    solid(u,-1.94,-54.91,3.35,.14,.27,steel)
    solid(u,-1.35,-54.986,3.19,.85,.11,0x233742)
    for(let j=0;j<5;j++)solid(u,-1.02-j*.151,-54.84,3.1,.063,.206,0x61737e)
    if(i===10||i!==9&&i%4===1){
      solid(u,-3.89,-54.91,3.06,3.43,.22,0x91a1a6)
      for(let k=0;k<21;k++)solid(u,-2.32-k*.156,-54.784,3,.025,.033,0x505f65)
      for(const side of [-1,1]){
        solid(u+side*1.48,-3.89,-54.719,.103,3.43,.204,carbon)
        solid(u+side*1.51,-4.996,-54.55,.152,1.175,.231,0xe3a82b)
        for(const h of [-5.29,-4.82])solid(u+side*1.51,h,-54.423,.162,.205,.04,black)
      }
      solid(u,-5.51,-54.737,2.86,.16,.157,carbon)
      solid(u,-2.123,-54.65,3.13,.287,.576,carbon)
      lit(u,-2.19,-54.354,1.495,.096,.024,light)
      const left=(6+201*(i>>2))/1024
      solid(u,-1.413,-54.69,1.61,.687,.183,carbon)
      panel(u,-1.413,-54.587,1.53,.632,left+.002,.015,left+.186,.17)
    }else{
      const left=(i%4)*.25
      panel(u,-3.804,-54.99,3.207,3.59,left+.001,.268,left+.249,.998)
      solid(u,-5.418,-54.89,3.166,.323,.265,0x475561)
      solid(u,-5.242,-54.88,3.166,.043,.289,0x929d9e)
      if(i%5===2){
        solid(u,-3.29,-54.912,2.32,1.509,.217,0x323f49)
        for(let j=0;j<10;j++)solid(u,-2.61-j*.149,-54.736,2.27,.065,.199,steel)
      }
    }
  }
  const atlas=new T.CanvasTexture(canvas)
  atlas.colorSpace=T.SRGBColorSpace
  atlas.anisotropy=4
  const wall=mesh(root,walls.geometry(),roomMaterial(new T.MeshStandardMaterial({
    map:atlas,roughness:.75,metalness:.17}),night))
  wall.receiveShadow=true
}

// One instanced batch per finish. A warm diffuse term represents interior
// lighting without point lights affecting other aircraft in the scene.
function roomMaterial(mat,night){
  mat.customProgramCacheKey=()=>night?'gateNight':'gateDay'
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight+=diffuseColor.rgb*vec3(1.,.922,.793)*${night?'.58':'.25'};
      #include <opaque_fragment>`)
  }
  return mat
}

function retail(parts){
  const {root}=parts,shop=surfaceBatch()
  storefronts({...parts,shop})
  const texture=new T.TextureLoader().load(shopsUrl)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  mesh(root,shop.geometry(),new T.MeshBasicMaterial({map:texture,toneMapped:false}))
}

// Ray intersections in hall coordinates give the glazing its own moving
// image of the ribbon lights and opposite curtain wall. The environment
// probe still supplies the broad sky, without another scene render.
function curtainWall(root,glass,night){
  const mat=new T.MeshStandardMaterial({
    color:night?0x74a4b0:0x90b4c1,transparent:true,opacity:night?.107:.083,
    side:T.DoubleSide,depthWrite:false,roughness:.16,metalness:.42,
    envMapIntensity:night?1.15:.94,forceSinglePass:true
  })
  mat.customProgramCacheKey=()=>'hall-laminate-57'
  mat.onBeforeCompile=shader=>{
    const attrib='varying vec3 gatePoint,gateEye,gateNormal; varying vec2 gateUv;\n'
    shader.vertexShader=attrib+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      gatePoint=position;
      gateEye=(-mvPosition.xyz)*mat3(modelViewMatrix);
      gateNormal=normal;
      gateUv=uv;`)
    shader.fragmentShader=attrib+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eye=normalize(gateEye);
      vec3 ray=reflect(-eye,gateNormal);
      float angle=1.-abs(dot(eye,gateNormal));
      float edge=min(min(gateUv.x,1.-gateUv.x),min(gateUv.y,1.-gateUv.y));
      float grazing=pow(clamp(angle,0.,1.),3.);
      float seal=1.-smoothstep(.0,.018,edge);
      float dist=(7.895-gatePoint.y)/max(.015,ray.y);
      vec3 p=gatePoint+ray*dist;
      float across=abs(fract((p.x+44.)/(68./6.))-.5)*(68./6.);
      float blur=min(.3,fwidth(p.x)*.57);
      float ribbon=1.-smoothstep(.064,.136+blur,across);
      ribbon*=step(-91.8,p.z)*step(p.z,-54.2)*step(-44.,p.x)*step(p.x,24.);
      ribbon*=step(.01,dist)*step(.015,ray.y)*(1.-smoothstep(9.,34.,dist));
      float reach=(-54.-gatePoint.z)/max(.02,ray.z);
      vec3 front=gatePoint+ray*reach;
      float joint=abs(fract((front.x+44.)/3.4)-.5);
      float bank=step(.02,ray.z)*step(.1,reach)*step(0.,front.y)*step(front.y,7.);
      bank*=step(-44.,front.x)*step(front.x,24.)*(1.-smoothstep(.43,.48,joint));
      outgoingLight+=vec3(.093,.157,.198)*bank+vec3(.92,.83,.65)*ribbon;
      outgoingLight*=1.-.54*seal;
      // Approximate the virtual image of the warm shopfront opposite.
      float back=(-86.-gatePoint.z)/min(-.02,ray.z);
      vec3 retail=gatePoint+back*ray;
      float shop=step(.1,back)*step(ray.z,-.02)*step(-42.7,retail.x)*step(retail.x,22.1);
      shop*=smoothstep(.15,.4,retail.y)*(1.-smoothstep(3.6,3.72,retail.y));
      shop*=smoothstep(.04,.1,abs(fract((retail.x+12.)/3.2)-.5))*(1.-smoothstep(32.,65.,back));
      outgoingLight+=vec3(.33,.209,.094)*shop;
      diffuseColor.a+=.25*grazing+.19*seal+.18*ribbon+.038*bank+.048*shop;
      #include <opaque_fragment>`)
  }
  mesh(root,glass.geometry(),mat).name='Concourse laminated glazing'
}

export function gateHall(parent,a,maps){
  const root=group(parent,0,5.6,0),night=!!a.wet
  root.name='satellite-hall'
  const skin=surfaceBatch(),glass=surfaceBatch()
  const solids=[],lights=[],poles=[],bars=[],wood=[]
  const {sign,finish}=wayfinding(root,a)
  const parts={root,maps,night,skin,glass,sign,rand:randomSequence(81253),hk:a.region.id==='hk',
    solid:(...part)=>solids.push(part),lit:(...part)=>lights.push(part),
    rod:(...part)=>(part[2]<.15?bars:poles).push(part),timber:(...part)=>wood.push(part)}
  gateFloor(root,maps[3],night)
  envelope(parts)
  fittings(parts)
  waiting(parts)
  retail(parts)
  finish()
  boxes(root,roomMaterial(new T.MeshStandardMaterial({metalness:.21,roughness:.45}),night),solids)
  boxes(root,new T.MeshBasicMaterial({toneMapped:false}),lights)
  boxes(root,roomMaterial(maps[3]('walnut'),night),wood)
  mesh(root,skin.geometry(),roomMaterial(new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true}),night))
  curtainWall(root,glass,night)
  const alloy=roomMaterial(new T.MeshStandardMaterial({metalness:.41,roughness:.36}),night)
  members(root,bars,new T.BoxGeometry(),alloy)
  members(root,poles,new T.CylinderGeometry(.5,.5,1,16),alloy)
  shadeConcourse(root)
  return root
}

// Thin transoms use square extrusions. Reserve round sections for the
// larger columns, stanchion bases, pendant shades and ceramic planters.
function members(root,parts,geometry,material){
  const rods=new T.InstancedMesh(geometry,material,parts.length)
  const transform=new T.Object3D(),up=new T.Vector3(0,1,0)
  parts.forEach(([from,to,w,color],i)=>{
    const p=new T.Vector3(...from),q=new T.Vector3(...to)
    transform.position.lerpVectors(p,q,.5)
    transform.scale.set(w,p.distanceTo(q),w)
    transform.quaternion.setFromUnitVectors(up,q.sub(p).normalize())
    transform.updateMatrix()
    rods.setMatrixAt(i,transform.matrix)
    rods.setColorAt(i,new T.Color(color))
  })
  root.add(rods)
}
