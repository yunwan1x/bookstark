// Diagnostic only, on the temporary browser controlled by the test.
// Keep CPU timings, not page contents, script arguments or the raw trace.
import {gunzipSync} from 'node:zlib'
import {writeFileSync} from 'node:fs'
import {once} from 'node:events'

export async function callbackTrace(page,dir){
  if(!process.env.LOCATE_TASK)return async()=>{}
  const client=await page.context().newCDPSession(page)
  const compositor=process.env.LOCATE_TASK==='compositor'
  await client.send('Tracing.start',{
    categories:'toplevel,blink.user_timing,devtools.timeline,disabled-by-default-devtools.timeline,'+
      (compositor?'cc,blink,gpu,viz,renderer.scheduler':'v8,disabled-by-default-v8.gc'),
    transferMode:'ReturnAsStream',streamCompression:'gzip'
  })
  return async()=>{
    const end=once(client,'Tracing.tracingComplete')
    await client.send('Tracing.end')
    const [{stream}]=await end
    const chunks=[]
    for(;;){
      const {data,base64Encoded,eof}=await client.send('IO.read',{handle:stream,size:512*1024})
      if(data)chunks.push(Buffer.from(data,base64Encoded?'base64':'utf8'))
      if(eof)break
    }
    await client.send('IO.close',{handle:stream})
    await client.detach()
    const {traceEvents}=JSON.parse(gunzipSync(Buffer.concat(chunks)))
    const role=e=>e.pid+'/'+e.tid
    const names=new Map(traceEvents.filter(e=>e.ph==='M'&&e.name==='thread_name').map(e=>[role(e),e.args.name]))
    const markers=traceEvents.filter(e=>e.name==='classroom-play-start')
    const shots=markers.map((m,j)=>{
      const onPage=e=>e.pid===m.pid&&e.tid===m.tid&&e.ts>=m.ts&&e.ts<(markers[j+1]?.ts??Number.MAX_VALUE)
      const marks=traceEvents.filter(e=>onPage(e)&&e.name==='classroom-play-stop')
      const list=traceEvents.filter(e=>onPage(e)&&e.dur&&e.ts<(marks[0]?.ts??Number.MAX_VALUE))
      const ms=value=>Math.round(value/100)/10
      const outer=list.filter(e=>e.dur>=65000).sort((a,b)=>b.dur-a.dur)
      const times=[]
      for(const a of outer){
        if(times.some(t=>t.a<=a.ts&&t.b>=a.ts+a.dur))continue
        const b=a.ts+a.dur
        const events=list.filter(e=>e.ts>=a.ts&&e.ts<b&&e.dur>=1250)
        const overlap={}
        if(compositor){
          for(const e of traceEvents){
            if(!e.dur||e.ts>=b||e.ts+e.dur<=a.ts)continue
            const label=names.get(role(e))||''
            if(!/Compositor|Renderer|GPU|Viz|Browser|Cr.*Main/.test(label))continue
            const key=(e.pid===m.pid?'player ':'')+label
            const t=overlap[key]??={gaps:[],longest:[],end:a.ts,count:0}
            t.count++
            if(e.dur>=30000)t.longest.push([e.name,ms(e.ts-a.ts),ms(e.dur)])
            if(e.ts>t.end+50000)t.gaps.push([ms(t.end-a.ts),ms(e.ts-t.end)])
            t.end=Math.max(t.end,e.ts+e.dur)
          }
          for(const t of Object.values(overlap)){
            if(t.end+50000<b)t.gaps.push([ms(t.end-a.ts),ms(b-t.end)])
            delete t.end
            t.longest=t.longest.sort((a,b)=>b[2]-a[2]).slice(0,10)
          }
        }
        times.push({a:a.ts,b,at:ms(a.ts-m.ts),duration:ms(a.dur),overlap,
          items:events.sort((x,y)=>y.dur-x.dur).slice(0,30).map(e=>[e.name,ms(e.ts-a.ts),ms(e.dur)])})
      }
      return {index:j,observed:list.length,slow:times.map(({a,b,...timing})=>timing)}
    })
    console.log('matched playback marks',markers.length,'long tasks',shots.map(s=>s.slow.length))
    writeFileSync(dir+'/tasks.json',JSON.stringify(shots,null,2))
  }
}
