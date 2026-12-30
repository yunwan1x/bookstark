import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {makeLayout} from '../src/scenes/garage/layout.js'
import {sealProjectorMask,sealLampPoints,sealRearLampSource,supportsSealHeadlamps,supportsSealCabinLights} from '../src/vehicles/sealdmi-control-lamps.js'
import {su7LampPoints} from '../src/vehicles/su7-headlamps.js'
import {drawBeamTelltale,drawRearFogTelltale} from '../src/cockpit/headlamp-telltale.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(n,c,next){return next(n==='three'?vendor:n,c)}})
const T=await import('three')
const {exteriorBody,makeCar}=await import('../src/vehicles/cars.js')
const {makeCabin}=await import('../src/cockpit/cabin3d.js')
const {buildGarage}=await import('../src/scenes/garage/garage.js')
const {bus}=await import('../src/scenes/city/people.js')
const {coachLightSource,coachLampPoints}=await import('../src/scenes/city/bus.js')
const {bindSealReadingLamps,makeSealOutdoorProjector,sealOutdoorPattern}=await import('../src/rendering/seal-control-lights.js')
const {beamExposure}=await import('../src/scenes/free/street-light.js')
hook.deregister()
const car=fleet.find(c=>c.id==='sealdmi'),zero={x:0,y:0,z:0,yaw:0}
function withCanvas(fn){
  const grad=()=>({addColorStop(){}}),ctx=new Proxy({createRadialGradient:grad,createLinearGradient:grad,createImageData:()=>({data:[]}),measureText:()=>({width:5})},{get:(o,p)=>o[p]??(()=>{})}),doc=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{return fn()}finally{if(doc)globalThis.document=doc;else delete globalThis.document}
}
test('Seal controls exclude the EV, custom lighting and imported bodies; no other fleet lights are enabled',()=>{
  for(const vehicle of fleet)for(const layout of [{},{outdoor:true},{outdoor:true,highway:true}]){
    for(const supported of [supportsSealHeadlamps,supportsSealCabinLights]){
      assert.equal(supported(vehicle,layout),vehicle===car)
      assert.equal(supported({...vehicle,custom:true},layout),false)
      assert.equal(supported(vehicle,layout,true),false);assert.equal(supported(vehicle,null),false)
    }
  }
})
test('both UV-mapped front projector cores exist in both physical lens housings, no white output on recesses, indicators, rear or paint',()=>{
  const body=exteriorBody(car).body,{position:p,surface:s,uv}=(body.index?body.toNonIndexed():body).attributes
  const counts=[[0,0],[0,0]],sums=counts.map(a=>a.map(()=>new T.Vector3())),v=new T.Vector3()
  // Sample the actual triangulation, not an image bounding box.
  for(let i=0;i<p.count;i+=3){
    if(s.getX(i)!==10||p.getZ(i)>-1)continue
    for(let j=0;j<=6;j++)for(let k=0;k<=6-j;k++){
      const a=j/6,b=k/6,c=1-a-b
      const U=a*uv.getX(i)+b*uv.getX(i+1)+c*uv.getX(i+2),V=a*uv.getY(i)+b*uv.getY(i+1)+c*uv.getY(i+2)
      if(sealProjectorMask(p.getZ(i),10,U,V,1)<.35)continue
      for(const [key,read] of [['x','getX'],['y','getY'],['z','getZ']])v[key]=a*p[read](i)+b*p[read](i+1)+c*p[read](i+2)
      const side=+(v.x>0),which=+(U>.6);counts[side][which]++;sums[side][which].add(v)
    }
  }
  for(const row of counts)assert.ok(row.every(n=>n>25),String(row))
  for(let i=0;i<2;i++)for(let j=0;j<2;j++){
    const centre=sums[i][j].divideScalar(counts[i][j]),m=sealLampPoints(zero)[1-i]
    assert.ok(Math.abs(centre.x-m[0])<.15&&Math.abs(centre.z-m[2])<.15&&Math.abs(centre.y-m[1])<.065)
  }
  assert.ok(sealProjectorMask(-2.3,10,.456,.725,2)>sealProjectorMask(-2.3,10,.456,.725,1))
  for(const q of [[2.3,10,.456,.725,2],[-2.3,5,.456,.725,2],[-2.3,1,.748,.787,2],[-2.3,10,.748,.787,0],[-2.3,10,.56,.58,2]])assert.equal(sealProjectorMask(...q),0)
})
test('garage reuses directional cut-off and structural occluders but starts from this Seal, not the SU7; zero clears',()=>withCanvas(()=>{
  const layout=makeLayout(0,car),garage=buildGarage(new T.Scene(),layout,{})
  const mat=garage.userData.deck.material,shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};mat.onBeforeCompile(shader)
  const u=shader.uniforms,p={x:1,y:.3,z:3,yaw:.63}
  garage.userData.headlamps(p,1,sealLampPoints)
  assert.deepEqual(u.su7DriverLamp.value.toArray(),sealLampPoints(p)[0]);assert.notDeepEqual(u.su7DriverLamp.value.toArray(),su7LampPoints(p)[0])
  assert.equal(u.su7BeamLevel.value,1);assert.ok(u.su7ObstacleCount.value>0)
  garage.userData.headlamps(p,2,sealLampPoints);assert.equal(u.su7BeamLevel.value,2)
  garage.userData.headlamps(p,0,sealLampPoints);assert.equal(u.su7BeamLevel.value,0)
  // Original two-argument entry is still the SU7 binding.
  garage.userData.headlamps(p,2);assert.deepEqual(u.su7DriverLamp.value.toArray(),su7LampPoints(p)[0])
}))
test('B2 keeps the reversing spill on the stock Seal right source; rear fog, brake and legacy cars stay independent',()=>withCanvas(()=>{
  const garage=buildGarage(new T.Scene(),makeLayout(0,car),{})
  const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader}
  garage.userData.deck.material.onBeforeCompile(shader)
  const u=shader.uniforms
  const body=exteriorBody(car).body,{position:p,surface:kind}=(body.index?body.toNonIndexed():body).attributes
  for(const sign of [-1,1]){
    const sum=new T.Vector3();let n=0
    for(let i=0;i<p.count;i++)if(kind.getX(i)===4&&p.getZ(i)>car.l*.35&&p.getY(i)<car.h*.41&&p.getX(i)*sign>0){
      sum.add(new T.Vector3(p.getX(i)*sign,p.getY(i),p.getZ(i)));n++
    }
    assert.ok(n>25&&sum.multiplyScalar(1/n).distanceTo(new T.Vector3(...sealRearLampSource))<.002)
  }
  for(const yaw of [0,Math.PI/2,.63,Math.PI,-.75]){
    const pose={x:1,z:2,yaw},c=Math.cos(yaw),s=Math.sin(yaw),[ax,,z]=sealRearLampSource
    for(const reverse of [false,true])for(const braking of [false,true])for(const fog of [false,true]){
      garage.userData.updateSensors(pose,car,reverse,braking,true,fog)
      assert.deepEqual(u.mode.value.toArray(),[0,+braking,car.w*.3])
      assert.deepEqual(u.sealRearModes.value.toArray(),[+reverse,+fog])
      if(reverse||fog){
        const v=u.sealRearOrigins.value
        const expected=[1+c*ax-s*z,2+s*ax+c*z,1-c*ax-s*z,2-s*ax+c*z]
        assert.ok(v.toArray().every((a,i)=>Math.abs(a-expected[i])<1e-9))
      }
    }
  }
  for(const other of fleet)for(const r of [false,true])for(const brake of [false,true]){
    garage.userData.updateSensors(zero,other,r,brake,false,true)
    assert.deepEqual(u.sealRearModes.value.toArray(),[0,0])
    assert.deepEqual(u.mode.value.toArray(),[+r,+brake,other.w*.30])
  }
  garage.userData.updateSensors(zero,car,true,true,true,true);garage.userData.updateSensors()
  assert.deepEqual(u.sealRearModes.value.toArray(),[0,0])
  assert.deepEqual(u.mode.value.toArray(),[0,0,0])
  assert.match(shader.fragmentShader,/sealRearSpill\(vGarage\.xz,sealRearOrigins\.xy,false\)/)
  assert.match(shader.fragmentShader,/sealRearSpill\(vGarage\.xz,sealRearOrigins\.zw,true\)/)
}))
test('outdoor paired lamps follow sprung pitch/roll and yaw; dip excludes oncoming eye, high extends reach',()=>{
  assert.equal(sealOutdoorPattern(false,-.08,.08),0)
  assert.ok(sealOutdoorPattern(true,-.08,.08)>.13)
  assert.ok(sealOutdoorPattern(false,.09,-.05)>.45)
  const scene=new T.Scene(),rig=makeSealOutdoorProjector(scene)
  rig.update(zero,0);assert.equal(rig.rig.visible,false)
  const p={x:14,y:2,z:24,yaw:.81,gradeAngle:.053,bankAngle:-.025}
  rig.update(p,1);scene.updateMatrixWorld(true)
  assert.deepEqual(rig.rig.position.toArray(),[14,2,24]);assert.deepEqual(rig.rig.rotation.toArray(),[.053,-.81,-.025,'YXZ'])
  const lamps=rig.rig.children.filter(c=>c.isSpotLight),maps=lamps.map(l=>l.map)
  assert.equal(lamps.length,2);assert.ok(lamps.every(l=>l.castShadow&&l.distance===25&&l.map.isDataTexture))
  const forward=lamps[0].target.getWorldPosition(new T.Vector3()).sub(lamps[0].getWorldPosition(new T.Vector3())).normalize()
  assert.ok(forward.y>.04&&forward.z<-.67&&forward.x>.70)
  rig.update(p,2);assert.ok(lamps.every((l,i)=>l.distance===43&&l.map!==maps[i]))
  rig.update(p,0);assert.equal(rig.rig.visible,false);rig.dispose();assert.equal(scene.children.length,0)
})
test('公交接班时车灯跟随车身和挡位，交车时投射点回到自驾车',()=>withCanvas(()=>{
  const scene=new T.Scene(),rig=makeSealOutdoorProjector(scene,true)
  const p={x:14,y:2,z:24,yaw:.81,gradeAngle:.053,bankAngle:-.025}
  rig.update(p,1)
  const own=rig.emitters.map(lamp=>lamp.position.clone())
  rig.update(p,1,coachLightSource)
  for(const [i,lamp] of rig.emitters.entries()){
    const world=lamp.getWorldPosition(new T.Vector3())
    assert.ok(world.distanceTo(new T.Vector3(...coachLampPoints(p)[i]))<1e-9)
    assert.ok(lamp.position.z< -5.52)
    assert.equal(lamp.target.position.x,lamp.position.x)
  }
  rig.update(p,1)
  rig.emitters.forEach((lamp,i)=>assert.deepEqual(lamp.position,own[i]))
  rig.dispose()
  const coach=bus(12,new T.Texture(),0,{},{})
  const count=coach.children.length
  coach.userData.headlampLevel(0,false,false)
  assert.equal(coach.children.length,count)
  const emitted=(x,y,z)=>{
    const ray=new T.Raycaster(new T.Vector3(x,y,Math.sign(z)*6),new T.Vector3(0,0,-Math.sign(z)),0,1)
    return ray.intersectObjects(coach.children.slice(count)).some(hit=>hit.object.visible)
  }
  for(const level of [1,2,0])for(const reverse of [true,false]){
    coach.userData.headlampLevel(level,true,reverse)
    coach.updateMatrixWorld(true)
    for(const side of [-1,1]){
      assert.equal(emitted(side*.949,.793,-1),level>0)
      assert.equal(emitted(side*.949,.585,-1),level===2)
      assert.equal(emitted(side*1.025,.723,1),reverse)
      assert.equal(emitted(side*1.025,.432,1),level>0)
    }
  }
}))
test('reading lights feed both compact and extended real cabin shaders and coincide with actual overhead lens faces',()=>{
  for(const extended of [false,true]){
    const textures=extended?{interior:{width:1,height:1}}:null
    const cabin=makeCabin(car,textures,extended),mat=cabin.getObjectByName('Passenger backrest').material
    const apply=bindSealReadingLamps(cabin,car),{sealDomeState:state,sealDomeOrigin:origin}=mat.uniforms
    assert.equal(state.value,0);const centre=origin.value
    assert.ok(mat.fragmentShader.includes('sealDomeFinish(c,local,N,albedo,kind)'))
    const found=[0,0]
    for(const m of cabin.children)if(m.material===mat){
      const {position:p,finish:f}=m.geometry.attributes
      for(let i=0;i<p.count;i++)if(f.getX(i)===4&&Math.abs(Math.abs(p.getX(i))-centre.x)<.0105&&Math.abs(p.getY(i)-centre.y)<.004&&Math.abs(p.getZ(i)-centre.z)<.051)found[+(p.getX(i)>0)]++
    }
    assert.ok(found.every(n=>n>10),found)
    for(const [raw,expected] of [[1,1],[3,3],[2,2],[undefined,0]]){apply(raw);assert.equal(state.value,expected)}
  }
})
test('manual beam mode leaves original brake, reverse and amber states independent; nearby car remains off',()=>withCanvas(()=>{
  const player=makeCar(car),parked=makeCar({...car,x:8,z:2}),u=player.children[0].material.uniforms
  for(const mode of [0,1,2])for(const reverse of [false,true])for(const brake of [false,true]){
    player.userData.signal(reverse,brake,3);player.userData.headlampLevel(mode)
    assert.equal(u.sealBeamLevel.value,mode);assert.deepEqual(u.indicatorState.value.toArray(),[1,1])
    assert.deepEqual(u.signalState.value.toArray(),[+reverse,+brake])
    assert.equal(parked.children[0].material.uniforms.sealBeamLevel.value,0)
  }
  for(const level of [0,1,2])for(const reverse of [false,true])for(const brake of [false,true])for(const fog of [false,true]){
    player.userData.signal(reverse,brake,0);player.userData.headlampLevel(level,fog)
    assert.equal(u.sealRearFog.value,+(level!==0&&fog));assert.deepEqual(u.signalState.value.toArray(),[+reverse,+brake])
    assert.equal(parked.children[0].material.uniforms.sealRearFog.value,0)
  }
  const positions=[],tones=[],ctx=new Proxy({translate(x,y){positions.push([x,y])},stroke(){tones.push(this.strokeStyle)}},{get:(o,k)=>o[k]??(()=>{})})
  drawBeamTelltale(ctx,'off');drawBeamTelltale(ctx,'low',395,40,.55,true);drawBeamTelltale(ctx,'high',395,40,.55,true)
  assert.deepEqual(positions,[[395,40],[395,40]]);assert.notEqual(tones[0],tones.at(-1))
}))
test('rear-fog dashboard glyph is steady amber with three rays to the right',()=>{
  const path=[],strokes=[],moves=[]
  const c={save(){},restore(){},translate(...p){moves.push(p)},scale(...p){moves.push(p)},beginPath(){},
    moveTo(x,y){path.push(['M',x,y])},lineTo(x,y){path.push(['L',x,y])},
    stroke(){strokes.push([this.strokeStyle,this.lineWidth])}}
  drawRearFogTelltale(c,505,40,1.18)
  assert.deepEqual(moves,[[505,40],[1.18,1.18]])
  for(const y of [-9,0,9])assert.ok(path.some(([op,x,t],i)=>op==='M'&&x===2&&t===y&&path[i+1].join()===['L',23,y].join()))
  assert.deepEqual(strokes,[['#583003',8],['#ffa41a',4.8]])
})
test('free drive retains the projection program and a valid shadow map when the driver switches the beams off',()=>{
  const scene=new T.Scene(),projector=makeSealOutdoorProjector(scene,true)
  projector.update(zero,0)
  const lamps=projector.emitters
  assert.ok(projector.rig.visible)
  assert.ok(lamps.every(l=>l.shadow.needsUpdate&&l.map?.isDataTexture&&l.intensity===0))
  const low=lamps[0].map
  for(const level of [1,2,0,1,0]){
    projector.update(zero,level)
    assert.ok(lamps.every(l=>l.visible&&l.castShadow&&!!l.map))
    assert.ok(lamps.every(l=>level?l.intensity>0:l.intensity===0))
    assert.equal(lamps[0].map===low,level!==2)
  }
  projector.dispose()
  assert.equal(scene.children.length,0)
})

