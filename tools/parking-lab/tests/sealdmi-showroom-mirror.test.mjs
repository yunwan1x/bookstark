import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {doorMirrorPose} from '../src/physics/footprint.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(s,c,next){
  const r=next(s==='three'?vendor:s,c)
  if(s==='three'||c.parentURL===vendor)r.format='module'
  return r
}})
const {Matrix4,PerspectiveCamera,Vector3}=await import('three')
const {exteriorBody}=await import('../src/vehicles/cars.js')
const {showroomLens}=await import('../src/scenes/showroom/showroom-stage.js')
hook.deregister()

const car=fleet.find(c=>c.id==='sealdmi'),{y:cy,z:cz}=doorMirrorPose(car)
const display={showroomMirrorShell:true}
const repeater=(a,i)=>a.surface.getX(i)===3&&a.uv.getX(i)===1

test('展厅海豹 DM-i 的被动镜壳不混用驾驶、无壳镜像或其它车的几何缓存',()=>{
  const before=exteriorBody(car).body,show=exteriorBody(car,display).body
  assert.notEqual(show,before)
  assert.equal(exteriorBody(car).body,before)
  for(const c of [{...car,noHousing:true},fleet.find(c=>c.id==='seal')])
    assert.equal(exteriorBody(c,display).body,exteriorBody(c).body)
  const a=(before.index?before.toNonIndexed():before).attributes,b=show.attributes
  assert.deepEqual(a.uv.array,b.uv.array)
  const [p,q]=[a.position,b.position]
  assert.equal(p.count,q.count)
  let changed=0,signal=0,paint=0
  for(let i=0;i<p.count;i++){
    const material=a.surface.getX(i),showMaterial=b.surface.getX(i)
    const move=p.getX(i)!==q.getX(i)||p.getY(i)!==q.getY(i)||p.getZ(i)!==q.getZ(i)
    if(repeater(a,i)){
      assert.equal(move,false)
      assert.equal(showMaterial,material)
      signal++
    }
    if(!move&&material===showMaterial)continue
    for(const v of [p,q])assert.ok(Math.abs(v.getX(i))>.87&&Math.abs(v.getZ(i)-cz)<.114&&Math.abs(v.getY(i)-cy)<.083)
    if(material!==showMaterial){
      assert.equal(material,7)
      assert.equal(showMaterial,1)
      paint++
    }
    changed++
  }
  assert.ok(changed>0&&signal>0&&paint>0)
})

// Use the actual showroom projection. Resolve all opaque frame triangles,
// not just the angle of the glass normal, to catch glass leaking at grazing
// angles despite the passive shader being double-sided.
function coverage(geometry,angle,natural){
  const camera=new PerspectiveCamera(23,1091/900,.15,50),yaw=new Matrix4().makeRotationY(natural?angle:0)
  showroomLens(camera,car,angle,1091/900,natural)
  const {position:p,surface}=geometry.attributes,{index}=geometry,near=Math.sign(angle)
  const project=v=>{
    v.applyMatrix4(yaw).project(camera)
    return [(v.x+1)*1091,(1-v.y)*900,v.z]
  }
  const result=new Map()
  for(let i=0;i<(index?.count??p.count);i+=3){
    const corners=[0,1,2].map(j=>index?index.getX(i+j):i+j)
    const vs=corners.map(k=>new Vector3().fromBufferAttribute(p,k))
    if(vs.some(v=>near*v.x<.865||Math.abs(v.z-cz)>.172||Math.abs(v.y-cy)>.083))continue
    const [[a,b,x],[c,d,y],[e,f,z]]=vs.map(project)
    const det=(c-a)*(f-b)-(e-a)*(d-b)
    if(Math.abs(det)<1e-9)continue
    const kind=repeater(geometry.attributes,corners[0])?16:surface.getX(corners[0])
    for(let u=Math.ceil(Math.min(a,c,e));u<=Math.max(a,c,e);u++)
      for(let v=Math.ceil(Math.min(b,d,f));v<=Math.max(b,d,f);v++){
        const h=((u-a)*(f-b)-(e-a)*(v-b))/det,k=((c-a)*(v-b)-(u-a)*(d-b))/det
        if(h<0||k<0||h+k>1)continue
        const depth=x+h*(y-x)+k*(z-x),key=v*4096+u
        if(depth<(result.get(key)?.depth??Infinity))result.set(key,{depth,kind})
      }
  }
  let glass=0,signal=0
  const pixels=[]
  for(const [key,{kind}] of result){
    if(kind===2)glass++
    if(kind===16)signal++
    pixels.push([-near*(key%4096),Math.floor(key/4096),kind])
  }
  // The upper aft rim, not the whole pod, caught the old vertical
  // black wall. Keep the underside separate from this paint assertion.
  const rows=pixels.map(p=>p[1]),mid=(Math.min(...rows)+Math.max(...rows))*.5
  const upper=pixels.filter(p=>p[1]<mid),back=Math.max(...upper.map(p=>p[0]))
  const rim=upper.filter(p=>p[0]>back-16)
  const paintedRim=rim.filter(p=>p[2]===1).length/rim.length
  return {glass,signal,paintedRim}
}

test('海豹 DM-i 展厅正侧不露出大椭圆镜片，后斜仍见镜面且转向条未被遮挡',()=>{
  const a=exteriorBody(car).body,b=exteriorBody(car,display).body
  for(const natural of [false,true])for(const side of [-1,1])for(const [angle,view] of [
    [.524,'front'],[Math.PI/2,'side'],[2.636,'rear']
  ]){
    const stock=coverage(a,side*angle,natural),show=coverage(b,side*angle,natural)
    assert.ok(stock.signal>0)
    assert.equal(show.signal,stock.signal)
    if(view==='side'){
      assert.ok(stock.glass>200)
      assert.equal(show.glass,0)
      assert.ok(show.paintedRim>.88,'paint wraps to the rounded upper rim')
    }else if(view==='rear'){
      assert.ok(show.glass>stock.glass*.75)
    }else assert.equal(show.glass,0)
  }
})
