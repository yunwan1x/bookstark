import * as T from 'three'
import {expandMesh} from './mesh-packet.mjs'
import {credits} from './fleet.js'
import {fitFrontLiners} from './front-liners.js'
const packed={}
export const localCars=new Map()
export function registerMesh(id,buffer){
  packed[id]=buffer
}
export function unpack(car){
  if(!credits[car.id])return
  let buffer=packed[car.id]
  if(!buffer){
    // Node geometry checks consume the very same packet as the offline
    // HTML. The browser build strips the filesystem branch at bundle time.
    if(import.meta.url&&typeof process!=='undefined'&&process.versions?.node){
      const bytes=process.getBuiltinModule('node:fs').readFileSync(new URL('../../mods/'+car.id+'.bin',import.meta.url))
      buffer=Uint8Array.from(bytes).buffer
    }else{
      const raw=atob(document.getElementById(car.id+'Body').textContent.trim())
      buffer=expandMesh(Uint8Array.from(raw,x=>x.charCodeAt(0)))
    }
    packed[car.id]=buffer
  }
  const {l,w,h,noHousing}=car
  const [n,count]=new Uint32Array(buffer,0,2)
  const omit=car.id==='golf'?new Uint8Array(n):null
  const size=n+(omit?32:0)
  const pos=new Float32Array(size*3),k=new Float32Array(size)
  const v=new Int16Array(buffer,8,n*4),f=new Uint16Array(buffer,8+n*8,count*3)
  let mirrorX=0,roof=0
  for(let i=0;i<n;i++){mirrorX=Math.max(mirrorX,Math.abs(v[i*4])/30000);roof=Math.max(roof,v[i*4+1])}
  for(let i=0;i<n;i++){
    const x=v[4*i]/3e4,y=v[4*i+1]/3e4,z=v[4*i+2]/3e4
    // Only the actual wing mirrors project beyond the specified body
    // width. Decimation can push door vertices a few mm outside the side
    // panel, which must not be interpreted as part of a mirror housing.
    const housing=y>.56&&y<.86&&z<-.088&&z>-.24
    const extension=housing?.1355*(Math.abs(x)-.5)/(mirrorX-.5):0
    pos[3*i]=Math.abs(x)>.5?Math.sign(x)*(w/2+extension):x*w
    pos[3*i+1]=y*h*30000/roof;pos[3*i+2]=z*l-Math.sign(z)*.016*Math.max(0,(Math.abs(z)-.464)/.036);k[i]=v[4*i+3]
    if(omit)omit[i]=sportTrim(x,y,z,k[i])
    // The two upper outboard projector shells extend to z/l = -.3688.
    // Cutting through them interpolates chrome (3) through lamp, plate
    // and grille IDs on the way to the clear lens (11).
    if(car.id==='su7'&&k[i]===3&&z<-.368&&Math.abs(x)>.2)k[i]=11
  }
  const mesh=new T.BufferGeometry()
  let used=n
  if(noHousing||omit){
    if(omit)keepConnectedPanels(f,omit)
    const idx=[]
    for(let i=0;i<f.length;i+=3){
      const a=f[i],b=f[i+1],c=f[i+2]
      if(omit?.[a])continue
      if(noHousing&&Math.abs((pos[a*3]+pos[b*3]+pos[c*3])/3)>w*.493&&pos[a*3+1]>.55*h&&pos[a*3+1]<.85*h)continue
      idx.push(a,b,c)
    }
    if(omit){
      // City LOD buckets every vertex, so exclude the discarded positions too.
      const ids=new Uint16Array(n)
      used=0
      for(let i=0;i<n;i++)if(!omit[i]){
        ids[i]=used
        pos.copyWithin(used*3,i*3,i*3+3)
        k[used++]=k[i]
      }
      for(let i=0;i<idx.length;i++)idx[i]=ids[idx[i]]
      closeValance(pos,k,idx,used,w,h,l)
      used+=32
    }
    mesh.setIndex(idx)
  }else mesh.setIndex(new T.BufferAttribute(f,1))
  mesh.setAttribute('position',new T.BufferAttribute(pos.subarray(0,used*3),3))
  mesh.setAttribute('surface',new T.BufferAttribute(k.subarray(0,used),1))
  fitFrontLiners(mesh,car)
  if(car.id==='su7')separateReturnEdges(mesh,car)
  mesh.computeVertexNormals()
  fairPanels(mesh,car)
  return mesh
}

