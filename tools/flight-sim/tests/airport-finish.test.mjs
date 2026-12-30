import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {regions} from '../src/sim/regions.js'
import {countLinks,linkAt,sideOf,onPavement} from '../src/sim/taxiways.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {controlTower} from './src/render/tower.js'
    export {airfield} from './src/render/airfield.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.bin':'empty','.webp':'empty'}
})
const {T,airfield,controlTower}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))

function scene(t,r){
  const root=new T.Group()
  const noop=()=>{}
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const document=globalThis.document
  t.after(()=>{if(document)globalThis.document=document;else delete globalThis.document})
  globalThis.document={createElement(){
    const labels=[],rects=[]
    const ctx={fillRect:(...args)=>rects.push(args),fillText:(text,x,y)=>labels.push({text,x,y}),scale:noop,
      createLinearGradient:()=>({addColorStop:noop}),save:noop,restore:noop,translate:noop,transform:noop}
    return {labels,rects,getContext:()=>ctx}
  }}
  const runway=airfield(root,r,sideOf(r),new T.Texture(),false,[])
  return {root,runway}
}

for(const r of Object.values(regions))test(r.id+' signs face the approaching pilot and match connector stations',t=>{
  const {root}=scene(t,r),count=countLinks(r)
  const boards=root.children.find(o=>o.material.map?.image?.width===896)
  const {position,normal,uv}=boards.geometry.attributes
  assert.equal(position.count/4,8*count-4)
  for(let i=0;i<position.count;i+=4){
    const x=(position.getX(i)+position.getX(i+2))/2,s=-(position.getZ(i)+position.getZ(i+2))/2
    const sign=Math.sign(x),face=normal.getZ(i)
    assert.ok(!onPavement(r,x,s))
    const row=Math.floor((1-uv.getY(i))*2*count)
    const index=row%count
    assert.equal(row<count,sign===sideOf(r))
    const distance=linkAt(r,index,sign)-s
    const {text}=boards.material.map.image.labels.find(p=>Math.floor(p.y/96)===row&&p.x>uv.getX(i)*896&&p.x<uv.getX(i+1)*896)
    const id=(sign===sideOf(r)?'A':'B')+(index+1)
    if(face){
      assert.ok(Math.abs(distance-face*64.23)<.001)
      assert.equal(text,face*sign<0?'← '+id:id+' →')
    }else{
      assert.equal(normal.getX(i),sign)
      assert.ok(Math.abs(Math.abs(distance)-24)<.001)
      assert.equal(text,id)
    }
  }
})

for(const r of Object.values(regions))test(r.id+' shoulders end at the flared junctions and paired tracks follow the gear',t=>{
  const {root,runway}=scene(t,r)
  const {position,normal}=runway.geometry.attributes
  let area=0
  for(let i=0;i<position.count;i+=4){
    if(Math.max(Math.abs(position.getX(i)),Math.abs(position.getX(i+1)))<=30)continue
    for(const j of [1,2]){
      const v=[i,i+j,i+j+1].map(k=>new T.Vector3().fromBufferAttribute(position,k))
      const tri=new T.Triangle(...v)
      area+=tri.getArea()
      if(!tri.getArea())continue
      assert.ok(normal.getY(i)>.99)
      const p=tri.getMidpoint(new T.Vector3())
      assert.ok(!onPavement(r,p.x,-p.z))
    }
  }
  const width=39.215-30
  assert.ok(Math.abs(area-2*width*(r.length-countLinks(r)*(96-width)))<.05)
  const marks=root.children.filter(o=>o.material.map?.image?.width===768)
  assert.equal(marks.length,1)
  assert.equal(marks[0].material.map,runway.material.roughnessMap)
  assert.equal(marks[0].material.map.image.height,2048)
  const strokes=marks[0].material.map.image.rects
  assert.ok(strokes.length>1000&&strokes.length<=1800)
  const pairs=new Set()
  for(let i=0;i<strokes.length;i+=2){
    const [x,s,w,h]=strokes[i],[x2,s2,w2,h2]=strokes[i+1]
    assert.equal(s,s2)
    assert.equal(w,w2)
    assert.equal(h,h2)
    pairs.add(Math.round((x2+w2/2-x-w/2)*1000))
    assert.ok(s>0&&s<2048&&s%1024+Math.max(h,h2)<1024)
  }
  assert.deepEqual([...pairs].sort((a,b)=>a-b),r.id==='hk'?[930,1190,1400,1530]:[930,1190,1400])
})

test('tower rail posts meet the chords and the cab eaves shade all panes',()=>{
  const root=new T.Group(),parts={solids:[],beams:[],lights:[],bulbs:[],shade:[]}
  controlTower(root,0,0,parts,{airside:new T.Texture(),operations:new T.Texture()},false)
  const posts=parts.beams.filter(b=>b[2]===.077)
  const rails=parts.beams.filter(b=>b[2]===.071)
  assert.equal(posts.length,96)
  for(const [a,b] of posts){
    const post=new T.Line3(new T.Vector3(...a),new T.Vector3(...b))
    const p=post.at(.78/1.37,new T.Vector3())
    assert.ok(rails.some(([u,v])=>new T.Line3(new T.Vector3(...u),new T.Vector3(...v))
      .closestPointToPoint(p,true,new T.Vector3()).distanceTo(p)<1e-6))
  }
  const {color}=root.children.find(o=>o.material.roughness===.145).geometry.attributes
  assert.equal(color.count,72*4)
  for(let i=0;i<color.count;i+=4)
    assert.ok(color.getY(i+2)<color.getY(i)&&color.getY(i+2)>0)
})
