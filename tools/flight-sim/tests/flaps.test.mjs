import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {makeWing,bending} from './src/render/wings.js'
    export {superWing,flex380} from './src/render/a380-wing.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,makeWing,superWing,bending,flex380}=await import('data:text/javascript;base64,'+
  Buffer.from(result.outputFiles[0].contents).toString('base64'))
const close=(a,b,eps=1e-5)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
const skin=part=>part.children.find(o=>o.material?.name==='Trailing-edge enamel')
const pick=(half,name)=>half.children.filter(o=>o.name===name)

function fixture(wide){
  const root=new T.Group(),map=new T.Texture(),shared=[]
  const m=new Proxy({wing:new T.MeshPhysicalMaterial({map}),spoiler:new T.MeshStandardMaterial({map})},
    {get:(o,k)=>o[k]??=new T.MeshBasicMaterial()})
  const make=wide?superWing:makeWing
  const left=make(root,m,-1,shared),right=make(root,m,1,shared)
  const a={time:0,system:{nav:true,bus:true,spoiler:0,aileron:0}}
  const frame=(angle,load=0,stick=0,spoilers=0)=>{
    a.flaps=angle
    a.system.aileron=stick
    a.system.spoiler=spoilers
    left(a,load);right(a,load)
    root.updateMatrixWorld(true)
  }
  frame(0)
  return {left:root.children[0],right:root.children[1],map,frame}
}

function rows(group,well=false){
  const {position,uv}=skin(group).geometry.attributes
  const result=new Map()
  for(let i=0;i<position.count;i++){
    const q=uv.getX(i)
    if(well?q<2||q>3:q>1)continue
    const p=new T.Vector3().fromBufferAttribute(position,i)
    if(!result.has(p.x))result.set(p.x,[])
    result.get(p.x).push(p)
  }
  return result
}

// Compare an actual panel cross section with its mating cove. The
// second slot is checked in the rotating main panel's coordinate system.
function clearance(group,fixed){
  const wells=rows(fixed,true)
  const relative=fixed.matrixWorld.clone().invert().multiply(group.matrixWorld)
  for(const [x,line] of rows(group)){
    const well=wells.get(x)
    assert.ok(well,'missing lip at '+x)
    const lip=well[0]
    for(const p of line){
      p.applyMatrix4(relative)
      close(x,p.x)
      if(p.z>=lip.z-1e-6)continue
      const k=well.findIndex(q=>q.y<p.y)
      const note=group.name+' x='+x+' at '+p.toArray()
      assert.ok(k>0,'outside the fixed wing '+note)
      const a=well[k-1],b=well[k]
      const z=a.z+(p.y-a.y)*(b.z-a.z)/(b.y-a.y)
      assert.ok(p.z>z,'nose intersected the cove '+note)
    }
  }
}

