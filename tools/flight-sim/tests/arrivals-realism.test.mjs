import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js'
import {arrivals} from '../src/render/terminal-arrivals.js'

const fixtures=[],cases=[]
function kit(records){
  const k={hk:true,animate(draw){
    const parts=[]
    cases.push({parts,update:draw(kit(parts))})
  }}
  for(const op of ['box','round','tube','sign','screen','photo','plant','seat','post']){
    k[op]=(...args)=>{
      const [x,y,z,w,h,l,color,finish,yaw]=args
      records.push({op,x,y,z,w,h,l,color,finish,yaw,args})
    }
  }
  return k
}
const root=new T.Group()
arrivals({...kit(fixtures),T,root})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b)

test('R41 claim cases have rounded halves and a recessed continuous zipper',()=>{
  assert.equal(cases.length,16)
  for(const {parts:[base,lid,tape,teeth]} of cases){
    near(base.y-base.h/2,0)
    for(const p of [base,lid,tape,teeth])assert.equal(p.op,'round')
    assert.ok(tape.w<teeth.w&&teeth.w<base.w&&teeth.l<base.l)
    assert.ok(base.y+base.h/2>tape.y-tape.h/2)
    assert.ok(lid.y-lid.h/2<tape.y+tape.h/2)
  }
})

test('R42 four outboard wheel tyres and concentric hubs clear the bed and lid',()=>{
  for(const {parts} of cases){
    const [base,lid]=parts
    const wheels=parts.filter(p=>p.op==='tube'&&p.z>.06)
    assert.equal(wheels.length,4)
    const centres=new Set()
    for(const {x:[x,y,a],y:[end,h,b],z:size} of wheels){
      near(x,end);near(y,h)
      assert.ok(x>base.w/2&&y>size/2&&y+size/2<lid.y+lid.h/2)
      centres.add([y,a].join('/'))
      assert.ok(parts.some(p=>p.op==='tube'&&p.z<size&&p.x[0]===x&&p.x[1]===y&&p.x[2]<a&&p.y[2]>b))
    }
    assert.equal(centres.size,4)
  }
})

test('R43 moulded ribs taper on rigid luggage, webbing and buckles wrap the fabric pockets',()=>{
  const counts=new Set()
  for(const {parts} of cases){
    const [base,lid]=parts,top=lid.y+lid.h/2
    if(base.finish==='linen'){
      const straps=parts.filter(p=>p.w===.035&&p.h===top)
      assert.equal(straps.length,4)
      for(const strap of straps){
        near(Math.abs(strap.z),base.l/2)
        assert.ok(parts.some(p=>p.x===strap.x&&p.w===.049&&p.y>top+.04))
      }
    }else{
      const ribs=parts.filter(p=>p.op==='round'&&p.y>=top&&p.color===base.color)
      counts.add(ribs.length)
      assert.ok(ribs[0].w<ribs[(ribs.length-1)/2].w)
    }
  }
  assert.deepEqual(counts,new Set([5,7]))
})

test('R44 routing marks stay printed on angled cases with room between the straps',()=>{
  const angles=new Set()
  for(const {parts,update} of cases){
    const paper=parts.find(p=>p.l===.189)
    const print=parts.slice(parts.indexOf(paper)+1)
    assert.ok(print.length>=10)
    for(const p of print){
      near(p.y-p.h/2,paper.y+paper.h/2)
      near(p.x,paper.x)
      assert.ok(Math.hypot(p.x-paper.x,p.z)+p.l/2<paper.l/2)
    }
    if(paper.finish==='linen'){
      const edge=paper.w/2
      assert.ok(Math.abs(paper.x)+edge<parts[0].w*.257-.0245)
    }
    const rotation={}
    update({rotation,position:{set(){}}},0)
    angles.add(rotation.y)
  }
  assert.ok(angles.size>6)
})

test('R45 reclaim surface, contact shadows and luggage share a continuous lap',()=>{
  const tracks=root.children.filter(mesh=>mesh.name==='Baggage reclaim slats')
  assert.equal(tracks.length,2)
  const lap=42+Math.PI*4.8
  let first=0
  for(const track of tracks){
    const {position,normal,uv}=track.geometry.attributes
    for(let i=0;i<position.count;i++){
      assert.ok(normal.getY(i)>.99)
      near(position.getY(i),.573)
      if(i>=2)assert.ok(uv.getX(i)>uv.getX(i-2))
    }
    near(uv.getX(position.count-1),lap)
    near(position.getX(0),position.getX(position.count-2))
    near(position.getZ(0),position.getZ(position.count-2))
    const shader={uniforms:{},vertexShader:'#include <uv_vertex>',fragmentShader:'#include <opaque_fragment>'}
    track.material.onBeforeCompile(shader)
    const {travel,centres,extent}=shader.uniforms,n=centres.value.length/4
    for(const t of [0,23,46,lap/.49+.071]){
      for(let i=0;i<n;i++){
        const obj=new T.Group(),item=cases[first+i]
        item.update(obj,t)
        near(travel.value,t*.49%lap)
        near(centres.value[4*i]+track.position.x,obj.position.x)
        near(centres.value[4*i+1]+track.position.z,obj.position.z)
        near(centres.value[4*i+2],Math.cos(obj.rotation.y))
        near(extent.value[2*i],item.parts[0].w*.46)
      }
    }
    first+=n
  }
  assert.equal(first,cases.length)
})

