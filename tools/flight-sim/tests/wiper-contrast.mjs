// Read the unmodified "wet-blade" and "wet-blade-380" review captures.
// SIM_ROOT must match the source used for those images. No browser needed.
//   SIM_ROOT=... node tests/wiper-contrast.mjs path/to/review
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {PNG} from 'playwright-core/lib/utilsBundle'

const dir=resolve(process.argv[2]||'../../artifacts/flight-sim/review')
const frames=JSON.parse(await readFile(resolve(dir,'conditions.json'),'utf8'))
const module=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {fuselage} from './src/render/fuselage.js'
    export {doubleDeck} from './src/render/a380-body.js'
    export {worldFov} from './src/sim/orbit.js'
    export {park,travel} from './src/sim/wipers.js'`,resolveDir:resolve(process.env.SIM_ROOT||'.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,platform:'node',format:'esm'
})
const {T,fuselage,doubleDeck,worldFov,park,travel}=await import('data:text/javascript;base64,'+
  Buffer.from(module.outputFiles[0].contents).toString('base64'))
const photo=async id=>PNG.sync.read(await readFile(resolve(dir,id+'.png')))
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)]

// window.paneView(1,.42,3.6) while braked and level. Work in aircraft
// coordinates so gear compression and the runway origin cancel out.
function rightPane(wide,{width,height}){
  const m=new Proxy({},{get:(o,k)=>o[k]??=new T.MeshBasicMaterial()})
  const hull=(wide?doubleDeck:fuselage)(new T.Group(),m)
  const {index,attributes:{position,uv,wiperPlane}}=hull.children.find(o=>o.material===m.glass).geometry
  const [inner,outer,crank,stop]=m.glass.userData.wiperArc.toArray()
  const eye=new T.PerspectiveCamera(worldFov,width/height,.8,94000)
  const yaw=Math.PI+.57,dip=.42,d=3.6*Math.cos(dip)
  eye.position.set(.81-d*Math.sin(yaw),(wide?1.74:3.4)+3.6*Math.sin(dip),(wide?-33.45:-33.28)+d*Math.cos(yaw))
  eye.rotation.set(-dip,-yaw,0,'YXZ')
  eye.updateMatrixWorld()
  const triangles=[]
  for(let j=0;j<index.count;j+=3){
    const ids=[0,1,2].map(k=>index.getX(j+k))
    if(wiperPlane.getZ(ids[0])!==1)continue
    triangles.push(new T.Triangle(...ids.map(i=>new T.Vector3().fromBufferAttribute(wiperPlane,i))))
    Object.assign(triangles.at(-1),{ids})
  }
  function project(phase,offset){
    const r=outer+offset,c=Math.cos(stop*phase),s=Math.sin(stop*phase)
    const plane=new T.Vector3(r*c-s*crank,r*s+c*crank,1)
    const triangle=triangles.find(t=>t.containsPoint(plane))
    if(!triangle)return
    const weights=triangle.getBarycoord(plane,new T.Vector3()).toArray()
    const p=new T.Vector3(),v=new T.Vector2()
    triangle.ids.forEach((i,j)=>{
      p.addScaledVector(new T.Vector3().fromBufferAttribute(position,i),weights[j])
      v.addScaledVector(new T.Vector2().fromBufferAttribute(uv,i),weights[j])
    })
    if(Math.min(v.x,v.y,1-v.x,1-v.y)<.055)return
    p.project(eye)
    if(Math.max(Math.abs(p.x),Math.abs(p.y))>.98)return
    return [Math.floor((1+p.x)*width/2),Math.floor((1-p.y)*height/2)]
  }
  return {inner,outer,crank,stop,project}
}

// Sample displayed 8-bit luma, never infer film thickness from it.
// Adjacent points 30–50 mm either side of the physical tip arc see
// different cabin features. Subtract their own parked luma first.
function luma({data,width},[x,y]){
  const i=4*(y*width+x)
  return .2126*data[i]+.7152*data[i+1]+.0722*data[i+2]
}
const runs=['wet-blade','wet-blade-380'].filter(id=>frames[id+'-parked'])
assert.ok(runs.length,'No wet-blade records in '+dir)
for(const id of runs){
  const wide=id.endsWith('380'),atRest=frames[id+'-parked']
  assert.deepEqual(atRest.detents,[0,0])
  const before=await photo(id+'-parked')
  const {inner,outer,crank,stop,project}=rightPane(wide,before)
  // A black render has a perfect zero edge delta. Verify the parked
  // glass has real tone and variation, using only on-pane projections.
  const skin=[]
  for(let p=.22;p<.94;p+=.012)for(let d=.08;d<.43;d+=.013){
    const q=project(p,-d)
    if(q)skin.push(luma(before,q))
  }
  assert.ok(skin.length>400)
  const middle=median(skin),spread=skin[Math.floor(skin.length*.9)]-skin[Math.floor(skin.length*.1)]
  const crushed=skin.filter(y=>y<=2).length/skin.length
  console.log(JSON.stringify({id,points:skin.length,middle,spread,crushed}))
  if(frames[id+'-dim']){
    const dim=await photo(id+'-dim'),again=await photo(id+'-relit')
    const change=[],drift=[]
    for(let p=.22;p<.94;p+=.012)for(let d=.08;d<.43;d+=.013){
      const q=project(p,-d)
      if(!q)continue
      change.push(luma(before,q)-luma(dim,q))
      drift.push(Math.abs(luma(before,q)-luma(again,q)))
    }
    const responding=change.filter(delta=>delta>1).length
    const restored=drift.filter(delta=>delta<=1).length
    console.log(JSON.stringify({id,responding,restored,count:change.length,dimDelta:median(change)}))
    assert.ok(responding>.15*change.length,id+' panel illumination absent')
    assert.ok(restored>.99*drift.length,id+' unstable after restoring lights')
  }
  if(process.env.CHECK_WIPER_TONE==='1'){
    assert.ok(middle>5&&crushed<.3,id+' parked glass lost its shadow detail')
    assert.ok(spread>1,id+' windshield reads as a constant tint')
  }
  for(const label of ['out','tip']){
    const key=id+'-'+label,now=frames[key],after=await photo(key)
    assert.equal(after.width,before.width)
    assert.equal(after.height,before.height)
    assert.ok(now.bus&&atRest.bus&&now.film>.98&&Math.abs(now.film-atRest.film)<.01)
    const phase=(now.angles[1]-park)/travel
    assert.ok(phase>.4&&phase<=1)
    const inside=[],outside=[],edge=[],interior=[],exterior=[]
    // Exclude the moving arm, seal, and the rising tip before it seats.
    for(let p=.22;p<phase-.09;p+=.0075)for(const d of [.03,.04,.05]){
      const a=project(p,-d),b=project(p,d)
      if(!a||!b)continue
      const da=luma(after,a)-luma(before,a),db=luma(after,b)-luma(before,b)
      interior.push(luma(after,a));exterior.push(luma(after,b))
      inside.push(da);outside.push(db);edge.push(da-db)
    }
    assert.ok(edge.length>=12,key+' has too few comparable samples')
    const record={key,angle:now.angles[1],film:now.film,inner,outer,crank,stop,pairs:edge.length,
      inside:median(interior),outside:median(exterior),insideChange:median(inside),
      outsideChange:median(outside),edgeChange:median(edge)}
    console.log(JSON.stringify(record,(_,v)=>typeof v==='number'?+v.toFixed(4):v))
    if(process.env.CHECK_WIPER_EDGE==='1')assert.ok(Math.abs(record.edgeChange)<2,key)
  }
}
