// Bake a convex support envelope in millimetres from the same render meshes.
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
// Tangent half-spaces retain round corners. X is symmetric. Skip the mirror
// tips here as the mobile glass, housing and stalk have separate contacts.
const angles=[0,4,11,20,32,45,59,72,82,88,90,92,98,108,121,135,148,160,169,176,180]
const axes=angles.map(a=>[Math.sin(a*Math.PI/180),-Math.cos(a*Math.PI/180)])
function contour(car,model,height){
  const supports=axes.map(()=>-Infinity)
  function extend(x,z){
    x=Math.min(Math.abs(x),car.w*.5)
    for(let i=0;i<axes.length;i++)supports[i]=Math.max(supports[i],axes[i][0]*x+axes[i][1]*z)
  }
  for(const m of model.userData.sprung){
    const a=m.geometry.attributes.position,b=m.geometry.index
    const at=i=>b?b.getX(i):i,n=b?.count??a.count
    for(let i=0;i<n;i+=3)for(let j=0;j<3;j++){
      const u=at(i+j),v=at(i+(j+1)%3)
      const x=a.getX(u),y=a.getY(u),z=a.getZ(u)
      if(y<=height)extend(x,z)
      if(y<height&&a.getY(v)>height||y>height&&a.getY(v)<height){
        const f=(height-y)/(a.getY(v)-y)
        extend(x+f*(a.getX(v)-x),z+f*(a.getZ(v)-z))
      }
    }
  }
  if(!Number.isFinite(height)){
    // The straight sidewall can be proud of the wing on a diagonal,
    // notably just behind the Golf rear axle. Wheel vertices live in
    // wheel space. Include their offset and handedness in the car frame.
    // Low kerbs still use separate tyre chords at the kerb's own height.
    for(const key of ['left','right','rearLeft','rearRight']){
      const m=model.userData[key],a=m.geometry.attributes.position
      for(let i=0;i<a.count;i++){
        extend(m.position.x+m.scale.x*a.getX(i),m.position.z+m.scale.z*a.getZ(i))
      }
    }
    extend(0,car.l/2);extend(0,-car.l/2);extend(car.w/2,0)
  }
  return supports.map(s=>Math.ceil(s*1000-1e-4))
}
const shape={}
for(const c of fleet){
  const model=makeCar(c)
  shape[c.id]={dims:[c.l,c.w,c.h],body:contour(c,model,Infinity)}
  if(drivable(c)){
    // Contact at the height of a street kerb currently uses tyre chords.
    // A lower body would need its own 120 mm section in the solver.
    if(contour(c,model,.12).some(Number.isFinite))throw Error(c.id+' body reaches 120 mm kerb')
    for(const h of [128,160,180]){
      const support=contour(c,model,h/1000)
      if(support.every(Number.isFinite))shape[c.id][h]=support
    }
  }
}
const code=['// Generated from the 3D meshes by mods/envelopes.mjs. Distances in mm.',
 'export const directions='+JSON.stringify(angles),'export const profiles={',
 ...Object.entries(shape).map(([id,v])=>'  '+id+':'+JSON.stringify(v)+','),'}',''].join('\n')
writeFileSync(new URL('../src/vehicles/vehicle-sections.js',import.meta.url),code)
