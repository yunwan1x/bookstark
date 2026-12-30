import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {dmiProfile,dmiShuts,dmiShutHalf} from '../src/vehicles/sealdmi-panels.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(s,c,next){
  const r=next(s==='three'?vendor:s,c)
  if(s==='three'||c.parentURL===vendor)r.format='module'
  return r
}})
const {cnBody}=await import('../src/vehicles/cn-shell.js')
hook.deregister()

test('DM-i door joints cover both sides from shoulder to sill without tagging other rubber',()=>{
  const car=fleet.find(c=>c.id==='sealdmi')
  const g=cnBody(car,car.tireRadius)
  const {position:p,surface:k,uv}=g.attributes
  // In the normalised coordinates the derivative of z(y) has to be
  // rescaled to metres before measuring the local perpendicular gap.
  const paths=dmiShuts.map(path=>{
    const [z,y]=path[0]
    assert.equal(y,dmiProfile(z,1,1)[1])
    return path.map(([u,v])=>[u*car.l,v*car.h])
  })
  const extent=[paths.map(()=>[]),paths.map(()=>[])]
  for(let j=0;j<p.count;j+=3){
    if(k.getX(j)!==6)continue
    const marked=[j,j+1,j+2].filter(i=>uv.getX(i)===1&&uv.getY(i)===1)
    if(!marked.length)continue
    assert.equal(marked.length,3)
    for(const i of marked){
      const x=p.getX(i),z=p.getZ(i),y=p.getY(i)
      const which=z<-.10*car.l?0:z<.10*car.l?1:2
      const path=paths[which]
      assert.ok(Math.abs(x)>.4*car.w)
      const gap=Math.min(...path.slice(1).map(([a,b],n)=>{
        const [c,d]=path[n],dz=a-c,dy=b-d
        assert.ok(dy<0)
        const t=Math.min(1,Math.max(0,((z-c)*dz+(y-d)*dy)/(dz*dz+dy*dy)))
        return Math.hypot(z-c-t*dz,y-d-t*dy)
      }))
      // At the sharp turn near the rear shoulder, the bevel is offset
      // along the angle bisector. Its projection on either leg is shorter.
      const atKnot=path.some(([u,v])=>Math.abs(Math.hypot(z-u,y-v)-dmiShutHalf)<1e-6)
      assert.ok(atKnot||Math.abs(gap-dmiShutHalf)<1e-4,`joint edge ${gap} m from centre`)
      extent[+(x>0)][which].push(y)
    }
  }
  for(const side of extent)side.forEach((ys,j)=>{
    ys.sort((a,b)=>b-a)
    assert.ok(Math.abs(ys[0]-paths[j][0][1])<.003)
    assert.ok(Math.abs(ys.at(-1)-paths[j].at(-1)[1])<.003)
    for(let i=1;i<ys.length;i++)assert.ok(ys[i-1]-ys[i]<.006)
  })
  g.dispose()
})

// Trace the actual painted body and handle triangles from outside the door.
test('2023 DM-i 四个门把手有独立车身色表面、细下缝及上挑的后端',()=>{
  const car=fleet.find(c=>c.id==='sealdmi')
  const g=cnBody(car,car.tireRadius)
  const {position:p,surface:k}=g.attributes
  for(const side of [-1,1])for(const [z0,y0,y1] of [[-.0448,.846,.924],[1.001,.877,.962]]){
    const triangles=[]
    for(let j=0;j<p.count;j+=3){
      const pts=[0,1,2].map(i=>[p.getZ(j+i),p.getY(j+i),side*p.getX(j+i)])
      if(pts.some(a=>a[2]<.78)||
        pts.every(a=>a[0]<z0-.12)||pts.every(a=>a[0]>z0+.12)||
        pts.every(a=>a[1]<y0)||pts.every(a=>a[1]>y1))continue
      triangles.push([k.getX(j),pts])
    }
    function hits(z,y){
      const h=[]
      for(const [kind,[[a,b,x],[c,d,s],[e,f,t]]] of triangles){
        if(z<Math.min(a,c,e)||z>Math.max(a,c,e)||y<Math.min(b,d,f)||y>Math.max(b,d,f))continue
        const det=(c-a)*(f-b)-(e-a)*(d-b)
        if(Math.abs(det)<1e-12)continue
        const u=((z-a)*(f-b)-(e-a)*(y-b))/det,v=((c-a)*(y-b)-(z-a)*(d-b))/det
        if(u>=0&&v>=0&&u+v<=1)h.push({kind,x:x+u*(s-x)+v*(t-x)})
      }
      return h.sort((a,b)=>b.x-a.x)
    }
    function reveal(z){
      const dark=[]
      for(let y=y0;y<y1;y+=.0005)if(hits(z,y)[0]?.kind===15)dark.push(y)
      assert.ok(dark.length>0,'the lower reveal must be visible')
      return {lo:dark[0],hi:dark.at(-1),size:dark.length*.0005}
    }
    const center=reveal(z0+.003), nose=reveal(z0-.111), tail=reveal(z0+.113)
    assert.ok(center.size>=.009&&center.size<=.017,'narrow lower shadow, not a full black insert')
    assert.ok(tail.lo-center.lo>=.016&&nose.lo-center.lo<.014,'rear return rises more than the front')
    const face=hits(z0+.003,center.hi+.005).filter(x=>x.kind===1)
    assert.ok(face.length>=2,'painted handle face lies above the painted door panel')
    const raised=face[0].x-face.at(-1).x
    assert.ok(raised>.001&&raised<.006,'shallow flush handle shell, not a projecting grip')
  }
  g.dispose()
})
