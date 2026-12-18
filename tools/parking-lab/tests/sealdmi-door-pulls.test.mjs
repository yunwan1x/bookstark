import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(s,c,next){
  const r=next(s==='three'?vendor:s,c)
  if(s==='three'||c.parentURL===vendor)r.format='module'
  return r
}})
const {cnBody}=await import('../src/vehicles/cn-shell.js')
hook.deregister()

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
