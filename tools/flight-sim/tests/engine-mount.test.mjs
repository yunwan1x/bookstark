import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {createFlight} from '../src/sim/flight.js'

const {outputFiles}=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {engineInstallation} from './src/render/aircraft.js'
    export {makeWing,bending} from './src/render/wings.js'
    export {superWing,flex380} from './src/render/a380-wing.js'
    export {surfaceFinish} from './src/render/finish.js'
    export {saddleContact} from './src/render/mount-finish.js'
    export {dispose} from './src/render/primitives.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.svg':'empty'}
})
const {T,engineInstallation,makeWing,bending,superWing,flex380,surfaceFinish,saddleContact,dispose}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

function rig(t,wide){
  const m={}
  for(const key of ['body','wing','nacelle','fin'])
    m[key]=new T.MeshPhysicalMaterial({clearcoat:.5})
  for(const key of ['leading','pylon','intake','spoiler','fan','fanEdge','white',
    'steel','dark','titanium','spin','seam'])m[key]=new T.MeshStandardMaterial()
  for(const key of ['green','red','flash'])m[key]=new T.SpriteMaterial()
  m.bareCowling={value:+wide}
  const root=new T.Group(),engines=engineInstallation(root,m,wide)
  t.after(()=>dispose(root))
  const rails=engines.map(e=>{
    const parts=e.assembly.children.filter(o=>o.material===m.pylon)
    assert.equal(parts.length,1)
    return parts[0]
  })
  return {m,root,engines,rails}
}

function vertices(geometry,select){
  const {position,uv}=geometry.attributes
  const list=[]
  for(let i=0;i<position.count;i++)if(select(uv.getY(i)))
    list.push(new T.Vector3().fromBufferAttribute(position,i))
  return list
}

// Close up duplicate UV islands and count directed edges in the welded
// geometry. Both ends must be sealed even when seen from below or aft.
function solid(geometry){
  const edges=new Map(),volumes=[0,0]
  const {index,attributes:{position,normal,uv}}=geometry
  const points=vertices(geometry,()=>true)
  for(let i=0;i<position.count;i++){
    const len=new T.Vector3().fromBufferAttribute(normal,i).length()
    assert.ok(Math.abs(len-1)<1e-5)
  }
  const key=p=>p.toArray().map(x=>Math.round(x*1e6)).join(',')
  for(let i=0;i<index.count;i+=3){
    const ids=[0,1,2].map(j=>index.getX(i+j))
    const [a,b,c]=ids.map(j=>points[j])
    const group=+(uv.getY(ids[0])>5.5)
    assert.ok(ids.every(j=>+(uv.getY(j)>5.5)===group))
    volumes[group]+=a.dot(b.clone().cross(c))/6
    assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).length()>1e-8)
    for(const [p,q] of [[a,b],[b,c],[c,a]]){
      const edge=key(p)+'/'+key(q)
      assert.ok(!edges.has(edge))
      edges.set(edge,key(q)+'/'+key(p))
    }
  }
  for(const reverse of edges.values())assert.ok(edges.has(reverse))
  assert.ok(volumes.every(v=>v>0))
}

for(const model of ['b748','a380']){
  const wide=model==='a380'
  test(model+' has two mirrored pairs of sealed saddles and tapered inboard chines at the original triangle cost',t=>{
    const {m,root,engines,rails}=rig(t,wide)
    assert.equal(rails[0].geometry,rails[3].geometry)
    assert.equal(rails[1].geometry,rails[2].geometry)
    assert.notEqual(rails[0].geometry,rails[1].geometry)
    for(const rail of rails.slice(0,2)){
      assert.equal(rail.geometry.index.count/3,432)
      solid(rail.geometry)
    }
    root.updateMatrixWorld(true)
    for(const [i,rail] of rails.entries()){
      const {assembly,sleeve,reverse}=engines[i]
      const side=Math.sign(assembly.position.x)
      assert.equal(rail.scale.x,-side)
      assert.ok(assembly.scale.x>0)
      const fixed=assembly.children.find(o=>o.material===m.nacelle)
      // Use the actual front shell lathe, with no dependence on its UVs
      // or the chine coefficients. The foot sits under this skin and the
      // tip projects beyond it, leaving the translating ring unobstructed.
      const skin=vertices(fixed.geometry,()=>true).filter(p=>p.x>0&&Math.abs(p.y)<1e-6)
      const distance=p=>{
        const k=skin.findIndex(q=>q.z>=p.z)
        assert.ok(k>0)
        const a=skin[k-1],b=skin[k]
        return Math.hypot(p.x,p.y)-T.MathUtils.lerp(a.x,b.x,(p.z-a.z)/(b.z-a.z))
      }
      const points=tag=>vertices(rail.geometry,tag)
      const foot=points(h=>h>5.5&&h<6),tip=points(h=>h===7)
      assert.ok(foot.length>12&&tip.length>12)
      assert.ok(foot.every(p=>distance(p)<-.004))
      assert.ok(tip.every(p=>distance(p)>(wide?.26:.227)))
      const chine=points(h=>h>5.5)
      assert.ok(chine.every(p=>p.x>1&&p.y>.8&&p.z<-.108))
      const world=()=>chine.map(p=>rail.localToWorld(p.clone()))
      const before=world()
      assert.ok(before.every(p=>(p.x-assembly.position.x)*side< -1))
      reverse(1)
      assert.deepEqual(world(),before)
      assert.equal(sleeve.position.z,wide&&(i===0||i===3)?0:.74)
    }
  })

  test(model+' rail crowns terminate inside the actual wing at both engine stations under flex',t=>{
    const {m,root,engines,rails}=rig(t,wide)
    const a=createFlight('takeoff',{model})
    const update=(wide?superWing:makeWing)(root,m,1)
    const wing=root.children.at(-1).children.find(o=>o.material===m.wing)
    wing.material.side=T.DoubleSide
    const down=new T.Vector3(0,-1,0),ray=new T.Raycaster()
    for(const load of [-.55,0,2.5]){
      update(a,load)
      for(const {x,y,assembly} of engines)assembly.position.y=y+load*(wide?flex380:bending)(x)
      root.updateMatrixWorld(true)
      for(const rail of rails.slice(2)){
        const top=vertices(rail.geometry,h=>h===5).filter(p=>p.z>4.7&&Math.abs(p.x)<.001)
        assert.ok(top.length>=2)
        for(const local of top){
          const point=rail.localToWorld(local)
          ray.set(new T.Vector3(point.x+.003,6,point.z),down)
          const hits=ray.intersectObject(wing,false)
          assert.ok(hits.length>=2)
          assert.ok(hits[0].point.y>point.y+.008)
          assert.ok(hits.at(-1).point.y<point.y-.008)
        }
      }
    }
  })
}

