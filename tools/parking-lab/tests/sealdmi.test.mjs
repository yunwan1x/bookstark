import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {makeLayout,scenes} from '../src/scenes/garage/layout.js'
import {dmiRoadPower,dmiCluster,dmiStatus,dmiBands} from '../src/vehicles/sealdmi-display.js'
import {demoFrames} from '../src/physics/motor.js'
import {defaultEye} from '../src/controls/drivers.js'
import {windscreenDepth} from '../src/vehicles/front-shell.js'
import {sealPanes} from '../src/vehicles/sealdmi-trim.js'
import {rearOpening} from '../src/cockpit/rear-opening.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const r=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)r.format='module'
  return r
}})
const {makeCar,registrationIndex}=await import('../src/vehicles/cars.js')
const {cnBody}=await import('../src/vehicles/cn-shell.js')
const {makeCabin}=await import('../src/cockpit/cabin3d.js')
const {makeMirrors}=await import('../src/mirrors/mirror-mesh.js')
const {Raycaster,Vector3,BufferGeometry,Mesh,DoubleSide,Color}=await import('three')
hook.deregister()

const car=fleet.find(s=>s.id==='sealdmi')

test('后轮拱的开口不能在上方的整片门板留下高光折痕',()=>{
  const {position,normal,surface}=cnBody(car,car.tireRadius).attributes
  const side=new BufferGeometry(),index=[]
  side.setAttribute('position',position)
  side.setAttribute('normal',normal)
  const leading=car.l/2-car.rear-car.tireRadius-.048
  for(let i=0;i<position.count;i+=3)if(surface.getX(i)===1&&
    Math.abs(position.getZ(i)-leading)<.15)index.push(i,i+1,i+2)
  side.setIndex(index)
  const target=new Mesh(side),ray=new Raycaster()
  target.material.side=DoubleSide
  // Stay at least 80 mm away from the sharp lip. In a 10 mm step on
  // the door a 6° normal change would already swing a reflection by 12°.
  for(const s of [-1,1])for(const y of [.68,.76]){
    ray.ray.direction.set(-s,0,0)
    let prior
    for(let i=-5;i<=4;i++){
      const z=leading+i*.01
      ray.ray.origin.set(s*1.2,y,z)
      const hit=ray.intersectObject(target,false)[0]
      assert.ok(hit&&hit.point.x*s>.90)
      if(prior)assert.ok(prior.angleTo(hit.normal)<Math.PI/30,`y=${y}, z=${z}`)
      prior=hit.normal
    }
  }
})

test('海豹 DM-i 后排两侧头枕为平滑皮革，仅两侧带金属色标志，中间保持放低',()=>{
  const {headX,headY,headZ,sill}=rearOpening(car)
  const {position:p,color,finish}=makeCabin(car).children[0].geometry.attributes
  const logo=new Color(0xb3857e),tint=new Color()
  for(const s of [-1,0,1]){
    const cx=s*headX,cy=s?headY:sill-.076,cz=s?headZ:headZ-.054
    let metal=0,leather=0
    for(let i=0;i<p.count;i++){
      if(Math.abs(p.getX(i)-cx)>.083||Math.abs(p.getY(i)-cy)>.052)continue
      const d=cz-p.getZ(i)
      if(d<(s?.066:.039)||d>(s?.091:.062))continue
      assert.notEqual(finish.getX(i),8)
      if(finish.getX(i)===0)leather++
      tint.fromBufferAttribute(color,i)
      if(Math.abs(tint.r-logo.r)+Math.abs(tint.g-logo.g)+Math.abs(tint.b-logo.b)<.0001)metal++
    }
    assert.ok(leather>20)
    assert.equal(metal>0,!!s)
  }
})

