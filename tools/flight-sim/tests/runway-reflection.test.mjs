import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {regions} from '../src/sim/regions.js'
import {sideOf,countLinks,linkAt,radius} from '../src/sim/taxiways.js'
import {trucksFor} from '../src/sim/runway.js'
import {recordSpray,sprayHz,sprayTicks} from '../src/sim/wet-trail.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {floorReflection} from './src/render/reflection.js'
    export {wheelPaths} from './src/render/wet-runway.js'
    export {runwayBed,coverage,pavementBeam,approachBeam,apronTile,apronJoint,apronPigment} from './src/render/runway-surface.js'
    export {rubberHistory} from './src/render/runway-rubber.js'
    export {airportPavement} from './src/render/airport.js'
    export {dispose} from './src/render/primitives.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.bin':'empty','.webp':'empty'}
})
const {T,floorReflection,wheelPaths,airportPavement,dispose,runwayBed,coverage,pavementBeam,approachBeam,apronTile,apronJoint,apronPigment,rubberHistory}=await import(
  'data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const near=(a,b)=>assert.ok(Math.abs(a-b)<.0001,`${a} ≠ ${b}`)

for(const model of ['b748','a380'])test(model+' wet tracks follow loaded trucks through yaw and stop independently',()=>{
  const path=wheelPaths(),a={model,ground:{},time:0,gear:1,grounded:true,yaw:.27}
  assert.equal(path.update(a),0)
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw)
  // Cross the ring buffer boundary with one wing unloaded and a second
  // bogie only touching after the aircraft has travelled another 15 metres.
  for(let i=0;i<=52;i++){
    a.time=(i+sprayTicks-26)/sprayHz
    a.x=3+s*i*.5
    a.s=713+c*i*.5
    a.ground.loads=[i<30?0:.21,.33,0,i>40?0:.29]
    recordSpray(a,60)
  }
  const before=a.ground.trail.poses.slice()
  assert.equal(path.update(a),model==='a380'?.765:.595)
  const [x,z]=trucksFor(a)[1]
  const axis=path.axes[1]
  near(axis.x,a.x+c*x-s*z)
  near(axis.y,-a.s+s*x+c*z)
  near(axis.z,-s)
  near(axis.w,c)
  near(path.spans[0].x,11)
  near(path.spans[1].x,26)
  near(path.spans[1].z*26,52/sprayTicks)
  assert.equal(path.spans[2].w,0)
  near(path.spans[3].x,20)
  near(path.spans[3].y,12/sprayTicks)
  a.grounded=false
  for(let i=0;i<5;i++){a.time+=1/sprayHz;recordSpray(a,60)}
  path.update(a)
  near(path.spans[1].y,5/sprayTicks)
  near(path.spans[1].x,26)
  // The aircraft can move during a bounce without drawing a bridge between
  // contacts. Start a fresh pair of wheel marks at the next loaded sample.
  a.grounded=true
  for(let i=0;i<6;i++){a.time+=1/sprayHz;a.s+=.5;recordSpray(a,60)}
  path.update(a)
  near(path.spans[1].x,2.5)
  const current=a.ground.trail.poses.slice()
  assert.notDeepEqual(current,before)
  path.update(a)
  assert.deepEqual(a.ground.trail.poses,current)
  a.time+=sprayTicks/sprayHz
  assert.equal(path.update(a),0)
  a.time=0
  assert.equal(path.update(a),0)
})

