import test from 'node:test'
import assert from 'node:assert/strict'
import {curvature,angles,measuredWheels,advance} from '../src/physics/physics.js'
import {steeringPoints,createCalibration,checkSteering,parsePoints} from '../src/cockpit/steering.js'
import {wheelTable,loadWheelTable,relativeWheelRows,runCheck} from '../src/training/field-test.js'
import {driverCars,defaultEye,driverPreferences,restoreDriver,profileFor} from '../src/controls/drivers.js'
import {createState,step,forecast} from '../src/physics/motor.js'
const car=driverCars.find(c=>c.id==='golf'),points=[42.5,164,310,450,540]
const sample=wheelTable(car,points).map(([a,l,r,R])=>[a,l*.97,r*1.03,R*(a>0?.98:1.01)])
const close=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
const rad=Math.PI/180
test('振幅列表按数值排序，保留旧车默认模板与自定义曲线',()=>{
 assert.deepEqual(steeringPoints(car),[90,180,360,540])
 assert.deepEqual(parsePoints(car,'450， 164、310;42.5 540'),points)
 const left=[55,17,9,6,5],right=[59,16,8,6,4.8]
 const c=createCalibration(car,{left,right},points)
 assert.deepEqual(steeringPoints(c),points)
 assert.equal(measuredWheels(c),false)
 assert.equal(checkSteering(c,'right',450,'rear').knot,true)
 close(checkSteering(c,'right',495,'rear').predicted,2/(1/6+1/4.8))
 assert.deepEqual(steeringPoints(createCalibration(c,{left,right})),points)
 assert.throws(()=>createCalibration(car,{left,right},[42.5,164,310,450,450]))
 for(const text of ['','540','1.5,0,540','-10,540','33,33,540','90,180','90,541','90,540,NaN','90,Infinity'])assert.throws(()=>parsePoints(car,text))
})
test('不等间距双轮表按左、右各自插值。超限钳位与独立核对使用同一曲线',()=>{
 const c=loadWheelTable(car,[...sample].reverse())
 assert.equal(measuredWheels(c),true)
 assert.deepEqual(steeringPoints(c),points)
 wheelTable(c).forEach((r,i)=>r.forEach((v,j)=>close(v,sample[i][j])))
 for(const sign of [-1,1]){
   const [a,b]=[450,540].map(d=>sample.find(row=>row[0]===sign*d))
   for(const d of [450,478.6,495,530,540,700]){
     const t=Math.min(1,(d-450)/90)
     const w=angles(c,sign*d)
     close(w.left/rad,sign*(a[1]*(1-t)+b[1]*t))
     close(w.right/rad,sign*(a[2]*(1-t)+b[2]*t))
     close(curvature(c,sign*d),sign*((1-t)/a[3]+t/b[3]))
   }
 }
 const data=sample.map(([a,l,r])=>[a,l,r]).concat([[405,0,0],[-495,0,0]])
 const result=runCheck(c,'wheels',data)
 assert.equal(result.knots,10)
 close(result.stats[0].mean,(Math.abs(angles(c,405).left)+Math.abs(angles(c,-495).left))/(2*rad))
 assert.equal(runCheck(c,'pose',[[450,-5,0,5,0]]).stats.length,0)
})
test('清理仪器零位前保留原始带符号读数，换算不改变曲率和行程',()=>{
 const left=-.79,right=.82
 const raw=sample.map(([a,l,r,R])=>[a,left+Math.sign(a)*l,right+Math.sign(a)*r,R])
 const snapshot=structuredClone(raw)
 const corrected=relativeWheelRows(car,raw,left,right)
 assert.deepEqual(raw,snapshot)
 corrected.forEach((row,i)=>row.forEach((value,j)=>close(value,sample[i][j])))
 const mapped=loadWheelTable(car,corrected)
 assert.deepEqual(angles(mapped,0),{left:0,right:0})
 close(curvature(mapped,0),0)
 assert.throws(()=>relativeWheelRows(car,raw,undefined,right))
 assert.throws(()=>relativeWheelRows(car,raw,90,right))
 assert.throws(()=>relativeWheelRows(car,sample,0,0))
})
test('拒绝单侧漏行、重复点、越界、无满打与不合理轮角或半径',()=>{
 const before=JSON.stringify(sample)
 for(const rows of [
    sample.slice(1),sample.slice(0,-1),sample.filter(([a])=>Math.abs(a)!==540),
    [...sample,sample[0]],[[0,1,2,3],...sample],sample.map(([a,...rest])=>[a*2,...rest]),
    ...[[1,65],[1,0],[2,NaN],[2,64],[3,0],[3,1e4],[3,4]].map(([key,value])=>{
       const rows=structuredClone(sample);rows[0][key]=value;return rows
    })
 ])assert.throws(()=>loadWheelTable(car,rows))
 assert.equal(JSON.stringify(sample),before)
})
test('同车型存档跨重载保留任意测点；其他车型仍使用独立模板',()=>{
 const c=loadWheelTable(car,sample)
 const prefs=JSON.parse(JSON.stringify(driverPreferences(c,defaultEye(),{})))
 const restored=restoreDriver(prefs)
 assert.deepEqual(restored.car.steeringMap,c.steeringMap)
 const other=profileFor(driverCars[0],restored.profiles)
 assert.equal(other.car.steeringMap,undefined)
 const road={start:{x:.3,z:-1,yaw:.04},obstacles:[]}
 for(const [deg,gear] of [[-495,'D'],[405,'R']]){
   const s=createState(road,restored.car)
   s.gear=gear
   step(s,road,c,{target:deg},2)
   const predicted=forecast(s,road,c)[50]
   const expected=advance(road.start,c,deg,gear==='R'?-4:4)
   for(const k of ['x','z','yaw'])close(predicted[k],expected[k])
   s.v=(gear==='R'?-1:1)*7/3.6
   step(s,road,c,{target:deg,gas:true},4/Math.abs(s.v))
   for(const k of ['x','z','yaw'])close(s.pose[k],expected[k])
 }
})