test('功率是带阻力、坡度补偿的轮端估算，倒车加速为正，缺数据时不编造读数',()=>{
  assert.equal(dmiRoadPower({v:0}),0)
  assert.equal(dmiRoadPower({v:1}),null)
  for(const v of [-1,1]){
    assert.equal(dmiRoadPower({v,driveAcceleration:1.35}),3)
    assert.equal(dmiRoadPower({v,driveAcceleration:-3.4}),-6)
  }
  const highway=driveAcceleration=>dmiRoadPower({v:100/3.6,highway:{ego:{driveAcceleration}}})
  assert.equal(highway(0),13)
  assert.ok(highway(.294)>highway(0)&&highway(-.294)<0)
  const frames=demoFrames(makeLayout(0,car,false),car)
  assert.ok(frames.some(s=>s.gear==='R'&&dmiRoadPower(s)>0))
  assert.ok(frames.some(s=>s.braking&&dmiRoadPower(s)<0))
  assert.ok(frames.every(s=>Number.isFinite(dmiRoadPower(s))))
})

test('原车仪表布局为上挡位、左功率、右速度',()=>{
  const track=new Map()
  const c=new Proxy({fillText:(str,x,y)=>track.set(str,[x,y]),
    createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},
  {get:(o,k)=>o[k]??(()=>{})})
  dmiCluster(c,{v:-1,gear:'R',driveAcceleration:1.35},'3.6','行驶中')
  assert.deepEqual(track.get('R'),[450,67])
  assert.deepEqual(track.get('3'),[160,193])
  assert.deepEqual(track.get('3.6'),[740,193])
  assert.ok(track.has('kW · 估算'))
})
function displayTrace(){
  const labels=new Map()
  const ctx=new Proxy({
    fillText:(word,x,y)=>labels.set(x+','+y,word),
    createLinearGradient:()=>({addColorStop(){}}),
    createRadialGradient:()=>({addColorStop(){}})
  },{get:(o,k)=>o[k]??(()=>{})})
  return {ctx,map:{},at:(x,y)=>labels.get(x+','+y)}
}

test('海豹 DM-i 仪表车形只显示实际制动，不把停车保持当作制动灯',()=>{
  // The two rear icons must follow the same service-braking flag as the exterior.
  for(const gear of ['P','N','R','D'])for(const hold of [false,true])for(const braking of [false,true]){
    const lamps=[],g={addColorStop(){}}
    let rear=false
    const value={
      createLinearGradient:()=>g,createRadialGradient:()=>g,
      beginPath(){rear=false},
      roundRect(x,y,w,h){rear=y===49&&w===18&&h===7},
      fill(){if(rear)lamps.push(this.fillStyle)}
    }
    const ctx=new Proxy(value,{get:(o,k)=>o[k]??(()=>{})})
    dmiCluster(ctx,{gear,hold,braking,v:0},'0.0','驻停')
    assert.deepEqual(lamps,Array(2).fill(braking?'#de4839':'#b4908a'))
  }
})

test('海豹 DM-i 驻车和空挡时，仪表、驾驶状态页和倒车影像下沿与所挂挡位一致',()=>{
  const gauge=displayTrace(),screen=displayTrace(),top=displayTrace(),bottom=displayTrace()
  const update=dmiBands([top,bottom])
  const parked=demoFrames(makeLayout(0,car,false),car).at(-1)
  assert.equal(parked.gear,'P')
  for(const [gear,expected] of [['P','驻车'],['N','空挡'],['P','驻车']]){
    for(const braking of [false,true]){
      const state={...parked,gear,braking}
      dmiCluster(gauge.ctx,state,'0.0','驻停')
      dmiStatus(screen.ctx,state,'0.0')
      assert.equal(gauge.at(450,67),gear)
      assert.equal(gauge.at(778,316),expected)
      assert.equal(screen.at(180,272),expected)
      for(const camera of [false,true]){
        update(state,{camera})
        assert.equal(bottom.at(72,68),gear)
        assert.equal(bottom.at(camera?746:680,71),expected)
      }
    }
  }
})

