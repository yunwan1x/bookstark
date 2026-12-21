// One local, mono recording. Decode on the first user gesture in the city,
// never at boot or once per hint. Each cue is [start, duration, transcript].
async function decodeBank(context,node){
 const {audio,integrity}=node.dataset
 let bytes
 if(audio){
   const response=await fetch(audio,{integrity})
   if(!response.ok)throw Error('教练语音加载失败')
   bytes=await response.arrayBuffer()
 }else{
   const raw=atob(document.getElementById('coachRecording').textContent.trim())
   const data=new Uint8Array(raw.length)
   for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i)
   bytes=data.buffer
 }
 return {buffer:await context.decodeAudioData(bytes),cues:JSON.parse(node.textContent)}
}

export function coachVoice({enabled=true,unavailable,load=decodeBank}={}){
 let context,bank,source,disposed=false,generation=0
 function stop(){
   generation++
   if(source){
     source.onended=null
     source.stop()
     source.disconnect()
     source=null
   }
 }
 function fail(){
   if(disposed||!enabled)return
   enabled=false
   stop()
   bank=null
   unavailable?.()
 }
 function unlock(){
   if(!enabled||disposed)return
   try{
     if(!context){
       const Audio=globalThis.AudioContext||globalThis.webkitAudioContext
       context=new Audio()
     }
     if(context.state!=='running')context.resume().catch(fail)
     if(!bank)bank=load(context,document.getElementById('coachCues')).catch(()=>{fail();return null})
   }catch{fail()}
 }
 function play(id){
   if(!id||disposed||!enabled||document.hidden)return
   stop()
   unlock()
   const ticket=generation,issued=performance.now()
   // Starting a lesson can require a cold network fetch. A newer cue or a
   // pause still supersedes the greeting immediately. Road advice expires fast.
   const lifetime=id==='train'||id==='exam'||id==='on'?5500:1400
   bank?.then(data=>{
     if(!data||ticket!==generation||disposed||document.hidden||performance.now()-issued>lifetime)return
     const cue=data.cues[id]
     if(!cue||context.state!=='running')return
     const active=context.createBufferSource()
     active.buffer=data.buffer
     active.connect(context.destination)
     active.onended=()=>{active.disconnect();if(active===source)source=null}
     source=active
     active.start(0,cue[0],cue[1])
   }).catch(fail)
 }
 function visibility(){if(document.hidden)stop()}
 document.addEventListener('visibilitychange',visibility)
 return {
   get enabled(){return enabled},unlock,stop,play,
   toggle(){
     enabled=!enabled
     if(enabled)play('on')
     else stop()
   },
   dispose(){
     disposed=true
     stop()
     document.removeEventListener('visibilitychange',visibility)
     context?.close().catch(()=>{})
     bank=null
   }
 }
}
