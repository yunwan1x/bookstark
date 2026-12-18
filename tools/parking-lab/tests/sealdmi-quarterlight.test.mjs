import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {dmiGlass,dmiGlassSection} from '../src/vehicles/sealdmi.js'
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
  const post=new Map(),joins=[],quads=[],skin=[]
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
  quad:(k,a,b,c,d)=>{quads.push([k,a,b,c,d]);if(k===6){capture(a,b);capture(c,d)}},
  strip:(k,a,b)=>{
    if(k===2)for(let i=1;i<a.length;i++){skin.push([a[i-1],b[i-1],b[i]],[a[i-1],b[i],a[i]])}
    if(k!==6||a.length!==2||b.length!==2||!near(a[0])||
      Math.abs(Math.abs(a[1][2]-a[0][2])-.0051)>.00001)return
    joins.push([midpoint(...a),midpoint(...b)])
  }})
  return {post:[...post.values()].sort((a,b)=>b[1]-a[1]),joins,skin,posts:quads.slice(-130)}
}
test('the exterior quarter-light seam has the photo-supported foot and a continuous return to the existing rear door',()=>{
  for(const s of [-1,1]){
    const {post:line,joins}=post(s)
    assert.equal(line.length,14,'actual front-facing central rubber, not glass/reflections')
    const front=v=>photoPoint([-Math.abs(v[0]),v[1],v[2]])
    const [headX,headY]=front(line[0]),[footX,footY]=front(line.at(-1))
    assert.ok(between(headX,634,640)&&between(headY,58,64),'meet the upper bead without chasing a single photo')
    assert.ok(between(footX,666,672),'real lower pin across all three side views; never follow the reflection')
    // The glass, bead and return share one foot at the raised belt: a
    // raised post alone would float above the original glass edge.
    assert.ok(between(footY,102,106))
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

// Intersect an outward ray with the rendered triangular side window
// itself, rather than assuming it is safe to remove a broad black post.
function paneX(tris,y,z,s){
  const hits=[]
  for(const [a,b,c] of tris){
    const yy=b[1]-a[1],zz=b[2]-a[2],Y=c[1]-a[1],Z=c[2]-a[2],d=yy*Z-zz*Y
    if(Math.abs(d)<1e-9)continue
    const u=((y-a[1])*Z-(z-a[2])*Y)/d,v=(yy*(z-a[2])-zz*(y-a[1]))/d
    if(u>=-1e-7&&v>=-1e-7&&u+v<=1.0000001)hits.push(s*(a[0]+u*(b[0]-a[0])+v*(c[0]-a[0])))
  }
  return hits.length?Math.max(...hits):undefined
}
test('a slim exterior joint leaves real glass on both sides and does not thin the structural B-pillar',()=>{
  for(const s of [-1,1]){
    const {posts,skin}=post(s)
    // Each post is 13 sections of five faces. The centre face is rubber;
    // both shoulders are black. Width is perpendicular to the projected
    // joint, not a longer horizontal chord across a sloping line.
    const front=v=>photoPoint([-Math.abs(v[0]),v[1],v[2]])
    for(let n=0;n<2;n++){
      const q=posts.slice(n*65,(n+1)*65)
      assert.equal(q.length,65)
      for(const j of [3,6,9]){
        const section=q.slice(j*5,j*5+5)
        assert.deepEqual(section.map(f=>f[0]),[15,15,6,15,15])
        const [A,B]=[section[0][1],section[4][2]].map(front)
        const v=midpoint(section[2][1],section[2][2]),w=midpoint(section[2][3],section[2][4])
        const [x,y]=front(v),[X,Y]=front(w),dx=X-x,dy=Y-y
        const width=Math.abs(dx*(B[1]-A[1])-dy*(B[0]-A[0]))/Math.hypot(dx,dy)
        assert.ok(n?between(width,1.25,2.5):width>18,'projected pillar width: '+width)
        if(n){
          // The centre is flush, and exposing either side reveals
          // glass, not a hole or an opaque substitute for the window.
          const glass=paneX(skin,v[1],v[2],s)
          assert.ok(between(s*v[0]-glass,.0005,.0045),'floating / buried joint')
          for(const dz of [-.026,.026])assert.ok(paneX(skin,v[1],v[2]+dz,s)>.65,'window missing')
        }
      }
    }
  }
})

test('the window-to-paint edge matches eleven side-photo stations and never climbs through the upper bead',()=>{
  // Median of 2023-trim side photographs 7945649, 7915437 and 7915433
  // in pixels above the axle at a standardized 500-pixel wheelbase.
  // The old trim edge missed each photo by about seven to ten pixels.
  const refs=[[.40,113.78],[.45,115.11],[.50,116.14],[.60,119.19],
    [.65,120.10],[.70,121.11],[.75,122.17],[.80,123.23],
    [.85,124.39],[.95,129.50],[1,132.38]]
  const y=refs.map(()=>-Infinity)
  dmiGlass({...car,s:-1,separateFrontWipers:true,deckY:()=>.95,
    shoulder:z=>[.854,car.h*(.631+.157*z/car.l)],strip:()=>{},
    quad:(kind,a,b,c,d)=>{
      if(kind!==15||a[0]>-.69||Math.abs(a[2]-d[2])>1e-9||
        Math.abs(b[2]-c[2])>1e-9||Math.abs((d[1]-a[1])-.007)>.00001)return
      // Use the lowest exposed edge of the black bead below the chrome,
      // not the biggest bright reflection on the painted door.
      const [x0,y0]=photoPoint(a),[x1,y1]=photoPoint(b)
      for(const [i,[t]] of refs.entries()){
        const f=(200+500*t-x0)/(x1-x0)
        if(f>=0&&f<=1)y[i]=Math.max(y[i],y0+f*(y1-y0))
      }
    }})
  const err=y.map((edge,i)=>Math.abs(235-edge-refs[i][1]))
  assert.ok(Math.max(...err)<2.3,'side projection errors: '+JSON.stringify(err))
  assert.ok(err.reduce((a,b)=>a+b,0)/err.length<1.15)
  let prev=-Infinity
  for(let i=-195;i<=335;i++){
    const {low,high}=dmiGlassSection(i/1000)
    assert.ok(low>=prev-1e-6,'belt turns downward: '+i)
    assert.ok(high>low,'inside-out side glass: '+i)
    prev=low
  }
})


test('both complete exterior side meshes put the oblique seam inside the three-photo band and preserve the belt foot',async()=>{
  const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
  const hook=registerHooks({resolve(name,context,next){
    const out=next(name==='three'?vendor:name,context)
    if(name==='three'||context.parentURL===vendor)out.format='module'
    return out
  }})
  let mesh
  try{
    const {cnBody}=await import('../src/vehicles/cn-shell.js')
    mesh=cnBody(car,car.tireRadius)
  }finally{hook.deregister()}
  const {position:p,surface}=mesh.attributes
  const centres=[new Map(),new Map()]
  const vertex=i=>[p.getX(i),p.getY(i),p.getZ(i)]
  for(let i=0;i<p.count;i+=3){
    if(surface.getX(i)!==6)continue
    const tri=[vertex(i),vertex(i+1),vertex(i+2)]
    if(!tri.every(([x,y,z])=>between(Math.abs(x),.65,.88)&&y>1&&between(z/car.l,.17,.27)))continue
    for(let j=0;j<3;j++){
      const a=tri[j],b=tri[(j+1)%3]
      // The six-millimetre centre face differentiates the exterior
      // joint from the chrome, window reflections, and belt return.
      if(Math.abs(Math.abs(b[2]-a[2])-.006)>.00002||Math.abs(b[1]-a[1])>.004)continue
      const v=midpoint(a,b)
      centres[+(v[0]>0)].set(v[2].toFixed(5),v)
    }
  }
  mesh.dispose()
  for(const c of centres){
    const vertices=[...c.values()].sort((a,b)=>a[2]-b[2])
    assert.equal(vertices.length,14)
    assert.ok(Math.abs(vertices.at(-1)[2]/car.l-.242)<1e-6,'the verified foot has not moved')
    const path=vertices.map(([x,y,z])=>photoPoint([-Math.abs(x),y,z]))
    const [footX,footY]=path.at(-1)
    assert.ok(between(footX,669.22,669.35)&&between(footY,104.32,104.47),'keep the original contact with the belt')
    // Measured by tracing the external dark shut in the aligned 2023
    // gray/left red/right red photos, not by picking their brightest
    // reflections. Lower slice stays near the conservative end of
    // the observed band to avoid shifting the masked seam at the belt.
    for(const [y,lo,hi] of [[70,640.29,644.67],[85,652.07,655.87],[98,662.27,663.40]]){
      const i=path.findIndex(p=>p[1]>=y)
      assert.ok(i>0)
      const [a,b]=[path[i-1],path[i]]
      const x=a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1])
      assert.ok(between(x,lo,hi),'photo band at Y='+y+': '+x)
    }
  }
})