for(const r of Object.values(regions))test(r.id+' historical touchdowns favour the landing zone and preserve both loaded trucks under yaw',()=>{
  const sample=reverse=>{
    const tracks=[]
    rubberHistory(r,reverse,t=>tracks.push(t))
    return tracks
  }
  const incoming=sample(false),opposite=sample(true)
  assert.deepEqual(incoming,sample(false))
  assert.notEqual(incoming[0].x,opposite[0].x)
  assert.notEqual(incoming[0].d,opposite[0].d)
  for(const tracks of [incoming,opposite]){
    let inner=0,centre=0,side=0,middle=0,total=0
    for(const {x,d,yaw,slope,load,width,length,peak} of tracks){
      assert.ok(Number.isFinite(x)&&d>127&&d+length<1151)
      assert.ok(Math.abs(yaw)<.06&&Math.abs(slope)<.025)
      assert.ok(width>.25&&width<.5&&peak>0&&peak<=.84&&load>0)
      const area=length*width*peak
      total+=area
      if(d>=260&&d<=690)middle+=area
      if(Math.abs(x)<1)centre+=area
      if(Math.abs(x)>8)side+=area
      if(Math.abs(x)>2&&Math.abs(x)<7)inner+=area
    }
    assert.ok(middle>.74*total&&inner>.56*total)
    assert.ok(inner>3*(side+centre))
    assert.ok(tracks.some(t=>t.yaw>.015)&&tracks.some(t=>t.yaw<-.015))
    for(let i=0;i<tracks.length;){
      const a=tracks[i],four=a.model==='b748'||a.model==='a380'
      const b=tracks[i+(four?2:1)]
      assert.equal(a.model,b.model)
      assert.equal(a.yaw,b.yaw)
      assert.equal(a.slope,b.slope)
      near(a.half*2,({a320:.93,b777:1.4,b748:1.19,a380:1.53})[a.model])
      // Remove the delay of the higher wing using the measured drift.
      // The remaining separation must be the rotated gear track.
      const gauge=({a320:7.59,b777:10.97,b748:11,a380:12.46})[a.model]
      near(b.x-a.x-a.slope*(b.d-a.d),gauge*(Math.cos(a.yaw)+a.slope*Math.sin(a.yaw)))
      assert.equal(a.load>b.load,a.width>b.width)
      if(four){
        const body=tracks[i+1],starboard=tracks[i+3]
        const gap=a.model==='b748'?3.84:5.26
        near(starboard.x-body.x-a.slope*(starboard.d-body.d),gap*(Math.cos(a.yaw)+a.slope*Math.sin(a.yaw)))
      }
      i+=four?4:2
    }
  }
})

// Intersect the finished connector quads across the holding position.
// Differentiate a clean gap from two yellow rows covered by a third line.
function connectorWidth(mesh,x,s){
  const {position:p}=mesh.geometry.attributes
  let low=Infinity,high=-Infinity
  for(let i=0;i<p.count;i+=4)for(let j=0;j<4;j++){
    const a=i+j,b=i+(j+1)%4
    if((p.getX(a)<x)===(p.getX(b)<x))continue
    const u=(x-p.getX(a))/(p.getX(b)-p.getX(a))
    const d=-p.getZ(a)*(1-u)-p.getZ(b)*u-s
    if(Math.abs(d)>.5)continue
    low=Math.min(low,d)
    high=Math.max(high,d)
  }
  if(low===Infinity)return 0
  assert.ok(Math.abs(low+high)<.001)
  return high-low
}

// Test both directions of every lead-in, including the displaced ends.
// Comparing actual mesh vertices catches cracks where a cut crosses just
// one corner of the ribbon. The black edging must stop at the same joint.
function checkGuides(root,r){
  const marks=root.getObjectByName('Runway markings')
  const taxi=root.getObjectByName('Taxiway markings')
  const backing=root.getObjectByName('Taxiway contrast')
  assert.ok(marks.receiveShadow&&marks.material.vertexColors)
  const seam=obj=>{
    const {position:p,color,normal,uv}=obj.geometry.attributes
    const stations=[new Set(),new Set()]
    let white=false
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)
      if(obj===marks){
        if(color.getZ(i)>.5){
          white=true
          near(p.getY(i),.004)
          continue
        }
        assert.ok(!white,'white paint must be drawn after the yellow curves')
        assert.ok(Math.abs(x)<=30)
        near(p.getY(i),.002)
        if(i%4!==3)assert.ok(normal.getY(i)>.99)
      }else{
        assert.ok(Math.abs(x)>=30)
        near(x,apronTile*uv.getX(i))
        assert.ok(Math.abs(p.getZ(i)+apronTile*uv.getY(i))<.0004)
      }
      if(Math.abs(x)===30)stations[+(x>0)].add(-p.getZ(i))
    }
    if(obj===marks)assert.ok(white)
    return stations
  }
  const junctions=seam(marks),edging=seam(backing)
  assert.deepEqual(junctions,seam(taxi))
  const tokyo=r.id==='tokyo',stripe=tokyo?.15:.30
  if(tokyo)for(const sign of [-1,1])for(let i=0;i<countLinks(r);i++){
    const centre=linkAt(r,i,sign),apron=sideOf(r)===sign
    for(const [mesh,initial,end] of [[taxi,.15,apron?.38:.29],[backing,.45,apron?.60:.51]]){
      const width=x=>connectorWidth(mesh,x*sign,centre)
      assert.ok(Math.abs(width(65)-initial)<.0003)
      for(const x of [71,71.6,72.2,72.8,73.4])assert.equal(width(x),0)
      for(const x of [74,90,115.8]){
        const expected=initial+(end-initial)*(x-73.55)/(116-73.55)
        assert.ok(Math.abs(width(x)-expected)<.0003)
      }
    }
  }
  const cos=Math.sqrt(1-(1-30/radius)**2)
  for(const sign of [-1,1])for(let i=0;i<countLinks(r);i++)for(const dir of [-1,1]){
    if(i+dir<0||i+dir>=countLinks(r))continue
    const s=linkAt(r,i,sign)+dir*radius*(1-cos)
    for(const [bands,width] of [[junctions,stripe],[edging,stripe+.30]]){
      const points=[...bands[+(sign>0)]].filter(v=>Math.abs(v-s)<.5)
      assert.ok(points.length>=2)
      const from=Math.min(...points),to=Math.max(...points)
      assert.ok(Math.abs((from+to)/2-s)<.012)
      assert.ok(Math.abs((to-from)*cos-width)<.003)
    }
  }
  return marks
}

