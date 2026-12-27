import {test} from 'node:test'
import assert from 'node:assert/strict'
import {transport,transportBlocks} from '../src/render/terminal-transport.js'

function scene(hk){
  const calls=[],k={hk,night:!hk,animate(){}}
  for(const id of ['box','round','tube','post','seat','screen','sign','photo'])
    k[id]=(...a)=>calls.push([id,...a])
  transport(k)
  return calls
}
const all=scene(true)
const boxes=all.filter(a=>a[0]==='box')
const signs=all.filter(a=>a[0]==='sign')
test('R41 two coded banks of extract grilles stay behind the front wheel stops',()=>{
  assert.equal(boxes.filter(a=>a[3]===.375&&a[4]===4.23&&a[5]===.079).length,80)
  const codes=signs.filter(a=>a[3]===.312)
  assert.equal(new Set(codes.map(a=>a[6])).size,16)
  assert.ok(transportBlocks.filter(a=>a[1]===.237).every(a=>a[1]+a[3]<.5))
})
test('R41 preserve centre route through d=0',()=>{
  for(const [x,d,w,h] of transportBlocks)
    assert.ok(Math.abs(x)>=w+1.49||Math.abs(d-48)>=48+h+.29)
})
import {markings} from '../src/render/terminal-underground.js'
import {Group} from '../../../static/vendor/three/0.185.1/three.module.min.js'
test('R42 128 separate bay labels below raised stripes',()=>{
  const codes=[],g=new Proxy({fillText(v){codes.push(v)}},{get:(a,k)=>a[k]??(()=>{})})
  const root=new Group()
  markings(root,[5,17.1,22.9,35],2.79,{getContext:()=>g})
  const [plane]=root.children
  assert.equal(new Set(codes).size,128)
  assert.ok(codes.includes('B64')&&codes.includes('A1'))
  assert.ok(!plane.material.depthWrite&&plane.position.y<.005)
})
test('R43 128 wheel stops, 40 bollard anchors, both pay points lit inside original footprints',()=>{
  assert.equal(all.filter(a=>a[0]==='round'&&a[4]===1.785).length,128)
  assert.equal(all.filter(a=>a[0]==='post'&&a[4]===.031&&a[2]===.086).length,40)
  const hoods=boxes.filter(a=>a[3]>47.8&&a[2]===1.896)
  assert.equal(hoods.length,2)
  assert.ok(hoods.every(a=>a[3]+a[6]/2<=48.316001))
})
test('R44 39 batten housings joined to beams and pipe restraints above headroom',()=>{
  const battens=boxes.filter(a=>a[4]===3.456)
  assert.equal(battens.length,39)
  for(const a of battens)assert.ok(boxes.some(b=>b[1]===a[1]&&b[3]===a[3]&&b[4]===3.317&&b[2]+b[5]/2>=a[2]-a[5]/2))
  const collars=all.filter(a=>a[0]==='tube'&&a[3]===.158&&a[1][1]===3.893)
  assert.equal(collars.length,66)
})
import {cabGlass} from '../src/render/terminal-underground.js'
test('R45 curved windscreens remain behind wipers and clear of centre buffer',()=>{
  for(const s of [-1,1]){
    const root=new Group()
    cabGlass(root,3.0545*s,-s,55.18)
    const geo=root.children[0].geometry
    assert.equal(geo.index.count,1152)
    geo.computeBoundingBox()
    const {min,max}=geo.boundingBox
    assert.ok(Math.min(Math.abs(min.x),Math.abs(max.x))>2.65&&max.y<2.53&&min.y>1.39)
    assert.ok([...geo.attributes.normal.array].every(Number.isFinite))
  }
})
test('R46 34 recessed windows each have a reading light and two headrests',()=>{
  const windows=boxes.filter(a=>a[4]===1.368&&a[8]==='glass')
  assert.equal(windows.length,34)
  for(const [,x,,z] of windows){
    assert.ok(boxes.some(a=>a[1]===x&&a[3]<z&&a[4]===1.649&&a[8]==='lit'))
    assert.equal(all.filter(a=>a[0]==='round'&&Math.abs(a[1]-x)<.4&&a[3]<z&&a[4]===.398).length,2)
  }
})
test('R47 all 12 door seals and four five-rib gangways are installed',()=>{
  assert.equal(boxes.filter(a=>a[4]===.022&&a[3]>56.6&&a[5]===2.339).length,12)
  assert.equal(boxes.filter(a=>a[6]===2.727&&a[8]==='rubber').length,20)
  for(const id of ['01','02','03'])assert.equal(signs.filter(a=>a[6]===id&&a[3]>56.6&&a[3]<57).length,4)
})
test('R48 platform gate pairs centre on all 12 doorways with no fixed rail in opening',()=>{
  const seals=boxes.filter(a=>a[4]===.022&&a[3]>56.6&&a[5]===2.339)
  for(const [,x] of seals){
    const edge=boxes.filter(a=>a[3]===57.095&&Math.abs(a[1]-x)<.79+a[4]/2)
    assert.equal(edge.filter(a=>a[4]===.802&&a[8]==='glass').length,2)
    assert.ok(edge.every(a=>a[4]===.802||a[4]===.033))
  }
})
test('R49 tactile warning fields centred at gates, directional stripes either side',()=>{
  const studs=all.filter(a=>a[0]==='post'&&a[2]===.034&&a[4]===.056)
  assert.equal(studs.length,540)
  const marks=boxes.filter(a=>a[2]===.009&&a[6]===1.004)
  assert.equal(marks.length,24)
  for(const [,x] of boxes.filter(a=>a[3]===58.719)){
    assert.equal(studs.filter(a=>Math.abs(a[1]-x)<.89).length,45)
    assert.equal(marks.filter(a=>Math.abs(a[1]-x)<1.11).length,2)
    assert.ok(!boxes.some(a=>a[2]===.034&&a[3]>57&&Math.abs(a[1]-x)<a[4]/2+.88))
  }
})
test('R50 six numbered ticket machines and two read heads per gate',()=>{
  for(const hk of [true,false]){
    const out=scene(hk)
    const ids=out.filter(a=>a[0]==='sign'&&a[4]===.209&&a[2]===1.921)
    assert.deepEqual(ids.map(a=>a[6]).sort(),['01','02','03','04','05','06'])
    assert.equal(out.filter(a=>a[0]==='sign'&&a[6]===(hk?'車票':'きっぷ')).length,6)
    assert.equal(out.filter(a=>a[0]==='box'&&a[2]===1.112&&a[8]==='lit').length,24)
    assert.equal(out.filter(a=>a[0]==='screen'&&a[6]==='rail').length,10)
  }
})

test('B1 fixtures fit their clearance envelopes and the slab',()=>{
  for(const item of all){
    const [kind,x,y,z,w,h,l]=item
    if(!['box','round','post'].includes(kind)||z>96)continue
    assert.ok(y-h/2>=-1e-6&&y+h/2<=4.351,item.join(','))
    if(y-h/2>1.82||y+h/2<.064||item[9])continue
    for(const a of [-1,1])for(const b of [-1,1]){
      const u=x+a*w/2,d=z+b*(kind==='post'?w:l)/2
      assert.ok(transportBlocks.some(([cx,cd,hw,hd])=>Math.abs(u-cx)<=hw+.001&&Math.abs(d-cd)<=hd+.001),item.join(','))
    }
  }
})
test('N-facing gate markers point away from the middle, and both garage walls have bays',()=>{
  const marks=signs.filter(a=>a[3]===57.135)
  assert.equal(marks.length,24)
  for(const [,x,,,,,arrow] of marks){
    const seam=boxes.find(a=>a[5]===2.339&&a[3]>56.6&&Math.abs(a[1]-x)<.45)
    assert.equal(arrow,x>seam[1]?'←':'→')
  }
  assert.equal(signs.filter(a=>a[3]===52.004&&a[8]==='S').length,10)
})
