import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {roadPose} from '../src/scenes/highway/highway-sim.js'
import {infrastructure,blockLength} from '../src/scenes/highway/highway-route.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {Scene,Vector3,Raycaster,Frustum,Matrix4,PerspectiveCamera}=await import('three')
const {buildHighway}=await import('../src/scenes/highway/highway-world.js')
hooks.deregister()

const labels=[]
function fixture(){
  const document=globalThis.document
  const brush={fillRect(){},fillText(value){labels.push(value)},beginPath(){},moveTo(){},lineTo(){},ellipse(){},
    arc(){},roundRect(){},fill(){},save(){},restore(){},translate(){},scale(){}}
  globalThis.document={createElement:()=>({getContext:()=>brush})}
  try{
    const scene=new Scene(),root=buildHighway(scene,{})
    assert.equal(root.parent,scene)
    return root
  }finally{
    if(document===undefined)delete globalThis.document
    else globalThis.document=document
  }
}
const root=fixture()
const sections=()=>root.children.filter(g=>g.name==='Road section')
function move(s){
  root.userData.update(s)
  root.updateMatrixWorld(true)
}
function position(s,x,origin,y=0){
  const p=roadPose(s,x,origin)
  return new Vector3(p.x,p.y+y,p.z)
}

test('高速公路分段复用，跨分段、跨公里与回到起点后两幅路面仍按车道坐标拼接',()=>{
  const pool=new Set(sections())
  const lanes=[-18,-14.25,-10.5,-3.75,0,3.75]
  for(const origin of [0,179.99,180,305.5,1917,123456.8,0]){
    move(origin)
    const strips=sections().sort((a,b)=>a.userData.index-b.userData.index)
    assert.equal(strips.length,pool.size)
    let last
    for(const slot of strips){
      assert.ok(pool.has(slot))
      const mesh=slot.getObjectByName('pavement')
      const {position:xyz,uv}=mesh.geometry.attributes
      const start=slot.userData.index*180
      const edges=i=>new Vector3().fromBufferAttribute(xyz,i).applyMatrix4(mesh.matrixWorld)
      if(last){
        assert.ok(edges(0).distanceTo(last[0])<.00004)
        assert.ok(edges(1).distanceTo(last[1])<.00004)
      }
      for(let j=0;j<xyz.count;j+=12){
        const l=edges(j),r=edges(j+1)
        const low=4*uv.getX(j),high=4*uv.getX(j+1)
        const s=start+4*uv.getY(j)
        for(const x of lanes){
          const lane=l.clone().lerp(r,(x-low)/(high-low))
          assert.ok(lane.distanceTo(position(s,x,origin))<.00004)
        }
      }
      last=[edges(xyz.count-2),edges(xyz.count-1)]
    }
  }
})

test('驾驶位出发时三车道均能看到龙门架，六车道穿过桥下，牌架不侵入车道',()=>{
  move(0)
  const spans=sections().filter(g=>g.userData.index>=0&&g.userData.index<=2)
  const first=spans.find(g=>g.userData.index===0)
  const signs=first.getObjectByName('boards'),steel=first.getObjectByName('steel')
  assert.ok(signs.material.polygonOffset&&signs.material.polygonOffsetUnits<0)
  for(const lane of [-3.75,0,3.75]){
    const eye=position(0,lane,0,1.22),centre=position(96,lane,0,7.22)
    const ray=new Raycaster(eye,centre.clone().sub(eye).normalize(),0,106)
    const hit=ray.intersectObject(signs)[0]
    assert.ok(hit&&hit.distance>94&&hit.distance<97)
    // With a 45 mm near plane, a 5.5 mm gap to a metal face is too small
    // for a 24-bit depth buffer at the opening view's 96 m sight distance.
    const back=ray.intersectObject(steel)[0]
    assert.ok(back&&back.distance-hit.distance>.12)
  }
  const bridge=spans.find(g=>g.userData.index===2).getObjectByName('stone')
  for(const lane of [-18,-14.25,-10.5,-3.75,0,3.75]){
    const s=402+.18*(lane+7.125)
    const ray=new Raycaster(position(s,lane,0),new Vector3(0,1,0),.001,11)
    const hit=ray.intersectObject(bridge)[0]
    assert.ok(hit&&hit.distance>6.2&&hit.distance<7.7)
  }
})

