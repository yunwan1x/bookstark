import {test} from 'node:test'
import assert from 'node:assert/strict'
import {dmiFlank} from '../src/vehicles/sealdmi.js'
import {dmiFenderBlade,dmiRearCheek,dmiRocker,dmiAirCurtain,dmiCurtainReturn,dmiCurtainPanel} from '../src/vehicles/sealdmi-side.js'
import {fleet} from '../src/vehicles/fleet.js'

const c=fleet.find(s=>s.id==='sealdmi'), back=c.l/2-c.rear,front=back-c.wb,arch=c.tireRadius+.048
const range=values=>[Math.min(...values),Math.max(...values)]
const probe=fn=>{
  const faces=[]
  const ax=c.w/2
  const depth=(p,d)=>{p.depth=d;p.angle=1;return p}
  // A decreasing side panel and the corresponding rear projection meet
  // at the edge of the end face. We only test the relief topology here.
  fn({l:c.l,h:c.h,ax,front,back,arch,profile:()=>[.935,.88],at:(z,y,d)=>[d,y,z],
    sideAt:(z,y,d)=>depth([ax*(.98-1.4*(z-.44*c.l)),y,z],d),
    point:(rear,x,y,d)=>depth([x*ax,y*c.h,.44*c.l+(.98-x)/1.4],d),
    strip:(kind,a,b)=>faces.push({kind,a,b,points:[...a,...b]})})
  assert.ok(faces.every(f=>f.points.every(v=>v.length===3&&v.every(Number.isFinite))))
  return faces
}
test('front wing signature follows the full photographic station range across the door shut',()=>{
  const f=probe(dmiFenderBlade), metal=f.filter(s=>s.kind===3).flatMap(s=>s.points)
  const [head,tail]=range(metal.map(v=>(v[2]-front)/c.wb))
  assert.ok(head>.08&&head<.1&&tail>.255&&tail<.272)
  assert.ok(Math.min(...metal.map(v=>v[2]))<-.21*c.l&&Math.max(...metal.map(v=>v[2]))>-.21*c.l)
  const m=f.find(s=>s.kind===3),thick=i=>Math.abs(m.a[i][1]-m.b[i][1])
  assert.ok(thick(Math.floor(m.a.length/3))>2*thick(0))
  assert.ok(thick(-1+m.a.length)<thick(Math.floor(m.a.length/3))*.3)
  assert.ok(range(metal.map(v=>v[0]))[1]<.008,'not a floating or flat overlay')
})
test('rear bumper return is body paint and a dark upper reveal, not a lamp or a bright chrome band',()=>{
  const f=probe(dmiRearCheek)
  assert.ok(f.some(s=>s.kind===1)&&f.some(s=>s.kind===15))
  assert.ok(f.every(s=>[1,7,15].includes(s.kind)))
  const main=f.find(s=>s.kind===1)
  assert.ok(main.a.at(-1)[2]>back+arch+.26&&main.a.at(-1)[2]<c.l/2)
  const front=main.a.at(-1),join=main.a[6],inner=main.a[0]
  assert.ok(join[1]-front[1]>.10&&Math.abs(join[1]-inner[1])<.03)
  const mid=18
  assert.ok(main.b[mid].depth-main.a[mid].depth>.005,'painted section must catch light on a physical crease')
  assert.ok(Math.abs(main.b[mid][1]-main.a[mid][1])>.014)
  assert.ok(main.a.at(-1).depth<.004&&main.b.at(-1).depth<.004,'tip must join the body')
  for (let i=6;i+1<main.a.length;i++)assert.ok(Math.abs(main.a[i][2]-main.a[i+1][2])<.025,'no disconnected or stacked side trim')
})
test('rocker keeps its front lip narrow; the rear return rises before the wheel, separate from door stamping',()=>{
  const f=probe(dmiRocker), vals=t=>f.flatMap(s=>s.points).filter(p=>
    Math.abs((p[2]-front-arch)/(back-front-2*arch)-t)<.015)
  const up=t=>Math.max(...vals(t).map(p=>p[1]))
  assert.ok(up(.79)-up(.5)>.034&&up(.79)-up(.99)>.015)
  const metallic=f.filter(s=>s.kind===3)
  const forward=metallic.filter(s=>s.points.every(v=>v[2]<0))
  assert.ok(forward.length>10&&forward.every(s=>range(s.points.map(v=>v[1]))[1]-range(s.points.map(v=>v[1]))[0]<.013))
  assert.ok(metallic.some(s=>range(s.points.map(v=>v[1]))[1]-range(s.points.map(v=>v[1]))[0]>.025),'broad rear satin face on both paint colours')
  assert.ok(f.every(s=>s.points.every(v=>v[2]>=front+arch-1e-6&&v[2]<=back-arch+1e-6)))
})
test('door stamping retains its measured front/middle and catches light to the trailing shut',()=>{
  const smooth=(t,a,b)=>{const q=Math.min(1,Math.max(0,(t-a)/(b-a)));return q*q*(3-2*q)}
  const sample=f=>dmiFlank({x:.938,y:.943,z:front+arch+f*(back-front-2*arch),base:.16,sill:.28,shellY:.75,front,back,arch})
  const height=.75-.28
  for(const f of [.12,.25,.39,.50]){
    const lift=Math.min(.356*height,.004+.064*f+.063*f**2.87)
    const span=Math.min(.399*height,.031*height+.103*smooth(f,.018,.293)+.033*f)
    assert.ok(Math.abs(sample(f)[12][1]-(.28+lift+.997*span))<1e-7)
  }
  const s=sample(.84)
  // The previous rear crown ran 2–4 projected pixels too high.
  assert.ok(s[12][1]>.522&&s[12][1]<.535)
  assert.ok(s[3][0]-s[12][0]>.017,'rear return cannot disappear in the last quarter of the door')
  const end=sample(.94)
  assert.ok(end[3][0]-end[12][0]>.016,'keep the pressing to the trailing door seam')
  assert.ok(s.every((v,i)=>v.every(Number.isFinite)&&(!i||v[1]>=s[i-1][1]-1e-6)))
})

