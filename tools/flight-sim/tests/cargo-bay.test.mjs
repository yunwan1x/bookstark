import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {jet} from '../src/sim/aero.js'
import {holdZ,loaderPose,trainOffset} from '../src/sim/player-turn.js'
import {cargoFloor,cargoProfile,dollyFloor} from '../src/render/cargo-opening.js'

const output=await build({
  stdin:{resolveDir:resolve('.'),contents:`
    export * as T from 'three'
    export {airframe} from './src/render/aircraft.js'
    export {captain} from './src/render/captain.js'
    export {vehicleWheels} from './src/render/shuttle-finish.js'
    export {cargoBay} from './src/render/cargo-bay.js'
    export {container,transferPose,bridgeAxis} from './src/render/cargo-transfer.js'
    export {playerLoader} from './src/render/player-loader.js'
    export {dispose,retireBranch} from './src/render/primitives.js'`},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,platform:'node',format:'esm',loader:{'.bin':'binary','.webp':'empty','.svg':'empty'}
})
const {T,cargoBay,airframe,playerLoader,transferPose,container,bridgeAxis,captain,vehicleWheels,dispose,retireBranch}=
  await import('data:text/javascript;base64,'+Buffer.from(output.outputFiles[0].contents).toString('base64'))
const near=(a,b,tolerance=.0001)=>assert.ok(Math.abs(a-b)<tolerance,`${a} ≠ ${b}`)

function setup(t){
  const root=new T.Group(),mat=new T.MeshStandardMaterial()
  const hull=new T.Group()
  const paint=new T.MeshStandardMaterial({map:new T.Texture()})
  paint.customProgramCacheKey=()=>'paint-body-solar'
  const decoy=new T.MeshStandardMaterial()
  decoy.customProgramCacheKey=()=>'paint-body'
  hull.add(new T.Mesh(new T.BufferGeometry(),decoy))
  hull.add(new T.Mesh(new T.BufferGeometry(),paint))
  const plane={root:new T.Group(),hull,bodyPaint:paint,door:{value:.4},hold:{value:0}}
  plane.root.add(hull)
  plane.root.position.y=5.5
  const original=globalThis.document
  t.after(()=>{
    retireBranch(root,[plane.root])
    dispose(plane.root)
    if(original)globalThis.document=original
    else delete globalThis.document
  })
  const gradient=()=>({addColorStop(){}})
  const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  return {root,plane,mat,paint}
}

function shader(m){
  const s={...T.ShaderLib.physical,uniforms:{}}
  m.onBeforeCompile(s)
  return s
}