test('R46 segmented apron carries the warning stripe around all four ends',()=>{
  const trim=fixtures.filter(p=>p.op==='box'&&p.y===.572&&p.l===.032)
  assert.equal(trim.length,4+4*36)
  for(const p of trim){
    const r=Math.hypot(Math.max(0,Math.abs(Math.abs(p.x)-17)-10.5),p.z-52)
    near(r,2.952)
    if(p.yaw)assert.ok(p.w>=2*r*Math.tan(Math.PI/72))
    else near(p.w,21)
    near(p.y+p.h/2,.5775)
  }
  const panels=fixtures.filter(p=>p.op==='box'&&p.y===.303&&p.h===.279)
  assert.equal(panels.length,4*36)
  assert.ok(panels.every(p=>p.finish==='brushed'))
})

test('R47 gravity rollers descend from the feed curtains without encroaching on luggage',()=>{
  const rollers=fixtures.filter(p=>p.op==='tube'&&p.z===.081&&p.h==='brushed')
  assert.equal(rollers.length,28)
  for(let i=0;i<rollers.length;i+=7){
    const lane=rollers.slice(i,i+7)
    for(const [j,{x:a,y:b}] of lane.entries()){
      near(a[1],b[1]);near(a[2],b[2])
      near(b[0]-a[0],4.37)
      assert.ok(Math.abs(a[2]-52)+.041<1.9)
      if(j)assert.ok(a[1]<lane[j-1].x[1]&&Math.abs(a[2]-52)>Math.abs(lane[j-1].x[2]-52))
    }
    assert.ok(lane.at(-1).x[1]+.041<.751)
  }
})

test('R48 three horizontal wheel axles per cart, tyres touch the rubber mat',()=>{
  const wheels=fixtures.filter(p=>p.op==='tube'&&p.z===.13&&p.h==='rubber')
  const mats=fixtures.filter(p=>p.op==='box'&&p.w===2.51&&p.h===.086)
  assert.equal(wheels.length,4*9*3)
  for(const mat of mats){
    const group=wheels.filter(({x:[x,,z]})=>Math.abs(x-mat.x)<mat.w/2&&Math.abs(z-mat.z)<mat.l/2)
    assert.equal(group.length,27)
    for(const {x:a,y:b,z:diameter} of group){
      near(a[1]-diameter/2,mat.y+mat.h/2)
      near(a[1],b[1]);near(a[2],b[2]);near(b[0]-a[0],.05)
    }
  }
  assert.equal(fixtures.filter(p=>p.w===.01&&p.h===.153&&p.l===.012).length,360)
})

test('R49 immigration and customs cabinets stand on full-length shoes with recessed optical windows',()=>{
  const bases=fixtures.filter(p=>p.op==='box'&&p.w===.396&&p.l===1.874)
  assert.equal(bases.length,22)
  for(const p of bases){
    near(p.y-p.h/2,0)
    const panels=fixtures.filter(q=>q.op==='box'&&q.z===p.z&&Math.abs(q.x-p.x)<.201)
    const rail=panels.find(q=>q.w===.392)
    assert.ok(rail.y-rail.h/2<p.y+p.h/2)
    assert.equal(panels.filter(q=>q.finish==='glazing'&&q.l>1).length,2)
  }
  assert.equal(fixtures.filter(p=>p.op==='box'&&p.w===2.786&&p.y===p.h/2).length,10)
})

test('R50 glass meeting rails are gripped at four corners with mounting shoes at floor level',()=>{
  for(const x of [-2.96,2.96]){
    const span=fixtures.filter(p=>p.x===x&&Math.abs(p.z-74.12)<3.2)
    const glass=span.filter(p=>p.finish==='glass')
    assert.equal(glass.length,4)
    for(const panel of glass){
      const clips=span.filter(p=>p.w===.048&&Math.abs(p.z-panel.z)<panel.l/2)
      assert.equal(clips.length,4)
      for(const p of clips){
        assert.ok(Math.abs(p.y-panel.y)+p.h/2<panel.h/2)
        assert.ok(Math.abs(p.z-panel.z)+p.l/2+.063/2>.775)
      }
    }
    assert.equal(span.filter(p=>p.op==='post'&&p.y===p.h/2).length,5)
  }
})

test('R45 island contacts lie on the terrazzo surface, leaving the belt clear',()=>{
  const shades=root.children.filter(mesh=>mesh.name==='Baggage island contacts')
  assert.equal(shades.length,2)
  for(const mesh of shades){
    assert.equal(mesh.material.depthWrite,false)
    const {position,color}=mesh.geometry.attributes
    assert.equal(color.itemSize,4)
    const geometry=mesh.geometry.clone()
    geometry.computeVertexNormals()
    for(let i=0;i<position.count;i++){
      near(position.getY(i),.731)
      assert.ok(geometry.attributes.normal.getY(i)>.99)
      const rim=Math.hypot(Math.max(0,Math.abs(Math.abs(position.getX(i))-17)-10.5),position.getZ(i)+52)
      assert.ok(rim<1.679)
      if(i%60>=40)near(color.getW(i),0)
    }
  }
})

test('R46 curved panel latches stay beside the seams, clear of their centre lines',()=>{
  const latches=fixtures.filter(p=>p.op==='box'&&p.w===.078&&p.h===.022&&p.yaw)
  const seams=fixtures.filter(p=>p.op==='box'&&p.h===.255&&p.w===.009)
  assert.equal(latches.length,24)
  for(const latch of latches){
    const seam=seams.find(p=>p.yaw===latch.yaw&&Math.hypot(p.x-latch.x,p.z-latch.z)<.1)
    assert.ok(seam)
    const offset=(latch.x-seam.x)*Math.cos(latch.yaw)+(latch.z-seam.z)*Math.sin(latch.yaw)
    assert.ok(Math.abs(offset)>(seam.w+latch.w)/2)
  }
})
