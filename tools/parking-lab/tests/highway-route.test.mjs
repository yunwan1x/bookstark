import test from 'node:test'
import assert from 'node:assert/strict'
import {roadPose,centreAtDepth} from '../src/scenes/highway/highway-sim.js'
import {infrastructure,nearestStructure,underpassDistance,blockLength} from '../src/scenes/highway/highway-route.js'
import {crossingTraffic} from '../src/scenes/highway/highway-crossing.js'
import {fields} from '../src/scenes/highway/highway-village.js'
import {cloudDrift,daylightAt} from '../src/scenes/highway/highway-weather.js'

function close(a,b,tol=1e-7){assert.ok(Math.abs(a-b)<tol,a+' differs from '+b)}

test('长弯跨越山谷，远景所用的中线反解在路段接头、负里程与多圈后保持准确', t=>{
  let left=0,right=0,peak=0
  for(let s=-29520;s<56230;s+=5.143){
    const p=roadPose(s),q=roadPose(s+.05)
    close(centreAtDepth(-p.z),p.x)
    close(Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z),.05)
    left=Math.min(left,p.yaw)
    right=Math.max(right,p.yaw)
    peak=Math.max(peak,Math.abs(q.yaw-p.yaw)/.05)
  }
  assert.ok(left<-.39&&right>.39&&peak<.001)
  t.diagnostic(JSON.stringify({minHeading:left,maxHeading:right,maxHeadingRatePerMetre:peak}))
})

test('桥梁与路牌在各自路段内，跨空白区时仍引用最近的同一座结构',()=>{
  const types=new Set(),gaps=new Set()
  let previous
  for(let i=-38;i<82;i++){
    const start=i*blockLength
    const site=infrastructure(start)
    assert.equal(site.index,i)
    assert.equal(infrastructure(start+blockLength-.001),site)
    for(const key of ['bridge','sign','back']){
      if(site[key]===null)continue
      assert.ok(site[key]>=start&&site[key]<start+blockLength)
      assert.equal(nearestStructure(site[key],key)[key],site[key])
      for(const offset of [0,211,785,1079.8]){
        const s=start+offset
        const candidates=Array.from({length:7},(_,j)=>infrastructure(s+(j-3)*blockLength)[key])
        const minimum=Math.min(...candidates.filter(n=>n!==null).map(n=>Math.abs(s-n)))
        close(Math.abs(nearestStructure(s,key)[key]-s),minimum)
      }
    }
    if(site.bridge!==null){
      for(const offset of [-18,-14.25,-10.5,-3.75,0,3.75]){
        const mid=site.bridge+site.skew*(offset+7.125)
        close(underpassDistance(mid,offset),0)
        close(underpassDistance(mid+6,offset),6)
        close(underpassDistance(mid-6,offset),6)
      }
      if(previous!==undefined)gaps.add(site.bridge-previous)
      previous=site.bridge
      types.add(site.deck)
    }
  }
  assert.equal(types.size,3)
  assert.ok(gaps.size>24)
})

test('桥上横向车辆落在桥面两条车道上，运动速度和航向一致，不加入主路车道队列',()=>{
  let count=0
  for(let i=-1;i<25;i++){
    const {bridge,skew}=infrastructure(i*blockLength)
    if(bridge===null)continue
    const ego={s:bridge-51},cars=[]
    const pose=roadPose(bridge,-7.125,ego.s),cs=Math.cos(pose.yaw),sn=Math.sin(pose.yaw)
    for(let time=0;time<51;time+=.167){
      const sim={ego,time,traffic:cars}
      for(const v of crossingTraffic(sim)){
        const dx=v.x-pose.x,dz=v.z-pose.z
        const longitudinal=dx*sn-dz*cs,across=dx*cs+dz*sn
        close(Math.abs(longitudinal-skew*across)/Math.hypot(1,skew),1.92)
        close(v.y-pose.y,7.865)
        assert.ok(v.crossing&&v.y>6.3)
        const next=crossingTraffic({...sim,time:time+.001}).find(c=>c.id===v.id)
        if(next){
          close((next.x-v.x)/.001,Math.sin(v.yaw)*v.v)
          close((next.z-v.z)/.001,-Math.cos(v.yaw)*v.v)
          count++
        }
      }
      assert.equal(cars.length,0)
    }
    assert.equal(crossingTraffic({ego:{s:bridge-361},time:10.38}).length,0)
  }
  assert.ok(count>1000)
})

test('农田渐变不跨越桥台，云层沿里程缓变，暂停期间完全静止',()=>{
  let lo=1,hi=0
  for(let i=-21;i<34;i++){
    const s=i*blockLength,{bridge}=infrastructure(s)
    for(const side of [-1,1]){
      close(fields(s,side),0)
      close(fields(s-.001,side),0,1e-6)
      if(bridge!==null)close(fields(bridge,side),0)
    }
    const offset=s+945
    const sky=cloudDrift(offset,32.5)
    assert.ok(sky.every(Number.isFinite))
    assert.deepEqual(sky,cloudDrift(offset,32.5))
    assert.notDeepEqual(sky,cloudDrift(offset,33.5))
    for(let j=0;j<1080;j+=11.5){
      const dt=1/60,p=daylightAt(s+j,41)
      assert.ok(Math.abs(daylightAt(s+j+33.4*dt,41+dt)-p)<.0065)
      lo=Math.min(lo,p);hi=Math.max(hi,p)
    }
  }
  assert.ok(hi===1&&lo>.42&&lo<.55)
})
