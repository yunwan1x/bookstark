import {driveFrame,driveVoices} from './drive-sound.js'
import {tunnelMix} from '../scenes/free/valley.js'
import {roadWater,wheelWater} from '../scenes/free/road-water.js'
import {sheltered,raining} from '../scenes/free/weather.js'

const sat=x=>Math.min(1,Math.max(0,x))
const sq=x=>x*x

// Turning the head also rotates the stereo field. Reject other decks.
export function passBy(q,look=0){
  const p=q.walker||q.vehicle.pose
  const yaw=(p.yaw||0)+look,c=Math.cos(yaw),s=Math.sin(yaw)
  let left=0,right=0
  for(const b of q.traffic.obstacles){
    if(b.kind!=='traffic'||!(b.v>.6)||b.w<1||Math.abs(b.y-p.y)>2.4)continue
    const x=b.x-p.x,z=b.z-p.z,d2=x*x+z*z
    if(d2>1024)continue
    const pan=(x*c+z*s)/Math.sqrt(2+d2)
    const a=(b.l>7?1.52:1)*sat(b.v*.058)*(1-d2/1024)/(1+d2*.04)
    left+=sq(a*(1-pan));right+=sq(a*(1+pan))
  }
  return [sat(Math.sqrt(left)),sat(Math.sqrt(right))]
}

export function acousticFrame(net,q,exterior=false,look=0,pedals){
  const s=q.vehicle,air=q.air,open=exterior?1:q.bus?Math.max(q.bus.front,q.bus.middle):air.opening
  const diesel=q.bus?.heavy?q.bus:null
  const speed=Math.abs(s.v)
  const info=q.walker?net.nearest(q.walker.x,q.walker.z,q.walker.y):q.info
  const tunnel=tunnelMix(info),garage=info?.road.kind==='garage'
  const rain=q.walker?raining(q.weather)&&!sheltered(net,q.walker,info):q.rain>0
  const wet=garage||tunnel>.98?0:(s.roadWet??(raining(q.weather)?1:q.weather==='wet'?.55:0))
  const distance=q.walker?Math.hypot(q.walker.x-s.pose.x,q.walker.z-s.pose.z):0
  const nearby=1/(1+sq(distance/4))
  const [left,right]=passBy(q,look)
  const sweep=s.wiperActive?Math.sin(Math.PI*sat(s.wiperStroke||0)):0
  let water=0
  if(wet&&speed)water=q.car.wb
    ?Math.max(...wheelWater(net,s.pose,q.car,q.info,q.weather,0,s.support?.force))
    :roadWater(info,q.weather)
  return {...driveFrame(q.car,s,pedals,q.bus,nearby),open,wet,left,right,rain:rain&&q.weather==='storm'?1.42:+rain,
    space:garage?.63:tunnel,splash:wet*sat(speed/9)*water,
    airBrake:diesel?nearby*((diesel.exhaust||0)+(diesel.fault==='air'&&diesel.air>20?.22:0)):0,
    retarder:diesel?.engine&&s.gear==='D'&&s.v>0?nearby*sat(diesel.retarderLoad||0):0,
    fan:exterior||q.bus?0:Math.max(air.fan,air.ac?.33+.018*Math.abs(air.temperature-23):0),
    windowMotor:!q.bus&&Math.abs(air.target-air.opening)>.001?nearby:0,
    sweep:exterior?0:sweep,hit:s.roadHit,kind:s.roadKind,impact:s.roadImpact||0}
}

