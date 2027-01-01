import * as T from 'three'
import {patch,weld} from './airframe-geometry.js'
import {group,mesh} from './primitives.js'
import {rounded} from './interior-materials.js'
import {base,location,mat} from './deck-parts.js'

// Projected coordinates of the bow above the captain's windshield.
// The extension is an optical fit for the tall view, not airframe dimensions.
const arch=x=>-318+.000102*(x-940)**2
export const linerDepth=(x,y)=>-67+Math.max(0,Math.abs(x-836)/836-.72)*303+Math.max(0,235-y)*.44

function headliner(root){
  const cap=group(root)
  cap.name='Captain windshield header'
  const lining=mat(0xd2c5b2,.86,.03,'leather'),trim=mat(0x5f5044,.56,.28)
  const seal=mat(0x201a18,.85,.06,'rubber'),metal=mat(0x938976,.41,.58)
  // Sweep the moulding across the upper windscreen edge. Project each
  // section separately so the lip meets both sloping posts when panned.
  function section(material,profile){
    const geo=patch(80,profile.length-1,(u,v,i,j)=>{
      const x=u*1872-100
      const [height,depth]=profile[j]
      return [...location(x,arch(x)-height,linerDepth(x,0)+depth),x/380,height/380]
    })
    mesh(cap,geo,material)
  }
  section(lining,[[12,14],[30,24],[97,51],[240,118],[368,189],[480,259],
    [505,269],[665,334],[900,426],[1130,492],[1390,550],[1560,585]])
  // Continue the moulded roof up to the overhead service duct. The seams
  // and retaining strip stay attached at every intermediate screen aspect.
  section(seal,[[471,256],[478,266],[490,270],[497,267]])
  section(trim,[[480,267],[484,271],[490,272],[496,269]])
  section(seal,[[887,423],[893,429],[901,432],[907,429]])
  section(metal,[[892,430],[895,432],[898,433],[900,432]])
  section(trim,[[54,38],[62,52],[65,53],[70,49],[77,46]])
  section(seal,[[-9,-6],[-8,13],[-5,19],[2,21],[14,18],[19,15]])
  section(metal,[[5,21],[7,24],[10,24],[12,21]])
  section(trim,[[11,22],[16,30],[20,32],[47,43],[51,41],[56,37]])
  section(seal,[[25,34],[27,37],[38,41],[41,40]])
  section(metal,[[28,38],[30,39],[33,40],[35,39]])
  // Recessed grille in the outboard ceiling, two panel joints, and the
  // slide runners above the seal. All fixed fittings batch by finish.
  function fitting(x,h,d,angle){
    const z=linerDepth(x,0)+d
    const mount=group(cap,...location(x,arch(x)-h,z))
    mount.scale.setScalar(1-z/base)
    mount.rotation.x=angle
    mount.rotation.z=-Math.atan(.000204*(x-940))
    return mount
  }
  function pin(parent,x,y,z,r){
    mesh(parent,new T.CylinderGeometry(r,r*1.24,1.8,10),metal,x,y,z).rotation.x=Math.PI/2
    mesh(parent,new T.BoxGeometry(r*1.48,.85,.4),seal,x,y,z+1).rotation.z=x*.32
  }
  function bake(mount){
    mount.updateMatrix()
    for(const m of [...mount.children]){
      m.applyMatrix4(mount.matrix)
      cap.add(m)
    }
    cap.remove(mount)
  }
  for(const x of [174,354,628,870,1105,1338,1530]){
    const shoe=fitting(x,34,46,.35)
    mesh(shoe,rounded(35,26,9,3),seal)
    mesh(shoe,rounded(31,21,9,3),trim,0,1,2)
    pin(shoe,0,1,7,4.3)
    bake(shoe)
  }
  for(const x of [319,1112]){
    const topology=[[77,48],[97,53],[240,120],[368,191],[480,261],[505,271],
      [665,336],[900,428],[1130,494],[1390,552],[1560,587]]
    const seam=patch(2,topology.length-1,(u,v,i,j)=>{
      const [h,d]=topology[j],at=x+(u-.5)*4+(x<500?-1:1)*(h-77)*.18
      return [...location(at,arch(at)-h,linerDepth(at,0)+d),u,v]
    })
    mesh(cap,seam,seal)
  }
  const grille=fitting(535,184,104,.54)
  grille.scale.y*=.6
  mesh(grille,rounded(197,150,10,11),seal)
  mesh(grille,rounded(192,145,12,9),lining,0,0,1)
  for(const side of [-1,1])for(const end of [-1,1])pin(grille,side*80,end*55,8,3.3)
  for(const [r,d,m] of [[57,8,trim],[53,9,metal],[50,10,seal]]){
    mesh(grille,new T.CylinderGeometry(r,r+1,1.5,40),m,0,0,d).rotation.x=Math.PI/2
  }
  for(let i=-8;i<=8;i++){
    const width=2*Math.sqrt(47**2-(i*5.5)**2)
    mesh(grille,rounded(width,2.65,3.3,1.1,1),trim,0,i*5.5,12)
  }
  bake(grille)
  weld(cap)
  cap.visible=false
  return cap
}

