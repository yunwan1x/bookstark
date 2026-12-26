import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cleanHeights,removeSpecks} from '../src/render/height-grid.js'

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
