import * as T from 'three'
import {box,boxes,group,mesh,paint,unlit,randomSequence} from './primitives.js'
import {surfaceBatch,tubing} from './structures.js'
import {gateEquipment,pools} from './apron.js'
import airside from '../../assets/airside.webp'
import tails from '../../assets/tails.webp'
import operations from '../../assets/operations.webp'
import {floorReflection} from './reflection.js'
import servicewall from '../../assets/servicewall.webp'
import workshopAtlas from '../../assets/workshop.webp'
import {gantry,workshop,wallLight} from './maintenance.js'
import roof from '../../assets/hangarceiling.webp'
import ribs from '../../assets/metal.webp'
import glass from '../../assets/terminal.webp'

export async function hangarTextures(loader) {
  const maps={}
  await Promise.all(Object.entries({servicewall,roof,ribs,glass,airside,operations,tails,workshopAtlas}).map(async ([name,url])=>{
    const tex=await loader.loadAsync(url)
    tex.colorSpace=T.SRGBColorSpace
    tex.anisotropy=8
    tex.wrapS=tex.wrapT=T.RepeatWrapping
    maps[name]=tex
  }))
  return maps
}

// A physical opening gives the two cockpit windows and the reflection camera
// the same view of the ramp. The gate geometry is shared with the airport.
function apron(root,materials,road) {
  const glass=materials.glass
  const surface=road.clone()
  surface.repeat.set(26,15)
  const apron=mesh(root,new T.PlaneGeometry(438,252),new T.MeshStandardMaterial({
    map:surface,color:0xc2c3c0,roughness:.67,metalness:.03
  }),0,-.026,-219)
  apron.rotation.x=-Math.PI/2
  const sill=paint(0x969fa3,.4,.32)
  const glasswork=surfaceBatch(),arches=[]
  const gates=gateEquipment(root,randomSequence(14),false,null,{length:0},1,materials)
  for(let i=-2;i<=2;i++){
    const z=-232-(i===2?14:0),x=i*74-12
    for(let j=0;j<18;j++){
      const h=t=>21+6.6*4*t*(1-t)
      const a=j/18,b=(j+1)/18
      const left=x+74*(a-.5),right=x+74*(b-.5)
      glasswork.quad([left,0,z],[right,0,z],[right,h(b),z],[left,h(a),z],0xffffff,
        [a,0,b,0,b,h(b)/27.6,a,h(a)/27.6])
      arches.push([[left,h(a),z+1],[right,h(b),z+1],.73,0xd4dcde])
    }
    gates.gate(x,z,-Math.PI/2,i!==0)
    box(root,sill,x,4.2,z+.3,74,.93,1.4)
  }
  gates.finish()
  tubing(root,sill,arches)
  mesh(root,glasswork.geometry(),new T.MeshStandardMaterial({map:glass,side:T.DoubleSide,roughness:.36,metalness:.32,emissiveMap:glass,emissive:0x7a8691}))
}

