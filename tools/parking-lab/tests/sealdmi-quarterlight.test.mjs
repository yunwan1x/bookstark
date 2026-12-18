import {test} from 'node:test'
import assert from 'node:assert/strict'
import {dmiGlass} from '../src/vehicles/sealdmi.js'
import {fleet} from '../src/vehicles/fleet.js'
const car=fleet.find(c=>c.id==='sealdmi')
const midpoint=(a,b)=>a.map((n,i)=>(n+b[i])/2)
const between=(v,l,h)=>v>=l&&v<=h
// Same side camera and wheel-centre frame as the trim photo notes; use
// its perspective, not just normalized world Z. The shoulder fixture
// follows the two local body stations around the post. Inner glass and
// offside shadows/reflections must never count as the exterior seam.
function photoPoint([x,y,z]){
  const W=1091,H=900,dist=Math.max(15.5,car.l*3.34),cy=.836
  const focal=H*dist/Math.max(car.h*1.91,(Math.hypot(car.l,car.w)+.84)/(W/H))
  const a=Math.atan2(car.h*.476-cy,dist)
  const depth=(x+dist)*Math.cos(a)+(y-cy)*Math.sin(a)
  return [200+(W/2+focal*z/depth-260.5)*500/542.75,
    235+(H/2-focal*((y-cy)*Math.cos(a)-(x+dist)*Math.sin(a))/depth-520)*500/542.75]
}
function post(s){
  const post=new Map(),joins=[]
  function near(v){return s*v[0]>.65&&between(v[2]/car.l,.16,.27)}
  const capture=(a,b)=>{
    // Pairs span the centre strip of six-millimetre model rubber, not
    // the broad black surrounding glass or the exterior chrome reveal.
    if(!near(a)||Math.abs(Math.abs(b[2]-a[2])-.006)>.000005||Math.abs(a[1]-b[1])>.004)return
    const m=midpoint(a,b);post.set(m[2].toFixed(7),m)
  }
  dmiGlass({...car,s,separateFrontWipers:true,shoulder:z=>{
    const t=Math.max(0,Math.min(1,(z/car.l-.155)/.11))
    return [car.w*.5*.908*(.995+.005*t),car.h*(.65+.015*t)]
  },deckY:()=>1,
  quad:(k,a,b,c,d)=>{if(k===6){capture(a,b);capture(c,d)}},
  strip:(k,a,b)=>{
    if(k!==6||a.length!==2||b.length!==2||!near(a[0])||
      Math.abs(Math.abs(a[1][2]-a[0][2])-.0051)>.00001)return
    joins.push([midpoint(...a),midpoint(...b)])
  }})
  return {post:[...post.values()].sort((a,b)=>b[1]-a[1]),joins}
}
test('the exterior quarter-light seam has the photo-supported foot, a fixed head, and a continuous return to the existing rear door',()=>{
  for(const s of [-1,1]){
    const {post:line,joins}=post(s)
    assert.equal(line.length,14,'actual front-facing central rubber, not glass/reflections')
    const front=v=>photoPoint([-Math.abs(v[0]),v[1],v[2]])
    const [headX,headY]=front(line[0]),[footX,footY]=front(line.at(-1))
    assert.ok(between(headX,627,633)&&between(headY,58,63),'keep upper pin; red/grey photos disagree here')
    assert.ok(between(footX,666,672),'real lower pin across all three side views; never follow the reflection')
    // Its height still follows the unchanged low edge of this model;
    // raising only the pillar to the photo would leave a floating end.
    assert.ok(between(footY,111,116))
    assert.ok(line.every((p,i)=>!i||p[2]>line[i-1][2]),'no folded or inverted post')
    assert.equal(joins.length,5,'include the little painted belt below the window')
    assert.ok(Math.hypot(...line.at(-1).map((v,k)=>v-joins[0][0][k]))<.005)
    for(const [i,[a,b]] of joins.entries()){
      assert.ok(b[2]>a[2]&&b[1]<a[1])
      if(i)assert.ok(Math.hypot(...a.map((v,k)=>v-joins[i-1][1][k]))<1e-6)
    }
    assert.ok(Math.abs(joins.at(-1)[1][2]/car.l-.252)<1e-6,'keep original lower-door shut')
  }
})
