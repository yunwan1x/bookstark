import * as T from 'three'
import {kit} from '../scenes/city/people.js'
import {splitPanels} from './door.js'

// Ratios of the original mesh. The saloons hinge below the backlight.
// The hatch includes the glass and pivots at the trailing roof rail.
const lids={
  su7:[.411,.753,.527,.308,1.39],
  golf:[.391,.915,.443,.312,1.488],
  sealdmi:[.402,.754,.546,.34,1.36]
}
export function hatchFrame(car){
  const {l,w,h,id}=car
  const [z,y,threshold,half,angle]=lids[id]||lids.su7
  const hatch=id==='golf'
  const hinge=y*h,sill=threshold*h,axle=z*l
  return {z:axle,y:hinge,sill,half:w*half,angle,hatch,
    floor:sill-.136,edge:l*.5-(hatch?.098:.069),slope:hatch?.425:0}
}

const felt=0x23272c,edge=0x171b20,chrome=0x9da1a5
function lining(car,f){
  const b=kit(),cover=kit()
  const {z,y,half:h,sill,floor,edge:end,hatch}=f
  const run=end-z
  // The load well is a continuous dark enclosure. The upright walls
  // return behind the cut so the inner face of the tyre is never visible.
  b.box(0,floor-.036,end-.444,h*2+.046,.067,.84,0x272d32)
  b.box(0,(sill+floor)*.5-.031,end-.046,2*h+.04,sill-floor+.039,.079,edge)
  b.box(0,(floor+y)*.5-.035,z-.376,h*2+.05,y-floor+.08,.071,edge)
  b.box(0,hatch?y-.11:y-.076,z-.2,h*2+.06,.067,.418,edge)
  for(let i=-12;i<=12;i++){
    b.box(i*h*.073,floor-.001,end-.407,.008,.003,.616,0x343940)
    b.box(i*h*.072,sill-.008,end-.062,.024,.008,.04,0x42474d)
  }
  const panels=hatch?[
    [z+.023,y-.027],[z+.12,y-.089],[end-.064,y-.336],[end-.041,sill+.175],[end-.018,sill+.022]]:
    [[z+.013,y-.043],[z+run*.57,y-.072],[end-.078,y-.104],[end-.069,sill+.121],[end-.04,sill+.028]]
  const [bracketZ,bracketY]=panels.at(-2)
  const bracket=new T.Vector3(h*.942,bracketY,bracketZ-.014)
  for(const s of [-1,1]){
    const x=s*h
    cover.box(bracket.x*s,bracketY,bracketZ,.037,.072,.037,0x262a2e)
    cover.egg(bracket.x*s,bracketY,bracket.z,.018,.018,.018,chrome)
    b.egg(h*.918*s,sill-.013,z+.121,.021,.021,.021,edge)
    b.box(x,(floor+sill)*.5,end-.422,.045,sill-floor+.055,.714,edge)
    b.box(x,(floor+y)*.5-.045,z-.19,.043,y-floor+.038,.417,edge)
    b.egg(x*.938,floor+.047,end-.437,.123,.119,.234,0x303339)
    b.box(x*.921,floor+.103,end-.17,.026,.033,.079,0xffe7bb)
    // Recessed return on either side of the rubber aperture.
    for(let i=1;i<panels.length;i++){
      const [a,c]=panels[i-1],[d,e]=panels[i]
      const dz=d-a,dy=e-c
      b.tube([x,c,a],[x,e,d],.022,edge,9)
      b.tube([x*.972,c-.003,a],[x*.972,e-.003,d],.011,0x464c51,9)
      b.box(x,(c+e+2*floor)*.25,(d+a)*.5,.045,(c+e)*.5-floor+.026,Math.abs(dz)+.026,edge)
      cover.tube([x*.964,c,a],[x*.964,e,d],.018,0x171c1e,10)
    }
  }
  for(let i=1;i<panels.length;i++){
    const [a,c]=panels[i-1],[d,e]=panels[i]
    if(hatch&&i===2)continue
    cover.box(0,(c+e)*.5,(a+d)*.5,1.938*h,.023,Math.hypot(d-a,e-c)+.013,felt,0,Math.atan2(c-e,d-a))
  }
  cover.box(0,sill+.026,end-.062,h*1.92,.048,.036,0x25282b)
  cover.box(.186,sill+.086,end-.073,.158,.059,.028,0x101417)
  cover.box(.186,sill+.072,end-.081,.117,.026,.026,0x393c41)
  cover.box(0,sill+.013,end-.081,.064,.041,.02,edge)
  cover.box(0,sill+.002,end-.087,.027,.019,.026,chrome)
  b.box(0,sill-.009,end-.04,.142,.022,.061,edge)
  b.box(0,sill+.005,end-.032,.035,.016,.023,chrome)
  return [b.mesh(),cover.mesh(),bracket]
}

export function trunkLid(car,player){
  const shell=player.children[0],original=shell.geometry
  if(!original?.attributes?.surface||!lids[car.id])return
  const f=hatchFrame(car),{y,z,sill,half,slope}=f
  const planes=[[0,1,0,-sill],[0,slope,1,-z-slope*y],[1,0,0,half],[-1,0,0,half]]
  const {shell:fixed,door:panel}=splitPanels(original,planes)
  const pivot=new T.Group()
  const outside=new T.Mesh(panel,shell.material)
  const [well,cover,bracket]=lining(car,f)
  outside.castShadow=shell.castShadow
  pivot.position.set(0,y,z);pivot.name='Luggage lid'
  for(const part of [outside,cover]){
    part.position.copy(pivot.position).negate();pivot.add(part)
  }
  const supports=[]
  for(const s of [-1,1]){
    const rod=new T.Mesh(new T.CylinderGeometry(.009,.012,1,8),new T.MeshStandardMaterial({color:0x787e82,metalness:.46}))
    supports.push({rod,root:new T.Vector3(s*half*.918,sill-.013,z+.121),point:new T.Vector3(s*bracket.x,bracket.y,bracket.z)})
    player.add(rod)
  }
  player.add(pivot,well)
  const axis=new T.Vector3(0,1,0),a=new T.Vector3(),b=new T.Vector3()
  function set(open){
    const visible=open>.001
    if(visible)shell.geometry=fixed
    else if(shell.geometry===fixed)shell.geometry=original
    pivot.visible=well.visible=visible
    pivot.rotation.x=-f.angle*open
    for(const {rod,root,point} of supports){
      rod.visible=visible
      if(!visible)continue
      a.copy(point).sub(pivot.position).applyQuaternion(pivot.quaternion).add(pivot.position)
      rod.position.lerpVectors(a,root,.5)
      b.subVectors(a,root)
      rod.scale.y=b.length()
      rod.quaternion.setFromUnitVectors(axis,b.normalize())
    }
  }
  set(0)
  return {set,pivot,dispose(){
    set(0);player.remove(pivot,well)
    for(const {rod} of supports){rod.removeFromParent();rod.geometry.dispose();rod.material.dispose()}
    for(const g of [fixed,panel,well.geometry,cover.geometry])g.dispose()
  }}
}