function frame(root,{servicewall,roof,ribs}) {
  const steel=paint(0xa9adb1,.45,.47)
  const seams=[],trusses=[],fixtures=[],contacts=[]
  const skins=surfaceBatch(),shutters=surfaceBatch()
  const bay=36,half=108,height=34
  roof.repeat.set(6,6)
  const deck=mesh(root,new T.PlaneGeometry(218,218),new T.MeshStandardMaterial({
    map:roof,emissiveMap:roof,emissive:0xc1d2e0,emissiveIntensity:.34,
    roughness:.57,metalness:.18
  }),0,height,0)
  deck.rotation.x=Math.PI/2
  // All module lengths are in metres. Only the upper glazing is extended
  // vertically. Doors, handrails and equipment stay at human scale.
  for(let face=0;face<4;face++){
    const position=(x,y,inset=0)=>[[x,y,half-inset],[half-inset,y,-x],[-x,y,-half+inset],[-half+inset,y,x]][face]
    for(let i=-3;i<3;i++) {
      const l=i*bay,r=l+bay
      const sheet=(target,bottom,top,v1,v2,offset=0,tone=0xffffff)=>{
        const [u1,u2]=i%2?[1,0]:[0,1]
        target.quad(position(l,bottom,offset),position(r,bottom,offset),position(r,top,offset),position(l,top,offset),
          tone,[u1,v1,u2,v1,u2,v2,u1,v2])
      }
      const open=face===2&&Math.abs(i+.5)<1.6
      const roller=face===2||(face===1&&i===0)||(face===3&&i===-2)
      if(!open){
        if(roller)sheet(shutters,0,18,0,1,.12,0x777d83)
        else sheet(skins,0,18,0,1,0,i===-3||i===0?0xd7dce1:0xf2f2ef)
        sheet(skins,18,25.8,.53,.996)
        const [x,,z]=position(l+18,0,1.7)
        contacts.push([x,z,face%2?7:60,face%2?60:7])
      }
      sheet(skins,25.8,34,.53,1)
      for(const y of [18,25.8,33.74])if(!open||y>25)
        trusses.push([position(l,y,.2),position(r,y,.2),.43,0x68717b])
      if(open&&i!==-2)continue
      for(const inset of [.36,.94]){
        trusses.push([position(l,0,inset),position(l,34,inset),.4,0x76828c])
      }
      for(const y of [2.9,9.3,15.6,24.5,30.8])
        trusses.push([position(l,y,.2),position(l,y,1.2),.6,0xb7babe])
    }
  }
  mesh(root,skins.geometry(),wallLight(new T.MeshStandardMaterial({
    map:servicewall,vertexColors:true,emissiveMap:servicewall,emissive:0xd3e2eb,emissiveIntensity:.45,
    roughness:.47,metalness:.31,side:T.DoubleSide
  })))
  mesh(root,shutters.geometry(),new T.MeshStandardMaterial({map:ribs,vertexColors:true,roughness:.53,metalness:.32,side:T.DoubleSide}))
  for(let j=-5;j<=5;j++){
    const z=j*18
    seams.push([0,33.7,z,216,.47,.49,0x8d959e],[0,29.1,z,216,.26,.34,0xe2e4df])
    for(let x=-108;x<108;x+=6){
      const y=x%12?29.1:33.7
      trusses.push([[x,y,z],[x+6,62.8-y,z],.165,0xc2c8ca])
    }
    for(let x=-90;x<=90;x+=18){
      seams.push([x,28.87,z,2.79,.19,.85,0x151c20])
      fixtures.push([x,28.71,z,2.53,.16,.63])
    }
  }
  for(let j=-6;j<=6;j++){
    seams.push([j*16,32,0,.31,.45,216,0x586573])
    for(const s of [-1,1])seams.push([j*16+s*.21,32.12,0,.084,.11,216,0xb9b7b2])
  }
  boxes(root,steel,seams)
  // The large north lights provide distributed illumination. The steelwork
  // receives local occlusion from the wall and roof maps.
  tubing(root,steel,trusses)
  boxes(root,unlit(0xfff5da),fixtures)
  pools(root,contacts)
}

export function hangarBuilding(scene,station,road,software,materials) {
  const root=group(scene,0,0,-station)
  road.repeat.set(17,17)
  road.colorSpace=T.SRGBColorSpace
  road.wrapS=road.wrapT=T.RepeatWrapping
  road.anisotropy=8
  const floor=mesh(root,new T.PlaneGeometry(217,217),new T.MeshStandardMaterial({
    map:road,bumpMap:road,bumpScale:.018,roughness:.4,metalness:.062,color:0xa19e99
  }))
  floor.receiveShadow=true
  floor.rotation.x=-Math.PI/2
  frame(root,materials)
  gantry(root)
  workshop(root,materials.workshopAtlas)
  apron(root,materials,road)
  const lines=[]
  for(const x of [-37,0,37])lines.push([x,.007,0,.147,.011,178])
  for(const z of [-42,43])lines.push([0,.007,z,74,.011,.14])
  for(const x of [-38,38])for(let z=-57;z<54;z+=3.56)
    lines.push([x,.008,z,.24,.012,1.72,0xe8cc8e,-.48])
  boxes(root,new T.MeshStandardMaterial({map:road,roughness:.45,color:0xe9b340}),lines)
  const fill=new T.DirectionalLight(0xcad9ef,.58)
  fill.position.set(.3,.3,-1)
  scene.add(fill)
  for(const sign of [-1,1]){
    const strip=new T.PointLight(sign<0?0xffedcb:0xe2f3ff,493,81)
    root.add(strip)
    strip.position.set(sign*19,14,-18)
  }
  return floorReflection(floor,software)
}
