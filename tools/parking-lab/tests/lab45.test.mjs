import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars,defaultEye,profileFor,driverPreferences} from '../src/controls/drivers.js'
import {curvature,angles,measuredWheels} from '../src/physics/physics.js'
import {nearest,createState,step} from '../src/physics/motor.js'
import {frontTires} from '../src/physics/footprint.js'
import {landmarks,clearance} from '../src/training/measure-math.js'
import {loadWheelTable,wheelTable,parseTable,runCheck} from '../src/training/field-test.js'
import {wheelLoad,checkLoad} from '../src/physics/tire-load.js'
import {defaultRearLens,rearPixel} from '../src/camera/camera.js'
import {checkSteering} from '../src/cockpit/steering.js'
const su=driverCars.find(c=>c.id==='su7')
const pose={x:0,z:0,yaw:0},blank={obstacles:[],start:pose}
const t={frontKg:1100,rearKg:950,frontK:200,rearK:200}
const base={...su,tireLoad:t}
const close=(actual,want,tol=1e-9)=>assert.ok(Math.abs(actual-want)<tol,actual+' vs '+want)
const rad=Math.PI/180
test('静载与周长相互独立，前后轮分别使用对应轴参数',()=>{
 const car={...base,tireLoad:{...t,frontCirc:2100,rearCirc:2120}}
 checkLoad(car)
 close(wheelLoad(car).deflection,.0269775)
 close(wheelLoad(car,true).deflection,.02329875)
 const s=createState(blank,car)
 step(s,blank,car,{gas:true},1)
 close(s.roll[0],s.pose.z*2*Math.PI/2.1)
 close(s.roll[3],s.pose.z*2*Math.PI/2.12)
 const points=landmarks(blank,car,s,defaultEye()).filter(p=>p.kind==='wheel')
 close(points[0].y,car.tireRadius-.0269775)
 close(points[1].y,car.tireRadius-.02329875)
 assert.throws(()=>checkLoad({...car,tireLoad:{...t,frontK:1}}))
 assert.throws(()=>checkLoad({...car,tireLoad:{...t,rearCirc:123}}))
})
test('轮胎压缩改变低柱水平截面，碰撞与三维净距都必须判接触',()=>{
 const low={x:1.09374241202172,z:-1.6080619000221774,w:.02,l:.02,h:.05}
 const l={...blank,obstacles:[low]},s={pose,wheel:432}
 assert.ok(nearest(pose,l,su,null,432)>0)
 assert.equal(nearest(pose,l,base,null,432),0)
 assert.equal(clearance(l,base,s,low).distance,0)
 assert.ok(frontTires(pose,base,432,low.h)[1].l>frontTires(pose,su,432,low.h)[1].l)
})
test('滚动、双轮读数与后轴曲率分开测量，左右轮分开插值',()=>{
 const rows=wheelTable(su).map(([a,l,r,R])=>[a,l*.97,r*1.025,R*1.01])
 const car=loadWheelTable(su,[...rows].reverse())
 assert.ok(measuredWheels(car))
 for(const [a,l,r,R] of rows){
   const w=angles(car,a), side=a<0?'left':'right'
   close(w.left/rad,Math.sign(a)*l)
   close(w.right/rad,Math.sign(a)*r)
   close(curvature(car,a),Math.sign(a)/R)
   close(checkSteering(car,side,Math.abs(a),'innerAngle').predicted,a<0?l:r)
 }
 const s={...createState(blank,car),wheel:180}
 step(s,blank,car,{gas:true},1)
 const k=curvature(car,180),{left,right}=angles(car,180)
 close(s.roll[0],.675*((1+k*car.track/2)*Math.cos(left)+k*car.wb*Math.sin(left))/car.tireRadius)
 close(s.roll[1],.675*((1-k*car.track/2)*Math.cos(right)+k*car.wb*Math.sin(right))/car.tireRadius)
 const {stats,knots}=runCheck(car,'wheels',[...rows.map(r=>r.slice(0,3)),[270,0,0]])
 assert.equal(knots,8)
 close(stats[0].mean,angles(car,270).left/rad)
 assert.equal(runCheck(car,'wheels',rows).stats.length,0)
 assert.throws(()=>loadWheelTable(car,rows.slice(1)))
 assert.throws(()=>loadWheelTable(car,[...rows.slice(1),rows[1]]))
})
test('留出轨迹、鱼眼核对口径与错误输入',()=>{
 const car={...base,rearLens:defaultRearLens(su,'fisheye')}
 const p=rearPixel(car,{x:.4,y:.2,z:4})
 const x=runCheck(car,'camera',[[.4,.2,4,p.u*600-.5,p.v*330-.5]])
 assert.deepEqual(x.diffs,[[0,0]])
 assert.throws(()=>runCheck(car,'camera',[[1,0,-5,80,70]]))
 assert.deepEqual(runCheck(car,'pose',[[0,-5,0,5,0]]).diffs,[[0,0,0]])
 assert.deepEqual(parseTable('10， 2.2，3.1\n-12\t2\t2.1',3),[[10,2.2,3.1],[-12,2,2.1]])
 for(const s of ['','1,,3','1,2,','1,2,NaN','1,2,Infinity','4,4'])assert.throws(()=>parseTable(s,3))
})
test('人体设定按车型保存，镜面基准锁定时曲率切换保持法线',async()=>{
 const cfg={...defaultEye(),neck:true,eyeSide:-1,ipd:72,levelPitch:true,stature:175,binocular:true,mirrorBase:1}
 const p=driverPreferences(su,cfg,{})
 assert.deepEqual(profileFor(su,p.profiles).eyes,cfg)
 const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
 const hook=registerHooks({resolve(name,c,next){
   const r=next(name==='three'?vendor:name,c)
   if(name==='three'||c.parentURL===vendor)r.format='module'
   return r
 }})
 const {mirrorGeometry}=await import('../src/mirrors/optics.js')
 hook.deregister()
 for(const i of [0,2]){
    const normal=convex=>mirrorGeometry(pose,su,{...cfg,convex},i).n
    close(normal(false).distanceTo(normal(true)),0)
 }
})
