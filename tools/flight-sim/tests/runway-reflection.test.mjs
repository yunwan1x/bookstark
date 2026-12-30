import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {regions} from '../src/sim/regions.js'
import {sideOf} from '../src/sim/taxiways.js'
import {trucksFor} from '../src/sim/runway.js'
import {recordSpray,sprayHz,sprayTicks} from '../src/sim/wet-trail.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {floorReflection} from './src/render/reflection.js'
    export {wheelPaths} from './src/render/wet-runway.js'
    export {runwayBed,coverage} from './src/render/runway-surface.js'
    export {rubberHistory} from './src/render/runway-rubber.js'
    export {markings} from './src/render/airport.js'
    export {airfield} from './src/render/airfield.js'
    export {dispose} from './src/render/primitives.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.bin':'empty','.webp':'empty'}
})
const {T,floorReflection,wheelPaths,airfield,markings,dispose,runwayBed,coverage,rubberHistory}=await import(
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
  const strip=airfield(root,r,sideOf(r),new T.Texture(),true,[],a)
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
  markings(root,r,strip)
  const mirror=floorReflection(strip,true,true)
  const uniforms=material=>{
    const shader={...T.ShaderLib.standard,uniforms:{}}
    material.onBeforeCompile(shader)
    if(material!==strip.userData.apronMaterial)assert.ok(shader.fragmentShader.includes(runwayBed))
    return shader.uniforms
  }
  const road=uniforms(strip.material),apron=uniforms(strip.userData.apronMaterial)
  assert.equal(strip.userData.runwayPaint.length,3)
  let lettersReleased=0
  for(const {material,glyph} of strip.userData.runwayPaint){
    const surface=uniforms(material),object=root.children.find(o=>o.material===material)
    for(const key of ['floorReflection','runwayDepth','rubberEnds','wheelAxis','approachAircraft'])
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
      near(point.y,.004)
      assert.ok(Math.abs(point.z+18*uv.getY(i))<.0004)
    }
  }
  assert.equal(road.runwayDepth,apron.apronDepth)
  assert.equal(road.floorReflection,apron.apronMirror)
  assert.equal(road.runwayClip,apron.apronClip)
  const ends=r.id==='tokyo'?[.27,639,-.34,1881]:[.27,799,-.34,3161]
  assert.deepEqual(road.rubberEnds.value.toArray(),ends)
  assert.ok(ends[3]-ends[1]>1024)
  const dormant=()=>mirror.draw(null,null,null,false,a)
  dormant()
  assert.equal(road.runwayDepth.value,null)
  assert.deepEqual(road.approachAircraft.value.toArray(),[a.x,-a.s,a.yaw,1])
  assert.equal(road.approachLamp.value.z,a.model==='a380'?10.75:6.66)
  a.system.bus=false
  dormant()
  assert.equal(road.approachAircraft.value.w,0)
  a.h=40.5
  dormant()
  near(road.approachLamp.value.w,.5)
  a.h=50
  dormant()
  assert.equal(road.approachLamp.value.w,0)
  let released=0
  roughnessMap.addEventListener('dispose',()=>released++)
  mirror.dispose()
  dispose(root)
  assert.equal(lettersReleased,2)
  assert.equal(released,1)

  // Changing both the player aircraft and weather must not rewrite history.
  const dry=new T.Group()
  const other={...a,model:a.model==='a380'?'b748':'a380'}
  const dryStrip=airfield(dry,r,sideOf(r),new T.Texture(),false,[],other)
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
