import * as T from 'three'
import {linerBack,runningGear} from './chassis.mjs'
import {refineCoat,doorFinish,wheelhouse,doorReveals,tireDetails} from './finish.mjs'
import {material,bright,group,box,disk,rod,ring,oval,tube,fold,mesh,readModel,H,PI,V} from './kit.mjs'
import {cars} from '../../src/model/vehicle.js'
import {mirror,lensPoint,mirrors} from '../../src/model/optics.js'
import {fixtures,mountOffset} from '../../src/scene/plates.js'
import {sources} from '../dirs.mjs'

const paint=material('Enamel',0x335f79,.229,.54),chrome=material('Chrome',0xb9c4ce,.186,.95)
const matte=material('Black',0x171a1d,.55),rubber=material('Rubber',0x232426,.72)
const silver=material('Alloy',0xb6bbc2,.255,.61), iron=material('CastIron',0x595854,.38,.8)
const lens=material('Lens',0xbeceda,.095,.32,{transparent:true,opacity:.27})
const dark=material('Grille',0x161719,.32,.33)
const glass=material('Glazing',0x61727b,.087,.26,{transparent:true,opacity:.22,side:T.DoubleSide})
const weatherstrip=material('WindowSeal',0x191b1e,.73,.02,{side:T.DoubleSide})
const headliner=material('Headliner',0x999895,.8,.01,{side:T.DoubleSide})
const plastic=material('Plastics',0x333338,.58,.02,{side:T.DoubleSide}),seat=material('Cloth',0x353337,.79,.03,{side:T.DoubleSide})
const tail=material('Tail',0xad0d08,.24,.32),light=material('Reflector',0xcad4e2,.18,.88)
const plate=material('Plate',0x134486,.36),print=material('Ink',0xdce6ee,.44)
const white=bright('Reverse',0xfff6de,1.6),stop=bright('Brake',0xff2811,.5)

