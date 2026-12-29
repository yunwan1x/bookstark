import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {upperBusiness,upperCoach,upperSeats,upperDoors} from '../src/sim/a380-cabin.js'
import {walkState,walkStep,interact,interiorRoute,placeAt,upperRise,floorHeight,aisle,doorZ,stairTop,stairFoot} from '../src/sim/walk.js'
import {createFlight,stepSize,secureAircraft} from '../src/sim/flight.js'
import {a380} from '../src/sim/models.js'
import {cabinCommand,cabinStep,endCabinService} from '../src/sim/cabin.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {passengerCabin} from './src/render/passenger.js'
    export {airstairs,apronLens} from './src/render/airport-walk.js'
  `,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.glb':'empty','.webp':'empty','.bin':'empty'}
})
const {T,passengerCabin,airstairs,apronLens}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
function createCabin(model){
  const old=globalThis.document
  const c=new Proxy({createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>c})}
  try{
    const finish=(name,opts)=>Object.assign(new T.MeshStandardMaterial(opts),{name})
    const cabin=passengerCabin(new T.Group(),[new T.Texture(),new T.Texture(),null,finish],1,model)
    cabin.updateMatrixWorld(true)
    return cabin
  }finally{if(old)globalThis.document=old;else delete globalThis.document}
}
const wide=createCabin('a380'),upper=wide.getObjectByName('A380 upper deck')
const near=(a,b)=>assert.ok(Math.abs(a-b)<.002,a+' vs '+b)

test('A380 upper deck has two full-length aisles flanking the open stairwell',()=>{
  const floor=upper.children.find(o=>o.material?.name==='carpet')
  assert.ok(floor)
  const at=(x,z)=>new T.Raycaster(new T.Vector3(x,floorHeight+upperRise+1,z),new T.Vector3(0,-1,0)).intersectObject(floor)[0]
  for(const x of [-aisle,aisle])for(let z=-29;z<19.6;z+=.5)near(at(x,z).distance,1)
  assert.ok(at(0,(stairTop+stairFoot)/2).distance>2)
})

test('upper salons fit 2-2-2 and 2-4-2 with two open aisles and clear door crossovers',()=>{
  const rows=[...upperBusiness,...upperCoach]
  assert.equal(rows.reduce((n,z)=>n+upperSeats(z).length*2,0),242)
  for(const z of rows)for(const x of upperSeats(z)){
    assert.ok(Math.abs(x-aisle)>.54&&x<2.38)
    assert.ok(upperDoors.every(d=>Math.abs(d-z)>1.2))
  }
  for(const x of [-aisle,aisle])for(const height of [.36,1.31]){
    const ray=new T.Raycaster(new T.Vector3(x,floorHeight+upperRise+height,-28),new T.Vector3(0,0,1),0,47)
    assert.equal(ray.intersectObject(upper).length,0)
  }
})

test('A380 main deck fits the shorter nose and tail, skipping windows at doors',()=>{
  const floor=wide.children.find(o=>o.material?.name==='carpet')
  floor.geometry.computeBoundingBox()
  near(floor.geometry.boundingBox.min.z,-32.7)
  near(floor.geometry.boundingBox.max.z,20.477)
  const pane=wide.children.find(o=>o.material?.isMeshBasicMaterial&&o.material?.transparent&&!o.isInstancedMesh)
  const {position:p}=pane.geometry.attributes
  const windows=[]
  for(let i=0;i<p.count;i+=4)windows.push((p.getZ(i)+p.getZ(i+1))/2)
  assert.ok(windows.length>=140)
  for(const z of [-32.36,-26.617,20.003])assert.ok(windows.some(v=>Math.abs(v-z)<.001))
  for(const z of windows)for(const door of [doorZ,-13.94,.82,13.54])assert.ok(Math.abs(door-z)>.56)
})

test('A380 L1 sill has unobstructed headroom and closes for passenger view',()=>{
  const root=new T.Group(),old=globalThis.document
  const ctx=new Proxy({createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{airstairs(root,true)}finally{if(old)globalThis.document=old;else delete globalThis.document}
  root.updateMatrixWorld(true)
  const a=createFlight('circuit',{model:'a380'})
  secureAircraft(a)
  const scan=(obj,h,z)=>new T.Raycaster(new T.Vector3(-4.2,floorHeight+h,doorZ+z),new T.Vector3(1,0,0),0,2.2)
    .intersectObjects(obj.children.filter(o=>o.visible),true)
  for(const h of [.12,1.6,1.91])for(const z of [-.39,0,.39]){
    wide.userData.sync(a,true)
    assert.equal(scan(root,h,z).length,0)
    assert.equal(scan(wide,h,z).length,0)
    wide.userData.sync(a,false)
    assert.ok(scan(wide,h,z).length)
  }
})

function stroll(a,w,seconds,axes={}){
  for(let i=0;i<seconds/stepSize;i++)walkStep(w,a,axes,stepSize)
}
test('A380 both upper aisles connect the aft cabin, staircase and flight deck',()=>{
  const a=createFlight('circuit',{model:'a380'})
  for(const sign of [-1,1]){
    const w=walkState(a,'upper')
    w.x=sign*aisle
    stroll(a,w,40,{ahead:1})
    assert.ok(w.z>19.22&&w.z<=19.26&&w.zone==='upper')
    interact(w,a)
    stroll(a,w,40)
    assert.equal(w.auto,null)
    assert.equal(interact(w,a),true)
    interiorRoute(w,false)
    stroll(a,w,75)
    assert.equal(w.zone,'apron')
    assert.equal(w.auto,null)
  }
})

test('A380 apron approaches stop before every truck and nacelle',()=>{
  const a=createFlight('circuit',{model:'a380'})
  for(const sign of [-1,1]){
    for(const [cx,z,margin] of [[0,-31.395,1.089],[2.63,5.455,1.34],[6.23,2.185,1.34],[25.7,2.64,2.35],[14.8,-6.45,2.35]]){
      const w=Object.assign(walkState(a),{x:sign*(cx+3),z,yaw:-sign*Math.PI/2})
      stroll(a,w,2,{ahead:1})
      const gap=sign*w.x-cx
      assert.ok(gap>=margin-1e-7&&gap<margin+.03,[cx,z,gap])
    }
  }
  const w=Object.assign(walkState(a),{x:10,z:-5.1,yaw:Math.PI/2})
  stroll(a,w,1,{ahead:1})
  near(w.x,11.62)
})

test('Upper lighting responds to service power, calls, belts and backup depletion',()=>{
  const a=createFlight('circuit',{model:'a380'})
  const sync=()=>wide.userData.sync(a,true)
  const visible=name=>upper.getObjectByName('Upper '+name).visible
  const shader={uniforms:{},vertexShader:'',fragmentShader:''}
  upper.getObjectByName('Upper strips').material.onBeforeCompile(shader)
  const level=shader.uniforms.zoneLevels.value
  a.system.bus=false
  a.system.cabin.external=true
  cabinCommand(a,'belts')
  cabinCommand(a,'call',3)
  cabinCommand(a,'ack',1)
  for(const [i,v] of [0,.185,.49,1].entries()){
    cabinCommand(a,'upperLight',i)
    cabinStep(a,1.5)
    sync()
    assert.deepEqual(level.toArray(),[v,v,v])
  }
  assert.equal(visible('belts'),true)
  assert.deepEqual([0,1,2].map(i=>visible('call '+i)),[true,false,true])
  endCabinService(a);sync()
  assert.equal(visible('path'),false)
  assert.equal(visible('belts'),false)
  a.system.bus=true;cabinStep(a,1)
  a.system.bus=false;cabinStep(a,1);sync()
  assert.equal(visible('path'),true)
  near(level.x,.15)
  cabinStep(a,599);sync()
  assert.equal(visible('path'),false)
  near(level.x,0)
})

test('Both models board and disembark at Hong Kong and Haneda',()=>{
  const legacy=createCabin()
  assert.equal(legacy.getObjectByName('A380 upper deck'),undefined)
  for(const model of ['b748','a380'])for(const id of ['circuit','circuitJP']){
    const a=createFlight(id,{model})
    secureAircraft(a)
    const w=walkState(a,'stairs')
    assert.equal(w.wide,model==='a380')
    interact(w,a);stroll(a,w,20)
    assert.equal(w.zone,'cabin')
    interact(w,a);stroll(a,w,50)
    assert.equal(w.zone,'upper')
    assert.equal(interact(w,a),true)
    a.journey.phase='off';a.landing={time:1}
    placeAt(a,w,'flightdeck')
    interact(w,a);stroll(a,w,70)
    assert.equal(w.zone,'apron')
    assert.equal(a.journey.phase,'done')
  }
})

test('A380 can resume upper guidance on either edge of the top tread',()=>{
  const a=createFlight('circuit',{model:'a380'})
  for(const across of [-1,1])for(const up of [false,true]){
    const w=walkState(a,'internal')
    stroll(a,w,.1,{ahead:1})
    stroll(a,w,49*stepSize,{across})
    assert.ok(Math.abs(w.x)>.305)
    stroll(a,w,6.1,{ahead:1})
    assert.equal(w.zone,'upper')
    interiorRoute(w,up);stroll(a,w,60)
    assert.equal(w.auto,null)
    if(up)assert.equal(interact(w,a),true)
    else assert.equal(w.zone,'apron')
  }
})

test('First class crossover clears the last suite shelf on each model',()=>{
  for(const model of ['a380','b748']){
    const a=createFlight('circuit',{model})
    const shelf=(model==='a380'?-28.9:-29.41)+.406
    const w=Object.assign(walkState(a,'door'),{x:0,yaw:0})
    stroll(a,w,1,{ahead:1})
    assert.ok(w.z-shelf>=.31,w.z-shelf)
    assert.ok(w.z-shelf<.33)
    interiorRoute(w,false);stroll(a,w,25)
    assert.equal(w.zone,'apron')
  }
})

test('Main deck exit handles and the opposite wall stop a walker on both sides',()=>{
  for(const model of ['a380','b748'])for(const sign of [-1,1]){
    const a=createFlight('circuit',{model})
    for(const z of [-13.94,.82,13.54]){
      const w=Object.assign(walkState(a,'cabin'),{x:sign*aisle,z,yaw:sign*Math.PI/2})
      stroll(a,w,2,{ahead:1})
      const clearance=2.782-.101/2-sign*w.x
      assert.ok(clearance>=.31&&clearance<.33,[z,w.x,clearance])
      interiorRoute(w,false);stroll(a,w,60)
      assert.equal(w.zone,'apron')
    }
  }
})

test('747 upper exit has headroom and a transverse path to the single aisle',()=>{
  const a=createFlight('circuit'),cabin=createCabin()
  for(const sign of [-1,1]){
    const w=Object.assign(walkState(a,'upper'),{z:-22.93,yaw:sign*Math.PI/2})
    stroll(a,w,2,{ahead:1})
    assert.ok(sign*w.x>1.54&&sign*w.x<1.58,w.x)
    for(const y of [.28,.91,1.68,1.83]){
      const ray=new T.Raycaster(new T.Vector3(0,floorHeight+upperRise+y,-22.93),new T.Vector3(sign,0,0),0,1.74)
      assert.equal(ray.intersectObject(cabin).length,0)
    }
    interact(w,a);stroll(a,w,15)
    assert.equal(interact(w,a),true)
  }
})

test('apron chase lens retracts at trucks and engines even beyond the wing root',()=>{
  for(const sign of [-1,1])for(const [wide,x,z] of [
    [true,25.7,2.64],[true,14.8,-6.45],[true,6.23,2.185],[true,2.63,5.455],[true,0,-31.395],
    [false,21.8,2.78],[false,11.4,-5.1],[false,5.5,1.12],[false,1.92,4.19],[false,0,-26.22]]){
    const start=sign*(x+3.5),length=apronLens(wide,start,z,-sign,0,0,4.35)
    assert.ok(length>0&&length<2.5,[wide,x,z,length])
    if(x>10)near(apronLens(wide,start,z,sign,0,0,4.35),4.35)
  }
})

test('747 upper signs and transverse escape strips follow main and backup power',()=>{
  const a=createFlight('circuit'),cabin=createCabin()
  const signs=cabin.getObjectsByProperty('name','Upper exit'),path=cabin.getObjectByName('Upper path')
  assert.equal(signs.length,2)
  path.computeBoundingBox()
  assert.ok(path.boundingBox.max.x>1.84)
  const check=(lit,escape)=>{
    cabin.userData.sync(a,false)
    for(const sign of signs)near(sign.material.color.r,lit?1:.14)
    assert.equal(path.visible,escape)
  }
  a.system.bus=true;cabinStep(a,1);check(true,false)
  a.system.bus=false;cabinStep(a,1);check(true,true)
  cabinStep(a,599);check(false,false)
})

test('upper landing clears the aisle and all exit openings at standing height',()=>{
  for(const sign of [-1,1]){
    const ray=(x,y,z,dx,dz,length)=>new T.Raycaster(new T.Vector3(sign*x,floorHeight+upperRise+y,z),
      new T.Vector3(sign*dx,0,dz),0,length).intersectObject(upper)
    for(const y of [.62,1.34,1.78])assert.equal(ray(.954,y,-12.78,0,1,5.28).length,0)
    for(const z of upperDoors)for(const y of [1.668,1.747,1.818])
      assert.equal(ray(1.245,y,z,1,0,.79).length,0)
    const bin=ray(1.245,1.781,-29.55+5.98/8,1,0,.5)
    assert.ok(bin.length>=3)
    assert.ok(bin.at(-1).distance-bin[0].distance<.01)
  }
})

test('first class end cap closes both sidewall seams to the floor',()=>{
  for(const [cabin,nose,width] of [[wide,-32.7,2.106],[createCabin(),-35.42,1.959]]){
    const cap=cabin.children.find(o=>!o.name&&o.material?.isMeshStandardMaterial&&o.material.vertexColors&&!o.material.map&&o.material.name==='polymer')
    for(const sign of [-1,1])for(const y of [.035,.4,.699]){
      const ray=new T.Raycaster(new T.Vector3(sign*(width-.014),floorHeight+y,nose+.4),new T.Vector3(0,0,-1),0,.45)
      near(ray.intersectObject(cap)[0].distance,.4)
    }
  }
})
