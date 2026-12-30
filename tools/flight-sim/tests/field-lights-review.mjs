import assert from 'node:assert/strict'
import {rad,regions} from '../src/sim/regions.js'
import {halfWidth} from '../src/sim/orbit.js'
import {worldPin} from '../src/sim/world-view.js'
import {linkAt,onPavement,radius} from '../src/sim/taxiways.js'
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

// Hold the actual A5 turn at one tick. The two stock views keep their
// HUD. The separate overhead measurement projects airport-local positions
// on either side of the seam, along the port landing-light axis.
async function guideBeamReview(page,id,model,wide,records,snap){
  if(wide)await page.setViewportSize({width:390,height:844})
  const options=await page.evaluate(()=>window.weatherDefaults())
  try{
    await page.evaluate(async({model,wide})=>{
      const state=window.weatherDefaults()
      Object.assign(state.config,{view:'cockpit',lesson:'auto',route:false,crosswind:0,wind:0})
      window.weatherDefaults(state)
      window.fleetReview(model,wide?'chinasouthernairlines':'cola')
      await window.setup('final',true,wide,'night')
      window.arrivalFrame('tail',58)
    },{model,wide})
    await page.locator('#exitTaxi').click()
    const early=await page.evaluate(()=>window.arrivalFrame('external','belly'))
    assert.ok(early.guide&&early.t%1.24>1.01&&early.x<9)
    for(const beacon of [false,true]){
      const key=id+'-belly-'+(beacon?'lit':'off')
      const light=await page.evaluate(beacon=>window.lightSequence({beacon}),beacon)
      assert.equal(light.beacon,beacon)
      assert.equal(light.t,early.t)
      assert.ok(light.bus&&!light.ended)
      records[key]={turn:early,light}
      await snap(key)
    }
    const turn=await page.evaluate(()=>window.arrivalFrame('external','beam'))
    assert.ok(turn.guide&&turn.wet&&turn.exit===4&&turn.yaw>=.55&&turn.yaw<.552,JSON.stringify(turn))
    const f=Math.sin(turn.yaw),c=Math.cos(turn.yaw)
    const station=x=>turn.s+((x-turn.x)*c+4.85)/f
    const s=station(30)
    const pose=lookAt([30-6*f,62,s-6*c],[30,0,s])
    const points=[25.4,28.4,29.55,30.7,34.6,40.4].map(x=>{
      const p={x,y:.002,s:station(x)}
      // On the initial shallow turn the far end of this line runs
      // across the grass. Allow two metres around every pixel probe.
      for(const dx of [-2,0,2])for(const ds of [-2,0,2])
        assert.ok(onPavement(regions.tokyo,x+dx,p.s+ds),'Outside A5 apron at '+x)
      const ahead=(x-turn.x)*f+(p.s-turn.s)*c-(model==='a380'?10.75:6.66)
      assert.ok(ahead>18&&ahead<60,'Probe outside beam at '+x)
      return {...p,ahead,...worldPin(pose,p,1)}
    })
    // Separate infield probes beyond the exit's flared northern edge.
    // Preserve all six original paving samples and the same camera.
    const verge=[59.8,60.65].map(x=>{
      const p={x,y:-.115,s:linkAt(regions.tokyo,4,1)+19.4}
      for(const dx of [-.7,.7])for(const ds of [-.7,.7])
        assert.ok(!onPavement(regions.tokyo,x+dx,p.s+ds),'Probe on A5 pavement at '+x)
      return {...p,ahead:(x-turn.x)*f+(p.s-turn.s)*c-(model==='a380'?10.75:6.66),...worldPin(pose,p,1)}
    })
    // In the 390 × 844 projection the grass lies to the right of the
    // sensor. Keep both player views and the original six phone probes.
    // Add a wider readout at identical height, pose, tick and pixel scale.
    const cameras=['external','cockpit','overhead']
    if(wide)cameras.push('overhead-verge')
    for(const camera of cameras){
      if(camera==='cockpit')await page.evaluate(()=>window.arrivalFrame('cockpit','beam'))
      if(camera==='overhead')await page.evaluate(()=>window.review('external'))
      if(camera==='overhead-verge')await page.setViewportSize({width:640,height:844})
      const overhead=camera.startsWith('overhead')
      const probes=wide&&camera==='overhead'?points:[...points,...verge]
      let off
      for(const landing of [false,true]){
        const key=id+'-turn-'+camera+(landing?'-lit':'-off')
        const sample=await page.evaluate(({landing,overhead,pose,points})=>{
          const state=window.lightSequence({landing})
          if(overhead)window.fieldView(pose)
          const gl=document.getElementById('scene').getContext('webgl2')
          const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
          const pixels=new Uint8Array(w*h*4)
          gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
          const values=[]
          if(overhead){
            for(const p of points){
              const x=Math.floor(w/2+(p.u-.5)*h),y=Math.floor((1-p.v)*h)
              if(x<2||x>=w-2||y<2||y>=h-2)throw Error('Sample beyond camera at '+p.x)
              let sum=0
              for(let j=y-2;j<=y+2;j++)for(let i=x-2;i<=x+2;i++){
                const k=4*(j*w+i)
                sum+=.2126*pixels[k]+.7152*pixels[k+1]+.0722*pixels[k+2]
              }
              values.push({x:p.x,s:p.s,ahead:p.ahead,left:x,top:h-1-y,luma:sum/25})
            }
          }
          let brighter=0
          if(!landing)window.lightReference=pixels
          else{
            const before=window.lightReference
            for(let i=0;i<pixels.length;i+=4)if(pixels[i]-before[i]>20)brighter++
            delete window.lightReference
          }
          return {...state,w,h,brighter,values,error:gl.getError()}
        },{landing,overhead,pose,points:probes})
        assert.equal(sample.t,turn.t)
        assert.ok(sample.bus&&!!sample.landing===landing&&sample.error===0)
        records[key]={turn,sample}
        if(overhead)records[key].pose=pose
        await snap(key)
        if(!landing){off=sample;continue}
        assert.ok(sample.brighter>0,'No light response at '+key)
        if(overhead){
          const gain=sample.values.map((v,i)=>v.luma-off.values[i].luma)
          const grass=!wide||camera==='overhead-verge'
          assert.equal(gain.length,grass?8:6)
          if(camera==='overhead-verge'){
            const original=records[id+'-turn-overhead-lit'].sample
            assert.equal(sample.h,original.h)
            assert.ok(sample.w>original.w)
          }
          console.log(key,'luma gain on pavement'+(grass?' and grass':''),gain)
          if(process.env.DIAGNOSE!=='1'){
            assert.ok(gain.slice(1,5).every(d=>d>2))
            if(grass)assert.ok(gain.slice(6).every(d=>d>2&&d<gain[4]),'Grass should scatter less light than the paved exit')
          }
        }
      }
    }
  }finally{
    await page.evaluate(state=>{delete window.lightReference;window.weatherDefaults(state)},options)
  }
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
    if(id.startsWith('paint-view')&&process.env.GUIDE_CHECK==='beam'){
      await guideBeamReview(page,id,model,wide,records,snap)
      return
    }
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
      // Look back along the inbound A5 curve from the apron side. The
      // white edge must win over the yellow on both sides of the runway,
      // with the contrasting border ending at the concrete joint.
      const guide=process.env.GUIDE_CHECK
      const station=x=>linkAt(region,4,side)-radius+Math.sqrt(radius**2-(radius-x)**2)
      const joint=lookAt([side*33.6,2.8,station(33.6)],[side*29.55,0,station(29.55)])
      if(guide==='1'||guide==='only')await fixed('guide-wet',joint)
      if(guide==='only'){
        await start('day')
        await fixed('guide-dry',joint)
        return
      }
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
      if(guide==='1')await fixed('guide-dry',joint)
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
