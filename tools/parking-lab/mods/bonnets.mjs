// Sample opaque bonnet heights from the same exterior triangles as the
// street view. Resolve the leading lip and the windscreen wiper recess.
// Run with Node 24+ from tools/parking-lab after rebuilding the models.
import {registerHooks} from 'node:module'
import {readFileSync,writeFileSync} from 'node:fs'
import {fleet,credits,drivable} from '../src/vehicles/fleet.js'
const lib=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const q=next(id==='three'?lib:id,ctx)
  if(id==='three'||ctx.parentURL===lib)q.format='module'
  return q
}})
const {makeCar}=await import('../src/vehicles/cars.js')
const {registerMesh}=await import('../src/vehicles/mod-mesh.js')
hooks.deregister()
for(const id of Object.keys(credits)){
  const bytes=readFileSync(new URL('./'+id+'.bin',import.meta.url))
  registerMesh(id,Uint8Array.from(bytes).buffer)
}
// Take the upper envelope of the exterior at an evenly spaced set of
// metres across the bonnet. Store only the symmetrical half. Missing
// samples close at the bumper or at the wheel arch, below the sight ray.
const nx=50,zEnd=.219
// More rows where the rolled leading edge changes slope rapidly.
const stations=[...new Set([...Array.from({length:73},(_,i)=>.5-i*(.5-.23)/72),
  ...Array.from({length:20},(_,i)=>.475-i*.001),.43,
  ...Array.from({length:52},(_,i)=>zEnd+i*.001)].map(v=>+v.toFixed(7)))].sort((a,b)=>b-a)
const nz=stations.length-1
const grids={}
function bake(c){
  const mesh=makeCar(c).userData.sprung[0].geometry
  const pos=mesh.attributes.position,idx=mesh.index
  const get=i=>{
    const n=idx?idx.getX(i):i
    return [pos.getX(n)/(.5*c.w)*nx,pos.getZ(n)/c.l,pos.getY(n)/c.h]
  }
  const grid=Array.from({length:nz+1},()=>Array(nx+1).fill(0))
  for(let k=0;k<(idx?.count??pos.count);k+=3){
    const material=mesh.attributes.surface.getX(idx?idx.getX(k):k)
    // The DM-i has separate wiper blades and a continuous ceramic frit.
    // Capture those faces directly in bonnet.js, outside the painted grid.
    if(material===2||c.id==='sealdmi'&&material!==1)continue
    const [x,z,h]=get(k),[xx,zz,hh]=get(k+1),[xxx,zzz,hhh]=get(k+2)
    if(Math.max(h,hh,hhh)<.32||Math.min(z,zz,zzz)>-zEnd||Math.min(x,xx,xxx)>0)continue
    const det=(xx-x)*(zzz-z)-(xxx-x)*(zz-z)
    if(Math.abs(det)<1e-7)continue
    const i0=Math.max(-nx,Math.floor(Math.min(x,xx,xxx))),i1=Math.min(0,Math.ceil(Math.max(x,xx,xxx)))
    const j0=stations.findIndex(v=>-v>=Math.min(z,zz,zzz)-1e-7),
      j1=stations.findLastIndex(v=>-v<=Math.max(z,zz,zzz)+1e-7)
    if(j0<0||j1<j0)continue
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const a=((i-x)*(zzz-z)-(xxx-x)*(-stations[j]-z))/det,b=((xx-x)*(-stations[j]-z)-(i-x)*(zz-z))/det
      if(a<-.000001||b<-.000001||a+b>1.000001)continue
      const v=h+a*(hh-h)+b*(hhh-h)
      if(v<.704)grid[j][-i]=Math.max(grid[j][-i],v)
    }
  }
  for(let j=0;j<=nz;j++){
    for(let i=0;i<=nx;i++){
      const q=grid[j][i]
      // Small holes between panels are filled only between solid samples.
      const d=Math.min(grid[j][i-1]||0,grid[j][i+1]||0)
      const e=Math.min(grid[j-1]?.[i]||0,grid[j+1]?.[i]||0)
      grid[j][i]=Math.max(q,d,e,.26)
    }
  }
  // The input sheet is measured at 1/10,000 of a body height. Keep the
  // data separate from texture sampling and independent of the user's GPU.
  const data=Buffer.alloc(grid.length*grid[0].length*2)
  grid.flat().forEach((v,i)=>data.writeUInt16LE(Math.round(v*1e4),i*2))
  grids[c.id]=data.toString('base64')
  if(process.argv.includes('--inspect'))for(let j=0;j<=nz;j+=4)console.log(c.id,j,(-stations[j]*c.l).toFixed(2),
    ...[0,11,21,31,41,44,48].map(i=>(grid[j][i]*c.h).toFixed(3)))
}
for(const c of fleet)if(drivable(c))bake(c)
writeFileSync(new URL('../src/cockpit/bonnet-tables.js',import.meta.url),'// Derived from the exterior meshes by mods/bonnets.mjs.\nexport const nx='+nx+',nz='+nz+',stations='+JSON.stringify(stations)+'\nexport const grids='+JSON.stringify(grids)+'\n')
