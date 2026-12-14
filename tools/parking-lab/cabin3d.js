import {addTrim,addPassengerSeat,trimMaterial} from './cabin-detail.js'
import {bonnetMaterial} from './cars.js'
import {rearOpening} from './rear-opening.js'
import * as T from 'three'

// Compute crease-aware smooth vertex normals on unindexed cabin geometry:
// smooths curved bolsters, headrests, armrests & handles while preserving crisp panel seams.
function computeCreaseNormals(positions, creaseCos = 0.42) {
  const nVerts = positions.length / 3
  const faceNormals = new Float32Array(positions.length)
  const buckets = new Map()
  const keyOf = (x, y, z) => `${Math.round(x * 2000)},${Math.round(y * 2000)},${Math.round(z * 2000)}`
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
  for (let i = 0; i < nVerts; i++) {
    const o = i * 3
    const fnx = faceNormals[o], fny = faceNormals[o + 1], fnz = faceNormals[o + 2]
    const list = buckets.get(keyOf(positions[o], positions[o + 1], positions[o + 2]))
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

// First-person inspection cabin. Aperture dimensions are in the same
// car-local (metres, +Z aft) system as directWindow() in visibility.js.
export function makeCabin(car, textures = null) {
  const group=new T.Group()
  group.name='Driver sight lines'
  const {w,l,h}=car
  const {rear,end,sill,crown,half,headX,headY,headRise,headHalf}=rearOpening(car)
  const base=.61*h,back=(car.suv?.412:.354)*l
  const width=y=>w*(.45-.08*(y/h-.61)/.35)
  const windshield=y=>l*(-.192+.14*(y/h-.61)/.35)
  const shoulder=.046*l
  let points=[],colors=[],finishes=[]
  const palette=new Map()
  function vertex(p,color,finish) {
    if(!palette.has(color))palette.set(color,new T.Color(color).toArray())
    points.push(...p); colors.push(...palette.get(color));finishes.push(finish)
  }
  function quad(a,b,c,d,left,right=left,finish=0) {
    vertex(a,left,finish);vertex(b,right,finish);vertex(c,right,finish)
    vertex(a,left,finish);vertex(c,right,finish);vertex(d,left,finish)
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
  const black=0x080a0c,seal=0x14181e,vinyl=0x282c31
  const fw=windshield(base),ft=windshield(crown)
  addTrim({car,base,back,crown,shoulder,width,fw,ft,rear,quad})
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
    across(sill,end,.43*w,0x34393f)
  ])
  for(const s of [-1,1]){
    const cx=s*headX,y=headY,head=rear-.02
    // Smoothly rounded sculpted rear headrests with stitched bolsters.
    const cap=[
      [-.12,-.030,seal],[-.116,-.052,0x2a2e34],[-.108,-.068,0x31363c],
      [-.096,-.078,0x272a2f],[-.082,-.085,0x363b42],[-.045,-.090,0x30353b],
      [0,-.092,0x2d3238],[.045,-.090,0x30353b],[.082,-.085,0x363b42],
      [.096,-.078,0x272a2f],[.108,-.068,0x31363c],[.116,-.052,0x2a2e34],[.12,-.030,seal]
    ]
    const zh=(x,d)=>[cx+x,y+headRise-.020*(x/headHalf)**4,head+d]
    roll(cap.map(([x,d,k])=>edge([cx+x,y-.093,head+d],zh(x,d),k)))
    roll(cap.map(([x,d])=>edge(zh(x,d),zh(x,.027),0x3d4248)))
    for(const sign of [-1,1]){
      const q=cx+sign*.12
      quad([q,y-.093,head-.030],zh(sign*.12,-.030),zh(sign*.12,.027),[q,y-.093,head+.027],seal,vinyl)
    }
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
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    if(trimmed){
      geo.setAttribute('normal',new T.Float32BufferAttribute(computeCreaseNormals(points),3))
      geo.setAttribute('finish',new T.Uint8BufferAttribute(finishes,1))
    }
    const mesh=new T.Mesh(geo,mat)
    group.add(mesh)
    points=[];colors=[];finishes=[]
    return mesh
  }
  // Seal the lower footwell, door gaps and B post base behind the trim.
  box(0,.06,0,w,.08,l,black)
  for(const s of [-1,1]){
    box(s*width(base),.31*h,shoulder,.038,.61*h,.071,black)
    box(s*width(base),.63*h,shoulder,.066,.035*h,.065,0x171b20)
  }
  const trim=trimMaterial(car, textures)
  finish(trim,true)
  addPassengerSeat(car,quad)
  finish(trim,true).name='Passenger backrest'
  // Realistic sculpted low-slope aerodynamic bonnet with twin curved front fender
  // shoulders & low center valley (matching real Xiaomi SU7 / modern sedan cockpit view!).
  // At driver's sightline u≈0.42, front nose sits strictly at 0.49*h and rises gently
  // below the grazing sight ray so 3D mesh & visibility.js blind spot agree exactly.
  const bPos=[],bCol=[],bIdx=[]
  const NU=32,NZ=10
  for(let iz=0;iz<=NZ;iz++){
    const tz=iz/NZ
    const z=-l*.5+(fw+l*.5)*tz
    // Rounded aero front nose tapering smoothly to full fender width near the cowl
    const halfW=w*(.435+.050*Math.pow(tz,.45))
    const cowlShade=tz>.88?1.-(tz-.88)/.12*.84:1.
    for(let iu=0;iu<=NU;iu++){
      const s=iu/NU*2-1,u=Math.abs(s)
      const x=s*halfW
      // Low aerodynamic center valley sloping smoothly down toward nose (0.49*h at tz=0)
      const centerSlope=.49+.056*Math.pow(tz,1.35)
      // Iconic sculpted left/right wheel-arch fender shoulders arching smoothly over front wheels
      const fenderArch=.062*Math.exp(-(((u-.80)/.15)**2))*Math.sin(Math.pow(tz,.78)*Math.PI)
      // Gentle outer fender roll-down & soft central power-dome crown
      const centerCrown=.007*(1-u*u)*Math.sin(tz*Math.PI)
      const outerDrop=-.032*Math.pow(Math.max(0,(u-.85)/.15),2)
      const y=h*(centerSlope+fenderArch+centerCrown+outerDrop)
      bPos.push(x,y,z)
      const shade=(.94+.06*Math.cos(u*Math.PI))*cowlShade
      bCol.push(shade,shade,shade)
    }
  }
  for(let iz=0;iz<NZ;iz++){
    for(let iu=0;iu<NU;iu++){
      const a=iz*(NU+1)+iu,b=a+1,c=a+(NU+1),d=c+1
      bIdx.push(a,c,b,b,c,d)
    }
  }
  // Dark wiper-cowl skirt closing the rear edge cleanly to dash base
  const cowlBase=bPos.length/3
  for(let iu=0;iu<=NU;iu++){
    const s=iu/NU*2-1,u=Math.abs(s)
    const outerDrop=-.032*Math.pow(Math.max(0,(u-.85)/.15),2)
    bPos.push(s*w*.485,h*(.546+outerDrop),fw)
    bCol.push(0.01,0.01,0.01)
    bPos.push(s*width(base),base,fw)
    bCol.push(0.005,0.005,0.005)
  }
  for(let iu=0;iu<NU;iu++){
    const a=cowlBase+iu*2,b=a+1,c=a+2,d=a+3
    bIdx.push(a,b,c,c,b,d)
  }
  const bGeo=new T.BufferGeometry()
  bGeo.setAttribute('position',new T.Float32BufferAttribute(bPos,3))
  bGeo.setAttribute('color',new T.Float32BufferAttribute(bCol,3))
  bGeo.setIndex(bIdx)
  bGeo.computeVertexNormals()
  group.add(new T.Mesh(bGeo,bonnetMaterial(car)))
  return group
}