// Live synthesis on the existing cockpit context. Build noise only on demand.
export function roadVoices(ac,output=ac.destination,parking=false){
  const gain=(value,parent)=>{
    const g=ac.createGain()
    g.gain.value=value;g.connect(parent)
    return g
  }
  const master=gain(0,output),cabin=gain(1,master),echo=gain(0,master)
  // Early wall returns with a damped tail in concrete enclosures.
  const wall=ac.createBiquadFilter(),returns=[]
  wall.type='lowpass';wall.frequency.value=1830
  cabin.connect(wall)
  for(const [time,side] of [[.048,-.65],[.081,.65]]){
    const delay=ac.createDelay(.2),pan=ac.createStereoPanner()
    pan.pan.value=side;delay.delayTime.value=time
    wall.connect(delay);delay.connect(pan);pan.connect(echo)
    const feedback=gain(.27,delay)
    delay.connect(feedback);returns.push(feedback)
  }
  const rate=ac.sampleRate,loops=[],params=new Map()
  let seed=19945
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  function noise(sec,drops=false){
    const b=ac.createBuffer(1,Math.round(rate*sec),rate),a=b.getChannelData(0)
    for(let i=0;i<a.length;i++)a[i]=(random()*2-1)*(drops?.035:1)
    if(drops)for(let i=0;i<sec*290;i++){
      const at=Math.floor(random()*a.length),freq=(470+random()*2180)*Math.PI*2/rate
      const force=.13+random()**3*.73,decay=Math.exp(-1/(rate*(.002+random()*.004)))
      let env=force
      for(let j=0;j<rate*.022;j++,env*=decay)
        a[(at+j)%a.length]+=env*(.65*Math.sin(j*freq)+random()*.7-.35)
    }
    return b
  }
  const hiss=noise(parking?1.37:2.71),drive=driveVoices(ac,cabin,hiss)
  function voice(hz,pan=0,source=hiss,Q=.63){
    const f=ac.createBiquadFilter(),g=gain(0,cabin),p=ac.createStereoPanner()
    f.type='bandpass';f.frequency.value=hz;f.Q.value=Q;p.pan.value=pan
    const n=ac.createBufferSource()
    n.buffer=source;n.loop=true
    n.connect(f);f.connect(p);p.connect(g);n.start(0,random()*source.duration)
    loops.push(n)
    return {g:g.gain,hz:f.frequency}
  }
  let previous,now,stopped=true
  function push(node,value,delay=.058){
    if(params.get(node)===value)return
    params.set(node,value)
    node.setTargetAtTime(value,now,delay)
  }
  function bump(kind,impact){
    const freq=({cover:151,grate:217,joint:117,hump:72,patch:96})[kind]||120
    const n=ac.createBufferSource(),f=ac.createBiquadFilter(),env=gain(0,cabin)
    n.buffer=hiss;f.type='lowpass';f.Q.value=2.2
    f.frequency.setValueAtTime(freq*3,now);f.frequency.exponentialRampToValueAtTime(freq,now+.068)
    env.gain.setValueAtTime(.0001,now);env.gain.linearRampToValueAtTime(.69*impact,now+.006)
    env.gain.exponentialRampToValueAtTime(.0001,now+(kind==='hump'?.19:.113))
    n.connect(f);f.connect(env);n.start(now,random());n.stop(now+.2)
    n.onended=()=>{n.disconnect();f.disconnect();env.disconnect()}
  }
  function mute(){
    if(stopped)return
    stopped=true;now=ac.currentTime
    push(master.gain,0,.009)
  }
  function dispose(){
    mute()
    for(const n of loops)n.stop(ac.currentTime+.05)
    drive.dispose(()=>{for(const g of returns)g.disconnect();master.disconnect()})
  }
  function mixDrive(a,volume){
    now=ac.currentTime
    push(master.gain,.67*volume,.025)
    push(echo.gain,a.space*.48,.136)
    drive.mix(a,a.open)
    stopped=false
  }
  // Ordinary exercises only need the car and the walls. Don't build rain,
  // traffic and cabin equipment loops on every restart of a parking lesson.
  if(parking)return {mute,dispose,mix:mixDrive}
  const drops=noise(3.89,true)
  const tyre=voice(367,.08),air=voice(1040,-.37),roar=voice(146,-.62)
  const left=voice(735,-.87),right=voice(775,.88),film=voice(2930,.14)
  const spatter=voice(2140,.34),roof=voice(820,-.25,drops),glass=voice(1770,.42,drops)
  const fan=voice(520,.09),regulator=voice(387,-.77,hiss,4),wipe=voice(820,-.08)
  const brakeValve=voice(1760,.31,hiss,.83),retarder=voice(300,-.23,hiss,2.6)
  return {mute,dispose,mix(a,volume){
    const roll=a.roll,open=a.open,continuing=!stopped
    mixDrive(a,volume)
    push(brakeValve.g,.133*a.airBrake,.021)
    push(retarder.hz,134+a.speed*17);push(retarder.g,.17*a.retarder)
    push(tyre.g,roll*(.134+.078*a.wet+.06*open));push(tyre.hz,239+roll*476)
    push(air.g,(.061+.285*open)*roll**1.7);push(air.hz,508+roll*942)
    push(roar.g,roll*open*(.17+.26*roll))
    push(left.g,a.left*(.098+.26*open));push(right.g,a.right*(.098+.12*open))
    push(left.hz,593+open*1050+a.left*690);push(right.hz,587+open*471+a.right*691)
    push(film.g,a.wet*roll*(.065+.085*open));push(spatter.g,.35*a.splash,a.splash?.014:.108)
    push(roof.g,a.rain*(.44+.15*roll));push(glass.g,a.rain*(.18+.29*open+.17*roll))
    push(fan.g,.16*a.fan);push(regulator.g,a.windowMotor*.29,.023)
    push(wipe.g,.084*a.sweep,.034);push(wipe.hz,607+a.sweep*621)
    if(continuing&&a.hit&&a.hit!==previous&&a.impact)bump(a.kind,a.impact)
    previous=a.hit
  }}
}