test('海豹 DM-i 挡位提示保留制动、倒车、行车和高速巡航显示',()=>{
  const gauge=displayTrace(),screen=displayTrace(),top=displayTrace(),bottom=displayTrace()
  const update=dmiBands([top,bottom])
  for(const [state,mode,status,band] of [
    [{gear:'R',v:-.8},'倒车','倒车','滑行'],
    [{gear:'D',v:.6,gas:true},'行车','低速行驶','加速'],
    [{gear:'D',v:0,gas:true,rigid:{still:true}},'受阻','受阻','受阻'],
    [{gear:'R',v:0,gas:true,rigid:{still:true}},'受阻','受阻','受阻'],
    [{gear:'R',v:-.4,braking:true},'制动','制动','制动'],
    [{gear:'D',v:1,braking:true},'制动','制动','制动'],
    [{gear:'D',v:28,highway:{target:105,ego:{s:112}}},'巡航','巡航设定  105','巡航设定  105 km/h'],
    [{gear:'D',v:28,highway:{mode:'manual',status:'滑行',target:105,ego:{s:112}}},'手动','手动驾驶','滑行']
  ]){
    dmiCluster(gauge.ctx,state,'0.0','')
    dmiStatus(screen.ctx,state,'0.0')
    update(state,{camera:true})
    assert.equal(gauge.at(778,316),mode)
    assert.equal(screen.at(180,272),status)
    assert.equal(bottom.at(state.highway?680:746,71),band)
  }
})

test('海豹 DM-i 倒车影像在盘辐遮挡仪表时也显示实时车速，方向盘打满仍逐次更新',()=>{
  const top=displayTrace(),bottom=displayTrace(),update=dmiBands([top,bottom])
  const frame=demoFrames(makeLayout(0,car,false),car).find(s=>s.gear==='R'&&s.wheel===540&&s.v<-.1)
  assert.ok(frame)
  const speed=v=>(Math.abs(v)*3.6).toFixed(1)
  for(const v of [frame.v,-.37,-.89,0,1.46]){
    const s={...frame,v,gear:v>0?'D':'R'}
    update(s,{camera:true})
    assert.equal(bottom.at(273,71),'右 540°')
    assert.equal(bottom.at(501,73),speed(v)+' km/h')
    assert.equal(bottom.at(72,68),s.gear)
  }
  const solo=displayTrace(),noCamera=dmiBands([top,solo])
  noCamera(frame,{camera:false})
  assert.equal(solo.at(501,73),undefined)
  noCamera({...frame,gear:'D',highway:{ego:{s:55},target:105}},{camera:true})
  assert.equal(solo.at(501,73),undefined)
  assert.equal(solo.at(680,71),'巡航设定  105 km/h')
})

const close=(a,b,tol=.00001)=>assert.ok(Math.abs(a-b)<tol,a+' ≠ '+b)

test('海豹 DM-i 的指定车牌只在主车和对应的镜像车身绘制，停车场同款保留独立牌照',()=>{
  const old=globalThis.document
  const mark=()=>{
    const words=[]
    const c=new Proxy({
      createLinearGradient(){return {addColorStop(){}}},
      fillText(letter){words.push(letter)}
    },{get:(o,k)=>o[k]??(()=>{})})
    return {getContext:()=>c,words}
  }
  globalThis.document={createElement:mark}
  try{
    const labels=c=>makeCar(c).children[0].material.uniforms.plates.value.image
    const own=labels(car)
    assert.equal(own.words.join(''),'皖AFH6913')
    assert.deepEqual([own.width,own.height],[960,280])
    assert.equal(registrationIndex(car),32)
    assert.equal(labels({...car,noHousing:true}),own)
    // Nearby cars may use the same province and city as the player.
    // Check complete registrations, ignoring the fleet atlas separator.
    const checkFleet=(sheet,count)=>{
      assert.notEqual(sheet,own)
      const numbers=sheet.words.join('').replaceAll('·','').match(/[\u4e00-\u9fff][A-Z][A-Z0-9]{5,6}/g)??[]
      assert.equal(numbers.length,count)
      assert.equal(new Set(numbers).size,count)
      assert.ok(numbers.some(n=>n.startsWith('皖A')))
      assert.ok(!numbers.includes(own.words.join('')))
    }
    const ev=labels(fleet.find(c=>c.id==='et5'))
    checkFleet(ev,64)
    let other=0
    for(const i of scenes.keys())for(const p of makeLayout(i,car,false).parked){
      if(p.id!==car.id)continue
      const same=labels(p)
      assert.notEqual(registrationIndex(p),32)
      checkFleet(same,32)
      other++
    }
    assert.ok(other>0)
  }finally{
    if(old)globalThis.document=old
    else delete globalThis.document
  }
})

