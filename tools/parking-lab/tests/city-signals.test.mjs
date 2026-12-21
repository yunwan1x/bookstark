import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {start} from '../src/scenes/city/drive.js'
import {signals} from '../src/scenes/city/route.js'
import {lightTime,stagingTime,walkDelay} from '../src/scenes/city/platoon.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const url=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)url.format='module'
  return url
}})
const {MeshBasicMaterial}=await import('three')
const {Batch}=await import('../src/scenes/city/geom.js')
const {junctionLights}=await import('../src/scenes/city/signals.js')
hooks.deregister()

test('Changqing lanterns cover every aspect in one reusable draw, including after replay',t=>{
  const m=new MeshBasicMaterial()
  const b=new Batch(new Proxy({},{get(){return m}}))
  t.after(()=>{b.dispose();m.dispose()})
  junctionLights(b,signals.find(j=>j.key==='centre'))
  for(const _ of b.bake()){}
  const q=start(0)
  q.starts.centre=0
  const release=lightTime(q,'centre')
  assert.equal(b.root.children.filter(o=>o.name==='lamps').length,1)
  const uv=b.root.getObjectByName('lamps').geometry.attributes.uv
  const digits=b.root.getObjectByName('seconds').geometry.attributes.uv
  const seen=new Set()
  function sample(time){
    q.t=time
    for(const change of b.live)change(q)
    const cells=[]
    for(let i=0;i<uv.count;i+=4){
      const col=Math.round(uv.getX(i)*3),row=Math.round(4-uv.getY(i)*5)
      const id=row*3+col
      cells.push(id);seen.add(id)
    }
    return cells
  }
  const initial=sample(0)
  assert.deepEqual(initial.slice(0,3),[0,6,9])
  sample(release-21.1)
  assert.deepEqual([0,4].map(i=>Math.floor(digits.getX(i)*11)),[2,2])
  sample(release-3.8)
  assert.deepEqual([0,4].map(i=>Math.floor(digits.getX(i)*11)),[10,4])
  assert.deepEqual(sample(release+.1).slice(0,3),[2,6,11])
  assert.deepEqual(sample(release+stagingTime+.1).slice(0,3),[2,8,11])
  const steady=uv.version
  sample(release+stagingTime+.12)
  assert.equal(uv.version,steady)
  sample(release+walkDelay('centre',1)-2)
  sample(release+walkDelay('centre',-1)-4)
  sample(release+walkDelay('centre',-1)+1)
  assert.deepEqual(sample(0),initial)
  assert.equal(b.root.getObjectByName('lamps').geometry.attributes.uv,uv)
  assert.deepEqual(seen,new Set(Array.from({length:15},(_,i)=>i)))
})