function b17type(i){
  if([0,68,69,77,78,79,83,124,131,133].includes(i))return chrome
  if([126,128].includes(i))return light
  if([144,145].includes(i))return lens
  if([80,81,130,132,134].includes(i))return tail
  if(i>=84&&i<=91)return glass
  if(i===101)return headliner
  if(i>=92&&i<=103)return [97,102,103].includes(i)?seat:plastic
  if(i>=1&&i<=67&&i!==3)return i===5?matte:dark
  if(i>=118&&i<=121)return weatherstrip
  if([70,71,76,138,153,154].includes(i))return matte
  return paint
}
const scaleZ=z=>z< -1.38?-2.70+.895*(z+1.38)/.9155:z<1.273?2.70*(z-1.273)/2.653:1.015*(z-1.273)/1.0225
function fit(g,id){
  const attr=g.attributes.position
  if(id==='b17'){
    g.rotateY(-H)
    for(let i=0;i<attr.count;i++){
      const y=attr.getY(i),z=attr.getZ(i)
      attr.setXYZ(i,attr.getX(i)*1.76/1.78,y*1.495/1.4685,scaleZ(z))
    }
  } else {
    g.translate(2.591655,.002064,2.03711).scale(1.788/6.36,1.471/5.184734,4.296/15.29232).translate(0,0,-1.367)
    // Seat the front plate in the bumper, inside the reference envelope.
    const v=g.attributes.position
    for(let i=0;i<v.count;i++){
      const x=Math.abs(v.getX(i)),z=v.getZ(i)
      if(z< -3.46&&x<.337)v.setZ(i,z+.021*(1-T.MathUtils.smoothstep(x,.22,.337)))
    }
  }
  return g
}
function lampInserts(body,low){
  const amber=material('Indicator',0xa36028,.25,.46)
  const optic=material('Projector',0x424b54,.108,.78)
  const probe=new T.Raycaster()
  const panes=body.children.filter(o=>o.material===lens)
  const side=lens.side
  lens.side=T.DoubleSide
  for(const sign of [-1,1])for(const [x,y,r,j] of [[.556,.662,.047,0],[.666,.699,.058,1],[.753,.74,.022,2]]){
    probe.set(new V(sign*x,y,-5),new V(0,0,1))
    const hit=probe.intersectObjects(panes,false)[0]
    if(!hit)continue
    const v=hit.point
    const mount=group(body,'Projector',[v.x,v.y,v.z+r*.91],[.116,-sign*(.36+j*.164),0])
    const n=low?16:30
    disk(mount,matte,r,.051,[0,0,.011],[H,0,0],n)
    ring(mount,chrome,r*.835,r*.1,[0,0,-.014],[],n,6)
    disk(mount,j===2?amber:optic,r*.756,.009,[0,0,-.013],[H,0,0],n)
    oval(mount,j===2?amber:light,[r*.466,r*.466,r*.224],[0,0,-.016],[],n)
    ring(mount,silver,r*.597,r*.04,[0,0,-.02],[],n,4)
  }
  lens.side=side
}
function bodyDetail(body,low){
  for(const s of [-1,1]){
    // Body panel meshes include factory door pulls and fog-light surrounds.
    // The sill follows the lower perimeter of the windows. The previous
    // trim floated above the door and cut across the driver's line of sight.
    const sideOffset=s<0?-.008:.008
    const edge=[[.797,.951,-2.105],[.795,.965,-1.65],[.79,.995,-1.14],[.782,1.029,-.46],[.757,1.072,-.14]]
    tube(body,chrome,.0032,edge.map(([x,y,z])=>[s*(x+sideOffset),y,z]),24)
    for(const z of [-2.7,0]){
      linerBack(body,matte,s*.431,z,low)
      wheelhouse(body,z,s,low)
    }
  }
  runningGear(body,matte,low)
  fitPlates(body,'b17')
}
function fitPlates(body,model){
  for(const s of [-1,1]){
    const [height,z,tilt=0]=fixtures[model][s===1?1:0]
    const a=group(body,'PlateMount',[0,height,z],[tilt,s===1?0:PI,0])
    box(a,matte,[.471,.157,.019],[0,0,0],.012)
    box(a,plate,[.44,.14,.004],[0,0,.012],.007)
    for(const y of [-.058,.058])box(a,print,[.419,.003,.001],[0,y,.015])
    for(const x of [-.21,.21])box(a,print,[.003,.117,.001],[x,0,.015])
    for(const x of [-mountOffset,mountOffset])for(const y of [-.053,.053])disk(a,chrome,.0049,.003,[x,y,.016],[H,0,0],8)
  }
}
export const treadProfile=[[.197,-.079],[.217,-.094],[.256,-.101],[.291,-.098],[.306,-.086],[.314,-.078],
    [.318,-.064],[.318,-.048],[.311,-.046],[.311,-.04],[.318,-.038],[.319,-.016],[.31,-.014],
    [.31,-.009],[.319,-.007],[.319,.01],[.313,.012],[.313,.018],[.319,.02],[.318,.042],[.31,.044],
    [.31,.05],[.318,.052],[.317,.068],[.313,.081],[.298,.094],
    // Moulded sidewall ridges are continuous with the carcass. They must
    // remain part of the rolling envelope when a shoulder meets a stop.
    [.292,.0953],[.290,.0968],[.288,.0962],[.279,.0983],[.278,.09945],[.277,.0986],
    [.275,.0989],[.274,.1001],[.273,.0993],[.270,.1],[.253,.1],[.232,.098],
    [.229,.097],[.228,.0979],[.227,.0964],[.226,.0958],[.225,.0965],[.224,.0948],
    [.214,.088],[.197,.079]]
