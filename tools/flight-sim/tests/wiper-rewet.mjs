// Compare the original 960 x 540 captain and 390 x 844 A380 screenshots.
//   REVIEW_PLAYER_UI=1 REVIEW_WIDTH=960 node tests/review.mjs wet-seat wet-seat-380
//   node tests/wiper-rewet.mjs <capture-directory> [...]
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {PNG} from 'playwright-core/lib/utilsBundle'

const seats=[
  {id:'wet-seat',model:'b748',w:960,h:540,scale:960/1672,ox:0,oy:.25,oldX:867,newX:930,y:506,slope:.794},
  {id:'wet-seat-380',model:'a380',w:390,h:844,scale:390/836,ox:418,oy:959-778*836/390,oldX:846,newX:918,y:513,slope:.812}
]
const fraction=(n,d)=>d?+(n/d).toFixed(4):null

// Local peak height over a four-point 3 px ring cancels additive light changes.
// The 5 px ring is independent of the central sample. Screen luma is in codes
// (0–255), not luminance, film depth or a count of physical water droplets.
function decode(file,w,h){
  const {width,height,data}=PNG.sync.read(readFileSync(file))
  assert.ok(width===w&&height===h,file+' requires the original player viewport')
  const Y=new Float64Array(w*h),contrast=new Float64Array(Y.length)
  for(let i=0;i<Y.length;i++)Y[i]=.25*data[4*i]+.65*data[4*i+1]+.1*data[4*i+2]
  const mean=(i,r)=>(Y[i-r]+Y[i+r]+Y[i-w*r]+Y[i+w*r])*.25
  for(let i=3*w;i<Y.length-3*w;i++)contrast[i]=Y[i]-mean(i,3)
  function peak(i){
    const v=Y[i]
    return contrast[i]>12&&v<=150&&data[4*i+2]>=data[4*i]+9&&
      v>=Math.max(Y[i-1],Y[i+1],Y[i-w],Y[i+w])
  }
  // Report exact and ±1 px matches separately. No shifting the images.
  const near=i=>Math.max(contrast[i],contrast[i-1],contrast[i+1],contrast[i-w],contrast[i+w],
    contrast[i-w-1],contrast[i-w+1],contrast[i+w-1],contrast[i+w+1])
  return {q:contrast,peak,near,background:i=>mean(i,5)}
}

function measure(dir,frames,seat){
  const {id,model,w,h,scale,ox,oy,oldX,newX,y:hinge,slope}=seat
  // Cut is deliberately excluded. Bus failure extinguishes the landing lights.
  const states={off:1/120,resume:145/120,park:285/120,wet:645/120}
  const [off,resume,park,wet]=Object.entries(states).map(([name,t])=>{
    const key=id+'-'+name,s=frames[key]
    assert.ok(s?.view==='cockpit'&&s.model===model&&s.bus&&s.film>.98&&!s.ended&&
      !s.ias&&!s.bank&&s.station===295&&Math.abs(s.time-t)<.015,key+' unmatched conditions')
    return decode(resolve(dir,key+'.png'),w,h)
  })
  const start=frames[id+'-park'],end=frames[id+'-wet']
  assert.deepEqual(start.lastSweep,end.lastSweep,id+' not parked between samples')
  for(const f of [start,end])assert.deepEqual(f.detents,[0,0])
  // Compare swept.exactRate/nearRate (lower means less reuse) together
  // with newRate and wetPeaks (a blank pane is not a good result).
  // outside.steadyRate measures survival of previously anchored glints.
  // Use both seat configurations. View the screenshots alongside these metrics.
  const swept={peakSites:0,offPeaks:0,cleared:0,exact:0,near:0,wetPeaks:0,newPeaks:0}
  const outside={peakSites:0,offPeaks:0,exact:0,near:0,steady:0,steadyReturn:0}
  let unstable=0
  for(let i=0;i<w*h;i++){
    const x=i%w,y=Math.floor(i/w)
    if(x<5||x>=w-5||y<5||y>=h-5||(!off.peak(i)&&!wet.peak(i)))continue
    const px=ox+x/scale,dy=(hinge-oy-y/scale)/slope
    const a=Math.atan2(dy,oldX-px),b=Math.atan2(dy,newX-px)
    const r=Math.hypot(oldX-px,dy),s=Math.hypot(newX-px,dy)
    const q=off.q[i],p=wet.q[i]
    // Use the intersection of the old and revised arcs, away from the
    // rubber, tip, HUD, windshield posts and edges. Never adapt to a run.
    if(model==='b748'?(y<90||y>237||x<150||x>650||(y<168&&x<318)):
      (y<235||y>524||x<9||x>346))continue
    const inside=r>165&&r<570&&a>.1&&a<1.32&&s>165&&s<570&&b>.1&&b<1.32
    const control=px>newX+65&&px<1210
    if(!inside&&!control)continue
    const bg=[off,resume,park,wet].map(f=>f.background(i))
    if(Math.max(...bg)-Math.min(...bg)>8){unstable++;continue}
    const zone=inside?swept:outside
    zone.peakSites++
    if(off.peak(i)){
      zone.offPeaks++
      const cleared=resume.q[i]<=.36*q&&park.q[i]<.7*q
      if(inside&&cleared)swept.cleared++
      if(!inside||cleared){
        if(p>.7*q)zone.exact++
        if(wet.near(i)>.7*q)zone.near++
      }
      if(control&&resume.near(i)>.7*q&&park.near(i)>.7*q){
        outside.steady++
        if(wet.near(i)>.7*q)outside.steadyReturn++
      }
    }
    // New wet high points absent even in the 3x3 pre-sweep neighbourhood.
    if(inside&&wet.peak(i)){
      swept.wetPeaks++
      if(off.near(i)<.36*p&&resume.q[i]<.36*p&&park.q[i]<.7*p)swept.newPeaks++
    }
  }
  for(const zone of [swept,outside]){
    const n=zone.cleared??zone.offPeaks
    zone.exactRate=fraction(zone.exact,n)
    if('near' in zone)zone.nearRate=fraction(zone.near,n)
  }
  swept.newRate=fraction(swept.newPeaks,swept.wetPeaks)
  outside.steadyRate=fraction(outside.steadyReturn,outside.steady)
  return {dir,id,swept,outside,unstable,smallSample:swept.cleared<20||outside.steady<20||swept.wetPeaks<20}
}

const dirs=process.argv.slice(2)
assert.ok(dirs.length,'Provide wet-seat capture directory or directories')
for(const dir of dirs){
  const frames=JSON.parse(readFileSync(resolve(dir,'conditions.json'),'utf8'))
  for(const seat of seats){
    const result=measure(dir,frames,seat)
    console.log(JSON.stringify(result))
    if(process.env.CHECK_WIPER_REWET==='1'){
      const {id,swept,outside,smallSample}=result
      assert.ok(!smallSample,id+' needs more stable glints to compare')
      assert.ok(swept.exactRate<.45,id+' washed glints came back in place')
      assert.ok(swept.newRate>.14,id+' too few new water highlights after clearing')
      assert.ok(outside.steadyRate>.85,id+' unswept water jumped with the blade')
    }
  }
}
