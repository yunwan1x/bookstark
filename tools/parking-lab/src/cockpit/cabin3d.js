import {controlZone} from './control-surfaces.js'
import {restraint} from './upholstery.js'
import {bonnetGeometry} from './bonnet.js'
import {sideWidth,pillarDepth} from '../vehicles/front-shell.js'
import {addTrim,addPassengerSeat,trimMaterial} from './cabin-detail.js'
import {bonnetMaterial} from '../vehicles/cars.js'
import {rearOpening} from './rear-opening.js'
import {sealPanes} from '../vehicles/sealdmi-trim.js'
import * as T from 'three'

// Compute crease-aware smooth vertex normals on unindexed cabin geometry:
// smooths curved bolsters, headrests, armrests & handles while preserving crisp panel seams.
function computeCreaseNormals(positions, buckets, creaseCos = 0.42) {
  const nVerts = positions.length / 3
  const faceNormals = new Float32Array(positions.length)
  // The same half-millimetre cells fit in three signed 16-bit fields for a
  // normal cabin. Keep the original key for out-of-range custom dimensions.
  function keyOf(x,y,z){
    const a=Math.round(x*2000),b=Math.round(y*2000),c=Math.round(z*2000)
    if(a>=-32768&&a<32768&&b>=-32768&&b<32768&&c>=-32768&&c<32768)
      return (a*65536+b)*65536+c
    return `${a},${b},${c}`
  }
  for (let i = 0; i < nVerts; i += 3) {
    const i0 = i * 3, i1 = i0 + 3, i2 = i0 + 6
    const ax = positions[i1] - positions[i0], ay = positions[i1 + 1] - positions[i0 + 1], az = positions[i1 + 2] - positions[i0 + 2]
    const bx = positions[i2] - positions[i0], by = positions[i2 + 1] - positions[i0 + 1], bz = positions[i2 + 2] - positions[i0 + 2]
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
    const len = Math.hypot(nx, ny, nz) || 1
    nx /= len; ny /= len; nz /= len
    for (let k = 0; k < 3; k++) {
      const vi = i + k, o = vi * 3
      faceNormals[o] = nx; faceNormals[o + 1] = ny; faceNormals[o + 2] = nz
      const key = keyOf(positions[o], positions[o + 1], positions[o + 2])
      let list = buckets.get(key)
      if (!list) { list = []; buckets.set(key, list) }
      list.push(vi)
    }
  }
  const out = new Float32Array(positions.length)
  // Each vertex belongs to one bucket. Iterate its neighbours in the same
  // order as generation, without re-hashing the position for every corner.
  for (const list of buckets.values()) for (const i of list) {
    const o = i * 3
    const fnx = faceNormals[o], fny = faceNormals[o + 1], fnz = faceNormals[o + 2]
    let sx = 0, sy = 0, sz = 0
    for (const j of list) {
      const jo = j * 3
      const jx = faceNormals[jo], jy = faceNormals[jo + 1], jz = faceNormals[jo + 2]
      const dot = fnx * jx + fny * jy + fnz * jz
      // Orient matching winding (DoubleSide cabin quads can flip sign) before averaging
      if (Math.abs(dot) >= creaseCos) {
        const s = dot >= 0 ? 1 : -1
        sx += jx * s; sy += jy * s; sz += jz * s
      }
    }
    const len = Math.hypot(sx, sy, sz) || 1
    out[o] = sx / len; out[o + 1] = sy / len; out[o + 2] = sz / len
  }
  return out
}

// A smoothing cell is only a shortlist. Welding by distance alone would
// erase crease normals, seams and stitch transitions. All shader attributes
// must match bit for bit, including the sign of zero, before sharing a vertex.
function indexTrim(geometry,buckets){
  const {position,normal,color,finish,stitchLength}=geometry.attributes
  const words=a=>new Uint32Array(a.array.buffer,a.array.byteOffset,a.array.length)
  const p=words(position),n=words(normal),c=words(color)
  const count=position.count,indices=new Uint32Array(count),first=new Uint32Array(count)
  const same3=(v,a,b)=>v[a]===v[b]&&v[a+1]===v[b+1]&&v[a+2]===v[b+2]
  let unique=0
  for(const list of buckets.values()){
    const start=unique
    for(const i of list){
      let slot=start
      for(;slot<unique;slot++){
        const j=first[slot]
        if(finish.array[i]===finish.array[j]&&stitchLength.array[i]===stitchLength.array[j]&&
           same3(p,i*3,j*3)&&same3(n,i*3,j*3)&&same3(c,i*3,j*3))break
      }
      if(slot===unique)first[unique++]=i
      indices[i]=slot
    }
  }
  // 0xffff is reserved by primitive restart. Preserve the original draw
  // order and only compact if the complete mesh (including indices) shrinks.
  const small=unique<=65535
  const attributes=Object.values(geometry.attributes)
  const bytesPerCorner=attributes.reduce((sum,a)=>sum+a.itemSize*a.array.BYTES_PER_ELEMENT,0)
  if((count-unique)*bytesPerCorner<=count*(small?2:4))return
  for(const attr of attributes){
    const src=attr.itemSize===3?words(attr):attr.array
    const compact=new src.constructor(unique*attr.itemSize)
    for(let i=0;i<unique;i++)for(let k=0;k<attr.itemSize;k++)
      compact[i*attr.itemSize+k]=src[first[i]*attr.itemSize+k]
    attr.array=new attr.array.constructor(compact.buffer)
    attr.count=unique
  }
  geometry.setIndex(new T.BufferAttribute(small?new Uint16Array(indices):indices,1))
}

