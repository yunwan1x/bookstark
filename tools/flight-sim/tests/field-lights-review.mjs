import assert from 'node:assert/strict'
import {rad,regions} from '../src/sim/regions.js'
import {halfWidth} from '../src/sim/orbit.js'
import {renderSample} from './weather-review.mjs'

// Station increases down the runway (-world Z). Positive dip looks down.
function lookAt([x,y,s],[tx,ty,ts]){
  const dx=tx-x,ds=ts-s,dy=y-ty
  return {x,y,s,yaw:Math.atan2(dx,ds),dip:Math.atan2(dy,Math.hypot(dx,ds)),
    range:Math.hypot(dx,dy,ds),mix:0}
}

// Read the actual central scanline while the WebGL back buffer is live.
// Only the fixed, straight-ahead views have all apertures at one depth.
// Record peak RGBs even for comparisons with the old fixed-colour lights.
function observe({camera,columns,colour}){
  const state=window.fieldView(camera)
  if(!columns)return state
  const gl=document.querySelector('#scene').getContext('webgl2')
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
  const xs=columns.map(c=>Math.floor(w/2+h*c)),left=Math.min(...xs)-2
  const width=Math.max(...xs)+3-left,band=new Uint8Array(width*5*4)
  if(left<0||left+width>w)throw Error('Lights outside the camera frustum')
  gl.readPixels(left,Math.floor(h/2)-2,width,5,gl.RGBA,gl.UNSIGNED_BYTE,band)
  const peaks=xs.map(x=>{
    let best=-1,rgb
    for(let y=0;y<5;y++)for(let u=x-left-2;u<=x-left+2;u++){
      const i=4*(y*width+u)
      const score=colour?Math.abs(band[i]-band[i+1]):2*band[i]+band[i+1]+band[i+2]
      if(score>best){best=score;rgb=[band[i],band[i+1],band[i+2]]}
    }
    return rgb
  })
  const observed=peaks.map(([r,g,b])=>colour?
    (r>g+48?'R':g>r+48?'G':'-'):(r<140?'-':Math.max(g,b)<.55*r?'R':'W')).join('')
  return {...state,observed,peaks,error:gl.getError()}
}

