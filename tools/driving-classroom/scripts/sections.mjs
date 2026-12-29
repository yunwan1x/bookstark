// Cache common-height support pairs. A candidate is in the moving part
// and the fixed part at the same elevation. These pairs can be reused
// when steering, moving a car, or altering a parked vehicle's orientation.
import fs from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {stop,sparePier} from './scene/garage.mjs'
import {group} from './scene/kit.mjs'
import {treadProfile} from './scene/vehicle.mjs'
import {cars} from '../src/model/vehicle.js'
import {write,tool,production,vehiclePack} from './dirs.mjs'
const geometry=group(null,'WheelStop')
stop(geometry,0,0)
geometry.updateMatrixWorld(true)
const precision=100000,steps=process.env.BEARINGS?Number(process.env.BEARINGS):96
const angles=Array.from({length:steps},(_,j)=>[Math.cos(2*Math.PI*j/steps),Math.sin(2*Math.PI*j/steps)])
function best(points,[a,b]){
  let score=-Infinity,which
  for(const p of points){
    const s=a*p[0]+b*p[1]
    if(s>score){score=s;which=p}
  }
  return {score,which}
}
// Record indexed triangles once, in the reference frame of their rigid
// owner. Do not mix ground projections of parts at different heights.
function mesh(owner,filter=()=>true,z=0){
  owner.updateWorldMatrix(true,true)
  const faces=[],levels=new Set(),bounds=[[Infinity,-Infinity],[Infinity,-Infinity],[Infinity,-Infinity]]
  owner.traverse(o=>{
    if(!o.isMesh)return
    const geo=o.geometry.clone().applyMatrix4(o.matrixWorld)
    const p=geo.attributes.position,index=geo.index?.array||Array.from({length:p.count},(_,j)=>j)
    const v=Array.from({length:p.count},(_,j)=>[p.getX(j),p.getY(j),p.getZ(j)+z])
    for(let k=0;k<index.length;k+=3){
      const tri=[v[index[k]],v[index[k+1]],v[index[k+2]]]
      if(!filter(tri,o))continue
      for(const q of tri){
        levels.add(q[1])
        for(let j=0;j<3;j++){
          bounds[j][0]=Math.min(q[j],bounds[j][0])
          bounds[j][1]=Math.max(q[j],bounds[j][1])
        }
      }
      faces.push(tri)
    }
  })
  return {levels,bounds,faces}
}
function cut({faces},h){
  const points=[]
  for(const t of faces)for(let j=0;j<3;j++){
    const a=t[j],b=t[(j+1)%3]
    if(Math.abs(a[1]-h)<1e-7)points.push([a[0],a[2]])
    if((a[1]-h)*(b[1]-h)>=0)continue
    const u=(h-a[1])/(b[1]-a[1])
    points.push([a[0]+u*(b[0]-a[0]),a[2]+u*(b[2]-a[2])])
  }
  return points
}
const tireSamples=treadProfile.flatMap(([r,x],j)=>{
  const [rr,xx]=treadProfile[j+1]||[r,x]
  const n=Math.max(1,Math.ceil(Math.abs(r-rr)/.001))
  return Array.from({length:n},(_,k)=>[r+(rr-r)*k/n,x+(xx-x)*k/n])
})
function tire(h){
  const out=[]
  // The circular chord is nonlinear even along a straight generator on
  // the sidewall. Resolve that curvature before taking support points.
  for(const [r,x] of tireSamples)if(r>=cars.b17.radius-h){
    const z=Math.sqrt(r*r-(cars.b17.radius-h)**2)
    out.push([x,z],[x,-z])
  }
  return out
}
function layers(fixed,moving){
  const [bottom,top]=fixed.bounds[1]
  // The rounded crown of each block is 21 mm deep. The cylindrical
  // sections beneath cannot extend further towards an approaching tyre.
  const min=Math.max(bottom,moving?.bounds[1][0]??(top-.024))
  const max=Math.min(top,moving?.bounds[1][1]??top)
  const levels=new Set([...fixed.levels,...(moving?.levels||[])])
  for(let h=min;h<max;h+=moving?.001:.0006)levels.add(h)
  const result=[]
  for(const h of levels){
    if(h<min-1e-6||h>max+1e-6)continue
    const a=moving?cut(moving,h):tire(h)
    const b=cut(fixed,h)
    if(a.length&&b.length)result.push({h,a:angles.map(v=>best(a,v)),b:angles.map(v=>best(b,v))})
  }
  return result
}
function bake(fixed,moving){
  const pool=layers(fixed,moving)
  if(!pool.length)throw Error('No common elevation')
  const pairs=new Map()
  for(let a=0;a<steps;a++)for(let b=0;b<steps;b++){
    let score=-Infinity,chosen
    for(const layer of pool){
      const value=layer.b[a].score+layer.a[b].score
      if(value>score){score=value;chosen=layer}
    }
    const point=[...chosen.a[b].which,...chosen.b[a].which,chosen.h]
    const v=point.map(x=>Math.round(x*precision))
    pairs.set(v.join(','),v)
  }
  console.log('profile',moving?'mirror':'tyre',fixed.faces.length,'faces',pool.length,'levels',pairs.size,'pairs')
  return [...pairs.values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]||a[3]-b[3])
}
if(process.argv.includes('--posts')){
  const buffer=fs.readFileSync(production+'/'+vehiclePack+'/vehicles.glb')
  const {scene}=await new GLTFLoader().parseAsync(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength),'')
  const pier=sparePier()
  // The guard only reaches the bottom lip of the housing. Keep its
  // projection distinct from the concrete through the glass centre.
  const post=mesh(pier,t=>t.some(([,y])=>y>1.28)&&t.some(([,y])=>y<1.12))
  // Never fill the space between two raised bolt heads or the gap
  // between a head and the bevel of a corner guard.
  const lower=(t,o)=>t.every(([,y])=>y<1.08)&&t.some(([,y])=>y>.98)
  const foot=mesh(pier,(t,o)=>o.material.name==='Rail'&&lower(t,o))
  const bolts=[]
  for(const x of [-1,1])for(const z of [-1,1]){
    bolts.push(mesh(pier,(t,o)=>o.material.name==='Steel'&&lower(t,o)&&t.every(p=>p[0]*x>0&&p[2]*z>0)))
  }
  const houses={}
  for(const side of ['right','left']){
    const units=[scene.getObjectByName('Casing_'+side),scene.getObjectByName('Rim_'+side)]
    const faces=units.map(item=>mesh(item))
    houses[side]=[post,foot,...bolts].flatMap(f=>faces.filter(m=>m.bounds[1][0]<f.bounds[1][1]).map(m=>bake(f,m)))
  }
  write(tool+'/src/model/pier-profiles.js','// Same-height pairs in 10 µm units. Rebuild with node scripts/sections.mjs --posts\nexport const housing='+JSON.stringify(houses)+'\n')
  process.exit(0)
}
const profiles=geometry.children.map(part=>bake(mesh(part)))
const buffer=fs.readFileSync(production+'/mobile/vehicles.glb')
const {scene}=await new GLTFLoader().parseAsync(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength),'')
const byName=id=>scene.getObjectByName(id)
const cases={}
for(const [model,side] of [['golf','right'],['b17','left']]){
  const c=cars[model],sign=side==='right'?-1:1
  // The projected pair is limited to the two facing housings, not the
  // mirrors on the far side of either vehicle or the top of the door.
  const fixed=mesh(byName(model==='b17'?'Sedan':'Golf'),
    t=>t.every(([x,y,z])=>sign*x>.825&&y>.896&&y<1.25&&z< -.18&&z> -1.32)&&
      t.some(([x])=>sign*x>.882),(c.wb+c.front-c.rear)/2)
  console.log(model,side,JSON.stringify({fixed:fixed.bounds}))
  const pieces=[...byName('Casing_'+side).children,byName('Rim_'+side)]
  cases[model]=pieces.map(part=>bake(fixed,mesh(part)))
}
const doc='// Generated with node scripts/sections.mjs. 10 µm units. Moving x,z then fixed x,z and shared height.\n'
write(tool+'/src/model/block-profiles.js',doc+'export const profiles=[\n'+profiles.map(poly=>'  '+JSON.stringify(poly)).join(',\n')+'\n]\n')
write(tool+'/src/model/mirror-profiles.js',doc+'export const cases='+JSON.stringify(cases)+'\n')