// The reduced SU7 packet welds the upper deck, underside of the lip and
// vertical face of the boot at a few vertices. A broad, downward-facing
// triangle can then invert the reflection on the adjacent painted panel.
// Separate the normal groups without moving any corner or changing the
// shared mesh packet, which is also used by the mirror cutaway.
function separateReturnEdges(mesh,car){
  const {position:p,surface:k}=mesh.attributes,idx=mesh.index.array
  const affected=new Map(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
  const eligible=i=>k.getX(i)===1&&p.getZ(i)>.37*car.l&&p.getY(i)>.18*car.h
  for(let i=0;i<idx.length;i+=3){
    if(!eligible(idx[i])&&!eligible(idx[i+1])&&!eligible(idx[i+2]))continue
    a.fromBufferAttribute(p,idx[i])
    b.fromBufferAttribute(p,idx[i+1]).sub(a)
    c.fromBufferAttribute(p,idx[i+2]).sub(a)
    const area=b.cross(c).length()
    if(area<1e-10)continue
    const normal=b.clone().divideScalar(area)
    for(let j=i;j<i+3;j++)if(eligible(idx[j])){
      const key=idx[j]
      let row=affected.get(key)
      if(!row)affected.set(key,row=[])
      row.push({j,area,normal})
    }
  }
  const duplicate=[],index=idx.slice()
  for(const [i,row] of affected){
    // Seed each facing with its broadest facet. Slender fillets should
    // join a face instead of deciding which side is the visible panel.
    row.sort((x,y)=>y.area-x.area)
    const groups=[]
    for(const {j,normal,area} of row){
      let best,limit=.63
      // A 2 mm return tapering across the deck can be almost equidistant
      // from two normal groups. Prefer the one sharing its long edge, so
      // both ends agree and no thin diagonal reflection crosses the lid.
      let neighbour=-1
      if(area<.0006&&p.getY(i)>.61*car.h&&p.getZ(i)>.45*car.l){
        const first=j-j%3,u=idx[first+(j+1)%3],w=idx[first+(j+2)%3]
        a.fromBufferAttribute(p,i)
        const d=a.distanceToSquared(b.fromBufferAttribute(p,u))
        const e=a.distanceToSquared(c.fromBufferAttribute(p,w))
        if(Math.max(d,e)>12*area)neighbour=d>e?u:w
      }
      for(const group of groups){
        const dot=normal.dot(group.normal)
        if(dot<=.63)continue
        const f=group.first
        const shared=neighbour>=0&&(idx[f]===neighbour||idx[f+1]===neighbour||idx[f+2]===neighbour)
        const score=dot+(shared?.13:0)
        if(score>limit){best=group;limit=score}
      }
      if(!best){
        const vertex=groups.length?p.count+duplicate.push(i)-1:i
        groups.push(best={normal,vertex,first:j-j%3})
      }
      index[j]=best.vertex
    }
  }
  if(!duplicate.length)return
  for(const [key,attr] of Object.entries(mesh.attributes)){
    const size=attr.itemSize,values=new attr.array.constructor((attr.count+duplicate.length)*size)
    values.set(attr.array)
    for(const [j,i] of duplicate.entries())
      values.set(attr.array.subarray(i*size,(i+1)*size),(attr.count+j)*size)
    mesh.setAttribute(key,new T.BufferAttribute(values,size))
  }
  mesh.setIndex(new T.BufferAttribute(index,1))
}

// Long skinny triangles in the reduced shells can send a reflected tree
// across a whole door. Average only adjacent, similarly facing painted
// corners. Keep every position, crease, lamp, trim and glazing boundary.
function fairPanels(mesh,car){
  const {position:p,normal:n,surface:k}=mesh.attributes
  const idx=mesh.index.array,sum=new Float32Array(n.array.length)
  const a=new T.Vector3(),b=new T.Vector3(),v=new T.Vector3()
  // The Golf donor is sparse below the belt and the SU7 around the
  // trunk lid. Keep the original crease test through every iteration.
  const golf=car.id==='golf',fastback=car.id==='su7'
  const original=golf||fastback?n.clone():n
  const region=original===n?null:new Float32Array(n.count)
  if(region)for(let i=0;i<n.count;i++)if(k.getX(i)===1){
    const y=p.getY(i)/car.h,z=p.getZ(i)/car.l
    if(golf)region[i]=Number(y>=.143&&y<=.62)
    else if(y>.14&&y<.76&&z>.322)region[i]=Math.min(1,(z-.322)/.071)
  }
  function pass(local){
    for(let i=0;i<idx.length;i+=3){
      if(k.getX(idx[i])!==1)continue
      for(let j=0;j<3;j++){
        const u=idx[i+j],w=idx[i+(j+1)%3]
        if(local&&!region[u]&&!region[w])continue
        if(local&&golf&&Math.min(p.getY(u),p.getY(w))>.64*car.h)continue
        a.fromBufferAttribute(original,u);b.fromBufferAttribute(original,w)
        const facing=a.dot(b)
        if(facing<.90)continue
        v.fromBufferAttribute(p,u)
        const x=v.x-p.getX(w),y=v.y-p.getY(w),z=v.z-p.getZ(w)
        const d2=x*x+y*y+z*z
        const weight=(facing-.90)*10/(1+(local?19:46)*d2)
        if(local){a.fromBufferAttribute(n,u);b.fromBufferAttribute(n,w)}
        sum[u*3]+=weight*b.x;sum[u*3+1]+=weight*b.y;sum[u*3+2]+=weight*b.z
        sum[w*3]+=weight*a.x;sum[w*3+1]+=weight*a.y;sum[w*3+2]+=weight*a.z
      }
    }
    for(let i=0;i<n.count;i++)if(k.getX(i)===1){
      v.fromArray(sum,3*i)
      if(v.lengthSq()<1e-10)continue
      if(local&&!region[i])continue
      v.addScaledVector(a.fromBufferAttribute(n,i),local?2:6).normalize()
      if(local){
        // Limit drift near the rolled arch and bumper edges.
        a.fromBufferAttribute(original,i)
        if(v.dot(a)<.944)continue
        v.lerp(a,.10).normalize()
        if(region[i]<1)v.lerp(a.fromBufferAttribute(n,i),1-region[i]).normalize()
      }
      n.setXYZ(i,v.x,v.y,v.z)
    }
  }
  pass(false)
  if(region)for(let i=0;i<3;i++){
    sum.fill(0)
    pass(true)
  }
}

// The donor Golf wears GTI letters on the grille, hatch and wings, plus
// two exposed round outlets. Bounds are in the original packet coordinates.
function sportTrim(x,y,z,k){
  const side=Math.abs(x),badge=k===3||k===11
  return (badge&&x>-.032&&x<.035&&y>.499&&y<.520&&z>.479&&z<.481)
    ||((badge||k===15)&&x>.183&&x<.225&&y>.429&&y<.444&&z>-.478&&z<-.473)
    ||(badge&&side>.483&&side<.489&&y>.519&&y<.544&&z>-.237&&z<-.189)
    ||((k===1||k===15)&&side>.288&&side<.341&&y>.148&&y<.218&&z>.458&&z<.482)
}

// Accept only entire isolated pieces. Restore any candidate that shares
// vertices with the grille or the diffuser, including their interior faces.
function keepConnectedPanels(f,omit){
  let changed
  do{
    changed=false
    for(let i=0;i<f.length;i+=3){
      const a=f[i],b=f[i+1],c=f[i+2],count=omit[a]+omit[b]+omit[c]
      if(count===0||count===3)continue
      omit[a]=omit[b]=omit[c]=0
      changed=true
    }
  }while(changed)
}

// Extend the dark lower bumper across the two cutouts, following its
// rolled bottom edge and turning the outer ends back into the corners.
function closeValance(p,k,index,start,w,h,l){
  const xs=[.265,.284,.335,.367],ys=[.157,.18,.22,.24]
  const depths=[
    .462,.460,.454,.449,
    .471,.473,.465,.459,
    .478,.481,.475,.464,
    .479,.482,.476,.466
  ]
  for(const side of [-1,1]){
    for(let j=0;j<16;j++){
      const i=start+j,z=depths[j]
      p[3*i]=side*xs[j%4]*w
      p[3*i+1]=ys[j>>2]*h
      p[3*i+2]=z*l-.016*Math.max(0,(z-.464)/.036)
      k[i]=15
      if(j>=12||j%4===3)continue
      if(side>0)index.push(i,i+1,i+4,i+1,i+5,i+4)
      else index.push(i,i+4,i+1,i+1,i+4,i+5)
    }
    start+=16
  }
}
