import {test} from 'node:test'
import assert from 'node:assert/strict'
import {terrainPatches} from '../src/render/terrain-patches.js'
import {terrainFaces} from '../src/render/height-grid.js'

test('terrain patches cover the whole coastline index with original winding and shared edges',()=>{
  const points=[]
  for(let z=-4;z<=4;z++)for(let x=-5;x<=5;x++)points.push([x*810,Math.sin(x*z)*80,z*900])
  const faces=terrainFaces(10,8,i=>points[i][1]>0,(i,j)=>{
    const point=points[i].map((v,k)=>(v+points[j][k])/2)
    return points.push(point)-1
  })
  const positions=Float32Array.from(points.flat())
  const patches=terrainPatches(positions,Uint32Array.from(faces),2000)
  assert.ok(patches.length>4)
  const triangles=list=>Array.from({length:list.length/3},(_,i)=>list.slice(i*3,i*3+3).join(',')).sort()
  assert.deepEqual(triangles(patches.flatMap(p=>p.indices)),triangles(faces))
  for(const {indices,min,max} of patches){
    assert.equal(indices.length%3,0)
    for(let k=0;k<3;k++){
      const values=indices.map(i=>positions[i*3+k])
      assert.equal(min[k],Math.min(...values))
      assert.equal(max[k],Math.max(...values))
    }
  }
})

test('patches include long triangles crossing the nominal cell boundary',()=>{
  const [patch]=terrainPatches([0,0,0,-5000,90,6000,9000,-20,-1],[0,1,2])
  assert.deepEqual(patch,{indices:[0,1,2],min:[-5000,-20,-1],max:[9000,90,6000]})
  assert.deepEqual(terrainPatches([],[]),[])
})
