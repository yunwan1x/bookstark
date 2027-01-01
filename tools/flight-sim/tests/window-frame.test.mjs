import assert from 'node:assert/strict'
import {test} from 'node:test'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {park,travel} from '../src/sim/wipers.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {fuselage} from './src/render/fuselage.js'
    export {doubleDeck} from './src/render/a380-body.js'
  `,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,fuselage,doubleDeck}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const read=(attribute,i)=>new T.Vector3().fromBufferAttribute(attribute,i)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b)

for(const [model,make,cols,rows] of [['b748',fuselage,6,4],['a380',doubleDeck,10,6]]){
  const wide=model==='a380',segments=cols*rows,stride=segments+1,rect=(cols+1)*(rows+1)
  const m=new Proxy({},{get:(o,k)=>o[k]??=new T.MeshBasicMaterial()})
  const hull=make(new T.Group(),m)
  const part=key=>hull.children.find(o=>o.material===m[key])
  const frame=part('frame'),seal=part('carbon'),glass=part('glass')
  test(model+' six open retainers share their edges with the seals and tag no probe or centre cover',()=>{
    const {index,attributes:{position,normal,uv}}=frame.geometry
    const ids=Array.from({length:uv.count},(_,i)=>i).filter(i=>uv.getX(i)>=2)
    assert.equal(ids.length,6*2*stride)
    let retainers=0,other=0
    for(let i=0;i<index.count;i+=3){
      const tags=[0,1,2].map(k=>uv.getX(index.getX(i+k))>=2)
      assert.ok(tags.every(tag=>tag===tags[0]))
      if(tags[0])retainers++
      else other++
    }
    assert.equal(retainers,6*2*segments)
    assert.equal(other,wide?6*12*2*7:40)
    const covers=Array.from({length:uv.count},(_,i)=>i).filter(i=>uv.getY(i)>=2)
    assert.equal(covers.length,4*stride+(wide?0:30))
    assert.equal(ids.filter(i=>uv.getY(i)>=2).length,4*stride)
    const margin=i=>{
      const t=uv.getY(i)-(uv.getY(i)>=2?2:0)
      return Math.min(uv.getX(i)-2,3-uv.getX(i),t,1-t)
    }
    for(let n=0;n<6;n++){
      const base=n*2*stride
      const outside=ids.slice(base,base+stride),inside=ids.slice(base+stride,base+2*stride)
      near(Math.min(...outside.map(margin)),0)
      near(Math.min(...inside.map(margin)),wide?.026:.047)
      for(const ring of [outside,inside]){
        for(const attr of [position,normal])near(read(attr,ring[0]).distanceTo(read(attr,ring.at(-1))),0)
        for(const i of ring)near(read(normal,i).length(),1)
      }
      for(let k=0;k<stride;k++){
        const edge=read(position,inside[k])
        near(edge.distanceTo(read(seal.geometry.attributes.position,base+k)),0)
        if(n<3)near(edge.setX(-edge.x).distanceTo(read(position,ids[base+7*stride+k])),0)
      }
    }
  })

  test(model+' keeps the original glass UV grid and an open line of sight through each trim ring',()=>{
    const {position,normal,uv}=glass.geometry.attributes
    assert.equal(uv.count,6*rect)
    assert.equal(glass.geometry.index.count,6*segments*6)
    for(let i=0;i<uv.count;i++){
      near(uv.getX(i),i%(cols+1)/cols)
      near(uv.getY(i),Math.floor((i%rect)/(cols+1))/rows)
    }
    for(let n=0;n<6;n++){
      const i=n*rect+(rect-1)/2
      const axis=read(normal,i)
      const eye=read(position,i).addScaledVector(axis,.08)
      const ray=new T.Raycaster(eye,axis.negate(),0,.16)
      assert.equal(ray.intersectObjects([frame,seal]).length,0)
    }
  })

  test(model+' blades park below the glass, cross the retainer and seat progressively on both panes',()=>{
    const gear=hull.getObjectByName('Exterior windshield wipers'),matrix=new T.Matrix4()
    const skin=part('body'),frames=new Map()
    for(const phase of [0,.04,.08,.11,.14,.2,.25,.34,.5,.75,1,.5,.2,0]){
      const angle=park+phase*travel
      hull.userData.wipers({system:{wiperDrive:{motors:[{angle},{angle}]}}})
      if(frames.has(phase))assert.deepEqual(gear.instanceMatrix.array,frames.get(phase))
      else frames.set(phase,gear.instanceMatrix.array.slice())
      for(const first of [0,gear.count/2]){
        let touching=0
        for(let i=0;i<gear.userData.stripCount;i++){
          gear.getMatrixAt(first+i,matrix)
          const axis=new T.Vector3().setFromMatrixColumn(matrix,2).normalize().negate()
          // A centre ray alone missed the A380 tip grazing the post
          // while the centre of the final strip was clear of it.
          for(const end of [-.5,0,.5]){
            const eye=new T.Vector3(0,end,0).applyMatrix4(matrix).addScaledVector(axis,-.08)
            const ray=new T.Raycaster(eye,axis,0,.24)
            const hit=ray.intersectObjects([frame,seal,glass])[0]??ray.intersectObject(skin)[0]
            const label=model+' phase '+phase+' strip '+(first+i)+' at '+end
            assert.ok(hit,label+' misses the nose')
            const gap=hit.distance-.08
            assert.ok(gap>(hit.object===glass?.004:.0055)&&gap<.09,label+' clearance '+gap)
            if(phase===0)assert.ok(hit.object!==glass&&gap>.008,label+' parked on glass or inside skin')
            if(hit.object===glass&&gap<.009)touching++
          }
        }
        if(phase===.2)assert.ok(touching>0&&touching<3*gear.userData.stripCount)
        if(phase>=.5)assert.equal(touching,3*gear.userData.stripCount)
      }
    }
  })
}