test('海豹贯穿灯在真实模型中从中线延伸至两翼，后杠反光片不随近光点亮',async()=>{
  const {sealGuideHeight:[lo,hi]}=await import('../src/vehicles/sealdmi-control-lamps.js')
  const {position:p,surface:k}=exteriorBody(car).body.attributes
  let left=0,right=0,guide=0,reflector=0
  for(let i=0;i<k.count;i++){
    if(k.getX(i)!==5||p.getZ(i)<.35*car.l)continue
    const y=p.getY(i)/car.h
    if(y<.4){assert.ok(y<lo);reflector++;continue}
    assert.ok(y>lo&&y<hi)
    left=Math.min(left,p.getX(i));right=Math.max(right,p.getX(i));guide++
  }
  assert.ok(guide>150&&reflector>15&&left<-.9&&right>.9)
})

test('高位制动灯的两端和中间都落在后风挡玻璃内，红色光条和点阵落在两侧灯罩内',async()=>{
  const {highStop}=await import('../src/vehicles/sealdmi-control-lamps.js')
  const root=makeCar(car),shell=root.children[0]
  const ray=new T.Raycaster(),{surface,uv,position}=shell.geometry.attributes
  for(const x of [-1,-.5,0,.5,1])for(const y of [-1,0,1]){
    const a=x*highStop.halfWidth
    ray.ray.origin.set(a*car.w,2,(highStop.z+y*highStop.halfLength-.013*a*a)*car.l)
    ray.ray.direction.set(0,-1,0)
    const hit=ray.intersectObject(shell,false)[0]
    assert.equal(surface.getX(hit.face.a),2)
    assert.ok(hit.point.y/car.h>.71)
  }
  const {index}=shell.geometry
  const at=j=>index?index.getX(j):j
  const regions=[[120,654],[670,652],[855,718],[1035,780],[1295,821]]
  const valid=regions.map(()=>new Set())
  const tri=new T.Triangle()
  for(let j=0;j<(index?.count??position.count);j+=3){
    const i=at(j)
    if(surface.getX(i)!==10||position.getZ(i)<=0)continue
    for(const [b,v] of [tri.a,tri.b,tri.c].entries()){
      const k=at(j+b)
      v.set(uv.getX(k)*1536,(1-uv.getY(k))*1024,0)
    }
    for(const [k,[x,y]] of regions.entries()){
      if(tri.containsPoint(new T.Vector3(x,y,0)))valid[k].add(Math.sign(position.getX(i)))
    }
  }
  for(const [i,lens] of valid.entries())assert.deepEqual(lens,new Set([-1,1]),String(regions[i]))
})

