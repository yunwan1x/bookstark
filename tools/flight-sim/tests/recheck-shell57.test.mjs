import test from 'node:test'
import assert from 'node:assert/strict'
import {roof,span,height,filterBattens} from '../src/render/gate-envelope.js'
import {storefronts} from '../src/render/gate-envelope-shops.js'
import {stores} from '../src/sim/gate-layout.js'

function record(draw){
  const skin=[],solid=[],lit=[],timber=[],rods=[],noop=()=>{},discard={quad:noop}
  draw({skin:{quad:(...q)=>skin.push(q)},solid:(...s)=>solid.push(s),lit:(...s)=>lit.push(s),
    timber:(...s)=>timber.push(s),rod:(...s)=>rods.push(s),sign:noop,
    glass:discard,shop:discard,lining:discard,girders:discard,rand:()=>.5})
  return {skin,solid,lit,timber,rods}
}

test('43 • groove shoulders narrow the dark throat without intersecting',()=>{
  const {skin,solid}=record(roof)
  const sides=skin.filter(q=>[0x927753,0x9c815f].includes(q[4]))
  sides.sort((a,b)=>Math.min(a[0][2],a[1][2])-Math.min(b[0][2],b[1][2])||a[0][0]-b[0][0])
  let checked=0
  for(let i=1;i<sides.length-1;i+=2){
    const right=sides[i],left=sides[i+1]
    if(Math.abs(left[0][0]-right[0][0]-.016)>1e-6)continue
    const clear=left[2][0]-right[2][0]
    assert.ok(clear>.00199&&clear<.00201)
    checked++
  }
  assert.equal(checked,6*(288-4))
  for(let i=0;i<=3;i++){
    const axis=-44+i*span
    assert.ok(solid.some(([x,y,z,w,h,d])=>x===axis&&z===-73&&d>=38&&w>.2&&
      y-h/2<7.54&&y+h/2>height(x)+.064))
  }
})

test('44 • four projecting lightboxes and returns, distinct travel bags and tea tins',()=>{
  const {solid,lit,rods}=record(storefronts)
  for(const [i,[x,z,w,h]] of stores.entries()){
    if(i===2)continue
    const face=z+h
    const frames=solid.filter(([a,y,,b])=>x===a&&y===4.54&&b>6.91)
    assert.equal(frames.length,2)
    assert.ok(frames.every(([,,,b])=>b<2*w))
    const lights=lit.filter(([a,,v,b])=>Math.abs(a-x)<w&&v===face-2.181&&b===.014)
    assert.equal(lights.length,6)
    const shelves=solid.filter(([a,,v,b])=>Math.abs(a-x)<w&&v===face-2.181&&b===.278)
    assert.equal(shelves.length,6)
    assert.ok(shelves.every(([,,v,,,d])=>v+d/2<face-1.464&&v-d/2>face-2.872))
    assert.ok(lights.every(([a])=>Math.abs(a-x)>1))
  }
  const grips=solid.filter(q=>q[3]===.19&&q[4]===.028)
  assert.equal(grips.length,42)
  assert.ok(grips.every(([u])=>Math.abs(u-stores[3][0])>1.1))
  const lids=rods.filter(q=>q[2]===.226)
  assert.equal(lids.length,36)
  assert.ok(lids.every(([[u]])=>Math.abs(u-stores[4][0])>1.2))
})

test('43 • distant lining spans meet on the parent slope at each edge of the batten',()=>{
  const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'}
  filterBattens(shader)
  assert.match(shader.fragmentShader,/fwidth\(batten.x\)/)
  const spacing=span/(28*4)
  assert.ok(shader.vertexShader.includes('spacing='+spacing))
  for(let k=0;k<336;k++)for(const side of [-1,1]){
    const target=-44+(k+(side+1)/2)*spacing
    const orig=target-side*.008
    const phase=(orig+44)/spacing
    const move=(Math.floor(phase+.5)-phase)*spacing
    assert.ok(Math.abs(orig+move-target)<1e-6)
    const slope=(height(orig+.001)-height(orig-.001))/.002
    assert.ok(Number.isFinite(slope)&&Math.abs(slope*move)<.012)
  }
})
