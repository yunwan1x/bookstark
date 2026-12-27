import {kit} from './people.js'
import {hingeX,hingeZ} from './taxi-boarding.js'

// Select complete connected components of the stock B17: steel skin,
// handle, window frame and glass. Selecting individual points inside the
// same box would also pull out the roof, rear quarter and fixed glass.
function components(g,side){
  const p=g.attributes.position,idx=g.index.array
  const id=Int32Array.from({length:p.count},(_,i)=>i)
  function root(i){
    while(id[i]!==i){id[i]=id[id[i]];i=id[i]}
    return i
  }
  for(let i=0;i<idx.length;i+=3){
    const first=root(idx[i])
    id[root(idx[i+1])]=first
    id[root(idx[i+2])]=first
  }
  const outside=new Uint8Array(p.count)
  for(let i=0;i<p.count;i++){
    if(p.getX(i)*side<.60||p.getY(i)<.25||p.getY(i)>1.425||p.getZ(i)<.12||p.getZ(i)>1.17)
      outside[root(i)]=1
  }
  const active=[]
  for(let i=0;i<p.count;i++)if(!outside[root(i)])active.push(i)
  return active
}

export function swing(geometry,indices,side=1){
  const {position,normal}=geometry.attributes
  const base=position.array.slice(),directions=normal?.array.slice()
  const start=indices[0],span=indices.at(-1)-start+1
  let last=0
  return angle=>{
    if(last===angle)return
    last=angle
    const c=Math.cos(angle),s=Math.sin(angle)
    for(const i of indices){
      const x=base[3*i]-side*hingeX,z=base[3*i+2]-hingeZ
      position.setXYZ(i,side*hingeX+c*x+s*z,base[3*i+1],hingeZ+c*z-s*x)
      if(normal){
        const nx=directions[3*i],nz=directions[3*i+2]
        normal.setXYZ(i,c*nx+s*nz,directions[3*i+1],c*nz-s*nx)
      }
    }
    for(const attr of [position,normal])if(attr){
      attr.clearUpdateRanges()
      attr.addUpdateRange(3*start,3*span)
      attr.needsUpdate=true
    }
  }
}

// Only draw a physical interior while the door is open. The closed window
// uses the existing ray-based seat and occupant shading, as in the mirrors.
function cabin(){
  const b=kit(),fabric=0x393938,trim=0x242326
  b.box(0,.198,.349,1.55,.087,1.56,trim)
  b.box(-.693,.606,.578,.11,.727,.974,trim)
  b.box(0,.358,.851,1.355,.113,.466,fabric)
  b.box(0,.757,1.117,1.28,.638,.159,trim,0,.17)
  for(const d of [-1,1]){
    const x=.368*d
    b.egg(x,.415,.822,.34,.077,.269,fabric)
    b.egg(x,.78,1.047,.321,.356,.092,fabric,0,.184)
    b.egg(x,1.067,1.144,.144,.124,.076,trim)
    b.egg(x,.786,.092,.298,.409,.13,trim,0,.179)
    b.egg(x,1.168,.156,.151,.117,.078,trim)
  }
  b.box(.758,.27,.589,.132,.059,.77,trim)
  b.box(.732,.299,.563,.06,.009,.536,0x797877)
  return b.mesh()
}
function lining(){
  const b=kit(),trim=0x25252a
  b.box(.783,.683,.555,.072,.60,.742,trim)
  b.box(.787,.772,.986,.065,.464,.144,trim)
  b.box(.727,.714,.62,.069,.117,.461,0x414346)
  b.box(.687,.758,.592,.031,.028,.19,0x17181c)
  b.box(.74,.856,.415,.019,.038,.131,0x9a9c9e)
  b.box(.752,.504,.622,.039,.042,.478,0x484845)
  const door=b.mesh()
  door.geometry.translate(-hingeX,0,-hingeZ)
  door.position.set(hingeX,0,hingeZ)
  return door
}
export function taxiDoor(body,side=1){
  const shell=body.children[0],stock=shell.geometry
  const moving=stock.clone(),panel=components(moving,side)
  if(!panel.length){moving.dispose();return}
  const rotate=swing(moving,panel,side)
  const seat=cabin(),trim=lining()
  if(side<0){
    seat.scale.x=-1
    trim.scale.x=-1
    trim.position.x=-hingeX
  }
  seat.name='Taxi rear bench'
  trim.name='Taxi door lining'
  body.add(seat,trim)
  shell.geometry=moving
  return {
    update(angle){
      rotate(angle*side)
      trim.rotation.y=angle*side
      seat.visible=trim.visible=angle>0
    },
    dispose(){
      shell.geometry=stock
      for(const part of [seat,trim]){part.removeFromParent();part.geometry.dispose()}
      moving.dispose()
    }
  }
}