test('远景省略小构件，阴影集中在近路段，稳定行驶不重建网格',t=>{
  move(0)
  const cam=new PerspectiveCamera(72,16/9,.045,1700)
  cam.position.set(0,1.22,0)
  cam.lookAt(.07,1.22,-1)
  cam.updateMatrixWorld(true)
  const frustum=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
  let triangles=0,calls=0,casters=0
  const geometry=new Map()
  root.traverseVisible(mesh=>{
    if(!mesh.geometry)return
    const g=mesh.geometry
    geometry.set(mesh,g)
    if(mesh.castShadow){
      assert.ok(Math.abs(mesh.parent.position.z)<=200)
      casters++
    }
    if(frustum.intersectsObject(mesh)){
      calls++
      triangles+=Math.min(g.index.count,g.drawRange.count)/3
    }
    assert.ok(Number.isFinite(g.boundingSphere.radius))
    if(g.attributes.color)assert.equal(g.attributes.color.count,g.attributes.position.count)
    if(g.attributes.rock)assert.equal(g.attributes.rock.count,g.attributes.position.count)
    assert.equal(g.attributes.position.count,g.attributes.uv.count)
  })
  assert.ok(casters>0&&calls<=48&&triangles<100000)
  move(47)
  for(const [mesh,g] of geometry)assert.equal(mesh.geometry,g)
  t.diagnostic(JSON.stringify({calls,triangles,casters}))
})

test('斜交桥的两个桥头支撑横向车流，最远的货车车角不穿进山坡',t=>{
  const ray=new Raycaster(),down=new Vector3(0,-1,0)
  let checked=0
  for(const id of [0,1,3,4,7,10,12,17,20,23]){
    const {bridge,skew}=infrastructure(id*blockLength)
    if(bridge===null)continue
    move(bridge)
    const parts=sections().filter(g=>Math.abs(g.userData.index*180+90-bridge)<160)
    const surfaces=parts.flatMap(g=>['land','stone'].map(n=>g.getObjectByName(n)))
    const p=roadPose(bridge,-7.125,bridge)
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw),k=Math.hypot(1,skew)
    for(const lane of [-1,1])for(const end of [-1,1]){
      for(const x of [71,84,92,98,102])for(const side of [-1.25,0,1.25]){
        const a=end*x/k,b=skew*a-lane*(1.92+side)*k
        ray.set(new Vector3(p.x+c*a+s*b,p.y+85,p.z+s*a-c*b),down)
        const hit=ray.intersectObjects(surfaces,false)[0]
        assert.equal(hit?.object.name,'stone','bridge '+bridge+' at '+a)
        assert.ok(Math.abs(hit.point.y-p.y-7.865)<.001)
        checked++
      }
    }
  }
  assert.ok(checked>=420)
  t.diagnostic(JSON.stringify({checked}))
})

test('里程牌按行驶距离递增，循环路段采用通用提示，不重复虚构城市的剩余距离',()=>{
  assert.ok(labels.includes('保持车距')&&labels.includes('系好安全带'))
  assert.ok(!labels.some(s=>/\d\s*(km|公里)/i.test(s)))
  move(0)
  for(const [station,expected] of [[64,'268'],[1064,'269']]){
    const slot=sections().find(g=>g.userData.index===Math.floor(station/180))
    const {uv}=slot.getObjectByName('boards').geometry.attributes
    let digits=''
    for(let i=0;i<uv.count;i+=4){
      const x=uv.getX(i)*2048
      if(uv.getY(i)<.01&&x>=576)digits+=Math.floor((x-576)/146)
    }
    assert.equal(digits,expected)
  }
})
