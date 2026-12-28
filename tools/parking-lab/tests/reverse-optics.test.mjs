import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {reverseLenses} from '../src/vehicles/vehicle-optics.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,ctx,next){return next(name==='three'?vendor:name,ctx)}})
const {exteriorBody}=await import('../src/vehicles/cars.js')
hook.deregister()

// Intersect each vertical cut with the actual projected lamp triangles.
// A bounding box would incorrectly count the gaps in the SU7 as glass.
function rearGlass(car){
  const {index,attributes:{position:p,surface}}=exteriorBody(car).body
  const faces=[]
  for(let i=0;i<index.count;i+=3){
    const ids=[0,1,2].map(j=>index.getX(i+j))
    if(ids.every(k=>surface.getX(k)===5&&p.getZ(k)>.35*car.l&&p.getY(k)>.40*car.h))
      faces.push(ids.map(k=>[p.getX(k)/car.w,p.getY(k)/car.h]))
  }
  return x=>{
    const cuts=[]
    for(const tri of faces){
      const hit=[]
      tri.forEach(([a,b],i)=>{
        const [c,d]=tri[(i+1)%3]
        if((a<x)!==(c<x))hit.push(b+(d-b)*(x-a)/(c-a))
      })
      if(hit.length===2)cuts.push([Math.min(...hit),Math.max(...hit)])
    }
    return y=>cuts.some(([lo,hi])=>lo<=y&&y<=hi)
  }
}

for(const car of fleet.filter(v=>v.id in reverseLenses))test(car.id+' reverse prism remains between two red lens areas on both sides',()=>{
  const [x,y,w,h,slope]=reverseLenses[car.id]
  const glass=rearGlass(car)
  const su7=car.id==='su7'
  assert.ok(x+w<(su7?.300:.325)) // tailgate seam, before the amber blade
  for(const side of [-1,1])for(let i=-19;i<=19;i++){
    const dx=w*i/20,at=glass(side*(x+dx)),center=y+dx*slope
    for(const offset of [-.75,0,.75])
      assert.ok(at(center+h*offset),`missing prism face x=${x+dx}, offset=${offset}`)
    for(const guide of su7?[.555,.605]:[.580,.626]){
      assert.ok(at(guide))
      assert.ok(Math.abs(guide-center)>h*1.55,'white edge reaches red lens')
    }
  }
})
