import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cleanHeights,removeSpecks,terrainFaces} from '../src/render/height-grid.js'

test('remove clustered spikes on the coastal plain and retain broad terrain',()=>{
  const field=new Float32Array(32*32).fill(8)
  for(let j=4;j<7;j++)for(let i=4;i<7;i++)field[j*32+i]=512
  for(let j=14;j<30;j++)for(let i=14;i<30;i++)field[j*32+i]=135
  cleanHeights(field,32,32,true)
  assert.equal(field[5*32+5],8)
  assert.equal(field[21*32+21],135)
  assert.equal(Math.max(...field),135)
})
test('reject small low flecks but preserve steep islands and shore-connected land',()=>{
  const cells=new Uint8Array(100),heights=new Float32Array(100)
  for(const k of [23,24,33,34,53,54,77,78,79])cells[k]=1
  heights[53]=35
  removeSpecks(cells,heights,10,10)
  assert.equal(cells[33],0)
  assert.equal(cells[54],1)
  assert.equal(cells[77],1)
})

test('coastal neighbours share new vertices without changing inland winding',()=>{
  const points=[[0,0],[1,0],[2,0],[0,1],[1,1],[2,1]]
  const indices=terrainFaces(2,1,i=>points[i][1]>.25,(p,q)=>{
    const v=points[p].map((x,j)=>(x+points[q][j])/2)
    return points.push(v)-1
  })
  assert.equal(indices.length,36)
  assert.equal(points.length,11)
  assert.equal(points.filter(([x,y])=>x===1&&y===.5).length,1)
  let area=0
  for(let i=0;i<indices.length;i+=3){
    const [a,b,c]=indices.slice(i,i+3).map(k=>points[k])
    const signed=(b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1])
    assert.ok(signed>0)
    area+=signed/2
  }
  assert.equal(area,2)
  assert.deepEqual(terrainFaces(1,1,()=>true,()=>assert.fail()),[0,2,3,0,3,1])
})