// The windscreen reflection and the depth mask share this geometry.
// Change the upper lining only on orientation changes. Keep the lower
// frame, parked wiper cut-outs, controls and their hit projections fixed.
export function pilotLiner(root,geometry){
  const cap=headliner(root)
  const {position,uv}=geometry.attributes
  const original=position.array.slice(),portrait=original.slice()
  for(let i=0;i<position.count;i++){
    const y=(1-uv.getY(i))*941
    if(y>=365)continue
    const x=uv.getX(i)*1672,shift=arch(x),k=1-position.getZ(i)/base
    // Preserve the thickness of the brow and the placard on the A post.
    const f=1-.47*T.MathUtils.smoothstep(y,68,159)-.53*T.MathUtils.smoothstep(y,237,365)
    portrait[3*i+1]-=shift*f*k
    // Across the placard the vertical scale changes. Slide those rows
    // along the measured post edges so each boundary stays straight.
    const linear=1-T.MathUtils.clamp((y-68)/297,0,1)
    // Blend through the clear pane. A hard change of slope at the
    // centreline can compress a complete cell to less than one pixel.
    const slope=.26-.86*T.MathUtils.smoothstep(x,708,964)-.30*T.MathUtils.smoothstep(x+.74*y,1440,1700)
    const edge=T.MathUtils.smoothstep(Math.min(x,1672-x),0,65)
    portrait[3*i]+=k*slope*shift*(f-linear)/(1-shift/297)*edge
  }
  // A nearly square tablet can expose only part of the bow. Keep the
  // glass and the rubber edge joined during a resize. Caching the offsets
  // avoids rebuilding geometry or uploading vertices on normal frames.
  const profiles=cap.children.map(part=>{
    const pos=part.geometry.attributes.position,delta=new Float32Array(pos.count)
    for(let i=0;i<pos.count;i++){
      const k=1-pos.getZ(i)/base
      delta[i]=k*arch(836+pos.getX(i)/k)
    }
    return {pos,part,delta,full:pos.array.slice()}
  })
  let previous=0
  return strength=>{
    if(strength===previous)return
    previous=strength
    cap.visible=strength>0
    if(strength===0||strength===1)position.array.set(strength?portrait:original)
    else for(let i=0;i<original.length;i++)position.array[i]=original[i]+strength*(portrait[i]-original[i])
    if(cap.visible)for(const {pos,part,delta,full} of profiles){
      for(let i=0;i<pos.count;i++)pos.setY(i,full[3*i+1]+(1-strength)*delta[i])
      pos.needsUpdate=true
      part.geometry.computeBoundingSphere()
    }
    position.needsUpdate=true
    geometry.computeBoundingSphere()
  }
}
