import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {roadAdditions,roadsideFleet} from '../src/vehicles/road-fleet.js'
import {driverCars} from '../src/controls/drivers.js'
import {makeNetwork} from '../src/scenes/free/network.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {addExpress} from '../src/scenes/free/express.js'
import {createTraffic} from '../src/scenes/free/traffic.js'
import {serviceFleet} from '../src/scenes/highway/service-plan.js'
import {tollTraffic} from '../src/scenes/highway/toll-layout.js'
import {trafficModel,trafficPaint,freightSize} from '../src/scenes/highway/highway-sim.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const r=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)r.format='module'
  return r
}})
const {Vector3}=await import('three')
const {makeCar}=await import('../src/vehicles/cars.js')
const {makeHighwayTraffic}=await import('../src/scenes/highway/highway-traffic.js')
hooks.deregister()
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<.00001,actual+' vs '+expected)
const sample=Array.from({length:28},(_,i)=>i)
const serial=c=>sample.find(i=>trafficModel(i)===c)

test('新增七款车在市区、高速和车位都有分布，保留三辆驾驶车和出租车',()=>{
  assert.deepEqual(driverCars.map(c=>c.id),['su7','golf','sealdmi'])
  for(const id of [17,591])assert.equal(trafficModel(id).id,'b17')
  assert.equal(trafficModel(600).id,'golf')
  assert.equal(new Set(sample.map(trafficModel)).size,12)
  assert.deepEqual(new Set(sample.map(trafficModel)),new Set(roadsideFleet))
  const net=configureStreets(makeNetwork(addExpress),24),traffic=createTraffic(net,24)
  const carModels=xs=>xs.filter(v=>v.type==='car').map(v=>trafficModel(v.id))
  const service=serviceFleet(0,trafficModel,freightSize)
  const toll=tollTraffic(trafficModel,freightSize).vehicles
  for(const c of roadAdditions){
    const count=sample.filter(i=>trafficModel(i)===c).length
    assert.equal(count,c.ev||c.phev?3:2)
    assert.equal(new Set(sample.slice(0,7).map(i=>trafficPaint(i*28+serial(c)))).size,7)
    for(const line of [traffic.city,traffic.highways.flat(),service,toll]){
      assert.ok(carModels(line).includes(c),c.id)
      for(const v of line.filter(v=>v.type==='car'&&trafficModel(v.id)===c)){
        for(const key of ['w','l','h'])near(v[key],c[key])
        if(v.body){
          assert.equal(v.body.id,c.id)
          for(const key of ['wb','rear','front','track'])near(v.body[key],c[key])
        }
      }
    }
    assert.ok(net.bays.some(b=>b.busy&&b.car.id===c.id))
    // Parked cars find an ID matching the physical body in their own block.
    for(let start=100000;start<100000+28*70;start+=70)
      assert.ok(sample.some(j=>trafficModel(start+j)===c))
  }
})

test('新车型近车网格复用，车身、轮距和车轴与碰撞模型配套',t=>{
  for(const c of roadAdditions){
    near(c.front+c.rear+c.wb,c.l)
    const car=makeCar(c),twin=makeCar({...c,color:0x888888})
    const shell=car.children[0].geometry
    t.after(()=>{car.children[0].material.dispose();twin.children[0].material.dispose()})
    assert.equal(shell,twin.children[0].geometry)
    assert.notEqual(car.children[0].material,twin.children[0].material)
    assert.ok(shell.index.count/3<32000)
    const {position:p,normal:n,surface:k}=shell.attributes
    const a=new Vector3(),b=new Vector3(),d=new Vector3()
    const i=shell.index.array
    for(let j=0;j<i.length;j+=3){
      const x=i[j],y=i[j+1],z=i[j+2]
      assert.equal(k.getX(x),k.getX(y))
      assert.equal(k.getX(y),k.getX(z))
      a.fromBufferAttribute(p,x);b.fromBufferAttribute(p,y).sub(a);d.fromBufferAttribute(p,z).sub(a)
      assert.ok(b.cross(d).lengthSq()>1e-16,c.id+' '+j)
    }
    for(let j=0;j<n.count;j++)near(a.fromBufferAttribute(n,j).length(),1)
    for(const [key,side,back] of [['left',-1,false],['right',1,false],['rearLeft',-1,true],['rearRight',1,true]]){
      const pos=car.userData[key].position
      near(pos.x,side*(back?c.rearTrack:c.track)/2)
      near(pos.z,back?c.l/2-c.rear:c.front-c.l/2)
      near(pos.y,c.tireRadius)
    }
  }
})

test('插混、纯电和燃油小客车的号牌在跟车和远处保持同一编号，刹车、转向照常工作',t=>{
  const group=makeHighwayTraffic()
  t.after(()=>group.userData.dispose())
  const traffic=roadAdditions.map(c=>{
    const id=serial(c)
    return {...c,id,x:0,z:-7,s:7,type:'car',travel:12,brake:true,yaw:0,signal:1}
  })
  const draw=()=>group.userData.update({city:true,ego:{x:0,z:0,s:0},traffic,time:0})
  draw()
  const sheets=[]
  for(const v of traffic){
    const car=group.getObjectByName('Highway car '+v.id)
    const m=car.children[0].material
    sheets.push(m.uniforms.plates.value)
    assert.equal(m.uniforms.id.value,(v.ev||v.phev?33:1)+v.id%31)
    assert.equal(m.uniforms.signalState.value.y,1)
    assert.equal(m.uniforms.trafficBlink.value,+(v.id*.37%1<.5))
    assert.notEqual(car.userData.left.rotation.x,0)
    v.z=-57
  }
  assert.notEqual(sheets[0],sheets[1])
  assert.equal(sheets[1],sheets[2])
  assert.equal(sheets[0],sheets[3])
  for(const sheet of sheets.slice(4))assert.equal(sheet,sheets[1])
  draw()
  for(const [i,v] of traffic.entries()){
    const mesh=group.getObjectByName('City '+trafficModel(v.id).id)
    assert.equal(mesh.material.uniforms.plates.value,sheets[i])
    const state=mesh.geometry.attributes.trafficState
    assert.equal(state.getZ(0),(v.ev||v.phev?33:1)+v.id%31)
    assert.equal(state.getY(0),1)
    assert.equal(state.getX(0),+(v.id*.37%1<.5))
  }
})
