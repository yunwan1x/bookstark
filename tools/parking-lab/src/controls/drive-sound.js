// Speed is in m/s. Passenger-car frequencies and gains are training
// approximations. Only the heavy diesels expose a simulated crank RPM.
const sat=x=>Math.min(1,Math.max(0,x))

export function driveFrame(car,s,pedals={},bus=null,nearby=1){
  const speed=Math.abs(s.v),rolling=sat(speed/.28),slow=1-sat((speed-3)/7)
  const diesel=bus?.heavy?bus:null,petrol=car.id==='golf',hybrid=car.id==='sealdmi'
  // Free drive measures thrust in the selected direction. Parking uses
  // traction during take-up, then drops it to zero at the pedal speed cap.
  const brake=sat(+pedals.braking||0)*rolling
  const effort=diesel?Math.abs(s.axleThrust||0)/2:(s.axleThrust??s.traction??0)/3.5
  const demand=s.gear==='P'||s.gear==='N'||brake?0:(+pedals.gas||0)
  const drive=sat(effort),roll=sat(speed/26)**.76
  const throttle=sat(Math.max(drive,demand*slow*.52)+.11*roll)
  const fires=nearby*(diesel?diesel.engine?(diesel.heavy==='stake'?1.2:.78):0:petrol?1:
    hybrid?sat((drive-.55)*3+(speed-16)*.09):0)
  const reverse=s.gear==='R'&&s.v<0
  return {speed,roll,throttle,fires,brake,reverse,slow,
    // Keep a tyre contact band audible below walking speed. Fade into
    // the road and wind bands as the car leaves the parking area.
    contact:rolling*slow*(.55+.45*sat(speed/2)),
    engineHz:diesel?Math.max(30,(diesel.rpm||600)/20):petrol?28+throttle*46+sat(speed/18)*30:44+drive*40+roll*26,
    motorHz:(bus?125:car.id==='su7'?176:208)+speed*(bus?12:reverse?34:19),
    motor:petrol||diesel?0:(.16+.84*throttle)*rolling*(1-.72*fires)}
}

// Shared by the practice bay, free driving and road lessons. Use the same
// noise buffer as the scene. Each source is started once for a whole drive.
export function driveVoices(ac,output,noise){
  const sources=[]
  function source(node,param){
    const gain=ac.createGain()
    gain.gain.value=0
    node.connect(gain);gain.connect(output)
    return {hz:param,g:gain.gain}
  }
  function rotor(harmonics){
    const osc=ac.createOscillator()
    osc.setPeriodicWave(ac.createPeriodicWave(new Float32Array(harmonics.length),Float32Array.from(harmonics)))
    const channel=source(osc,osc.frequency)
    osc.start();sources.push(osc)
    return channel
  }
  function band(q,offset){
    const n=ac.createBufferSource(),f=ac.createBiquadFilter()
    f.type='bandpass';f.Q.value=q
    n.buffer=noise;n.loop=true;n.connect(f)
    const channel=source(f,f.frequency)
    n.start(0,offset*noise.duration);sources.push(n)
    return channel
  }
  const motor=rotor([0,1,.27,.085,.035]),engine=rotor([0,.84,.38,.25,.1,.125,.042,.023])
  const intake=band(1.3,.19),tread=band(.76,.51),friction=band(1.1,.81),drive=band(3,.36)
  return {
    mix(a,open=0){
      const now=ac.currentTime
      function set(node,hz,gain,time=.06){
        // Start at the actual wheel speed, avoiding a sweep from the
        // Web Audio default (440 Hz) on the first few centimetres.
        if(node.lastHz===undefined)node.hz.value=hz
        else if(node.lastHz!==hz)node.hz.setTargetAtTime(hz,now,time)
        if(node.lastGain!==gain)node.g.setTargetAtTime(gain,now,time)
        node.lastHz=hz;node.lastGain=gain
      }
      // Give the drive more presence at parking speed without boosting
      // motorway cruising, weather, radar or the diesel idle.
      const presence=1+.9*a.slow, outside=1+.3*open
      const engineLevel=a.fires*(1+.75*a.contact)
      set(engine,a.engineHz,engineLevel*(.015+.047*a.throttle),.105)
      set(intake,a.engineHz*2.4,engineLevel*(.068+.17*a.throttle))
      set(motor,a.motorHz,presence*a.motor*(.014+.042*a.contact),.075)
      // Broad gear-mesh resonance in reverse, distinct from radar pulses.
      set(drive,(a.reverse?415:285)+a.speed*(a.reverse?88:53),
        presence*outside*a.contact*((a.reverse?.19:.055)+.13*a.throttle))
      set(tread,212+a.speed*82,outside*a.contact*.38)
      set(friction,540+Math.min(12,a.speed)*73,outside*a.brake*(.048+.16*a.contact),.035)
    },
    dispose(cleanup){sources[0].onended=cleanup;for(const n of sources)n.stop(ac.currentTime+.05)}
  }
}
