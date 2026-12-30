import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {regions} from '../src/sim/regions.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {markings} from './src/render/runway-markings.js'
    export {papiUnits} from './src/render/papi.js'
    export {dispose} from './src/render/primitives.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.bin':'empty'}
})
const {T,markings,papiUnits,dispose}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const near=(a,b)=>assert.ok(Math.abs(a-b)<.0005,a+' vs '+b)

// Collect the actual vector mask. Deliberately provide no browser fonts.
function runway(r){
  const root=new T.Group(),road=new T.Texture(),original=globalThis.document
  globalThis.document={createElement(){
    const shapes=[]
    let shape,path
    const ctx={
      beginPath(){shape=[]},
      moveTo(x,y){path=[[x,y]];shape.push(path)},
      lineTo(x,y){path.push([x,y])},
      closePath(){},
      fill(rule){assert.equal(rule,'evenodd');shapes.push(shape)}
    }
    return {getContext:()=>ctx,shapes}
  }}
  try{markings(root,r,false,road)}
  finally{if(original)globalThis.document=original;else delete globalThis.document}
  assert.equal(root.children.length,3)
  const paint=root.getObjectByName('Runway markings')
  const {position,normal}=paint.geometry.attributes,quads=[]
  for(let i=0;i<position.count;i+=4){
    const xs=[],ss=[]
    for(let j=i;j<i+4;j++){
      assert.ok(normal.getY(j)>.999)
      xs.push(position.getX(j))
      ss.push(-position.getZ(j))
    }
    const l=Math.min(...xs),h=Math.max(...xs),start=Math.min(...ss),end=Math.max(...ss)
    assert.ok(l>=-r.width/2&&h<=r.width/2&&start>=0&&end<=r.length)
    quads.push({x:(l+h)/2,width:h-l,start,end,length:end-start})
  }
  return {root,road,quads}
}

function inspectPlate(object){
  const {width:w,height:h,shapes}=object.material.alphaMap.image
  const {width,height}=object.geometry.parameters
  return shapes.map(shape=>{
    const points=shape.flat()
    const xs=points.map(p=>(p[0]/w-.5)*width)
    const ss=points.map(p=>(.5-p[1]/h)*height)
    assert.ok(xs.every(x=>Math.abs(x)<width/2)&&ss.every(s=>Math.abs(s)<height/2))
    return {holes:shape.length-1,left:Math.min(...xs),right:Math.max(...xs),
      first:Math.min(...ss),last:Math.max(...ss)}
  })
}

