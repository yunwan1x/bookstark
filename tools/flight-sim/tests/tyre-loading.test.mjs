import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {createFlight} from '../src/sim/flight.js'
import {axlesFor,suspension,trucksFor,wheelRadius,wheels} from '../src/sim/runway.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {makeGear} from './src/render/undercarriage.js'
    export {dispose} from './src/render/primitives.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,makeGear,dispose}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
const near=(v,t,e=1e-5)=>assert.ok(Math.abs(v-t)<e,v+' vs '+t)

function assembly(model){
  const a=createFlight('takeoff',{model}),root=new T.Group()
  const m=new Proxy({},{get:(o,k)=>o[k]??=new T.MeshStandardMaterial()})
  const buildGear=makeGear(m,model==='a380'),trucks=trucksFor(a)
  const pose=trucks.map(([x,z])=>buildGear(root,x,z,!x))
  const tyres=trucks.map((_,i)=>{
    const parts=[]
    root.children[2*i].traverse(o=>{
      if(o.material!==m.rubber)return
      o.updateMatrix()
      o.matrixAutoUpdate=false
      parts.push(o)
    })
    return parts
  })
  function update(){
    const {height,extension}=suspension(a)
    root.position.y=height
    root.rotation.set(a.pitch,-a.yaw,-a.bank,'YXZ')
    pose.forEach((fn,i)=>fn(a,i,extension[i]))
    root.updateMatrixWorld(true)
  }
  return {a,root,tyres,pose,update,rubber:m.rubber}
}

// Sample a single tread rib and an adjacent rain groove on the outside
// wheel. Use world positions so mirrored UVs, steering and spin all count.
function footprint(tyre,radius){
  const {position:p,uv}=tyre.geometry.attributes
  const at=new T.Vector3(),patch=[]
  let top=-Infinity,bottom=Infinity,groove=Infinity,bulge=0
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),v=uv.getY(i)
    tyre.getVertexPosition(i,at)
    if(p.getY(i)>0||v<.001||v>.999)near(at.x,x)
    if(v>.5)bulge=Math.max(bulge,Math.abs(at.x)-Math.abs(x))
    at.applyMatrix4(tyre.matrixWorld)
    top=Math.max(top,at.y)
    bottom=Math.min(bottom,at.y)
    if(x>0&&Math.abs(v-.47375)<1e-5&&at.y<.0001)patch.push(at.clone())
    if(x>0&&Math.abs(v-.46925)<1e-5)groove=Math.min(groove,at.y)
  }
  const hub=tyre.matrixWorld.elements[13],span=patch[0]?.distanceTo(patch.at(-1))
  near(top-hub,radius)
  near(bottom,0)
  near(groove,.024*hub)
  assert.ok(bulge>.012&&bulge<.04)
  assert.ok(span>.3&&span<.57)
  return {hub,span,bulge}
}