test('outside air curtain is a separate rearward-swept pocket of dark transverse vanes',()=>{
  const f=probe(dmiAirCurtain)
  assert.ok(f.some(s=>s.kind===14))
  assert.ok(f.every(s=>[1,7,14,15].includes(s.kind)),'no bright chrome or central grille honeycomb')
  const vanes=f.filter(s=>s.kind===14),section=vanes[0]
  for(const [height,z] of [[.302,-.45],[.256,-.445],[.213,-.435]]){
    const row=section.a.findIndex(v=>Math.abs(v[1]/c.h-height)<1e-5)
    assert.ok(row>=0)
    const a=section.a[row],b=vanes.at(-1).b[row],mid=(a[2]+b[2])*.5/c.l
    assert.ok(Math.abs(mid-z)<.012)
    assert.ok(Math.abs(a[2]-b[2])<.065,'longitudinal width must stay narrow in side view')
  }
  assert.ok(section.a.at(-1)[2]-section.a[3][2]>.14)
})


test('pressed front return gives the real side pocket independent front-facing depth, leaving the other panels alone',()=>{
  for(const [height,frontEdge,sideEdge] of [[.302,-.457,-.442],[.279,-.453,-.438],[.256,-.449,-.4345]]){
    const inner=dmiCurtainReturn(frontEdge,height),outer=dmiCurtainReturn(sideEdge,height)
    assert.ok(inner>.105&&inner<.145,'three-quarter view must show a real return, not a dark slit')
    assert.ok(outer<.0001,'outside lip must retain its side-visible boundary')
    const p=dmiCurtainReturn((frontEdge+sideEdge)*.5,height)
    assert.ok(p>outer+.035&&p<inner-.035)
    assert.ok(sideEdge-frontEdge<.016,'do not spread the dark opening along the side')
  }
  assert.equal(dmiCurtainReturn(-.5,.28),0,'do not move the shared central grille mounting face')
  assert.equal(dmiCurtainReturn(-.43,.142),0)
  assert.equal(dmiCurtainReturn(-.46,.39+.014),0,'main lamp and hood must keep their profile')
  assert.equal(dmiCurtainReturn(-.423,.29),0,'do not reshape the forward fender or wheel')
  assert.equal(dmiCurtainReturn(.46,.29),0,'rear bumper must remain untouched')
})


test('the inner lip is pressed after local tessellation; untouched panels stay the original single quad',()=>{
  const sample=(u,v,s)=>[s*(.92-dmiCurtainReturn(u,v)),v*c.h,u*c.l]
  for(const s of [-1,1]){
    const spans=[],put=(part,...coords)=>{assert.equal(part,1);spans.push(coords)}
    dmiCurtainPanel(s,c.h,c.l,put,[sample(-.456,.267,s),sample(-.456,.302,s)],
      [sample(-.444,.267,s),sample(-.444,.302,s)])
    assert.ok(spans.length>=12&&spans.length<120,'only the steep corner cell is locally refined')
    for(const p of spans.flat())assert.ok(Math.abs(Math.abs(p[0])-.92+dmiCurtainReturn(p[2]/c.l,p[1]/c.h))<1e-9)
    const outer=[],a=[sample(-.4,.3,s),sample(-.4,.35,s)],b=[sample(-.39,.3,s),sample(-.39,.35,s)]
    dmiCurtainPanel(s,c.h,c.l,(part,...points)=>outer.push(points),a,b)
    assert.deepEqual(outer,[[a[0],b[0],b[1],a[1]]])
  }
})

test('相邻进气口面片共享弯曲边界，变化的细分密度不留下裂缝或重叠',()=>{
  const xs=[-.5,-.492,-.476,-.461,-.451,-.445,-.438,-.43,-.422]
  const ys=[.131,.175,.18,.192,.256,.27,.295,.333,.365,.415]
  const sections=xs.map(u=>ys.map(v=>[.92-dmiCurtainReturn(u,v),v*c.h,u*c.l]))
  const edges=new Map()
  const key=p=>p.map(x=>Math.round(x*1e7)).join(',')
  const face=(kind,...points)=>{
    const [a,b,d]=points
    assert.ok((b[2]-a[2])*(d[1]-a[1])-(b[1]-a[1])*(d[2]-a[2])>1e-12,
      'collapsed or inverted face '+JSON.stringify(points))
    for(const [i,p] of points.entries()){
      const q=points[(i+1)%points.length]
      const id=[key(p),key(q)].sort().join('/')
      edges.set(id,(edges.get(id)||0)+1)
    }
  }
  for(let j=1;j<sections.length;j++)dmiCurtainPanel(1,c.h,c.l,face,sections[j-1],sections[j],face)
  for(const [edge,count] of edges){
    if(count===2)continue
    const [[,a,b],[,d,e]]=edge.split('/').map(k=>k.split(',').map(Number))
    const end=(p,axis,scale)=>[axis[0],axis.at(-1)].some(q=>Math.round(q*scale*1e7)===p)
    assert.ok(count===1&&(a===d&&end(a,ys,c.h)||b===e&&end(b,xs,c.l)),edge+' used '+count+' times')
  }
})
