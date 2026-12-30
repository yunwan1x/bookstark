import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {regions} from '../src/sim/regions.js'
import {onPavement} from '../src/sim/taxiways.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {runwayLamps,runwayOptics} from './src/render/runway-lights.js'
    export {airfieldLights} from './src/render/airport.js'
    export {wetReflections} from './src/render/airfield.js'
    export {dispose} from './src/render/primitives.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.bin':'empty'}
})
const {T,runwayLamps,runwayOptics,airfieldLights,wetReflections,dispose}=await import(
  'data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
const near=(a,b)=>assert.ok(Math.abs(a-b)<.0005,a+' vs '+b)
function field(r,night=true){
  const lamps=[]
  runwayLamps(r,night,lamps,[])
  return lamps.map(([x,h,s,color,power,,face])=>{
    const front=new T.Color(color).multiplyScalar(power)
    const label=(r,g,b)=>Math.max(r,g,b)===0?'-':g>r?'G':g<.2*r?'R':b<.2*r?'Y':'W'
    return {x,h,s,type:face.w,front:label(front.r,front.g,front.b),back:label(face.x,face.y,face.z)}
  })
}

for(const r of Object.values(regions)){
  const hk=r.id==='hk',nearEnd=hk?160:0,farEnd=hk?3800:2520
  test(r.runway+' thresholds face incoming traffic, end bars face the usable pavement',()=>{
    const lamps=field(r)
    const row=s=>lamps.filter(l=>l.type===3&&l.s===s)
    const near=row(nearEnd),far=row(farEnd)
    assert.equal(near.length,31)
    assert.equal(far.length,31)
    assert.ok(near.every(l=>l.front==='G'))
    assert.ok(far.every(l=>l.back==='G'))
    assert.equal(row(0).length,31)
    assert.equal(row(r.length).length,31)
    assert.ok(row(r.length).every(l=>l.front==='R'))
    assert.ok(row(0).every(l=>l.back==='R'))
    assert.ok(row(hk?0:r.length).every(l=>l[hk?'front':'back']==='-'))
    assert.ok((hk?near:far).every(l=>l[hk?'back':'front']===(l.x===0?'R':'-')))
    assert.deepEqual(field(r,false),lamps)
  })

  test(r.runway+' 30 m centreline and 60 m edge colours code distance to the physical end in each direction',()=>{
    const lamps=field(r)
    // Include the through lenses in the green row and inset approach
    // barrettes over the opposing displacement, even in the mixed zone.
    const all=lamps.filter(l=>l.x===0&&l.s>0&&l.s<r.length).sort((a,b)=>a.s-b.s)
    assert.equal(all[0].s,hk?10:30)
    assert.equal(all.at(-1).s,hk?3790:2970)
    for(let i=1;i<all.length;i++)assert.equal(all[i].s-all[i-1].s,30)
    for(const face of ['front','back']){
      const axis=all.filter(l=>face==='front'?l.s>nearEnd:l.s<farEnd)
      const left=l=>face==='front'?r.length-l.s:l.s
      const alternating=axis.filter(l=>left(l)>300&&left(l)<=900)
      assert.equal(alternating.length,20)
      assert.equal(alternating.filter(l=>l[face]==='R').length,10)
      for(let i=1;i<alternating.length;i++)assert.notEqual(alternating[i][face],alternating[i-1][face])
      assert.ok(axis.filter(l=>left(l)>900).every(l=>l[face]==='W'))
      assert.ok(axis.filter(l=>left(l)<=300).every(l=>l[face]==='R'))
      for(const side of [-1,1]){
        const line=lamps.filter(l=>l.type===2&&Math.sign(l.x)===side)
        for(const [i,l] of line.entries()){
          if(i)assert.equal(l.s-line[i-1].s,60)
          assert.equal(l.h<.1,onPavement(r,l.x,l.s))
          const displaced=face==='front'?l.s<nearEnd:l.s>farEnd
          assert.equal(l[face],displaced?'R':left(l)<=600?'Y':'W')
        }
      }
    }
  })

  test(r.runway+' one-way approach bars and two 900 m touchdown rows share the 18 m inner gauge',()=>{
    const lamps=field(r)
    for(const side of [1,-1]){
      const start=side>0?nearEnd:farEnd
      const front=side>0?'front':'back',back=side>0?'back':'front'
      for(let d=30;d<=900;d+=30){
        const s=start-side*d
        const row=lamps.filter(l=>l.type===4&&l.s===s)
        const red=row.filter(l=>l[front]==='R')
        assert.equal(red.length,hk&&d<=270?6:0)
        if(red.length)assert.equal(Math.min(...red.map(l=>Math.abs(l.x))),9)
        assert.ok(row.length>=5&&row.some(l=>l.x===0&&l[front]==='W'))
        for(const l of row){
          const shared=l.x===0&&s>0&&s<r.length
          const left=side>0?s:r.length-s
          assert.equal(l[back],shared?([330,390,450].includes(left)?'W':'R'):'-')
        }
        if(d%60)continue
        const zone=lamps.filter(l=>l.type===5&&l.s===start+side*d)
        assert.deepEqual(zone.map(l=>l.x),[-9,-10.5,-12,9,10.5,12])
        assert.ok(zone.every(l=>l[front]==='W'&&l[back]==='-'&&l.h<.08))
      }
    }
  })

  test(r.runway+' a single point batch and one wet strip draw share the directional channels',()=>{
    const root=new T.Group(),lamps=[[78,.3,150,0x546bff,.83]]
    airfieldLights(root,r,true,lamps)
    assert.equal(root.children.length,2)
    const points=root.children.find(o=>o.isPoints),direct=points.geometry.attributes
    wetReflections(root,lamps,true,r.length)
    assert.equal(root.children.length,3)
    const wet=root.children.at(-1),reflected=wet.geometry.attributes
    for(const m of [points.material,wet.material])assert.ok(m.vertexShader.includes(runwayOptics))
    assert.match(wet.material.vertexShader,/runwayLight\(color,bounce,/)
    assert.match(wet.material.vertexShader,/runwayLight\(color,eyeRay,/)
    assert.equal(direct.runwayFace.count,direct.position.count)
    assert.equal(direct.runwayFace.getW(0),0)
    for(let i=lamps.length;i<direct.position.count;i++){
      assert.ok(direct.indicator.getX(i)>0)
      assert.equal(direct.runwayFace.getW(i),0)
    }
    let index=0
    for(const [i,[x,h,s]] of lamps.entries()){
      if(s<0||s>r.length)continue
      for(let j=0;j<4;j++,index++){
        near(reflected.position.getX(index),x)
        near(reflected.position.getY(index),h)
        near(reflected.position.getZ(index),-s)
        for(const component of ['getX','getY','getZ','getW'])
          near(reflected.runwayFace[component](index),direct.runwayFace[component](i))
        for(const component of ['getX','getY','getZ'])
          near(reflected.color[component](index),direct.color[component](i)*direct.power.getX(i))
      }
    }
    assert.equal(index,reflected.position.count)
    wetReflections(root,lamps,false,r.length)
    // The non-runway control light still follows the original dry behaviour.
    assert.equal(root.children.at(-1).geometry.attributes.position.count,4)
    dispose(root)
  })
}

test('16R final inset barrette and 34L stop row share three physical lights without adding their outputs',()=>{
  const r=regions.tokyo
  assert.equal(r.length,3000)
  assert.equal(r.reverseThreshold,2520)
  const lamps=field(r)
  for(const x of [-2,0,2]){
    const lenses=lamps.filter(l=>l.s===3000&&l.x===x)
    assert.deepEqual(lenses.map(l=>l.h),[.074,.074])
    assert.deepEqual(lenses.map(l=>l.front+l.back),['R-','-W'])
  }
  const posts=[]
  runwayLamps(r,true,[],posts)
  for(const x of [-2,0,2])
    assert.equal(posts.filter(p=>p[0]===x&&p[2]===-3000).length,2)
  const exterior=lamps.filter(l=>l.type===4&&l.s>3000)
  assert.equal(Math.max(...exterior.map(l=>l.s)),3420)
  assert.ok(exterior.every(l=>l.h>.4&&l.front==='-'))
})