test('自由驾驶灯位对准实车灯罩，近光和远光无遮挡，交接驾驶后恢复原车光型',async()=>{
  const {golfLampPoints,golfLightSource,su7LightSource}=await import('../src/vehicles/su7-headlamps.js')
  const {sealLightSource}=await import('../src/vehicles/sealdmi-control-lamps.js')
  const scene=new T.Scene(),pair=makeSealOutdoorProjector(scene,true)
  for(const [id,source,points] of [['su7',su7LightSource,su7LampPoints],['golf',golfLightSource,golfLampPoints],['sealdmi',sealLightSource,sealLampPoints]]){
    const model=fleet.find(c=>c.id===id)
    const vehicle=makeCar(model,{journeyLamps:true}),shell=vehicle.children[0]
    const {surface:k}=shell.geometry.attributes
    const u=shell.material.uniforms
    // The player receives the live exposure object only after the garage
    // has attached its reflection shader. Lighting updates precede capture.
    vehicle.userData.headlampLevel(1)
    assert.equal(u.lensExposure.value.y,1)
    u.coatLight={value:new T.Vector2(1,1)}
    vehicle.userData.headlampLevel(1)
    u.coatLight.value.set(0,.16)
    assert.equal(u.lensExposure.value.y,.16)
    assert.equal(makeCar(model).children[0].material.uniforms.lensExposure?.value.y??1,1)
    pair.update(zero,0,source,true)
    assert.ok(pair.emitters.every(m=>m.shadow.needsUpdate&&m.intensity===0&&m.map))
    const pose={x:24,y:2,z:426,yaw:1.9}
    pair.update(pose,1,source,true)
    scene.updateMatrixWorld(true)
    for(const [i,light] of pair.emitters.entries()){
      const actual=light.getWorldPosition(new T.Vector3())
      assert.ok(actual.distanceTo(new T.Vector3(...points(pose)[1-i]))<1e-8)
      for(const [x,y] of [[0,0],[.3,-.17],[-.3,-.17],[0,-.05],[0,.03]]){
        const ray=new T.Raycaster(light.position.clone(),new T.Vector3(x,y,-1).normalize(),0,.45)
        assert.equal(ray.intersectObject(shell,false).length,0,id)
      }
    }
    const low=pair.emitters[0].map
    assert.equal(low.type,T.HalfFloatType)
    const sample=(x,y)=>{
      const {data,width}=low.image
      const index=q=>Math.floor(width*(.5+q*.5/Math.tan(.41)))
      return T.DataUtils.fromHalfFloat(data[(index(y)*width+index(x))*4])
    }
    const skirt=sample(.01,-.27)
    assert.ok(skirt>0&&skirt<1/510)
    assert.ok(sample(-.08,.012)<sample(.11,.012))
    const short=pair.emitters[0].distance
    pair.update(pose,2,source,true)
    assert.ok(pair.emitters[0].distance>short)
    const high=pair.emitters[0].map
    assert.notEqual(low,high)
    pair.update(pose,2,coachLightSource)
    assert.notEqual(pair.emitters[0].map,high)
    pair.update(pose,2,source,true)
    assert.equal(pair.emitters[0].map,high)
    if(id==='sealdmi')continue
    const mirror=makeCar({...model,noHousing:true},{journeyLamps:true}),parked=makeCar(model)
    assert.equal(parked.children[0].material.uniforms.journeyBeam,undefined)
    for(const v of [vehicle,mirror]){
      const u=v.children[0].material.uniforms
      for(const mode of [0,1,2])for(const brake of [true,false])for(const reverse of [true,false]){
        v.userData.signal(reverse,brake,3);v.userData.headlampLevel(mode)
        assert.equal(u.journeyBeam.value,mode)
        assert.deepEqual(u.signalState.value.toArray(),[+reverse,+brake])
        assert.deepEqual(u.indicatorState.value.toArray(),[1,1])
      }
    }
    for(const sign of [-1,1]){
      if(id==='golf')for(const [x,y] of [[.516,.645],[.464,.641]]){
        const ray=new T.Raycaster(new T.Vector3(x*sign,y,-3),new T.Vector3(0,0,1))
        assert.equal(k.getX(ray.intersectObject(shell,false)[0].face.a),10)
      }
      for(const x of [.20,.265,.34,.38,.413]){
        const y=id==='golf'?.626-.063*T.MathUtils.smoothstep(x,.384,.447):.555+.005*T.MathUtils.smoothstep(x,.272,.423)
        const ray=new T.Raycaster(new T.Vector3(x*sign*model.w,y*model.h,3),new T.Vector3(0,0,-1))
        assert.equal(k.getX(ray.intersectObject(shell,false)[0].face.a),5,id+' '+x)
      }
    }
  }
  pair.dispose()
})

