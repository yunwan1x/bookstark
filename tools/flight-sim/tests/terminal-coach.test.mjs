import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js'
import {coach} from '../src/render/terminal-coach.js'
function scene(route=1,real=true){
  const root=real?new T.Group():null,calls=[]
  const u=route===1?-23.27:-38.92,d=105.105
  const k={root,T:real?T:undefined,hk:route===1,night:route===2}
  for(const op of ['box','tube','round','sign','post'])k[op]=(...args)=>calls.push([op,...args])
  coach(k,u,d,route)
  return {calls,u,d,root}
}
const {root,calls,u,d}=scene()
const geo=name=>root.getObjectByName(name).geometry
const extent=name=>new T.Box3().setFromObject(root.getObjectByName(name)).getSize(new T.Vector3())

test('R21 • round shoulders and crowned roof use smooth lofts',()=>{
  const g=geo('Coach enamel'),size=extent('Coach enamel')
  assert.equal(g.attributes.position.count,14*28)
  assert.ok(size.x>11.6&&size.x<11.8&&Math.abs(size.z-2.5)<.001)
  assert.ok(g.attributes.normal.getY(13*28+3)>.95)
  assert.ok(g.attributes.normal.getX(3*28)>.98)
  assert.ok(scene(1,false).calls.length)
})

test('R22 • tapered HVAC pack leaves overhead clearance',()=>{
  const b=new T.Box3().setFromObject(root.getObjectByName('Roof pack'))
  assert.ok(b.min.y<3.23&&b.max.y<3.44)
  assert.ok(extent('Roof pack').z<1.89)
  assert.equal(calls.filter(a=>a[4]===.016&&a[5]===.092).length,34)
})
test('R23 • four wheel lips, ground contact and ten vent apertures per rim',()=>{
  const b=new T.Box3().setFromObject(root.getObjectByName('Commercial tread'))
  assert.ok(Math.abs(b.min.y-.02)<.0001&&b.max.y>1.09)
  assert.equal(calls.filter(a=>a[0]==='tube'&&a[3]===.084).length,40)
  assert.equal(calls.filter(a=>a[0]==='tube'&&a[3]===.034).length,40)
})



test('R24 • front glass rakes back as it wraps the nose',()=>{
  const p=geo('Wrapped windscreens').attributes.position
  const first=p.count/2
  assert.ok(p.getX(first+6)-p.getX(first+9*21+6)>.21)
  assert.ok(p.getX(first+6)-p.getX(first)>.31)
  assert.ok(p.getX(first+84+10)-p.getX(first+84+6)>.021)
  assert.equal(calls.find(a=>a[0]==='sign'&&a[8]==='E')[6],'A1')
})

test('R25 • single tinted pane per side, normals face out',()=>{
  const glass=root.getObjectByName('Solar tint')
  const m=glass.material,n=glass.geometry.attributes.normal
  assert.equal(m.side,T.FrontSide)
  assert.ok(!m.depthWrite&&m.transparent&&m.opacity<.5)
  assert.ok(n.getZ(0)<-.98&&n.getZ(16)>.98)
  assert.equal(calls.filter(a=>a[4]===.031&&a[8]==='glass').length,2)
})

test('R26 • split entry panes and threshold clear front wheel and sidewalk',()=>{
  const door=calls.filter(a=>a[4]===.474&&a[8]==='glazing')
  assert.equal(door.length,4)
  for(const [,x,,z,w] of door)assert.ok(x-w/2>u+3.514+.568&&z>102.72&&z<d)
  assert.ok(scene(2,false).calls.some(a=>a[0]==='sign'&&a[6].includes('乗車口')))
})

test('R27 • 9 rows of paired reclining seats with overhead lamps',()=>{
  assert.equal(geo('Reclining backs').attributes.position.count,36*4*7)
  const seats=calls.filter(a=>[.487,.418].includes(a[4])&&a[8]==='linen')
  assert.equal(seats.length,36)
  for(const a of seats)assert.ok(Math.abs(a[3]-d)-a[4]/2>.24&&a[1]<u+4)
  assert.equal(calls.filter(a=>a[4]===1.089&&a[8]==='lit').length,16)
})