for(const wide of [false,true]){
  const model=wide?'A380':'747-8'
  const p=cargoProfile(wide)
  test(model+' clear opening, shell finish, joint endpoints and independent passenger door',t=>{
    const {plane,root,mat,paint}=setup(t)
    near(2*p.clear,wide?3.11:2.64)
    near(p.head-cargoFloor,wide?1.75:1.68)
    assert.ok(cargoFloor+container.height<p.head)
    for(let i=0;i<=200;i++){
      const y=cargoFloor+(p.head-cargoFloor)*i/200
      assert.ok(p.widthAt(p.hingeY-y)-.033>=p.clear)
    }
    const update=cargoBay(root,plane,wide,mat)
    const hinge=root.getObjectByName('Forward cargo door')
    const skin=root.getObjectByName('Cargo door outer skin')
    const drives=root.getObjectByName('Cargo door drives')
    const balls=root.getObjectByName('Cargo sill ball transfer')
    const pose=new T.Matrix4()
    for(let i=0;i<balls.count;i++){
      balls.getMatrixAt(i,pose)
      near(new T.Vector3(0,.5,0).applyMatrix4(pose).y,cargoFloor)
    }
    const bay=hinge.parent
    assert.equal(skin.material.map,paint.map)
    assert.notEqual(skin.material,paint)
    const {position,uv,normal}=skin.geometry.attributes
    for(let i=0;i<position.count;i++){
      const d=-position.getY(i)
      near(position.getX(i)+p.axis,p.skin(d)-.002)
      near(Math.abs(position.getZ(i)),p.widthAt(d)-.013)
      near(uv.getX(i),.5+(holdZ+position.getZ(i))/jet.length)
      near(uv.getY(i),1-(6.15+d)/9.5)
      const n=new T.Vector3().fromBufferAttribute(normal,i)
      near(n.length(),1)
      assert.ok(n.x>0&&n.y<0)
      near(n.x*(p.skin(d+.0001)-p.skin(d-.0001))/.0002,n.y)
      if(i%4===0&&i>0)near(n.distanceTo(new T.Vector3().fromBufferAttribute(normal,i-1)),0)
    }
    assert.equal(drives.count,wide?8:4)
    for(const open of [0,.01,.021,.25,.5,.9,1,.95,.2,0,1]){
      const sill=update(open)
      near(sill.y,cargoFloor)
      near(sill.x,p.lip)
      assert.equal(plane.door.value,.4)
      near(plane.hold.value,open)
      assert.equal(bay.visible,open>.01)
      near(hinge.rotation.z,p.travel*open)
      if(!bay.visible)continue
      for(const [i,z] of p.anchors.entries()){
        const shaft=new T.Matrix4()
        drives.getMatrixAt(i*4+1,shaft)
        const end=new T.Vector3(0,.5,0).applyMatrix4(shaft)
        const eye=new T.Vector3(p.skin(.275)-p.axis-.12,-.275,z)
          .applyQuaternion(hinge.quaternion).add(hinge.position)
        near(eye.distanceTo(end),0)
      }
      const version=drives.instanceMatrix.version
      update(open)
      assert.equal(drives.instanceMatrix.version,version)
    }
    // Yaw is already applied by the walk scene. Pitch, bank and suspension
    // travel belong to the airframe; the sill follows that frame.
    plane.root.rotation.set(.004,-1.3,.002,'YXZ')
    plane.root.position.y=5.54
    const aircraft=new T.Vector3(p.lip,cargoFloor-5.5,holdZ)
      .applyEuler(new T.Euler(.004,0,.002,'YXZ')).add(new T.Vector3(0,5.54,-holdZ))
    near(update(1).distanceTo(aircraft),0)
  })

  test(model+' moving skin keeps the actual airframe paint, illumination and weather without cutting itself out',async t=>{
    t.mock.method(T.ImageLoader.prototype,'loadAsync',async()=>({}))
    t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
    const {root,mat}=setup(t)
    const cloudLight={value:new T.Vector2(.07,.68)}
    const skyControl={cloudLight,ceilingMap:{value:wide?new T.Texture():null}}
    const livery={id:'custom',name:'Air',paint:'#303f6b',trim:'#c59436',design:1}
    const plane=airframe({model:wide?'a380':'b748',livery,sky:new T.Texture(),dusk:wide,skyControl})
    await plane.ready
    const paint=plane.bodyPaint,hull=plane.hull.children.find(o=>o.material===paint)
    assert.ok(hull?.isMesh)
    assert.match(paint.customProgramCacheKey(),wide?/-wet-body$/:/-solar$/)
    const update=cargoBay(root,plane,wide,mat)
    const leaf=root.getObjectByName('Cargo door outer skin'),coat=leaf.material
    assert.ok(coat.isMeshPhysicalMaterial)
    assert.notEqual(coat,paint)
    assert.notEqual(coat.customProgramCacheKey(),paint.customProgramCacheKey())
    assert.ok(coat.color.equals(paint.color))
    for(const key of ['map','bumpMap','bumpScale','roughness','metalness','clearcoat',
      'clearcoatRoughness','specularIntensity','envMapIntensity'])assert.equal(coat[key],paint[key],key)
    plane.door.value=.61
    update(.78)
    const shell=shader(paint),panel=shader(coat)
    const {fragmentShader:fs,vertexShader:vs,uniforms:u}=panel
    assert.match(shell.fragmentShader,/if\(holdOpen>\.01&&seam<0\.\)discard;/)
    assert.doesNotMatch(fs,/if\((holdOpen|boarding)>/)
    assert.equal(shell.uniforms.holdOpen.value,.78)
    assert.equal(shell.uniforms.boarding.value,.61)
    assert.equal(u.holdOpen.value,0)
    assert.equal(u.boarding.value,0)
    assert.equal(u.filmCloud,cloudLight)
    for(const name of ['grainMap','signature','nosePaint','opticalSky'])assert.equal(u[name].value,shell.uniforms[name].value)
    assert.match(vs,/filmWorld=\(modelMatrix\*vec4\(position,1\.\)\)[\s\S]*metalLocal\+=panelStation;/)
    assert.match(fs,/cloudReflection\(r,dusk\)/)
    if(wide){
      assert.match(vs,/wetLocal\.xyz=position\+panelStation;/)
      assert.equal(u.wetLoad,shell.uniforms.wetLoad)
      assert.equal(u.wetTravel,shell.uniforms.wetTravel)
    }else assert.match(fs,/clearcoatSpecularDirect\*=solarResponse/)

    // The plate moves about its hinge, but its paint is registered on
    // the stowed fuselage. Intersect the real welded shell at every edge.
    const {position,normal,uv}=leaf.geometry.attributes
    const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(-1,0,0))
    const xyz=new T.Vector3(),n=new T.Vector3()
    for(let i=0;i<position.count;i++){
      xyz.fromBufferAttribute(position,i).add(u.panelStation.value)
      ray.ray.origin.set(7,xyz.y,xyz.z)
      const hit=ray.intersectObject(hull)[0]
      assert.ok(hit)
      near(xyz.x,hit.point.x,.005)
      near(uv.getX(i),hit.uv.x)
      near(uv.getY(i),hit.uv.y)
      assert.ok(n.fromBufferAttribute(normal,i).dot(hit.normal.clone().normalize())>.997)
    }
    const before=coat.map.version
    plane.repaint({...livery,design:3,paint:'#5e2a30'})
    assert.equal(coat.map,plane.bodyPaint.map)
    assert.ok(coat.map.version>before)
    for(const open of [0,1,.37]){
      update(open)
      near(shell.uniforms.holdOpen.value,open)
      near(u.holdOpen.value,0)
    }
    // A gate can unload while the airframe and its live paint persist.
    const saved=[paint,coat.map,coat.bumpMap,u.grainMap.value,u.signature.value,u.nosePaint.value]
    const counts=[coat,...saved].map(resource=>{
      let count=0
      resource.addEventListener('dispose',()=>count++)
      return ()=>count
    })
    retireBranch(root,[plane.root])
    assert.equal(counts[0](),1)
    assert.ok(counts.slice(1).every(count=>count()===0))
    dispose(plane.root)
    assert.ok(counts.every(count=>count()===1))
  })

  test(model+' loader clears the folding plate before the AKE moves and stays level on handoff',()=>{
    const sill={x:p.lip,y:cargoFloor}
    for(let i=0;i<=62*60;i++){
      const seconds=i/60
      const load=loaderPose({seconds}),pose=transferPose(load,seconds,sill)
      if(seconds<28)assert.ok(pose.cargoX+container.base/2+container.overhang<p.lip)
      if(load.cargo>0&&load.cargo<1){
        near(pose.angle,0)
        near(bridgeAxis-pose.span,p.lip+.019)
        near(pose.cargoY,pose.deck)
        near(pose.deck,cargoFloor)
      }
      if(load.height<1)near(pose.angle,-Math.PI/2)
      if(load.handoff>0)near(pose.cargoY,dollyFloor)
      if(load.handoff===1)near(pose.cargoX,9.42)
    }
  })
}