export function journeySound(carSound,notify,cfg={},changed=()=>{}){
  let voices,retire,token=0,lastTime=-1,lastHit,previous=60
  const enabled=()=>cfg.roadVolume>0
  function quiet(){
    if(!voices||retire)return
    voices.mute();lastTime=-1
    // Reuse the graph across a brief stop or shift. Don't leave looping
    // sources processing indefinitely while parked or in the background.
    retire=setTimeout(release,1800)
  }
  function release(){
    clearTimeout(retire);retire=null
    token++;voices?.dispose();voices=null;lastTime=-1;lastHit=undefined
  }
  function levelTo(n){
    const volume=Number.isFinite(n)?Math.round(sat(n)*100):0
    if(volume===cfg.roadVolume)return
    if(cfg.roadVolume>0)previous=cfg.roadVolume
    cfg.roadVolume=volume
    if(!volume)release()
    changed()
  }
  function close(){levelTo(0)}
  async function toggle(sync=()=>{}){
    if(enabled()){close();sync();return}
    levelTo(previous/100);sync()
    const epoch=++token,ready=await carSound.warm()
    if(epoch!==token||ready)return
    close();sync();notify('行车声未启动，请轻点重试')
  }
  function prepare(time,hit,parking){
    if(!enabled()||!carSound.ready){quiet();return false}
    if(retire){clearTimeout(retire);retire=null}
    if(time>=lastTime&&time-lastTime<.039&&hit===lastHit)return false
    if(!voices)try{
      voices=roadVoices(carSound.context,carSound.context.destination,parking)
    }catch{
      close();notify('当前浏览器无法播放行车声');return false
    }
    lastTime=time;lastHit=hit
    return true
  }
  function update(layout,exterior,look,pedals){
    const q=layout?.session
    if(!q?.vehicle){quiet();return}
    if(prepare(q.time,q.vehicle.roadHit,false))
      voices.mix(acousticFrame(layout.net,q,exterior,look,pedals),cfg.roadVolume/100)
  }
  function parking(s,car,pedals,outdoor,exterior){
    if(!s.v||!carSound.ready){quiet();return}
    if(!prepare(carSound.context.currentTime,0,true))return
    voices.mix({...driveFrame(car,s,pedals),space:outdoor?0:.63,open:+exterior},cfg.roadVolume/100)
  }
  return {get on(){return enabled()},get level(){return (cfg.roadVolume||0)/100},
    get context(){return carSound.ready?carSound.context:null},
    levelTo,close,toggle,update,parking,quiet,release}
}
