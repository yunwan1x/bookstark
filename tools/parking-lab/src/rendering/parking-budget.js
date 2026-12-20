// A budget is a target, not a frame cap. Only continuous cockpit driving
// contributes samples. Ignore pauses, first-frame uploads and isolated stalls.
const goals=[0,30,45,60]
const widths=[Infinity,1440,1152,960,832,736,672]
const scales=[1,1,.9,.75,.65,.575,.525]
export function parkingBudget(){
  let mode,level,last,count,over,fast,phase,key,previous,active
  function reset(){
    last=null;count=over=fast=phase=previous=0;active=false
  }
  reset()
  function plan(s,c,now,eligible){
    const next=c.parkingQuality??1
    if(next!==mode){mode=next;level=[0,4,5,6][mode];reset()}
    if(!eligible||!goals[mode]||!s.v||c.view!==0||c.expand>=0||c.measure||c.sensorCapture||
       c.showroom||c.cockpitMedia||c.quiz||c.glance||s.prop){
      reset()
      return null
    }
    const dt=last===null?0:now-last
    last=now
    const target=1000/goals[mode]
    if(dt>0&&dt<120){
      count++
      if(dt>target*1.01)over++
      if(dt<target*(level===2 ? .57 : .70))fast++
      else fast=0
      if(count>=24){
        if(over>=3&&level<widths.length-1){level++;fast=0}
        else if(fast>=96&&level>0){level--;fast=0}
        count=over=0
      }
    }else count=over=fast=0
    // Changes to the visible controls and lamps bypass staggered updates.
    const signature=[level,s.gear,c.camera,c.assist,c.autoDip,s.headlampMode,s.rearFog,s.readingLights,!!s.braking,!!s.gas,s.indicatorBits].join('/')
    const fresh=!active||key!==signature||dt>75||!!s.hit
    key=signature;active=true
    phase=(phase+1)%4
    // Draw a newly visible glass immediately. Refresh the entire monitor
    // together so that both pictures correspond to the same vehicle pose.
    const seen=previous
    previous=0
    const split=level>=2
    const inspect=Math.abs(c.look)>.22||Math.abs(c.headPitch)>.18
    const even=phase%2===0
    const monitor=!!c.camera
    return {
      width:widths[level],scale:scales[level],compact:split,
      instruments:fresh||!split||s.gap<.4||(monitor?!even:even),
      hood:fresh||!split||phase===(monitor?3:2),
      floor:fresh||!split||phase===(monitor?1:0),
      glass:fresh||!split||inspect||phase===(monitor?0:3),
      shadow:fresh||!split||!even,
      feed(i,visible){
        previous|=1<<i
        if(fresh||!split||!(seen&(1<<i)))return true
        if(i>=3)return even||!!(visible&24&~seen)
        if(inspect)return true
        // When the parking camera is off, spread the two expensive
        // mirror passes across separate frames.
        return !monitor&&i===1?even:!even
      }
    }
  }
  return {plan,reset}
}
