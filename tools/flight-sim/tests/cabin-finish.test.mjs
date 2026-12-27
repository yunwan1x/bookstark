import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {cabinRows,seatColumns,upperDoor} from '../src/sim/walk.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {passengerCabin} from './src/render/passenger.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.bin':'empty','.webp':'empty'}
})
const {T,passengerCabin}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
function cabin(day=1){
  const previous=globalThis.document
  const ctx={fillRect(){},fillText(){},createRadialGradient(){return {addColorStop(){}}}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{
    const finish=(name,options)=>new T.MeshStandardMaterial(options)
    return passengerCabin(new T.Group(),[new T.Texture(),new T.Texture(),null,finish],day)
  }finally{
    if(previous)globalThis.document=previous
    else delete globalThis.document
  }
}
function instances(root){
  const parts=[]
  for(const obj of root.children){
    if(!obj.isInstancedMesh)continue
    const matrix=new T.Matrix4()
    for(let i=0;i<obj.count;i++){
      obj.getMatrixAt(i,matrix)
      const pos=new T.Vector3().setFromMatrixPosition(matrix)
      const size=new T.Vector3().setFromMatrixScale(matrix)
      parts.push({pos,size})
    }
  }
  return parts
}
test('every economy seat has two floor fittings and a card visible above its pocket',()=>{
  const parts=instances(cabin())
  const feet=parts.filter(({size})=>Math.abs(size.z-.091)<1e-5&&Math.abs(size.y-.058)<1e-5)
  const bands=parts.filter(({size})=>Math.abs(size.x-.171)<1e-5&&Math.abs(size.z-.004)<1e-5)
  for(const z of cabinRows)for(const k of seatColumns(z))for(const s of [-1,1]){
    const x=s*k
    const pair=feet.filter(({pos})=>Math.abs(pos.x-x)<.001&&Math.abs(pos.z-z+.091)<.18)
    assert.equal(pair.length,2)
    for(const {pos,size} of pair){
      assert.ok(Math.abs(pos.y-size.y/2)<1e-5)
      assert.ok(pos.y+size.y/2>=.091-.073/2)
    }
    const card=bands.find(({pos})=>Math.abs(pos.x-x)<.1&&Math.abs(pos.z-z-.171)<.001)
    assert.ok(card&&card.pos.y-card.size.y/2>.643)
  }
})

test('first-class monitor shelves sit below the screen face and upper locker tabs clear the exits',()=>{
  const root=cabin()
  const parts=instances(root)
  const shelves=parts.filter(({size})=>Math.abs(size.x-.668)<1e-5&&Math.abs(size.z-.116)<1e-5)
  assert.equal(shelves.length,8)
  for(const {pos,size} of shelves){
    const screen=parts.find(p=>Math.abs(p.size.x-.629)<1e-5&&Math.abs(p.pos.x-pos.x)<1e-5&&Math.abs(p.pos.z-pos.z)<.1)
    assert.ok(screen&&pos.y+size.y/2<screen.pos.y-screen.size.y/2)
    assert.ok(pos.z+size.z/2>screen.pos.z+screen.size.z/2)
  }
  const upper=root.children.find(o=>o.userData.rows)
  const tabs=instances(upper).filter(({size})=>Math.abs(size.x-.039)<1e-5&&Math.abs(size.z-.113)<1e-5)
  assert.ok(tabs.length>=44)
  for(const {pos} of tabs)assert.ok(Math.abs(pos.z-upperDoor)>.61)
})

test('window reflections use the live cabin dimmers on both decks, including power loss',()=>{
  for(const day of [0,1]){
    const root=cabin(day)
    const upper=root.children.find(o=>o.userData.rows)
    const channels=[root,upper].map(deck=>{
      const pane=deck.children.find(o=>o.material?.isMeshBasicMaterial&&o.material.transparent&&o.material.map&&o.material.forceSinglePass&&!o.isInstancedMesh)
      const frame=deck.children.find(o=>o!==pane&&o.geometry===pane.geometry)
      const shader={...T.ShaderLib.basic,uniforms:{}}
      pane.material.onBeforeCompile(shader)
      assert.match(shader.vertexShader,/viewRay=\(-mvPosition.xyz\)\*mat3\(modelViewMatrix\)/)
      assert.match(shader.fragmentShader,/lamp=strip\*level/)
      const panel={...T.ShaderLib.standard,uniforms:{}}
      frame.material.onBeforeCompile(panel)
      assert.equal(shader.uniforms.windowDay.value,day)
      assert.equal(panel.uniforms.zoneLevels.value,shader.uniforms.zoneLevels.value)
      return shader.uniforms.zoneLevels.value
    })
    const a={system:{bus:true,cabin:{levels:[0,2,3],upperLight:1,calls:[]}}}
    root.userData.sync(a,false)
    assert.deepEqual(channels[0].toArray(),[0,.49,1])
    assert.deepEqual(channels[1].toArray(),[.185,.185,.185])
    a.system.bus=false
    root.userData.sync(a,false)
    for(const ch of channels)assert.equal(ch.length(),0)
  }
})

test('first-class shoulder shells and trim form 16 closed arcs each without gaps or reversed faces',()=>{
  const root=cabin()
  for(const [name,low,high] of [['polymer',.1755,1.2055],['alloy',1.2055,1.2265]]){
    const geo=root.getObjectByName('First class shoulder '+name).geometry
    const {position,normal}=geo.attributes
    const edges=new Map(),points=[]
    for(let i=0;i<position.count;i++){
      const p=new T.Vector3().fromBufferAttribute(position,i)
      assert.ok(Math.abs(p.y-low)<1e-6||Math.abs(p.y-high)<1e-6)
      assert.ok(Math.abs(p.x)>.003,'paired inboard arcs must leave a gap at the centreline')
      points.push(p)
    }
    const keys=points.map(p=>p.toArray().join(','))
    for(let i=0;i<geo.index.count;i+=3){
      const ids=[0,1,2].map(k=>geo.index.getX(i+k))
      const n=new T.Triangle(...ids.map(k=>points[k])).getNormal(new T.Vector3())
      for(const [j,k] of ids.entries()){
        assert.ok(n.dot(new T.Vector3().fromBufferAttribute(normal,k))>.99)
        const a=keys[k],b=keys[ids[(j+1)%3]]
        const edge=a+'|'+b
        edges.set(edge,(edges.get(edge)||0)+1)
      }
    }
    // Each oriented edge must have exactly one matching edge in reverse.
    for(const [edge,count] of edges){
      assert.equal(count,1)
      assert.equal(edges.get(edge.split('|').reverse().join('|')),1)
    }
    assert.equal(geo.index.count/3,16*(16*8+4))
  }
})

test('galley faces alternate so opposite beverage counters never repeat in the stair opening',()=>{
  const closed=instances(cabin()).filter(({size})=>Math.abs(size.y-.813)<1e-5&&Math.abs(size.z-.685)<1e-5)
  assert.equal(closed.length,8)
  for(let i=0;i<4;i++){
    const pair=closed.filter(({pos})=>Math.abs(pos.z-(-12.32+1.44*i))<.7)
    assert.equal(pair.length,2)
    for(const {pos} of pair)assert.equal(Math.sign(pos.x),i%2?1:-1)
  }
})
