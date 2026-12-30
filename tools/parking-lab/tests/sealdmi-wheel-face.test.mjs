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
const {roadWheel,wheelSpec,machinedArea}=await import('../src/vehicles/alloys.js')
hook.deregister()

// Sample the actual front-projected machined faces, not the construction
// table. Measure the ten fork arms separately from the five narrow blades.
test('2023 DM-i 五组轮辐：内段保留石墨色侧壁及开孔，车削亮面向外收细',()=>{
  const car=fleet.find(c=>c.id==='sealdmi'),spec=wheelSpec(car,car.tireRadius)
  const g=roadWheel(spec,.225),p=g.attributes.position,k=g.attributes.surface
  const scale=1/(spec.r*spec.lip),faces=[]
  for(let n=0;n<g.index.count;n+=3){
    const inds=[0,1,2].map(j=>g.index.getX(n+j))
    if(inds.some(i=>k.getX(i)!==19))continue
    const pts=inds.map(i=>[p.getY(i)*scale,p.getZ(i)*scale])
    const ys=pts.map(v=>v[0]),zs=pts.map(v=>v[1])
    faces.push([pts,Math.min(...ys),Math.max(...ys),Math.min(...zs),Math.max(...zs)])
  }
  function landed(y,z){
    return faces.some(([pts,y0,y1,z0,z1])=>{
      if(y<y0||y>y1||z<z0||z>z1)return false
      const d=pts.map(([a,b],i)=>{
        const [c,e]=pts[(i+1)%3]
        return (c-a)*(z-b)-(e-b)*(y-a)
      })
      return d.every(v=>v>=0)||d.every(v=>v<=0)
    })
  }
  // Sample a lattice independent of the spoke angles. The small wheel
  // must integrate these metal faces only, never the rotor or caliper.
  const mask=machinedArea(g,spec.r*spec.lip)
  assert.equal(machinedArea(g,spec.r*spec.lip),mask)
  assert.equal(mask.generateMipmaps,true)
  const {width,height,data}=mask.image
  let count=0
  for(let j=1;j<height;j+=7)for(let i=2;i<width;i+=7){
    const y=2*(i+.5)/width-1,z=2*(j+.5)/height-1
    const metal=landed(y,z)
    assert.equal(data[j*width+i],metal?255:0)
    if(metal)count++
  }
  assert.ok(count>50)
  for(const [fraction,lo,hi] of [[.4,9,12],[.45,6,9],[.9,1.75,3.5]]){
    for(let i=0;i<5;i++)for(const sign of [-1,1]){
      const hits=[]
      for(let angle=3;angle<36;angle+=.25){
        const t=(18+72*i+sign*angle)*Math.PI/180
        if(landed(fraction*Math.cos(t),fraction*Math.sin(t)))hits.push(angle)
      }
      assert.ok(hits.length*.25>=lo&&hits.length*.25<=hi,`rim fraction ${fraction}: ${hits.length*.25}°`)
      assert.equal(hits.at(-1)-hits[0],(hits.length-1)*.25)
    }
  }
  g.computeBoundingBox()
  assert.ok(Math.abs(g.boundingBox.max.y-car.tireRadius)<1e-6)
  assert.ok(Math.abs(g.boundingBox.max.x-g.boundingBox.min.x-.225)<1e-6)
  g.dispose()
})