test('同一对近远光灯适应日照和隧道，原地改天气不重绘深度，光锥外无矩形亮斑',()=>{
  const rig=makeSealOutdoorProjector(new T.Scene(),true)
  const sun=beamExposure(1,0,1,0),rain=beamExposure(1,1,1,0)
  const evening=beamExposure(.37,0,1,0),night=beamExposure(.12,0,1,0)
  assert.ok(sun>0&&sun<.01&&sun<rain&&rain<evening&&evening<night)
  assert.equal(night,1)
  assert.equal(beamExposure(1,0,0,0),night)
  assert.equal(beamExposure(.56,0,1,1),night)
  for(const level of [1,2]){
    rig.update(zero,level,undefined,true,night)
    const [first]=rig.emitters,original=first.intensity,map=first.map
    for(const lamp of rig.emitters){
      lamp.shadow.needsUpdate=false
      const cone=Math.cos(lamp.angle),inner=Math.cos(lamp.angle*(1-lamp.penumbra))
      const falloff=(x,y)=>T.MathUtils.smoothstep(1/Math.hypot(1,x,y),cone,inner)
      const edge=Math.tan(lamp.angle)
      assert.equal(falloff(0,0),1)
      assert.equal(falloff(edge*.997,edge*.25),0)
      const partial=falloff(.946*edge,0)
      assert.ok(partial>0&&partial<1)
    }
    for(const gain of [sun,rain,evening,night]){
      rig.update(zero,level,undefined,true,gain)
      for(const lamp of rig.emitters){
        assert.equal(lamp.intensity,original*gain)
        assert.equal(lamp.map,map)
        assert.equal(lamp.shadow.needsUpdate,false)
      }
    }
  }
  rig.dispose()
})