for(const wide of [false,true]){
  const type=wide?'A380':'747-8'
  test(type+' nests the rounded nose in its own well throughout the sweep and under aileron input',()=>{
    const {frame,left,right}=fixture(wide)
    for(const angle of [0,.1,2,5,10,15,20,25,30,10,0]){
      frame(angle,1.7,1,angle===30?1:0)
      for(const half of [left,right]){
        const main=pick(half,'Inboard flap')
        const tabs=pick(half,'Inboard aft flap')
        assert.equal(tabs.length,wide?0:main.length)
        const panels=half.children.filter(o=>o.isGroup&&skin(o)&&!tabs.includes(o))
        for(const group of panels)clearance(group,half)
        for(let i=0;i<tabs.length;i++)clearance(tabs[i],main[i])
        const theta=angle*Math.PI/180
        if(wide)close(main[0].quaternion.angleTo(new T.Quaternion()),theta)
        else{
          close(tabs[0].quaternion.angleTo(new T.Quaternion()),theta)
          if(angle>0)assert.ok(tabs[0].quaternion.x>main[0].quaternion.x)
        }
      }
    }
  })

  test(type+' shares mirrored skins and leaves adjacent subdivisions flush across flap settings',()=>{
    const {frame,left,right,map}=fixture(wide)
    const names=['Inboard flap','Outboard flap',wide?'Midboard flap':'Inboard aft flap']
    for(const angle of [0,10,30,18,0]){
      frame(angle,angle===10?-.6:2.45,.7,.84)
      for(const name of names){
        const port=pick(left,name),starboard=pick(right,name)
        assert.ok(port.length)
        for(let i=0;i<port.length;i++){
          const first=skin(port[i]),second=skin(starboard[i])
          assert.equal(first.geometry,second.geometry)
          assert.equal(first.material,second.material)
          assert.equal(first.material.map,map)
          const {position,uv}=first.geometry.attributes
          assert.ok([...uv.array].every(Number.isFinite))
          for(let k=0;k<position.count;k+=5){
            const l=first.localToWorld(first.getVertexPosition(k,new T.Vector3()))
            const r=second.localToWorld(second.getVertexPosition(k,new T.Vector3()))
            close(l.x,-r.x);close(l.y,r.y);close(l.z,r.z)
          }
        }
        if(port.length<2)continue
        const front=rows(port[0]),aft=rows(port[1])
        const x=Math.max(...front.keys())
        assert.ok(aft.has(x))
        for(const [k,p] of front.get(x).entries()){
          const a=port[0].localToWorld(p),b=port[1].localToWorld(aft.get(x)[k])
          close(a.distanceTo(b),0)
        }
      }
    }
  })

  test(type+' follows each carrier on flex and avoids redundant uploads with unchanged controls',()=>{
    const {right,frame}=fixture(wide)
    const rig=right.getObjectByName('Flap track carriages')
    assert.equal(rig.visible,false)
    const bend=wide?flex380:bending
    const lengths=new Map(),sliders=new Map()
    const matrices=()=>Array.from({length:rig.count},(_,i)=>{
      const m=new T.Matrix4()
      rig.getMatrixAt(i,m)
      assert.ok(m.determinant()>0)
      return m.elements
    })
    for(const angle of [10,20,30]){
      frame(angle)
      assert.ok(rig.visible&&rig.isInstancedMesh)
      const before=matrices(),version=rig.instanceMatrix.version
      frame(angle,0,1,1)
      assert.equal(rig.instanceMatrix.version,version)
      frame(angle,2.5,1,1)
      const after=matrices()
      const stations=new Set()
      for(let i=0;i<before.length;i++){
        const a=before[i],b=after[i]
        for(let j=0;j<16;j++)if(j!==13)assert.equal(a[j],b[j])
        if(Math.abs(a[4])<.1)continue
        // The axles run across the track. Their centres locate the
        // load-bearing station, unlike the rods on either side of it.
        stations.add(a[12])
        close(b[13]-a[13],2.5*bend(a[12]))
      }
      assert.equal(stations.size,wide?6:4)
      for(const x of stations){
        const spindle=width=>before.find(v=>v[12]===x&&Math.abs(v[4]-width)<1e-5)
        const carrier=spindle(.322),pin=spindle(.225)
        const length=Math.hypot(carrier[13]-pin[13],carrier[14]-pin[14])
        if(lengths.has(x)){
          close(lengths.get(x),length)
          if(wide)close(carrier[13],sliders.get(x)[13])
          assert.ok(Math.abs(carrier[14]-sliders.get(x)[14])>.001)
        }
        lengths.set(x,length)
        sliders.set(x,carrier)
      }
      assert.ok(rig.geometry.index.count*rig.count/3<3000)
    }
    frame(0)
    assert.equal(rig.visible,false)
  })
}

test('A380 inner panel has cylindrical travel and the two outer panels taper to the aileron',()=>{
  const {frame,right}=fixture(true)
  function shift(part,end){
    const {position,uv}=skin(part).geometry.attributes
    const points=[]
    for(let k=0;k<position.count;k++)if(uv.getX(k)===0)
      points.push(new T.Vector3().fromBufferAttribute(position,k))
    const centre=points.at(end?-2:0).clone().lerp(points.at(end?-1:1),.5)
    return centre.clone().applyMatrix4(part.matrix).sub(centre)
  }
  const inner=pick(right,'Inboard flap'),mid=pick(right,'Midboard flap'),outer=pick(right,'Outboard flap')
  for(const angle of [5,10,20,30]){
    frame(angle)
    const root=shift(inner[0],false),kink=shift(inner.at(-1),true)
    close(root.distanceTo(kink),0)
    assert.ok(root.z>0&&root.y<0)
    const split=shift(mid[0],true)
    const tip=shift(outer.at(-1),true)
    assert.ok(kink.z>split.z&&split.z>tip.z&&tip.z>0)
  }
})