for(const r of Object.values(regions))test(r.id+' rubber follows the runway UVs and shares its only mirror with the apron',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const original=globalThis.document
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document})
  globalThis.document={createElement(){
    const strokes=[],matrices=[],stops=[]
    const context=new Proxy({fillRect(...args){strokes.push(args)},transform(...args){matrices.push(args)},
      createLinearGradient:()=>({addColorStop(...args){stops.push(args)}})},
      {get:(o,k)=>o[k]??(()=>{})})
    return {strokes,matrices,stops,getContext:()=>context}
  }}
  const root=new T.Group(),a={x:7,s:123,yaw:.18,model:r.id==='hk'?'b748':'a380',
    pitch:.04,h:0,system:{bus:true,landing:true}}
  const strip=airportPavement(root,r,sideOf(r),new T.Texture(),true,[],a)
  const {roughnessMap}=strip.material
  assert.ok(roughnessMap.isCanvasTexture)
  const {strokes,matrices,stops}=roughnessMap.image
  assert.equal(strokes.length,r.id==='hk'?1792:1600)
  assert.equal(matrices.length,strokes.length/2)
  assert.equal(stops.length,matrices.length*6)
  for(const [i,[cos,sin,slope,,u,v]] of matrices.entries()){
    const [x,s,w]=strokes[i*2],[y]=strokes[i*2+1]
    const axis=(x+y+w)/2
    near(cos**2+sin**2,1)
    near(cos*axis+slope*s+u,axis)
    near(sin*axis+s+v,s)
    assert.ok(stops[i*6+1][0]<stops[i*6+2][0]&&stops[i*6+2][0]<.27)
  }
  assert.equal(root.children.filter(o=>o.material?.map===roughnessMap).length,0)
  const {position,uv}=strip.geometry.attributes
  for(let i=0;i<position.count;i++){
    near(position.getX(i),uv.getX(i)*18)
    assert.ok(Math.abs(position.getZ(i)+uv.getY(i)*18)<.0004)
  }
  const curves=checkGuides(root,r)
  const concrete=strip.userData.apronMaterial
  const turf=strip.userData.turf,originalTurfHook=turf.material.onBeforeCompile
  const mirror=floorReflection(strip,true,true)
  const uniforms=material=>{
    const shader={...T.ShaderLib.standard,uniforms:{}}
    material.onBeforeCompile(shader)
    if(material.map!==concrete.map)assert.ok(shader.fragmentShader.includes(runwayBed))
    if(material.map===concrete.map||material.roughnessMap===roughnessMap)
      assert.ok(shader.fragmentShader.includes(pavementBeam))
    if(material.map===concrete.map){
      assert.ok(shader.fragmentShader.includes(apronJoint))
      assert.ok(shader.fragmentShader.includes(apronPigment))
    }
    return shader.uniforms
  }
  const road=uniforms(strip.material),apron=uniforms(strip.userData.apronMaterial)
  const field={...T.ShaderLib.lambert,uniforms:{}}
  turf.material.onBeforeCompile(field)
  assert.equal(field.uniforms.approachLamp,road.approachLamp)
  assert.equal(field.uniforms.approachAircraft,road.approachAircraft)
  assert.equal(field.uniforms.turfHeight.value,turf.position.y)
  assert.ok(field.uniforms.turfHeight.value<0)
  assert.ok(field.fragmentShader.includes(approachBeam))
  assert.match(field.fragmentShader,/vec2 surface=vec2\(groundMetres.x,-groundMetres.y\)/)
  assert.match(field.fragmentShader,/landingBeam\(surface,[^;]*turfHeight\)\*diffuseColor.rgb/)
  assert.doesNotMatch(field.fragmentShader,/floorReflection|apronMirror|wetBeacon/)
  assert.equal(strip.userData.runwayPaint.length,3)
  let lettersReleased=0
  for(const {material,glyph} of strip.userData.runwayPaint){
    const surface=uniforms(material),object=root.children.find(o=>o.material===material)
    for(const key of ['floorReflection','runwayDepth','rubberEnds','wheelAxis','approachAircraft','bellyBeacon'])
      assert.equal(surface[key],road[key])
    assert.equal(material.map,strip.material.map)
    assert.equal(material.roughnessMap,roughnessMap)
    if(glyph){
      assert.equal(surface.glyphMap.value,glyph)
      assert.ok(object.geometry.attributes.letter)
      glyph.addEventListener('dispose',()=>lettersReleased++)
    }
    const {position,uv}=object.geometry.attributes
    for(let i=0;i<position.count;i++){
      const point=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(object.matrix)
      near(point.x,18*uv.getX(i))
      if(glyph)near(point.y,.004)
      assert.ok(Math.abs(point.z+18*uv.getY(i))<.0004)
    }
  }
  assert.equal(road.runwayDepth,apron.apronDepth)
  assert.equal(road.floorReflection,apron.apronMirror)
  assert.equal(road.runwayClip,apron.apronClip)
  assert.equal(road.approachAircraft.value.w,0)
  assert.equal(concrete.userData.paint.length,2)
  for(const material of [concrete,...concrete.userData.paint]){
    const layer=uniforms(material)
    assert.equal(material.map,concrete.map)
    assert.equal(material.customProgramCacheKey(),concrete.customProgramCacheKey())
    assert.equal(layer.apronPaint.value,+(material!==concrete))
    for(const key of ['apronMirror','apronDepth','rainTime','approachAircraft','approachLamp','bellyBeacon'])
      assert.equal(layer[key],apron[key])
    const {position:p,uv}=root.children.find(o=>o.material===material).geometry.attributes
    for(let i=0;i<p.count;i++){
      near(p.getX(i),apronTile*uv.getX(i))
      assert.ok(Math.abs(p.getZ(i)+apronTile*uv.getY(i))<.0004)
    }
  }
  const ends=r.id==='tokyo'?[.27,639,-.34,1881]:[.27,799,-.34,3161]
  assert.deepEqual(road.rubberEnds.value.toArray(),ends)
  assert.ok(ends[3]-ends[1]>1024)
  const dormant=()=>mirror.draw(null,null,null,false,a)
  assert.equal(apron.bellyBeacon,road.bellyBeacon)
  const body=new T.Group(),lamp=new T.Object3D()
  body.position.set(a.x,5.42,-a.s)
  body.rotation.set(.061,-.29,-.035,'YXZ')
  body.add(lamp)
  lamp.position.set(0,a.model==='a380'?-3.64:-3.49,1.74)
  mirror.beacon(lamp)
  const actual=road.bellyBeacon.value
  const expected=lamp.position.clone().applyQuaternion(body.quaternion).add(body.position)
  assert.ok(expected.distanceTo(new T.Vector3().copy(actual))<1e-6)
  assert.equal(actual.w,1)
  lamp.matrixAutoUpdate=false
  body.position.z-=102
  mirror.beacon(lamp)
  near(actual.z,expected.z-102)
  body.position.z+=102
  body.position.y+=9
  mirror.beacon(lamp)
  assert.ok(actual.w>0&&actual.w<1)
  // Cutoff is at the lamp, not at the aircraft reference point.
  body.position.y=5.42+18.1-expected.y
  mirror.beacon(lamp)
  assert.equal(actual.w,0)
  body.position.y=5.42
  mirror.beacon(lamp)
  lamp.visible=false
  mirror.beacon(lamp)
  assert.equal(actual.w,0)
  lamp.visible=true
  mirror.beacon(lamp)
  assert.equal(actual.w,1)
  mirror.beacon(null)
  assert.equal(actual.w,0)
  dormant()
  assert.equal(road.runwayDepth.value,null)
  assert.deepEqual(road.approachAircraft.value.toArray(),[a.x,-a.s,a.yaw,1])
  assert.equal(road.approachLamp.value.z,a.model==='a380'?10.75:6.66)
  a.yaw=sideOf(r)*Math.PI/2
  a.x=18*sideOf(r)
  a.s=linkAt(r,4,sideOf(r))
  dormant()
  assert.deepEqual(apron.approachAircraft.value.toArray(),[a.x,-a.s,a.yaw,1])
  assert.equal(apron.approachLamp,road.approachLamp)
  a.system.landing=false
  dormant()
  assert.equal(apron.approachAircraft.value.w,0)
  a.system.landing=true
  a.system.bus=false
  dormant()
  assert.equal(road.approachAircraft.value.w,0)
  a.h=40.5
  dormant()
  near(road.approachLamp.value.w,.5)
  a.h=50
  dormant()
  assert.equal(road.approachLamp.value.w,0)
  let released=0,slabReleased=0
  roughnessMap.addEventListener('dispose',()=>released++)
  concrete.map.addEventListener('dispose',()=>slabReleased++)
  mirror.dispose()
  assert.equal(turf.material.onBeforeCompile,originalTurfHook)
  assert.equal(field.uniforms.approachAircraft.value.w,0)
  dispose(root)
  assert.equal(lettersReleased,2)
  assert.equal(released,1)
  assert.equal(slabReleased,1)

  // Changing both the player aircraft and weather must not rewrite history.
  const dry=new T.Group()
  const other={...a,model:a.model==='a380'?'b748':'a380'}
  const dryStrip=airportPavement(dry,r,sideOf(r),new T.Texture(),false,[],other)
  const dryCurves=checkGuides(dry,r)
  uniforms(dryCurves.material)
  const line=dry.getObjectByName('Taxiway markings').material
  const trim=dry.getObjectByName('Taxiway contrast').material
  assert.ok(line.map&&line.map===trim.map)
  assert.ok(dry.children.some(o=>o.material?.isMeshStandardMaterial&&o.material.map===line.map))
  assert.equal(line.customProgramCacheKey(),trim.customProgramCacheKey())
  for(const m of [line,trim]){
    assert.ok(m.isMeshLambertMaterial&&m.vertexColors)
    const shader={...T.ShaderLib.lambert,uniforms:{}}
    m.onBeforeCompile(shader)
    assert.ok(shader.fragmentShader.includes(apronJoint))
    assert.ok(shader.fragmentShader.includes(apronPigment))
    assert.ok(!shader.fragmentShader.includes(pavementBeam))
    assert.equal(shader.fragmentShader.match(/#include <map_fragment>/g)?.length,1)
    assert.equal(shader.fragmentShader.match(/#include <color_fragment>/g)?.length,1)
  }
  for(const key of ['position','color','uv'])assert.deepEqual(
    dryCurves.geometry.attributes[key].array,curves.geometry.attributes[key].array)
  const patch=dry.getObjectByName('Runway rubber')
  const dryMap=patch.material.map
  assert.equal(dryMap,dryStrip.material.roughnessMap)
  assert.deepEqual(dryMap.image.strokes,strokes)
  assert.deepEqual(dryMap.image.matrices,matrices)
  assert.deepEqual(dryMap.image.stops,stops)
  const grain=uniforms(dryStrip.material)
  const layer={...T.ShaderLib.basic,uniforms:{}}
  patch.material.onBeforeCompile(layer)
  assert.equal(layer.uniforms.rubberEnds,grain.rubberEnds)
  assert.deepEqual(grain.rubberEnds.value.toArray(),ends)
  assert.ok(layer.fragmentShader.includes(coverage('map')))
  assert.equal(layer.uniforms.runwayGrain.value,dryStrip.material.map)
  const attr=patch.geometry.attributes
  assert.equal(attr.position.count,8)
  for(let i=0;i<8;i++){
    const x=attr.position.getX(i),s=-attr.position.getZ(i),offset=i<4?0:2
    near(Math.abs(x-ends[offset]),12)
    near(Math.abs(s-ends[offset+1]),512)
    near(attr.uv.getX(i)*18,x)
    assert.ok(Math.abs(attr.uv.getY(i)*18-s)<.0004)
  }
  let dryReleased=0
  dryMap.addEventListener('dispose',()=>dryReleased++)
  dispose(dry)
  assert.equal(dryReleased,1)
})
