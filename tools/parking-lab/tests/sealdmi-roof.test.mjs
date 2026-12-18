import {test} from 'node:test'
import assert from 'node:assert/strict'
import {dmiGlassSection as section,dmiGlass} from '../src/vehicles/sealdmi.js'
import {fleet} from '../src/vehicles/fleet.js'
const car=fleet.find(c=>c.id==='sealdmi')

test('the stock DM-i keeps one apex, tapers into both ends and leaves a painted reveal above the B-pillar',()=>{
  let last=section(-.239).crown
  for(let i=1;i<=667;i++){
    const u=(i-239)/1000,c=section(u).crown
    assert.ok(u<=.078?c>=last-1e-10:c<=last+1e-10,'reverse crown slope at '+u)
    assert.ok(c<=1+1e-10);last=c
  }
  assert.equal(section(.078).crown*car.h,1.495)
  for(let i=15;i<=150;i++){
    const {outer,high}=section(i/1000)
    assert.ok((outer-high)*car.h>.032,'cant rail disappears at '+i)
    assert.ok((outer-high)*car.h<.048,'oversized painted reveal at '+i)
  }
})

// The full-size side preset uses a perspective lens. Project the actual
// exterior skin into a wheel-centre-aligned frame rather than mistaking a
// centreline CAD height for the visible silhouette. These are acceptance
// bands for this reference photo, not physical tolerances of an actual car.
test('projected outside roof matches the gradual transitions in the 2023 side photograph',()=>{
  const W=1091,H=900,dist=Math.max(15.5,car.l*3.34),cy=.836
  const span=Math.max(car.h*1.91,(Math.hypot(car.l,car.w)+.84)/(W/H))
  const focal=H*dist/span,tilt=Math.atan2(car.h*.476-cy,dist)
  function project([x,y,z]){
    const depth=(x+dist)*Math.cos(tilt)+(y-cy)*Math.sin(tilt)
    return [W/2+focal*z/depth,H/2-focal*((y-cy)*Math.cos(tilt)-(x+dist)*Math.sin(tilt))/depth]
  }
  // Pixel coordinates in the original 1024-wide PCauto plate 7945649,
  // measured after mirroring the car (no vertical stretch).
  const photoRoof=[324,312,302,293,286,281,278,277,276,277,278,280,283,286,291,297,304]
  const t=photoRoof.map((_,i)=>(5+i)/20),wheelbasePx=542.75
  const cuts=t.map(f=>260.5+wheelbasePx*f),top=t.map(()=>Infinity)
  function edges(points){
    const pts=points.map(project)
    for(let j=0;j<pts.length;j++){
      const [x,y]=pts[j],[X,Y]=pts[(j+1)%pts.length]
      if(Math.abs(X-x)<1e-7)continue
      for(let k=0;k<cuts.length;k++){
        const f=(cuts[k]-x)/(X-x)
        if(f>=0&&f<=1)top[k]=Math.min(top[k],y+f*(Y-y))
      }
    }
  }
  for(const s of [-1,1])dmiGlass({...car,s,separateFrontWipers:true,
    shoulder:()=>[.88,.84],deckY:()=>.85,strip:()=>{},
    quad:(surface,a,b,c,d)=>edges([a,b,c,d])})
  const error=top.map((y,i)=>Math.abs((520-y)/wheelbasePx-(467.75+.25*t[i]-photoRoof[i])/490.25))
  assert.ok(Math.max(...error)<.010,'large profile difference '+JSON.stringify(error))
  assert.ok(error.reduce((a,b)=>a+b,0)/error.length<.0065,'mean silhouette difference')
})
