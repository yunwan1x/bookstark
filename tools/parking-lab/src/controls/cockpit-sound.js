import {warningVoices} from './obstacle-audio.js'

// Synthesized training horn, not a recording of BYD's factory horns.
// Each pointer/key has independent ownership; a late AudioContext.resume()
// must never produce a sound after the last owner releases its control.
export function cockpitSound({create=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)(),hint=()=>{},outside=()=>false}={}){
  let context,voice,warnings,epoch=0,lastBits=0,enabled=false
  const held=new Set()
  function audio(){return context??=create()}
  function warm(){
    try{
      const ac=audio()
      return Promise.resolve(ac.state==='running'?true:ac.resume()).then(()=>ac.state==='running',()=>false)
    }catch{return Promise.resolve(false)}
  }
  function enable(){enabled=true;return warm()}
  function cue(type,speedOrLevel,level){
    if(context?.state!=='running')return
    warnings??=warningVoices(context,context.destination)
    warnings[type](speedOrLevel,level)
  }
  function start(){
    if(voice||!held.size||context?.state!=='running')return
    const now=context.currentTime,out=context.createGain(),filter=context.createBiquadFilter()
    filter.type='lowpass';filter.frequency.value=outside()?2550:1220
    filter.Q.value=.64;filter.connect(out);out.connect(context.destination)
    out.gain.setValueAtTime(.0001,now);out.gain.exponentialRampToValueAtTime(outside()?.073:.048,now+.024)
    const sources=[405,498].map(hz=>{
      const osc=context.createOscillator()
      osc.type='sawtooth';osc.frequency.setValueAtTime(hz*.972,now);osc.frequency.exponentialRampToValueAtTime(hz,now+.036)
      osc.connect(filter);osc.start(now);return osc
    })
    voice={out,filter,sources}
  }
  function stop(){
    if(!voice)return
    const {out,filter,sources}=voice;voice=null
    const now=context.currentTime
    out.gain.cancelScheduledValues(now);out.gain.setTargetAtTime(.0001,now,.003)
    let remaining=sources.length
    for(const osc of sources){osc.onended=()=>{osc.disconnect();if(!--remaining){out.disconnect();filter.disconnect()}};osc.stop(now+.024)}
  }
  function press(owner){
    if(held.has(owner))return
    held.add(owner)
    if(held.size!==1)return
    const gen=++epoch
    const pending=enable()
    if(context?.state==='running'){start();return}
    hint('首次触屏使用：先轻点启用声音，再按住方向盘中心')
    pending.then(ok=>{if(gen===epoch&&held.size&&ok)start()})
  }
  function release(owner){
    if(!held.delete(owner)||held.size)return
    epoch++;stop()
  }
  function clear(){held.clear();epoch++;stop();lastBits=0}
  function indicator(bits){
    const old=lastBits;lastBits=bits
    if((!old===!bits)||!enabled||context?.state!=='running')return
    const t=context.currentTime,osc=context.createOscillator(),g=context.createGain()
    osc.frequency.setValueAtTime(bits?1020:780,t);osc.frequency.exponentialRampToValueAtTime(390,t+.025)
    g.gain.setValueAtTime(.024,t);g.gain.exponentialRampToValueAtTime(.0001,t+.032)
    osc.connect(g);g.connect(context.destination);osc.onended=()=>{osc.disconnect();g.disconnect()}
    osc.start(t);osc.stop(t+.036)
  }
  return {enable,press,release,clear,indicator,warm,get context(){return context},get pressed(){return held.size>0},
    radar:(period,level)=>cue('radar',period,level),impact:(speed,level)=>cue('impact',speed,level),
    silenceWarnings:tag=>warnings?.silence(tag),get sounding(){return !!voice},get ready(){return context?.state==='running'}}
}