// First-person inspection cabin. Aperture dimensions are in the same
// car-local (metres, +Z aft) system as directWindow() in visibility.js.
export function makeCabin(car, textures = null, highway = false, trimGeometry = null) {
  const group=new T.Group()
  group.name='Driver sight lines'
  const {w,l,h}=car
  const {rear,end,sill,crown,half,headX,headY,headZ,headRise,headHalf,rim,rimY,tailY}=rearOpening(car)
  const base=.61*h,back=(car.suv?.412:.354)*l
  const width=y=>sideWidth(car,y)
  const windshield=y=>pillarDepth(car,y)
  const shoulder=.046*l
  let points=[],colors=[],finishes=[],lengths=[]
  const palette=new Map()
  function vertex(p,color,finish,s) {
    if(!palette.has(color))palette.set(color,new T.Color(color).toArray())
    points.push(...p); colors.push(...palette.get(color));finishes.push(finish)
    lengths.push(Math.round(s*1e4))
  }
  function quad(a,b,c,d,left,right=left,finish=0,s=0,t=0) {
    if(trimGeometry)return
    vertex(a,left,finish,s);vertex(b,right,finish,s);vertex(c,right,finish,t)
    vertex(a,left,finish,s);vertex(c,right,finish,t);vertex(d,left,finish,t)
  }
  function edge(a,b,color) {return [a,b,color]}
  function across(y,z,x,color) {return edge([-x,y,z],[x,y,z],color)}
  function roll(lines) {
    for(let i=1;i<lines.length;i++) {
      const [a,b,x]=lines[i-1],[c,d,y]=lines[i]
      quad(a,c,d,b,x,y)
    }
  }
  function box(x,y,z,W,H,D,face,top=face,side=face){
    const p=(a,b,c)=>[x+a*W/2,y+b*H/2,z+c*D/2]
    for(const s of [-1,1]){
      quad(p(-1,-1,s),p(-1,1,s),p(1,1,s),p(1,-1,s),face,top)
      quad(p(s,-1,-1),p(s,-1,1),p(s,1,1),p(s,1,-1),side)
      quad(p(-1,s,-1),p(-1,s,1),p(1,s,1),p(1,s,-1),s===1?top:side)
    }
  }
  const dmi=car.id==='sealdmi',black=0x080a0c,seal=0x14181e,vinyl=dmi?0x8d5654:0x282c31
  const fw=-.192*l,ft=windshield(crown)
  const zones=[]
  const zone=(...args)=>zones.push(controlZone(...args))
  addTrim({car,base,back,crown,shoulder,width,fw,ft,rear,quad,zone})
  // The rear window stop, parcel shelf and seat tops share the rear
  // opening dimensions of the centre mirror pass.
  // Close the rear aperture at its edges. Keep the visible trim on the
  // near side and seal the gap between the roof and the back glass.
  for(const side of [-1,1]){
    const x=side*half,outer=side*width(sill)
    quad([x,sill,rear],[outer,sill,rear],[side*width(crown),crown,rear],[x,crown,rear],seal)
  }
  quad([-width(crown),crown,rear],[width(crown),crown,rear],[width(crown),h,rear],[-width(crown),h,rear],seal)
  roll([
    across(.18*h,rear-.40,.51*w,black),
    across(sill-.018,rear-.40,width(sill),0x202327),
    across(sill,rear-.37,width(sill),0x3b4046),
    across(sill,rear-.26,width(sill),0x2b3036),
    across(sill,rear,width(sill),0x16191e),
    ...rim?[across(sill+.018,rim-.132,.386*w,0x2c2626),
      across(rimY-.008,rim-.041,.369*w,0x191b21),across(rimY,rim,.353*w,0x17181c)]:[],
    across(tailY??sill,end,.43*w,0x34393f)
  ])
  // The middle headrest is in its lowered detent, below the parcel shelf.
  restraint(quad,0,sill-.076,headZ-.054,.061*w,.068,.047,vinyl,true,dmi)
  for(const s of [-1,1]){
    restraint(quad,s*headX,headY,headZ,headHalf,headRise,.075,vinyl,true,dmi)
    const post=(dz,dx,color)=>edge([s*(width(base)+dx),base,dz],[s*(width(crown)+dx),crown,dz],color)
    for(const [z,half] of [[shoulder,.055],[.235*l,.028]]){
      roll([post(z-half,0,black),post(z-half+.008,-.002,0x161a1e),
        post(z-half+.017,-.009,0x44494f),post(z+.001,-.009,0x33373c),
        post(z+half-.01,-.006,0x23262a),post(z+half,0,black)])
    }
    // Rear quarter panels curve smoothly into the back glass.
    const rim=(x,z,color)=>edge([x,base,z],[x,crown,z],color)
    roll([post(back-.10*l,0,black),post(back-.10*l+.013,0,0x31363b),
      post(back-.08*l,-.009,0x52575d),post(back-.04*l,-.023,0x40454c),
      rim(s*.347*w,rear-.022,0x3e4246),rim(s*half,rear,black)])
  }
  function finish(mat,trimmed=false){
    const geo=trimGeometry??new T.BufferGeometry()
    if(!trimGeometry){
      geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      if(trimmed){
        const buckets=new Map()
        geo.setAttribute('normal',new T.BufferAttribute(computeCreaseNormals(points,buckets),3))
        geo.setAttribute('finish',new T.Uint8BufferAttribute(finishes,1))
        geo.setAttribute('stitchLength',new T.Uint16BufferAttribute(lengths,1))
        if(textures?.interior)indexTrim(geo,buckets)
      }
    }
    trimGeometry=null
    const mesh=new T.Mesh(geo,mat)
    group.add(mesh)
    points=[];colors=[];finishes=[];lengths=[]
    return mesh
  }
  // Seal the lower footwell, door gaps and B post base behind the trim.
  box(0,.06,0,w,.08,l,black)
  for(const s of [-1,1]){
    box(s*width(base),.31*h,shoulder,.038,.61*h,.071,black)
    box(s*width(base),.63*h,shoulder,.066,.035*h,.065,0x171b20)
  }
  // The visibility model ends here. Preserve its exact prefix when
  // render-only footwell detail is appended and the vertices are indexed.
  const sightCount=points.length/3
  if(highway||textures?.interior){
    // The driver's lower mat and articulated pedals come from driver-lap.
    // A second rug here would hide the heels under a solid 20 cm floor.
    for(const side of [1]){
      const x=side*w*.233
      box(x,.146,-.305,.332*w,.079,.835,0x141517,0x25272a)
      box(x,.189,-.36,.294*w,.018,.607,0x0f1113,0x191c20)
      for(let j=-3;j<=3;j++)box(x+j*.058,.199,-.36,.003,.002,.582,0x2b2d2f)
    }
    box(-.012,base-.102,fw+.265,.16,.108,.064,0x14181e,0x22252a)
    box(0,base-.173,fw+.287,.323,.034,.054,0x16181a,0x272b31)
    for(let j=-1;j<2;j++){
      box(0,base-.174+j*.009,fw+.314,.307,.003,.006,0x2b2c2f,0x484d52)
    }
  }
  const trim=trimMaterial(car, textures, highway||!!textures?.interior)
  const batched=finish(trim,true)
  if(sightCount)batched.geometry.userData.sightCount=sightCount
  if(zones.length)batched.userData.controlAt=p=>{for(const f of zones){const hit=f(p);if(hit)return hit}return null}
  if(car.id==='sealdmi'&&textures?.interior){
    // Like the other transparent panes these are render-only. The opaque
    // cross member and frame are part of the direct visibility geometry.
    const tint=new T.MeshBasicMaterial({color:0x162529,transparent:true,opacity:.49,
      depthWrite:false,side:T.DoubleSide})
    for(const [a,b] of sealPanes){
      const panel=new T.Mesh(new T.PlaneGeometry(1.071,(b-a)*l-.03),tint)
      panel.position.set(0,crown+.05,.5*(a+b)*l)
      panel.rotation.x=Math.PI*.5
      panel.name='Panoramic glass'
      group.add(panel)
    }
  }
  addPassengerSeat(car,quad)
  finish(trim,true).name='Passenger backrest'
  const hood=new T.Mesh(bonnetGeometry(car,base,fw),bonnetMaterial(car))
  hood.name='Bonnet'
  group.add(hood)
  return group
}