for(const r of Object.values(regions)){
  const jp=r.id==='tokyo',nearEnd=jp?0:160,farEnd=jp?2520:3800
  test(r.runway+' reciprocal orientation, strokes, spacing and letter openings',()=>{
    const {root}=runway(r)
    for(const reverse of [false,true]){
      const name=reverse?(jp?'16R':'25L'):r.runway
      const m=root.getObjectByName('Runway '+name)
      near(m.rotation.y,reverse?Math.PI:0)
      const centre=reverse?farEnd+m.position.z:-m.position.z-nearEnd
      const [left,right,side]=inspectPlate(m)
      near(right.left-left.right,2.2)
      near(left.left,-right.right)
      near(side.first+centre,48)
      near(side.last-side.first,jp?18:9)
      near(left.first-side.last,6)
      near(left.last-left.first,jp?18:9)
      near(side.right-side.left,jp?6:3)
      assert.equal(side.holes,name.endsWith('R')?1:0)
      assert.equal(left.holes,name==='07R'?1:0)
      assert.equal(right.holes,name==='16R'?1:0)
    }
    dispose(root)
  })

  test(r.runway+' threshold inset, direction-coded touchdown pairs and PAPI clearance',()=>{
    const {root,quads}=runway(r)
    const pre=quads.filter(q=>q.start<nearEnd)
    assert.deepEqual(pre.filter(q=>q.x===0).map(q=>q.start).sort((a,b)=>a-b),jp?[]:[10,60,110])
    assert.deepEqual(pre.filter(q=>q.x>0).map(q=>q.end).sort((a,b)=>a-b),jp?[]:[40,90,140])
    const post=quads.filter(q=>q.end>farEnd)
    const tips=jp?[2540,2590,2640,2690,2740,2790,2840,2890,2940]:[]
    assert.deepEqual(post.filter(q=>q.x>0).map(q=>q.start),tips)
    assert.deepEqual(post.filter(q=>q.x===0).map(q=>q.end),tips.map(s=>s+30))
    assert.equal(post.length,tips.length*3)
    // Keep all solid edge paint between landing thresholds. Also catch
    // a stray centreline dash, marker or second end bar under the arrows.
    const edges=quads.filter(q=>Math.abs(q.x)>29)
    near(Math.min(...edges.map(q=>q.start)),nearEnd)
    near(Math.max(...edges.map(q=>q.end)),farEnd)
    assert.equal(pre.length,jp?0:9)
    for(const reverse of [false,true]){
      const ends=quads.map(q=>({...q,d:reverse?farEnd-q.end:q.start-nearEnd}))
      const bars=ends.filter(q=>q.width>55&&q.d===0)
      assert.equal(bars.length,!jp||reverse?1:0)
      if(bars.length)near(bars[0].length,1.8)
      const keys=ends.filter(q=>q.d===6&&q.length===30)
      assert.equal(keys.length,16)
      keys.forEach(q=>near(q.width,1.7))
      near(Math.min(...keys.map(q=>Math.abs(q.x))),2.55)
      const aims=ends.filter(q=>q.d<1000&&q.d>=0&&Math.abs(q.width-10)<.001)
      assert.equal(aims.length,2)
      const aim=aims[0]
      near(aim.d,reverse?400:papiUnits(r)[0].s-r.threshold)
      const groups=ends.filter(q=>q.length===22.5&&q.d>=0&&q.d<1000)
      const counts=[150,300,450,600,750,900].map(s=>groups.filter(q=>q.d===s).length)
      assert.deepEqual(counts,[6,6,0,4,2,2])
      for(const q of groups){
        near(q.width,1.8)
        assert.ok(q.d+q.length<=aim.d-50||q.d>=aim.d+aim.length+50)
      }
    }
    const dashes=quads.filter(q=>q.x===0&&q.width<1&&q.start>=nearEnd&&q.end<=farEnd)
    near(dashes[0].start-nearEnd,jp?102:84)
    near(farEnd-dashes.at(-1).end,jp?102:84)
    for(let i=1;i<dashes.length;i++){
      const period=dashes[i].start-dashes[i-1].start
      assert.ok(period>=50&&period<=75&&dashes[i].length>=period/2)
      near(period,dashes[1].start-dashes[0].start)
    }
    dispose(root)
  })

  test(r.runway+' dry pigment uses the strip UVs under both masks, with a single shared asphalt texture',()=>{
    const {root,road}=runway(r)
    let masks=0,released=0
    road.addEventListener('dispose',()=>released++)
    for(const obj of root.children){
      const {material:m}=obj,{position,uv,uv1}=obj.geometry.attributes
      assert.ok(obj.receiveShadow)
      assert.equal(m.map,road)
      assert.equal(m.bumpMap,road)
      const shader={fragmentShader:T.ShaderLib.standard.fragmentShader}
      m.onBeforeCompile(shader)
      assert.match(shader.fragmentShader,/sampledDiffuseColor\.r/)
      if(m.alphaMap){
        assert.ok(m.transparent&&!m.depthWrite&&uv1!==uv&&uv1.count===4)
        assert.equal(m.alphaMap.channel,1)
        assert.match(shader.fragmentShader,/texture2D\(alphaMap,vAlphaMapUv\)\.a/)
        m.alphaMap.addEventListener('dispose',()=>masks++)
      }
      for(let i=0;i<position.count;i++){
        const p=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(obj.matrix)
        near(p.x,18*uv.getX(i))
        near(p.y,.004)
        near(p.z,-18*uv.getY(i))
      }
    }
    dispose(root)
    assert.equal(masks,2)
    assert.equal(released,1)
  })
}

test('single and centre runways retain their suffix, with no spurious parallel letter',()=>{
  for(const [name,opposite] of [['18','36'],['09C','27C'],['11L','29R'],['08R','26L']]){
    const {root}=runway({...regions.hk,id:'other',width:45,runway:name})
    for(const id of [name,opposite]){
      const plate=root.getObjectByName('Runway '+id)
      assert.equal(inspectPlate(plate).length,id.length)
    }
    dispose(root)
  }
})