for(const model of ['b748','a380']){
  test(model+' has a stationary loaded footprint, spinning rim and open grooves',()=>{
    const {a,root,tyres,update}=assembly(model),g=a.ground
    a.yaw=.412
    g.steer=.33
    g.bodySteer=-.13
    update()
    const all=tyres.flat()
    assert.equal(new Set(all.map(o=>o.geometry)).size,2)
    assert.equal(new Set(all.map(o=>o.customDepthMaterial)).size,1)
    assert.equal(all.length,model==='a380'?11:9)
    const baseline=tyres.map((row,i)=>{
      assert.equal(row.length,axlesFor(a,trucksFor(a)[i][0]).length)
      const radius=wheelRadius(i===4,a),shape=footprint(row.at(-1),radius)
      const expected=model==='a380'?[.080,.081]:[.058,.086]
      near(radius-shape.hub,expected[+(i===4)],.002)
      return shape
    })
    near(baseline[0].hub,baseline[1].hub)
    const before=g.loads.slice()
    for(const angle of [-.17,.77,Math.PI+.02,17.5]){
      g.angle.fill(angle)
      update()
      tyres.forEach((row,i)=>{
        const tyre=row.at(-1)
        near(tyre.parent.rotation.x,-angle)
        const shape=footprint(tyre,wheelRadius(i===4,a))
        for(const k of Object.keys(shape))near(shape[k],baseline[i][k])
      })
    }
    assert.deepEqual(g.loads,before)
    a.pitch=.007
    a.bank=-.009
    wheels(a,0)
    update()
    for(const row of tyres)for(const tyre of row){
      if(tyre.scale.y<1)near(new T.Box3().setFromObject(tyre,true).min.y,0)
    }
    dispose(root)
  })

  test(model+' load transfer, touchdown, nose lift and stow recover the original pair',()=>{
    const {a,root,tyres,pose,update}=assembly(model),g=a.ground
    const left=tyres[0][0],right=tyres[2][0],front=tyres[4][0]
    update()
    const full=1-left.scale.y
    assert.ok(full>.07)
    assert.equal(left.geometry,right.geometry)
    g.loads[0]*=.5
    update()
    near(1-left.scale.y,full*.5)
    near(1-right.scale.y,full)
    pose[0](a,0,.155)
    near(1-left.scale.y,full*.25)
    pose[0](a,0,.18)
    near(left.scale.y,1)
    g.nose=false
    update()
    near(front.scale.y,1)
    a.mass*=10
    update()
    near(left.scale.y,.825)
    for(const [grounded,h,gear] of [[false,0,1],[true,4,1],[true,0,.5],[true,0,0]]){
      Object.assign(a,{grounded,h,gear})
      update()
      for(const tyre of tyres.flat()){
        near(tyre.scale.y,1)
        near(tyre.matrix.elements[5],1)
        const raw=new T.Vector3().fromBufferAttribute(tyre.geometry.attributes.position,80)
        assert.deepEqual(tyre.getVertexPosition(80,new T.Vector3()),raw)
      }
    }
    dispose(root)
  })
}

test('packed tyre relief, dry and wet gloss, matching shadow and disposal',()=>{
  const {a,root,tyres,update,rubber}=assembly('b748')
  const depth=tyres[0][0].customDepthMaterial
  const main={...T.ShaderLib.standard,uniforms:{}},shadow={...T.ShaderLib.depth,uniforms:{}}
  rubber.onBeforeCompile(main)
  depth.onBeforeCompile(shadow)
  for(const shader of [main,shadow]){
    assert.match(shader.vertexShader,/transformed=tyrePoint/)
    assert.match(shader.vertexShader,/tyreSection\.z\*compression/)
  }
  assert.match(main.vertexShader,/vMapUv\.x\+=sign\(position\.x\)\*atan/)
  assert.match(main.fragmentShader,/roughnessFactor=clamp\(tyreSkin.g/)
  const {width,height,data}=rubber.map.image
  const texel=(v,c)=>data[4*(Math.floor(v*height)*width+45)+c]
  assert.ok(texel(.5,0)>texel(.5375,0)+45)
  assert.ok(texel(.5,1)>texel(.861,1)+16)
  assert.ok(texel(.5375,3)>texel(.5,3))
  assert.equal(rubber.metalness,0)
  for(const [wet,h,expected] of [[true,0,1],[true,2400,.5],[true,4000,0],[false,0,0]]){
    Object.assign(a,{wet,h})
    update()
    near(main.uniforms.tyreRain.value,expected)
  }
  for(const resource of [rubber,rubber.map,depth,...new Set(tyres.flat().map(t=>t.geometry))]){
    resource.addEventListener('dispose',()=>resource.userData.releases=(resource.userData.releases||0)+1)
  }
  dispose(root)
  for(const resource of [rubber,rubber.map,depth,...tyres.flat().map(t=>t.geometry)]){
    assert.equal(resource.userData.releases,1)
  }
})