export async function fieldLightsReview(page,id,records,snap,viewport){
  assert.match(id,/^(papi-path|apron-light|paint-view|light-faces|reverse-entry|bay-shine)(-380)?$/)
  const wide=id.endsWith('-380'),papi=id.startsWith('papi-')
  const bay=id.startsWith('bay-shine')
  const model=wide?'a380':'b748',region=wide&&!bay?regions.hk:regions.tokyo
  const hk=region.id==='hk',side=hk?-1:1
  async function start(weather){
    await page.setViewportSize(wide?{width:390,height:844}:viewport)
    const status=await page.evaluate(async([model,scenario,phone,weather])=>{
      window.showHome()
      window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
      await window.setup(scenario,false,phone,weather)
      await window.review('external')
      return window.glassReadout()
    },[model,hk?'inbound':'final',wide,weather])
    assert.equal(status.model,model)
    assert.equal(status.wet,weather==='night')
  }
  async function fixed(name,camera,profile=false,offsets,expected){
    const key=id+'-'+name
    const columns=offsets?.map(dx=>dx/(2*halfWidth*camera.range))
    const colour=columns&&!papi
    const state=await page.evaluate(observe,{camera,columns,colour})
    assert.equal(state.model,model)
    assert.equal(state.region,region.id)
    if(columns)assert.equal(state.error,0)
    records[key]={...state,camera,expected}
    await snap(key)
    if(profile){
      records[key].performance=await renderSample(page,false,['world',camera])
      console.log(key,records[key].performance)
    }
    if(columns){
      console.log(key,'inside to outside',state.observed,'expected',expected)
      if(colour&&process.env.FACE_CHECK==='1'){
        const count=[...state.observed].filter(c=>c===expected).length
        assert.ok(count>=3,key+' '+state.observed+' '+JSON.stringify(state.peaks))
      }else if(papi&&process.env.PAPI_CHECK==='1')assert.equal(state.observed,expected,key)
    }
  }
  async function pilot(){
    // Fly to the sample, without teleporting the aircraft or overriding
    // the head, suspension, glare shield, windscreen or cockpit projection.
    const state=await page.evaluate(goal=>{
      let a=window.simulate(0,false)
      while(a.s<goal&&a.time<100&&!a.touch&&!a.ended)
        a=window.simulate(Math.min(3,Math.max(.1,(goal-a.s)/85)),false)
      return {s:a.s,h:a.h,model:a.model,touch:a.touch,ended:a.ended}
    },region.threshold-770)
    assert.equal(state.model,model)
    assert.ok(!state.ended&&!state.touch&&state.h>0&&Math.abs(state.s-region.threshold+770)<15)
    const key=id+'-night-pilot'
    await snap(key,'seat-pilot','clean')
    records[key]={...records[key],...state,region:region.id}
  }
  try{
    await start('night')
    // The comparison build can predate the displaced 16R threshold.
    // Keep reverse-entry fixed over the new site for both images, but
    // inspect active lights and markings at their own build's station.
    const opposite=await page.evaluate(()=>window.landingEnd())
    if(bay){
      const approach=lookAt([0,26,-1260],[0,-5.49,-452])
      const side=lookAt([125,24,-1190],[0,-3,-515])
      const back=lookAt([24,20,-60],[0,-4.8,-490])
      const harbour=lookAt([335,14,-735],[335,-5.49,-328])
      await fixed('front',approach,true)
      async function measure(name,pose){
        if(process.env.BAY_CHECK!=='1')return
        const sample=await page.evaluate(p=>window.baySample(p),pose)
        assert.equal(sample.error,0)
        assert.equal(sample.sources,167)
        records[id+'-'+name].glass=sample
        console.log(id,name,sample)
        return sample
      }
      const first=await measure('front',approach)
      await fixed('paused',approach)
      const frozen=await measure('paused',approach)
      await page.evaluate(()=>window.simulate(2,false))
      await fixed('waves',approach)
      const moved=await measure('waves',approach)
      await fixed('side',side)
      await fixed('back',back)
      const rear=await measure('back',back)
      await fixed('harbour',harbour)
      const edge=await measure('harbour',harbour)
      if(first){
        assert.ok(first.pixels>16&&edge.pixels>8)
        assert.ok(rear.energy<first.energy)
        assert.deepEqual(frozen,first)
        assert.notDeepEqual(moved.flow,first.flow)
        assert.notEqual(moved.energy,first.energy)
      }
    }else if(id.startsWith('light-faces')||id.startsWith('reverse-entry')){
      // Off-centre lens columns exclude the centreline and the
      // approach lights. Do not classify a back face from an RGB tint
      // still visible on the far row at a different depth.
      const end=region.length,reverse=id.startsWith('reverse-entry')
      const row=async(name,s,from,colour,profile=false)=>{
        const d=Math.min(148,Math.abs(from-s))
        const pose=lookAt([14,4.1,s+Math.sign(from-s)*d],[14,.074,s])
        await fixed(name,pose,profile,[-4,-2,2,4],colour)
      }
      if(reverse){
        const landing=region.reverseThreshold
        assert.ok(!hk&&landing&&landing<end)
        await row('inbound',landing,end,'G',true)
        await row('outbound',landing,0,'-')
        await row('end',end,0,'R')
        await fixed('night',lookAt([0,104,end+196],[0,0,landing-70]))
        await start('day')
        await fixed('number',lookAt([0,65,landing-47],[0,0,landing-69]))
        await fixed('arrows',lookAt([0,64,landing+203],[0,0,landing+74]))
        await fixed('rubber',lookAt([4,24,landing-140],[0,0,landing-450]))
      }else{
        const s=region.threshold
        await row('entry',s,hk?88:-148,'G',true)
        await row('inside',s,hk?232:148,hk?'-':'R')
        if(hk)await row('displaced-end',0,148,'R')
        await row('far',opposite,opposite+148,'G')
        await row('return',end,end-148,'R')
        await fixed('side',lookAt([116,4,s],[0,.074,s]))
        await fixed('rollout',lookAt([-3,4.8,end-641],[0,0,end-156]))
        await start('day')
        await fixed('entry-day',lookAt([0,5.75,s-112],[0,.074,s]))
      }
    }else if(id.startsWith('paint-view')){
      const s=region.threshold,k=opposite
      const centre=hk?60:69,height=hk?40:58
      const number=lookAt([0,height,s+centre-10],[0,0,s+centre])
      const reciprocal=lookAt([0,height,k-centre+10],[0,0,k-centre])
      const tread=lookAt([wide?2.8:4,1.52,s+132],[4.9,0,s+150])
      await fixed('number',number)
      await fixed('reciprocal',reciprocal)
      await fixed('tread',tread,true)
      await fixed('zone',lookAt([14.4,1.12,s+275],[11.1,0,s+295]))
      await fixed('aim',lookAt([14.4,1.12,s+486],[11.1,0,s+500]))
      await fixed('entry',lookAt([0,wide?90:60,s-140],[0,0,s+62]))
      if(hk)await fixed('arrow',lookAt([0,4,s-45],[0,0,s-22]))
      await start('day')
      await fixed('dry',number)
      await fixed('dry-markers',lookAt([0,wide?190:140,s-320],[0,0,s+268]))
    }else if(papi){
      // The training installation is 495 m beyond the landing threshold.
      // VHHH's displaced threshold adds 160 m, RJTT's adds zero.
      const station=region.threshold+495,lens=.72
      const left=[0,1,2,3].map(i=>-(region.width/2+15.5+i*9))
      const centre=(left[0]+left[3])/2
      const approach=(x,d,angle)=>lookAt([x,lens+d*Math.tan(angle*rad),station-d],[x,lens,station])
      // At 120 m even the two outermost heads are within 6.5° azimuth.
      for(const [label,angle,pattern] of [['low',2.2,'RRRR'],['on',3,'RRWW'],['high',3.8,'WWWW']]){
        await fixed('night-'+label,approach(centre,120,angle),angle===3,left.map(x=>x-centre),pattern)
      }
      await pilot()
      await start('day')
      const offsets=hk?[...left,...left.map(x=>-x)]:left
      await fixed('day-axis',approach(0,590,3),false,offsets,hk?'RRWWRRWW':'RRWW')
      const x=left[0]
      await fixed('day-face',approach(x,3.8,3))
      await fixed('day-back',lookAt([x+2.1,2.2,station+4.7],[x,.52,station+.45]))
    }else{
      // Inner-row mast at station 1017 between the first two main hall
      // stands. Mirror X at Hong Kong, retaining the runway station.
      const i=6,s=111+i*151,x=side*(230+Math.sin(i*3.7)*2)
      const point=(across,height,along=0)=>[x+side*across,height,s+along]
      const head=point(.38,28.415)
      const front=lookAt(point(18,16,4.5),head)
      await fixed('night-front',front)
      await fixed('night-back',lookAt(point(-18,16,4.5),head))
      await fixed('night-wash',lookAt(point(80,47),point(20,8)))
      // Vertical FOV 49°. Put the lamp and its wet reflection in one frame.
      await fixed('night-mirror',lookAt(point(68,11.5),point(0,2.2)),true)
      // The runway-side row is outside a portrait tail camera's narrow FOV.
      if(wide)await page.setViewportSize(viewport)
      await pilot()
      const key=id+'-night-strip'
      await snap(key,'tail','land')
      const elapsed=await page.evaluate(()=>{
        const a=window.simulate(0,false)
        return a.time-a.touch.time
      })
      assert.ok(elapsed>.48&&elapsed<.49)
      records[key]={...records[key],elapsed}
      await start('day')
      await fixed('day-front',front)
    }
  }finally{await page.setViewportSize(viewport)}
}