function wheel(root,src,low=false){
  const w=group(root,'Tread'),profile=treadProfile
  mesh(w,new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),low?96:144),rubber,[0,0,0],[0,0,-H])
  // The source alloy has a detailed outboard face but only a few inner
  // polygons. Add the inner barrel, return lips and the hub dust shield.
  const barrel=material('RimBarrel',0x555453,.48,.53,{side:T.DoubleSide})
  const liner=[[.207,-.081],[.204,-.087],[.199,-.088],[.191,-.081],[.187,-.073],[.188,-.056],
    [.183,-.029],[.178,-.016],[.176,.022],[.184,.051],[.196,.07],[.199,.079]]
  mesh(w,new T.LatheGeometry(liner.map(([r,x])=>new T.Vector2(r,x)),low?48:76),barrel,[0,0,0],[0,0,-H])
  const rim=src[136].clone().rotateY(-H).translate(-.749,-.334,1.38).scale(.745,.932,.932)
  mesh(w,refineCoat(rim,1),silver)
  for(const i of [137,139,140,141,142,143]){
    mesh(w,src[i].clone().rotateY(-H).translate(-.749,-.334,1.38).scale(.745,.932,.932),i===137?chrome:iron)
  }
  disk(w,iron,.142,.01,[.036,0,0],[0,0,H],48)
  disk(w,dark,.075,.041,[.039,0,0],[0,0,H],24)
  for(const r of [.092,.101,.117,.127,.14])ring(w,chrome,r,.0007,[.042,0,0],[0,H,0])
  tireDetails(w,low)
  fold(w,low?{ratio:.44,error:.0016}:{ratio:.65,error:.00085})
  if(low){
    const proxy=group(root,'StaticWheel')
    // Preserve a rounded shoulder and an actual hollow wheel on the parked row.
    const shoulder=[[.201,-.08],[.27,-.1],[.309,-.075],[.315,-.056],[.315,.054],[.309,.078],[.283,.095],[.244,.1],[.204,.084]]
    mesh(proxy,new T.LatheGeometry(shoulder.map(([x,y])=>new T.Vector2(x,y)),30),rubber,[0,0,0],[0,0,-H])
    disk(proxy,dark,.202,.091,[-.054,0,0],[0,0,H],20)
    disk(proxy,iron,.145,.019,[.022,0,0],[0,0,H],20)
    mesh(proxy,rim.clone(),silver)
    disk(proxy,chrome,.023,.009,[.097,0,0],[0,0,H],12)
    fold(proxy,{ratio:.093,error:.004,weld:true})
  }
  const pad=group(root,'Knuckle')
  disk(pad,iron,.144,.007,[-.001,0,0],[0,0,H],54)
  disk(pad,matte,.068,.035,[-.019,0,0],[0,0,H],38)
  ring(pad,iron,.064,.005,[-.037,0,0],[0,H,0],36,6)
  for(let i=0;i<5;i++){
    const angle=i*PI*.4
    disk(pad,iron,.009,.011,[-.04,.051*Math.cos(angle),.051*Math.sin(angle)],[0,0,H],6)
  }
  box(pad,iron,[.066,.136,.06],[.022,0,.128],.018)
  box(pad,dark,[.073,.107,.033],[.026,0,.139],.011)
  rod(pad,matte,.033,[-.11,.017,0],[.02,0,0])
  fold(pad)
}
export function mirrorParts(root){
  for(const side of mirrors){
    const g=mirror(side),inside=side==='center',s=side==='right'?1:-1
    const mount=group(root,'Mount_'+side,g.center.toArray())
    mount.quaternion.copy(g.orientation)
    const body=group(mount,'Casing_'+side)
    const carrier=group(mount,'Carrier_'+side)
    const w=g.w,h=g.h
    box(body,matte,[w+.015,h+.017,inside?.047:.044],[0,0,inside?-.034:-.048],.021)
    if(!inside){
      oval(body,paint,[.112,.069,.075],[.001,.003,-.079])
      box(body,dark,[.21,.035,.091],[0,-.036,-.07],.016)
      box(body,lens,[.159,.009,.019],[0,-.018,-.128],.004)
      const arm=group(root,'Arm_'+side)
      rod(arm,matte,.022,[s*.786,.995,-2.067],[s*.912,1.014,-2.058],14,.031)
      box(arm,matte,[.062,.085,.111],[s*.797,1.012,-2.067],.022)
      fold(arm)
    }else{
      // A ray survey of the screen gives Z -1.96 m at 1.327 m height
      // and a slope of 2.2 m/m. Bond the shoe to the inboard side.
      const inverse=g.orientation.clone().invert()
      const point=(x,y,z)=>new V(x,y,z).sub(g.center).applyQuaternion(inverse).toArray()
      const pad=group(body,'MirrorShoe',point(.016,1.326,-1.947))
      pad.quaternion.copy(inverse).multiply(new T.Quaternion().setFromAxisAngle(new V(1,0,0),1.145))
      box(pad,dark,[.083,.082,.01],[0,0,0],.004)
      box(pad,matte,[.055,.058,.016],[0,0,.009],.006)
      const socket=point(.016,1.31,-1.94)
      rod(body,matte,.011,[0,0,-.046],socket,22,.013)
      oval(body,matte,[.016,.015,.016],socket,[],24)
    }
    // A rounded rectangular spherical patch, perimeter sampled in local coordinates.
    const xyz=[0,0,0],uv=[.5,.5],norm=[0,0,1],faces=[]
    const radius=g.round,count=36,layers=9
    for(let i=1;i<=layers;i++)for(let j=0;j<count;j++){
      const corner=j/9|0,a=(corner+(j%9)/8)*H
      const x=((corner===0||corner===3?1:-1)*(w/2-radius)+Math.cos(a)*radius)*i/layers
      const y=((corner<2?1:-1)*(h/2-radius)+Math.sin(a)*radius)*i/layers
      const z=Number.isFinite(g.r)?Math.sqrt(g.r**2-x*x-y*y)-g.r:0
      xyz.push(x,y,z);uv.push(x/w+.5,y/h+.5);norm.push(x/g.r,y/g.r,1+z/g.r)
      const lo=(i-1)*count+1,A=lo+j,B=lo+(j+1)%count
      if(i===1)faces.push(0,A,B)
      else faces.push(A-count,A,B,A-count,B,B-count)
      if(i===layers){
        const p=xyz.slice(-3);p[2]-=.001
        ;(body.userData.path??=[]).push(p)
      }
    }
    // A flexible black backing follows the glass. The fixed painted cap
    // does not pivot when the adjustment motors operate.
    tube(carrier,dark,.0041,body.userData.path,72,6,true)
    if(!inside){
      // The adjustable glass sits within a rigid, recessed surround.
      const rim=group(mount,'Rim_'+side)
      const lip=body.userData.path.map(([x,y,z])=>[x*1.086,y*1.144,.012])
      tube(rim,matte,.0038,lip,72,6,true)
      const shell=[],walls=[]
      for(const [j,[x,y,z]] of lip.entries()){
        shell.push(x,y,z,x*.993,y*.993,-.054)
        const a=2*j,b=2*((j+1)%count)
        walls.push(a,a+1,b,b,a+1,b+1)
      }
      const wall=new T.BufferGeometry()
      wall.setAttribute('position',new T.Float32BufferAttribute(shell,3))
      wall.setIndex(walls);wall.computeVertexNormals()
      const surround=material('MirrorRim',0x18191a,.44,.1)
      surround.side=T.DoubleSide
      mesh(rim,wall,surround)
      fold(rim)
      const coords=[],idx=[]
      for(const [j,[x,y,z]] of body.userData.path.entries()){
        coords.push(x,y,z,x*.978,y*.978,z-.037)
        const a=2*j,b=2*((j+1)%count)
        idx.push(a,a+1,b,b,a+1,b+1)
      }
      const liner=new T.BufferGeometry()
      liner.setAttribute('position',new T.Float32BufferAttribute(coords,3))
      liner.setIndex(idx);liner.computeVertexNormals()
      mesh(carrier,liner,matte)
    }
    delete body.userData.path
    fold(carrier)
    fold(body)
    const geo=new T.BufferGeometry()
    for(const [k,data,n] of [['position',xyz,3],['normal',norm,3],['uv',uv,2]])geo.setAttribute(k,new T.Float32BufferAttribute(data,n))
    geo.setIndex(faces)
    const pane=mesh(carrier,geo,material('Mirror_'+side,0xf3f7ff,.001,1))
    pane.name='MirrorSurface_'+side
  }
}
export async function vehicles(root,low,{protectFinish=false}={}){
  const a=await readModel(sources+'/b17.glb'),b=await readModel(sources+'/golf.glb')
  const body=group(root,'Body'),cab=group(root,'Cabin'),golf=group(root,'Golf')
  for(let i=0;i<a.length;i++){
    if((i>=105&&i<=117)||i>=136&&![138,144,145,153,154,155,156,157].includes(i)||[68,72,73,94,100].includes(i))continue
    const geometry=fit(a[i].clone(),'b17')
    // The source model has a very tall inboard trim triangle and an opaque
    // interior mirror. Keep the sill below the separate optical assembly.
    if(i===98||i===95){
      const p=geometry.attributes.position
      for(let j=0;j<p.count;j++){
        const z=p.getZ(j),x=p.getX(j),y=p.getY(j)
        if(Math.abs(x)>.611&&z< -1.768&&z> -2.18&&y>.982)
          p.setY(j,.982+(y-.982)*.21)
      }
    }
    if(i===138){
      // Keep the donor's inboard bushing flange inside the new lower
      // arm. Its original trailing edge cut into the opposite lock.
      const p=geometry.attributes.position
      for(let j=0;j<p.count;j++){
        const x=p.getX(j)
        if(Math.abs(x)>.36&&p.getY(j)<.258&&Math.abs(p.getZ(j)+2.7)<.28)
          p.setX(j,Math.sign(x)*(.36+.58*(Math.abs(x)-.36)))
      }
      geometry.computeVertexNormals()
    }
    if(i===153||i===154){
      // The two imported splash pans were laid out for a straight axle.
      // Move just their inboard edge away from the front tyre sweep.
      const p=geometry.attributes.position
      for(let j=0;j<p.count;j++){
        const x=p.getX(j),z=p.getZ(j)
        if(Math.abs(x)>.5&&Math.abs(x)<.67&&Math.abs(z+2.7)<.42)
          p.setX(j,Math.sign(x)*.453)
      }
      geometry.computeVertexNormals()
    }
    if(i===101){
      const p=geometry.attributes.position,idx=geometry.index.array,keep=[]
      for(let j=0;j<idx.length;j+=3){
        const v=idx[j]
        if(Math.abs(p.getX(v))<.15&&p.getY(v)>1.16&&p.getY(v)<1.332&&p.getZ(v)<-1.794)continue
        keep.push(v,idx[j+1],idx[j+2])
      }
      geometry.setIndex(keep)
    }
    const m=b17type(i)
    if(m===paint)refineCoat(geometry,4)
    if([74,75,122,123].includes(i))doorFinish(geometry)
    mesh(i>=92&&i<=103?cab:body,geometry,m)
  }
  lampInserts(body,low)
  bodyDetail(body,low)
  doorReveals(cab)
  // The opaque shell on the rear shelf shields the occupants from the
  // centre stop light. The red lens can still be seen through the back glass.
  box(cab,matte,[.27,.05,.103],[0,1.16,.331],.01,[.029,0,0])
  box(cab,matte,[.27,.006,.048],[0,1.184,.386],.002,[-.08,0,0])
  for(const s of [-1,1])box(cab,matte,[.013,.042,.064],[s*.128,1.164,.374],.004)
  fold(body,low?{ratio:.68,error:.00092}:{})
  fold(cab,low?{ratio:.56,error:.002}:{})
  const small=group(root,'Sedan')
  for(const part of body.children)small.add(part.clone())
  for(const part of cab.children)small.add(part.clone())
  for(const s of [-1,1])box(small,paint,[.181,.108,.123],[s*.948,1.042,-2.032],.042)
  fold(small,low?{ratio:.18,error:.005,weld:true}:{ratio:.34,error:.0028})
  for(let i=0;i<b.length;i++){
    if(i>=5&&i<=8||[24,25,28,30,31,32,39,40,41].includes(i))continue
    const mat=i===0?lens:i===4||i===26||i===27?tail:i===10?glass:i>=11&&i<=23?paint:
      [1,2,3,9,29].includes(i)?chrome:dark
    const part=fit(b[i],'golf')
    mesh(golf,mat===paint?refineCoat(part,3):part,mat)
  }
  box(golf,plastic,[1.39,.44,1.68],[0,.66,-1.29],.1)
  for(const s of [-1,1])box(golf,seat,[.48,.58,.22],[s*.37,.951,-1.117],.094,[.143,0,0])
  fitPlates(golf,'golf')
  fold(golf,low?{ratio:.145,error:.004,weld:true,protectFinish}:{ratio:.34,error:.0026})
  const lamps=group(root,'Lamps')
  for(const s of [-1,1]){
    box(lamps,white,[.112,.029,.025],[.439*s,.855,.903],.009,[.17,-s*.18,0])
    box(lamps,stop,[.224,.027,.028],[.61*s,.911,.818],.009,[0,.42*s,0])
  }
  box(lamps,stop,[.242,.015,.024],[0,1.172,.39],.005)
  fold(lamps)
  wheel(root,a,low)
  mirrorParts(root)
}
