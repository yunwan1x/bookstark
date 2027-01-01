import {selectedSignals} from '../vehicles/turn-indicators.js'
// A budget is a target, not a frame cap. Only continuous driving
// contributes samples. Ignore pauses, first-frame uploads and isolated stalls.
const goals=[0,30,45,60]
const widths=[Infinity,1440,1152,960,832,736,672]
const scales=[1,1,.9,.75,.65,.575,.525]
export function parkingBudget(){
  let mode,road,journey,level,last,count,over,elapsed,fast,phase,key,previous,active
  let late=0
  let phaseGroup=false,lastMonitor
  let loaded=false,good=0,pressure=0,mirrorStep=0
  function reset(){
    last=null;count=over=elapsed=fast=phase=previous=good=pressure=late=0;active=loaded=false
  }
  reset()
  function plan(s,c,now,eligible){
    const next=c.parkingQuality??1
    const highway=!!(c.highway||c.freeDrive)
    const free=!!c.freeDrive&&next===1
    if(next!==mode||road!==highway||journey!==free){
      mode=next;road=highway;journey=free
      // The highway has no parking-camera feeds. Start balanced one
      // resolution step higher, with multisampling for rails and lane lines.
      level=[0,road?3:4,5,6][mode]
      if(journey)level=4
      reset()
    }
    // Finish the short braking rebound without reallocating all render
    // targets at zero wheel speed. The first settled frame is full size.
    const settling=c.manoeuvring||active&&(s.pitchMotion||s.rollMotion)
    const chase=(road||c.walk)&&c.view===2
    // At an urban stop only the ego car is stationary. A crossing stream
    // still needs live mirrors. Pausing continues to give a full-size still.
    // Resolve to a sharp still after a short pause to inspect the kerb,
    // body panels or clearance. Avoid a resize for every change of stride.
    const crossing=c.freeDrive|| (c.walk?!(c.walk.q.still>.45):road&&s.highway?.city?.s>0)
    if(!eligible||!goals[mode]||c.stopped||(!s.v&&!settling&&!crossing)||(c.view!==0&&!chase)||
       c.expand>=0||c.measure||c.sensorCapture||c.showroom||c.cockpitMedia||c.quiz||c.glance||s.prop){
      reset()
      return null
    }
    const dt=last===null?0:now-last
    last=now
    const target=1000/goals[mode]
    // A pair of long uploads at a busy junction should not leave the
    // mirrors on the large schedule for another 24 frames. Ignore a
    // lone hitch or a tab resuming, and retain the normal recovery rule.
    // On the motorway a GPU-limited frame can exceed the 120 ms
    // statistics window. Do not reset the quality controller forever
    // while also forcing all mirrors and reflection passes every frame.
    const motorway=!c.walk&&(c.highway||c.onExpressway&&Math.abs(s.v)>8)
    late=(motorway&&dt>75||journey&&dt>45&&dt<250)?late+1:0
    if(late===2){
      level=6;loaded=true;fast=good=0
      if(motorway&&dt>75)pressure=2
    }
    if(dt>0&&dt<120){
      count++;elapsed+=dt
      if(dt>target*(road?1.2:1.01))over++
      // Leaving the compact passes also restores full-size mirrors,
      // multisampling and a full cube. Require sustained spare capacity.
      const margin=target*(road&&level<=2 ? .516 : level===2 ? .57 : .70)
      if(!road)fast=dt<margin?fast+1:0
      if(count>=24){
        // On a 60 Hz display a 30–45 fps drive naturally alternates
        // 16.7 and 33.3 ms. Judge the highway over a full window so jitter
        // around the longer interval cannot lock it at the lowest density.
        const mean=elapsed/count
        if(road)fast=mean<margin&&over===0?fast+count:0
        // Traffic, reflections and shadow geometry can dominate even
        // at small resolutions. Leave headroom for the next junction.
        // A normal 60 Hz 16/33 cadence on its own is not overload.
        if(road&&(mode===1||loaded)){
          if(mean>27||over>=3){
            loaded=true;good=0
            if(mean>target*1.01||over>=3||journey&&mean>27.8)pressure=Math.min(2,pressure+1)
          }
          else if(loaded){
            good=mean<20&&over===0?good+count:0
            if(good>=144){loaded=false;good=pressure=0}
          }
        }
        const slow=journey?mean>26||over>=4:road?(mean>target*1.01||over>=5||level<3&&mean>target*.83):over>=3
        if(slow&&level<widths.length-1){level++;fast=0}
        else if(fast>=(journey?200:96)&&level>(journey?3:0)){level--;fast=0}
        count=over=elapsed=0
      }
    }else count=over=elapsed=fast=0
    // Feed sizes may change independently of the main canvas. The
    // renderer always repaints a resized target before showing it.
    const split=level>=2
    // Give the turning side priority for the full manoeuvre, including
    // the dark half of a flash. Older replay states only carry lamp bits.
    const signals=selectedSignals(s)||(!s.highway?.ego&&s.indicatorBits)||0
    // The automatic 8/12 km/h transition changes only the console.
    // Its two cameras start together. Other views keep their phases.
    const monitor=!!c.camera,changed=lastMonitor!==monitor
    lastMonitor=monitor
    const signature=[split,c.view,s.highway?.mode,s.gear,!journey&&monitor,c.assist,c.autoDip,s.headlampMode,s.rearFog,s.readingLights,
      !!s.braking,!journey&&!!s.gas,signals,!!s.hit,s.contact?.name,s.contact?.part].join('/')
    // A delayed frame should catch up once, not turn every subsequent
    // slow frame into five simultaneous camera passes. State changes
    // and long pauses always force a fresh sample.
    const delayed=dt>75&&(late>=2||motorway&&loaded&&pressure===2&&dt<1000)
    const fresh=!active||key!==signature||dt>75&&(!delayed||s.gear==='R'||s.gap<.46||s.braking||s.hit||!!signals)
    key=signature;active=true
    phase=(phase+1)%4
    if(phase===0)phaseGroup=!phaseGroup
    // Draw a newly visible glass immediately. Refresh the entire monitor
    // together so that both pictures correspond to the same vehicle pose.
    const seen=previous
    previous=0
    const inspect=Math.abs(c.look)>.22||Math.abs(c.headPitch)>.18
    // In Park the body is stationary but people and passing traffic still
    // move. Cycle all mirrors, and refresh the bonnet at half cadence.
    // Leave parking manoeuvres and the mirror under inspection untouched.
    const resting=journey&&level>=5&&s.gear==='P'&&!inspect
    // At driving speed the two small console pictures share a sample.
    // Preserve the full parking cadence when backing up, looking round
    // or close to an obstacle. No change to the forward view or mirrors.
    const cruise=journey&&level>=5&&!inspect&&!signals&&s.gear==='D'&&
      Math.abs(s.v)>1.5&&!(s.gap<.46)&&!s.hit&&!s.braking
    // Pulling out in a straight line can still see the garage in all
    // three mirrors. Keep their parked cadence until road speed.
    const departing=journey&&level>=5&&!inspect&&!signals&&s.gear==='D'&&
      s.v>=0&&s.v<=1.5&&s.gap>.62&&!s.hit&&!s.braking&&Math.abs(s.wheel||0)<18
    // Both the exit ramp and urban traffic can saturate the GPU with
    // multiple views. Allow an extra step only after two busy windows.
    // Keep the full manoeuvring budget whenever the driver needs it.
    const relief=journey&&(c.onRamp||c.streetTraffic)&&level===6&&pressure===2&&
      (resting||departing||cruise)&&s.gap>.62&&!s.braking&&!s.hit&&!signals&&Math.abs(s.wheel||0)<18
    const secondary=(resting||cruise||relief)&&!delayed
    const stagger=secondary||departing&&!delayed
    const busy=level>=4
    const even=phase%2===0
    mirrorStep=(mirrorStep+1)%3
    return {
      width:relief?560:widths[level],scale:scales[level],compact:split,
      // At 672 px the unfocused wing mirror is under 120 px across.
      // Retain the normal sampling grid for checks and manoeuvres.
      peripheral:journey&&level===6&&!inspect&&!signals&&!s.braking&&!s.hit&&
        s.gap>.62&&Math.abs(s.wheel||0)<18&&(s.gear==='P'||s.gear==='D'),
      antialias:!split||road&&mode===1&&pressure<2,
      // Keep the four-frame dashboard cadence but avoid uploading the
      // cluster in the same pass as both console feeds and the glass.
      instruments:fresh||changed||!split||s.gap<.4||(journey?phase===(monitor?3:0):monitor?!even:even),
      // Stagger the forward probe against the windscreen capture and
      // the inner mirror. The highway moves metres between captures.
      hood:fresh||!split||(road&&!loaded&&!journey?even:phase===2&&(!stagger||phaseGroup)),
      floor:fresh||!split||phase===(monitor?1:0),
      glass:fresh||!split||(inspect?(!busy||even):phase===(monitor?0:3)),
      shadow:fresh||!split||(journey?phase===1&&(!stagger||!phaseGroup):!even),
      feed(i,visible,centralMirror){
        previous|=1<<i
        if(fresh||!split||!(seen&(1<<i)))return true
        // Under load stagger the wing mirrors against the interior one.
        // Restore full cadence for lane changes and glances.
        if(journey&&i<3){
          if(inspect&&(i===centralMirror||!Number.isInteger(centralMirror)))return true
          if(i!==1&&signals&(i===0?1:2))return true
          // Keep phase zero clear for the paired parking views. In the
          // other phases update one mirror at a time, including the rear.
          if(relief&&monitor&&!delayed)return phase===i+1
          if(!delayed&&(resting||departing||level>=5&&Math.abs(s.v)>1.5&&s.gear!=='R'))return mirrorStep===i
          return i===1?!even:even
        }
        if(road&&(i===0||i===2))return !loaded||inspect||!!signals||even
        if(i>=3)return changed||(secondary?phase===0:even)||!!(visible&24&~seen)
        // Redraw a mirror under inspection every frame. Visible panes
        // away from the gaze keep the usual half-rate schedule under load.
        if(inspect&&(!busy||!Number.isInteger(centralMirror)||i===centralMirror))return true
        // When the parking camera is off, spread the two expensive
        // mirror passes across separate frames.
        return !road&&!monitor&&i===1?even:!even
      }
    }
  }
  return {plan,reset}
}
