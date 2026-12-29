import {FPS,clamp} from '../model/vehicle.js'

const files=new Map()
export function media(name){
  if(!files.has(name)){
    const part=document.querySelector('script[data-media="'+name+'"]')
    if(!part)return 'media/'+name
    const str=part.textContent.trim(),data=[]
    if(Uint8Array.fromBase64)data.push(Uint8Array.fromBase64(str))
    else for(let j=0;j<str.length;j+=65536){
      const block=atob(str.slice(j,j+65536))
      const bytes=new Uint8Array(block.length)
      for(let k=0;k<bytes.length;k++)bytes[k]=block.charCodeAt(k)
      data.push(bytes)
    }
    files.set(name,URL.createObjectURL(new Blob(data,{type:part.dataset.type})))
    part.remove()
  }
  return files.get(name)
}
// Installed BookStark assets may be complete responses without byte ranges.
// Native players then report seekable = [0, 0] even after loadeddata. Give
// the decoder an addressable local source in both online and offline tools.
function attachMedia(tag,name,fail,attached){
  const url=media(name)
  if(url.startsWith('blob:')){
    tag.src=url
    return ()=>{} // the standalone page owns this shared object URL
  }
  const controller=new AbortController()
  const {signal}=controller
  let local
  const timer=setTimeout(()=>{controller.abort();fail()},30000)
  fetch(url,{signal}).then(async response=>{
    if(!response.ok)throw Error('media unavailable')
    const blob=await response.blob()
    if(signal.aborted)return
    if(!blob.size)throw Error('empty media')
    // An offline cache may return application/octet-stream.
    const type=name.endsWith('.mp3')?'audio/mpeg':name.endsWith('.mp4')?'video/mp4':'video/webm'
    local=URL.createObjectURL(blob.type===type?blob:blob.slice(0,blob.size,type))
    tag.src=local
    attached?.()
  }).catch(()=>{if(!signal.aborted)fail()}).finally(()=>clearTimeout(timer))
  return ()=>{clearTimeout(timer);controller.abort();if(local)URL.revokeObjectURL(local)}
}
export const frameAt=(source,elapsed,speed,last)=>clamp(source+Math.floor(Math.max(0,elapsed)*speed*FPS/1000+.000001),0,last)
export function soundTrack(name,onError,onBlocked=onError){
  const tag=new Audio()
  let broken=false,attempt=0
  tag.preload='auto'
  tag.preservesPitch=true
  tag.onerror=()=>{broken=true;onError('未能载入讲解，仍可看字幕。')}
  let pending=null
  const release=attachMedia(tag,name+'.mp3',tag.onerror,()=>{if(pending)update(pending,true)})
  const stop=()=>{++attempt;pending=null;tag.pause()}
  function update(s,seek=false){
    if(broken)return
    const audible=s.playing&&!s.pass&&!s.pure&&!s.quiz&&!s.picking&&!s.picked&&!s.variants&&!s.mute
    if(!audible){if(pending||!tag.paused)stop();return}
    pending=tag.hasAttribute('src')?null:s
    if(pending)return
    tag.muted=!!s.silence
    if(tag.playbackRate!==s.speed)tag.playbackRate=s.speed
    if(seek||tag.paused)tag.currentTime=s.i/FPS
    if(tag.paused&&s.i>0+Math.round(tag.duration*FPS))return
    if(tag.paused){
      const id=++attempt
      tag.play().catch(e=>{if(id===attempt&&e.name!=='AbortError')onBlocked('点击声音按钮可恢复讲解。')})
    }
  }
  function gate(on){tag.muted=on}
  function adapt(s,rate){
    if(broken||tag.paused)return
    const speed=clamp(rate,Math.min(.25,s.speed),s.speed)
    if(Math.abs(speed-tag.playbackRate)>.022||rate===s.speed)tag.playbackRate=speed
  }
  function atFrame(s,expected){
    if(broken||tag.paused||tag.seeking||tag.readyState<2||s.loop||s.speed<.5)return null
    // Use the actual audio position when it is playing locally. Edge's
    // sound output can start a couple of frames later than the first rAF.
    const sample=tag.currentTime*FPS
    if(Math.abs(sample-expected)>4||tag.ended)return null
    return Math.max(s.i,Math.round(sample))
  }
  function follow(s){
    if(!broken&&!tag.paused&&!tag.seeking&&Math.abs(tag.currentTime-s.i/FPS)>.105)tag.currentTime=s.i/FPS
  }
  const destroy=()=>{stop();tag.onerror=null;tag.removeAttribute('src');tag.load();release()}
  return {stop,update,tag,gate,follow,destroy,adapt,atFrame}
}
export function movieTrack(tag,clip,onFallback,onReady){
  const none={show:()=>false,hide(){},jump(){},clock:()=>null,available:()=>false,destroy(){}}
  if(!clip)return none
  let failed=false,visible=false,ready=false,changed=true,presented=-1,watcher=0,epoch=0,hold=false
  let decoded=-1
  const shot=i=>clip.cuts?.findLast(([first])=>first<=i)?.[1]
  const requestFrame=typeof tag.requestVideoFrameCallback==='function'
  const parse=t=>clamp(clip.first+Math.round(t*FPS),clip.first,clip.last)
  tag.preload='auto'
  tag.muted=true;tag.playsInline=true
  function watch(){
    if(watcher||!requestFrame)return
    const rev=epoch
    watcher=tag.requestVideoFrameCallback((now,meta)=>{
      watcher=0
      if(rev!==epoch)return
      if(!tag.seeking){
        decoded=presented=parse(meta.mediaTime)
        hold=false
      }
      if(visible&& !tag.paused)watch()
    })
  }
  function cancel(){
    epoch++
    if(watcher)tag.cancelVideoFrameCallback(watcher)
    watcher=0
  }
  tag.onloadeddata=()=>{ready=true;onReady()}
  tag.onseeked=()=>{
    if(visible&&tag.readyState>=2){
      hold=false
      decoded=presented=clip.first+Math.floor(tag.currentTime*FPS+.001)
      if(!tag.paused)watch()
      onReady()
    }
  }
  const fallback=()=>{
    failed=true;hide()
    onFallback('示范影片无法播放，已切换到交互画面。')
    onReady()
  }
  tag.onerror=fallback
  const release=attachMedia(tag,clip.file,fallback)
  function hide(){
    if(!visible)return
    cancel()
    tag.pause();visible=false;tag.hidden=true;decoded=presented=-1;hold=false
  }
  function available(i){return !failed&&ready&&i>=clip.first&&i<=clip.last}
  function clock(){
    if(!visible||failed)return null
    if(tag.ended)return clip.last+1
    if(hold||tag.seeking)return presented
    if(requestFrame&&presented>=clip.first)return presented
    return clamp(clip.first+Math.floor(tag.currentTime*FPS+.001),clip.first,clip.last)
  }
  function show(s){
    const i=s.i
    if(!available(i)){hide();return false}
    const entering=!visible,previous=presented
    visible=true
    if(entering||changed||!s.playing&&i!==presented){
      cancel()
      const t=i===clip.first?0:(i-clip.first+.124)/FPS
      if(Math.abs(t-tag.currentTime)>.0008){
        hold=true
        tag.currentTime=t
      }
      presented=i;changed=false
    }
    if(tag.playbackRate!==s.speed)tag.playbackRate=s.speed
    if(s.playing&&tag.paused&&!tag.ended){
      tag.play().catch(e=>{if(e.name!=='AbortError'&&visible)fallback()})
    }
    if(!s.playing&&!tag.paused)tag.pause()
    if(s.playing)watch()
    // Never label the previous frame as the requested shot. During a
    // pending seek the caller must render the SAME pose with its live
    // camera (or the matching diagram). Keep the decoder running and
    // switch both the image and its label on the seeked paint.
    // For an adjacent step on the very same shot preserve the last
    // decoded frame until its successor arrives. This prevents alternating
    // between Cycles and the live drawing on repeated arrow presses.
    const shortStep=Math.abs(decoded-i)<=1||!s.playing&&Math.abs(previous-i)<=1
    const adjacent=!tag.hidden&&decoded>=clip.first&&shortStep&&shot(decoded)===shot(i)
    const waiting=hold||tag.seeking||tag.readyState<2
    if(tag.hidden!==(!adjacent&&waiting))tag.hidden=!adjacent&&waiting
    return !tag.hidden
  }
  function jump(){changed=true}
  function destroy(){
    hide();cancel()
    tag.onseeked=tag.onerror=tag.onloadeddata=null
    tag.removeAttribute('src');tag.load();release()
  }
  return {available,show,hide,clip,clock,jump,destroy,get presented(){return presented},get positioning(){return visible&&hold&&Math.abs(decoded-presented)>1}}
}
