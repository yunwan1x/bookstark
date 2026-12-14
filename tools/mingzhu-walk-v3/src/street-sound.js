// A continuous moving source uses the listener's right vector. Gain and filtering follow
// distance and obstruction. Discrete sounds share the same master mute as the city bed.
export function streetMixer(ctx,master,noise){
 const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),vol=ctx.createGain();
 const pan=ctx.createStereoPanner();src.buffer=noise;src.loop=true;filter.type='lowpass';filter.frequency.value=550;
 vol.gain.value=.0001;src.connect(filter).connect(pan).connect(vol).connect(master);src.start();
 function event(kind,strength,balance){
  const now=ctx.currentTime,local=ctx.createStereoPanner();local.pan.value=balance;local.connect(master);
  const notes={hoist:[[0,730,.09],[.23,730,.09]],bell:[[0,850,.23],[.24,1130,.28],[.55,850,.35]],
   cycle:[[0,1880,.11],[.12,2420,.17]],shop:[[0,617,.11],[.15,823,.17]],brake:[[0,182,.16]],
   crossing:[[0,1260,.082],[.09,1540,.098]]}[kind]??[];
  notes.forEach(([start,hz,d],i)=>{const osc=ctx.createOscillator(),gain=ctx.createGain(),at=now+start;
   osc.type=kind==='hoist'?'triangle':'sine';osc.frequency.value=hz;gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(.05*strength+.001,at+.014);
   gain.gain.exponentialRampToValueAtTime(.0001,at+d);osc.connect(gain).connect(local);osc.start(at);osc.stop(at+d+.02);
   osc.onended=()=>{osc.disconnect();gain.disconnect();if(i===notes.length-1)local.disconnect();};});
 }
 return {event,update(info){const at=ctx.currentTime;vol.gain.setTargetAtTime(info?.gain??.0001,at,.16);
  if(info){pan.pan.setTargetAtTime(info.pan,at,.10);filter.frequency.setTargetAtTime(info.hz,at,.17);}}};
}