test('海豹 DM-i 前后绿牌的尺寸与高度，前牌底座贴合且保留两侧格栅',()=>{
  const g=cnBody(car,car.tireRadius)
  const {position:p,surface:k}=g.attributes
  const n=g.attributes.normal
  for(let i=0;i<n.count;i++)assert.ok(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))>.998)
  for(const dir of [-1,1]){
    const x=[],y=[],z=[]
    for(let i=0;i<p.count;i++){
      if(k.getX(i)!==8||dir*p.getZ(i)<=0)continue
      x.push(p.getX(i));y.push(p.getY(i));z.push(dir*p.getZ(i))
    }
    const extent=v=>Math.max(...v)-Math.min(...v)
    close(extent(x),.48);close(extent(y),.14)
    close((Math.min(...y)+Math.max(...y))*.5,dir>0?.465:.442,.002)
    close(Math.max(...z),car.l/2)
    assert.ok(new Set(x).size>10)
  }
  const front=new BufferGeometry(),index=[]
  front.setAttribute('position',p)
  for(let i=0;i<p.count;i+=3)if(p.getZ(i)<-.42*car.l)index.push(i,i+1,i+2)
  front.setIndex(index)
  const target=new Mesh(front)
  target.material.side=DoubleSide
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,1))
  // A flat bezel stays immediately behind the plate. Test the first
  // visible surface, including the bracket, on each of the three slats.
  for(const dir of [-1,1])for(const y of [.390,.438,.480]){
    for(const [x,part,limit] of [[.236,8,.001],[.243,7,.009],[.25,3,.027],[.27,3,.03]]){
      ray.ray.origin.set(dir*x,y,-3)
      const hit=ray.intersectObject(target,false)[0]
      assert.ok(hit&&k.getX(hit.face.a)===part,`at x=${dir*x} y=${y}`)
      assert.ok(hit.point.z+car.l/2<=limit)
    }
  }
  target.material.dispose()
  front.dispose()
  g.dispose()
})

test('海豹 DM-i 的内镜雨量传感器底座贴合前挡，调镜不移动底座',()=>{
  const {group,update}=makeMirrors(car,[{},{},{}],true)
  const a=group.getObjectByName('Roof console and swivel').geometry.attributes.position
  const base=24*5
  for(let ring=0;ring<3;ring++){
    const i=24*ring+18
    close(a.getZ(i),windscreenDepth(car,a.getX(i),a.getY(i)))
  }
  const before=a.array.slice()
  update({...defaultEye(),mirrorFit:[[0,0,0,1200],[14,-4,-5,0],[0,0,0,1200]]})
  assert.deepEqual(a.array.slice(0,3*base),before.slice(0,3*base))
  close(a.getX(base)-before[3*base],.014)
  close(a.getY(base)-before[3*base+1],-.004)
  close(a.getZ(base)-before[3*base+2],-.005)
})

test('座舱顶棚只在两块天窗下透光，前缘、两侧和横梁不漏光',()=>{
  const cabin=makeCabin(car)
  const source=cabin.children[0],points=source.geometry.attributes.position
  const y=car.h*.946-.003,indices=[]
  for(let i=0;i<points.count;i+=3){
    if(Math.max(points.getY(i),points.getY(i+1),points.getY(i+2))>y)indices.push(i,i+1,i+2)
  }
  const g=new BufferGeometry().setAttribute('position',points).setIndex(indices)
  const roof=new Mesh(g,source.material)
  const ray=new Raycaster(new Vector3(),new Vector3(0,1,0))
  for(const x of [-.581,-.42,-.21,0,.21,.42,.581])for(let i=0;i<108;i++){
    const z=.082+i*.01
    ray.ray.origin.set(x,y,z)
    const aperture=Math.abs(x)<.494&&sealPanes.some(([u,v])=>z>car.l*u+.06&&z<car.l*v-.06)
    assert.equal(!ray.intersectObject(roof).length,aperture,'x='+x+' z='+z)
  }
})