test('full vehicle rig follows the rollers and settles without stale transforms after a seek',async t=>{
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const sources=[]
  sources[5]=await captain(5)
  sources[7]=sources[5]
  const {root,plane,mat}=setup(t)
  const animate=playerLoader(root,plane,vehicleWheels(),true,true,mat,sources)
  const cargo=root.getObjectByName('Forward hold AKE')
  const plate=root.getObjectByName('Loader hinged nose')
  const deck=root.getObjectByName('Cargo loader platform')
  const cross=root.getObjectByName('Loader ram crosshead')
  const feet=root.getObjectByName('Loader stabilisers')
  for(const seconds of [0,17,21,27,27.5,32,35,36,40,49,52,59,62,32,0]){
    const p=loaderPose({seconds})
    animate({seconds})
    assert.equal(cargo.visible,p.door>.01||p.cargo>0)
    near(plane.hold.value,p.door)
    near(cross.position.y,(deck.position.y-.15+.432)/2)
    near(feet.position.y,.167*(1-p.pads))
    near(cargo.position.z,p.handoff===1?trainOffset({seconds}):0)
    if(p.handoff>0)near(cargo.position.y,dollyFloor)
    if(seconds===32){
      near(plate.rotation.z,0)
      near(deck.position.y,cargoFloor)
      const rollers=deck.getObjectByName('Cargo transfer rollers')
      const matrix=new T.Matrix4()
      rollers.getMatrixAt(0,matrix)
      const centre=new T.Vector3().setFromMatrixPosition(matrix)
      const scale=new T.Vector3().setFromMatrixScale(matrix)
      near(centre.y+scale.x*.5+deck.position.y,cargo.position.y)
    }
    if(seconds===27.5)near(plate.rotation.z,-Math.PI/4)
  }
})