test('R28 • ribbon curves up rear quarter and ends before door',()=>{
  const ribbon=root.getObjectByName('Express ribbon')
  const p=ribbon.geometry.attributes.position
  assert.ok(p.getY(0)-p.getY(33)>.5)
  assert.ok(p.getX(p.count-1)<4.128)
  assert.notEqual(ribbon.material.color.getHex(),scene(2).root.getObjectByName(ribbon.name).material.color.getHex())
  assert.equal(calls.filter(a=>a[4]===1.079&&a[8]==='brushed').length,10)
})

test('R29 • side markers, LED arrays, headlamp pairs, night tail intensity',()=>{
  assert.equal(calls.filter(a=>a[4]===.122&&a[8]==='lit').length,8)
  assert.equal(calls.filter(a=>a[4]===.014&&a[8]==='lit').length,12)
  assert.equal(calls.filter(a=>a[0]==='tube'&&a[3]===.117&&a[5]==='lit').length,4)
  const tail=r=>r.getObjectByName('Rear combination lamps').material.emissiveIntensity
  assert.ok(tail(scene(2).root)>tail(root))
})

test('R30 • contact alpha, all surfaces and route positions stay within apron',t=>{
  for(const route of [1,2]){
    const {root,calls}=scene(route)
    assert.deepEqual(calls,scene(route,false).calls)
    const patch=root.getObjectByName('Coach contacts').geometry
    const a=patch.attributes.color
    assert.equal(a.itemSize,4)
    assert.ok(a.getW(0)>.7&&a.getW(159)===0)
    let triangles=0,meshes=0
    root.traverse(o=>{
      if(!o.geometry)return
      const {index,attributes}=o.geometry
      assert.ok(attributes.position.array.every(Number.isFinite))
      assert.ok(index.array.every(i=>i<attributes.position.count))
      triangles+=index.count/3
      meshes++
    })
    const b=new T.Box3().setFromObject(root)
    assert.ok(b.max.z< -102.72&&b.min.z> -111&&b.min.x> -54&&b.max.x<0)
    assert.ok(b.min.y>.017&&b.max.y<3.45)
    assert.ok(meshes<=10&&triangles<16000)
    const centre=root.children[0].position.x
    for(const [op,x,y,d,w,h,l,color,finish,yaw] of calls){
      if(op==='tube'){
        for(const [u,v,z] of [x,y]){
          assert.ok(v>=d/2&&z-d/2>102.72&&u>-54)
          assert.ok(Math.abs(u-centre)<=5.92,'tube outside vehicle')
        }
      }else if(op!=='sign'){
        assert.ok(d-(yaw?w:l)/2>102.72&&y-h/2>=0&&x>-54)
        assert.ok(Math.abs(x-centre)+(yaw?l:w)/2<=5.92,'body outside vehicle')
      }
    }
    if(route===1)t.diagnostic(meshes+' meshes, '+triangles+' triangles, '+calls.length+' kit calls per bus')
  }
})

test('R27 regression • every curtain and tie-back stays inside the window strip',()=>{
  const folds=calls.filter(a=>a[0]==='tube'&&a[3]===.069&&a[5]==='linen')
  assert.equal(folds.length,24)
  for(const [,a,b] of folds)for(const p of [a,b])assert.ok(Math.abs(p[0]-u)<4.16)
  const ties=calls.filter(a=>a[4]===.229)
  assert.equal(ties.length,6)
  for(const [,x] of ties)assert.ok(Math.abs(x-u)<4.16)
})

test('R24 regression • glass shares all shoulder corners with skirt and roof',()=>{
  const shell=geo('Coach enamel').attributes.position
  const glass=geo('Wrapped windscreens').attributes.position
  const corner=(attr,index)=>new T.Vector3().fromBufferAttribute(attr,index)
  for(const end of [0,1])for(const top of [0,1])for(let j=0;j<14;j++){
    const i=end===1?(j+21)%28:j+7
    const k=j+(j>=7?7:0)
    const a=corner(shell,(6+top)*28+i),b=corner(glass,end*210+top*189+k)
    assert.ok(a.distanceTo(b)<.00001)
  }
})