for(const mode of ['sunset','rain','bay']){
  test(mode+' uses live per-engine travel, shared clearances and the existing lighting and film passes',async t=>{
    t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
    const wide=mode!=='sunset'
    const {m,root,engines,rails}=rig(t,wide)
    const sky=new T.Texture(),cloudLight={value:new T.Vector2(.1,.25)}
    const skyControl={cloudLight,ceilingMap:{value:mode==='rain'?sky:null}}
    await surfaceFinish(m,{sky,skyControl,ridge:sky,environment:sky,model:wide?'a380':'b748',
      sunset:mode==='sunset',dusk:mode==='rain',hangar:mode==='bay'})
    function shader(mat){
      const s={...T.ShaderLib[mat.isMeshPhysicalMaterial?'physical':'standard'],uniforms:{}}
      mat.onBeforeCompile(s)
      assert.ok(!s.fragmentShader.includes('undefined'))
      return s
    }
    const rail=shader(m.pylon),shell=shader(m.nacelle)
    const poses=rail.uniforms.sleevePose.value
    assert.equal(shell.uniforms.sleevePose.value,poses)
    assert.equal(rail.uniforms.mountOrigin.value,root.position)
    assert.equal(shell.uniforms.mountOrigin.value,root.position)
    assert.equal(rail.uniforms.chinePaint.value,m.fin.color)
    assert.equal(rail.uniforms.bareChine,m.bareCowling)
    root.position.set(58245,3700,-1863000)
    root.rotation.set(.18,2.23,-.43,'YXZ')
    for(const [i,e] of engines.entries())e.reverse(.176*(i+1))
    root.updateMatrixWorld(true)
    for(const [i,e] of engines.entries()){
      for(const part of [rails[i],e.sleeve]){
        const axis=new T.Vector3().setFromMatrixColumn(part.matrixWorld,0).normalize()
        const centre=new T.Vector3().setFromMatrixPosition(part.matrixWorld)
        const arm=centre.sub(root.position).dot(axis)*Math.sign(part.matrixWorld.determinant())
        assert.ok(Math.abs(arm-e.assembly.position.x)<1e-6)
        const slot=+(Math.abs(arm)>17)+(arm>0?2:0)
        assert.equal(poses[slot],e.sleeve.position)
      }
    }
    for(const s of [rail,shader(m.leading),shader(m.wing)])assert.ok(s.fragmentShader.includes(saddleContact))
    assert.match(rail.fragmentShader,/if\(closeView>0\.\)/)
    assert.match(shell.fragmentShader,/p\.x\*mountPose\.x<0\./)
    const samples=source=>source.match(/uniform sampler[^;]+;/g)
    assert.deepEqual(samples(rail.fragmentShader),samples(T.ShaderLib.standard.fragmentShader))
    for(const s of [rail,shell]){
      assert.equal(s.fragmentShader.includes('solarResponse'),mode==='sunset')
      assert.equal(s.fragmentShader.includes('vec3 wetRun('),mode==='rain')
      if(mode==='sunset')assert.equal(s.uniforms.filmCloud,cloudLight)
    }
    if(mode==='rain'){
      assert.match(rail.vertexShader,/wetLocal.xyz=position;[\s\S]*wetLocal.w=sign\(arm\)[\s\S]*wetLocal.y\*=handed/)
      for(const rail of rails){
        const {uv,position}=rail.geometry.attributes
        for(let i=0;i<uv.count;i++){
          const x=position.getX(i)*rail.scale.x
          if(uv.getY(i)>5.5||Math.abs(x)<.001)continue
          const unrolled=(uv.getX(i)-.5)*3.4*rail.scale.x
          assert.ok(Math.abs(unrolled-.01*Math.sign(x))<Math.abs(unrolled))
        }
      }
      assert.equal(rail.uniforms.wetLoad,shell.uniforms.wetLoad)
      assert.ok(rail.fragmentShader.indexOf('roughnessFactor=skinMatte')<
        rail.fragmentShader.indexOf('roughnessFactor=mix(roughnessFactor'))
    }
    sky.dispose()
  })
}
