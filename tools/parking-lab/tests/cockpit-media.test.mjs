import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {carRadioPresets} from '../scripts/radio-presets.mjs'
import {radioPlayer} from '../src/controls/cockpit-radio-player.js'
import {bindCockpitMedia,mediaUV,volumeFromU,drawCockpitMedia,COCKPIT_MEDIA_WIDTH as W,COCKPIT_MEDIA_HEIGHT as H} from '../src/controls/cockpit-media.js'

const stations=carRadioPresets(),tick=()=>new Promise(r=>setImmediate(r))
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}}
class AudioStub{
  constructor(native=true){this.native=native;this.volume=1;this.paused=true;this.plays=this.loads=0;this.readyState=0}
  canPlayType(){return this.native?'maybe':''}
  play(){this.plays++;this.paused=false;return this.job?.promise||Promise.resolve()}
  pause(){this.paused=true}
  removeAttribute(k){delete this[k]}
  load(){this.loads++}
  remove(){this.removed=true}
}
function rig(options={}){
  const audios=[],mse=[],timers=new Map(),states=[];let ticks=0,now=0
  class HlsStub{
    static Events={ERROR:'error',MEDIA_ATTACHED:'attached',MANIFEST_PARSED:'parsed'}
    static isSupported(){return !options.unsupported}
    constructor(cfg){this.cfg=cfg;this.events={};mse.push(this)}
    on(k,f){this.events[k]=f}
    attachMedia(el){this.el=el;this.events.attached?.()}
    loadSource(url){this.url=url}
    destroy(){this.destroyed=true}
  }
  const p=radioPlayer({stations,makeAudio:()=>{const a=new AudioStub(options.native!==false)
    if(options.locked)Object.defineProperty(a,'volume',{get:()=>1,set(){}})
    if(options.job)a.job=options.job
    audios.push(a);return a},
    loadHls:()=>{ticks++;return options.decoder?.promise||Promise.resolve(HlsStub)},makeGain:options.makeGain,
    changed:s=>states.push(s),setTimer:(f,ms)=>{assert.equal(ms,18000);timers.set(++now,f);return now},clearTimer:k=>timers.delete(k)})
  return {p,audios,mse,timers,states,HlsStub,calls:()=>ticks}
}
test('presets come only from the standalone radio evergreen rows: two official Chinese streams, no search service',()=>{
  assert.deepEqual(stations.map(s=>[s.id,s.name]),[['cri:hyhq','劲曲调频'],['cri:905','环球资讯广播']])
  assert.deepEqual(stations.map(s=>new URL(s.url).hostname),['sk.cri.cn','sk.cri.cn'])
  for(const s of stations)assert(new URL(s.url).pathname.endsWith('.m3u8')&&!new URL(s.url).search)
})
test('native stream starts on explicit gesture; resolving play alone is never proof that live samples played',async()=>{
  const {p,audios,calls,timers}=rig()
  assert.equal(p.state().phase,'ready');assert.equal(audios.length,0)
  assert(!p.select(-1));assert(!p.select(2));p.volume(.1)
  assert(p.toggle());const a=audios[0]
  assert.equal(a.src,stations[0].url);assert.equal(a.volume,.45);assert.equal(a.plays,1);assert.equal(a.preload,'none')
  await tick();assert.equal(p.state().phase,'starting');assert.equal(timers.size,1);assert.equal(calls(),0)
  a.onplaying();assert.equal(p.state().phase,'playing');assert.equal(timers.size,0)
  a.onwaiting();assert.equal(p.state().phase,'buffering');assert.equal(timers.size,1)
  a.onwaiting();assert.equal(timers.size,1)
  a.onplaying();assert.equal(p.state().phase,'playing');assert.equal(timers.size,0)
  p.volume(-1);assert(a.muted);p.volume(2);assert.equal(a.volume,1);assert(!a.muted)
  p.volume(Infinity);p.volume(NaN);assert.equal(p.state().gain,1)
  assert(p.toggle());assert.equal(p.state().phase,'paused');assert(a.paused);assert(a.removed);assert.equal(a.src,undefined)
  assert(!p.pause());assert(p.toggle());assert.equal(audios.length,2);p.reset()
})
test('switch tears down previous network/decoder and ignores superseded playback/watchdog/error events',async()=>{
  const job=deferred(),{p,audios,timers}=rig({job})
  p.select(0);const a=audios[0],oldPlaying=a.onplaying,oldTimer=[...timers.values()][0],oldFailure=a.onended
  p.select(0);assert.equal(audios.length,1);p.select(1);const b=audios[1]
  assert(a.removed);assert(a.paused);assert.equal(b.src,stations[1].url);assert.equal(p.state().index,1)
  oldPlaying();oldFailure();oldTimer();assert.equal(p.state().phase,'starting');b.onplaying()
  assert.equal(p.state().phase,'playing')
  p.pause();job.reject(Error('late native failure'));await tick();assert.equal(p.state().phase,'paused');assert.equal(timers.size,0)
})
test('HLS uses one local decoder, honours media attach, waits for manifest before play and native playing afterwards',async()=>{
  const {p,audios,mse,calls}=rig({native:false});p.select(1);await tick()
  assert.equal(calls(),1);const h=mse[0],a=audios[0];assert.equal(h.el,a);assert.equal(h.url,stations[1].url)
  assert.equal(h.cfg.enableWorker,false);assert.equal(a.plays,0)
  h.events.parsed();await tick();assert.equal(a.plays,1);assert.equal(p.state().phase,'starting')
  a.onplaying();assert.equal(p.state().phase,'playing')
  h.events.error(null,{fatal:false});assert.equal(p.state().phase,'playing')
  h.events.error(null,{fatal:true});assert.equal(p.state().phase,'error');assert(h.destroyed);assert(a.removed)
  assert(p.toggle());await tick();assert.notEqual(mse[1],h);p.reset()
})
test('late lazy HLS load after pause cannot fetch, create an audio decoder or restart; an unsupported browser can retry',async()=>{
  const decoder=deferred(),{p,mse,HlsStub}=rig({native:false,decoder})
  p.select(0);p.pause();decoder.resolve(HlsStub);await tick();assert.equal(p.state().phase,'paused');assert.equal(mse.length,0)
  const u=rig({native:false,unsupported:true});u.p.toggle();await tick()
  assert.equal(u.p.state().phase,'error');assert.match(u.p.state().detail,/不支持/);assert(u.audios[0].removed)
  assert(u.p.select(1));await tick();assert.equal(u.p.state().index,1);assert.equal(u.timers.size,0)
})
test('sustained buffering or unavailable station ends in a visible retry state, never plays another station silently',()=>{
  const {p,audios,timers}=rig();p.toggle();const a=audios[0]
  a.onplaying();a.onwaiting();[...timers.values()][0]();assert.equal(p.state().phase,'error')
  assert.match(p.state().detail,/超时.*重试.*换台/);assert(a.removed);assert.equal(audios.length,1)
  p.toggle();const b=audios[1];assert.equal(b.src,stations[0].url)
  b.onended();assert.match(p.state().detail,/中断/);assert(b.removed)
  p.select(1);const c=audios[2];c.error={code:3};c.onerror();assert.equal(p.state().phase,'error');assert(c.removed)
})
test('autoplay policy error and volume-lock cases do not misreport music or change the horn/simulation mixer',async()=>{
  const job=deferred(),{p}=rig({job});p.toggle();job.reject(Object.assign(Error(),{name:'NotAllowedError'}))
  await tick();assert.equal(p.state().phase,'error');assert.match(p.state().detail,/再点/)
  let contexts=0,wakes=0,disposed=0;const values=[]
  const m=rig({locked:true,makeGain:()=>{contexts++;return{set:v=>values.push(v),wake:()=>{wakes++},dispose:()=>{disposed++}}}})
  m.p.volume(1);assert.equal(contexts,0);m.p.toggle();assert.equal(contexts,1);assert.equal(wakes,1);assert.equal(m.p.state().deviceGain,false)
  m.p.volume(-.22);assert.deepEqual(values,[1,.78]);m.p.reset();assert.equal(disposed,1)
  const d=rig({locked:true});d.p.toggle();assert(d.p.state().deviceGain);d.p.volume(-1);assert(d.audios[0].muted);d.p.reset()
})
const hit=(x,y)=>mediaUV(x/W,y/H)
test('every real touchscreen radio hit is disjoint; full continuous volume range and dead edges preserved',()=>{
  for(const [x,y,id] of [[110,46,'screenBack'],[740,166,'screenToggle'],[220,298,'screenStation0'],[642,298,'screenStation1'],
    [72,430,'screenVolumeDown'],[456,439,'screenVolume'],[794,431,'screenVolumeUp']])assert.deepEqual(hit(x,y),{id,u:x/W,v:y/H})
  for(const [x,y] of [[-1,120],[900,290],[10,489],[432,300],[738,430],[100,174],[433,48],[12,439],[NaN,8]])assert.equal(hit(x,y),null)
  assert.equal(volumeFromU(130/W),0);assert.equal(volumeFromU(734/W),1);assert.equal(volumeFromU(NaN),null)
  for(let i=0;i<=100;i++)assert(Math.abs(volumeFromU((158+5.49*i)/W)-i/100)<1e-12)
})
test('dashboard drawing labels both actual radio presets and failure/retry, volume and keyboard focus',()=>{
  const labels=[],tracks=[],strokes=[],c={save(){},restore(){},beginPath(){},rect(){},fill(){},moveTo(){},lineTo(){},
    stroke(){strokes.push(this.strokeStyle)},translate(){},arc(...a){tracks.push(a)},closePath(){},fillRect(){},
    createLinearGradient:()=>({addColorStop(){}}),measureText:s=>({width:Array.from(s).length*27}),fillText(s){labels.push(s)}}
  drawCockpitMedia(c,{stations,index:1,phase:'error',detail:'电台暂不可用，可重试或换台',gain:.78,focused:'screenStation1'})
  for(const label of ['车载收音机','驾驶画面','劲曲调频','环球资讯广播','重试','电台音量','78%','电台暂不可用，可重试或换台'])assert(labels.includes(label),label)
  assert(tracks.some(([x,y,r])=>Math.abs(x-(158+.78*(707-158)))<1e-8&&y===439&&r===16))
  assert(strokes.includes('#ffd58d'));assert(!labels.some(t=>/本地|https|云听/.test(t)))
})
class NodeStub{
  constructor(doc){this.ownerDocument=doc;this.nodes={};this.children=[];this.isConnected=true}
  set innerHTML(v){this.markup=v;for(const m of v.matchAll(/data-media="([^"]+)"/g)){const n=new NodeStub(this.ownerDocument);n.dataset={media:m[1]};this.nodes[m[1]]=n}}
  querySelector(s){return this.nodes[s.match(/"([^"]+)"/)?.[1]]}
  setAttribute(k,v){this[k]=v}focus(){this.ownerDocument.activeElement=this}append(c){this.children.push(c)}
  contains(n){return n===this||Object.values(this.nodes).includes(n)}remove(){this.removed=true}
}
test('physical screen and clipped accessibility controls share one radio; back restores parking while hide/car changes stop networking',()=>{
  const doc=new EventTarget(),w=new EventTarget(),audio=[],opened=[],changes=[]
  doc.defaultView=w;doc.getElementById=k=>k==='sealRadioStations'?{textContent:JSON.stringify(stations)}:null
  doc.createElement=t=>{if(t==='audio'){const a=new AudioStub();audio.push(a);return a}return new NodeStub(doc)}
  const app=new NodeStub(doc),launcher=new NodeStub(doc);launcher.focus()
  const m=bindCockpitMedia({app,screenChanged:o=>opened.push(o),changed:s=>changes.push(s)}),sheet=app.children[0],ui=sheet.nodes
  const pick=(x,y)=>{const a=hit(x,y);return a?m.handle(a.id,a.u):false}
  assert(!pick(220,298));m.open();m.open();assert.equal(audio.length,0);assert.deepEqual(opened,[true])
  assert(!/<a[ >]|type="file"|云听|本地音乐/.test(sheet.markup))
  assert(pick(220,298));assert.equal(audio.length,1);assert.equal(m.state().phase,'starting')
  audio[0].onplaying();assert.equal(ui.status.textContent,'正在收听');assert.equal(ui.station0['aria-pressed'],'true')
  assert(pick(642,298));assert(audio[0].removed);assert.equal(audio[1].src,stations[1].url);audio[1].onplaying()
  assert.equal(ui.station1['aria-pressed'],'true');assert.equal(ui.track.textContent,'环球资讯广播')
  assert(pick(432.5,439));assert.equal(audio[1].volume,.5);assert(pick(794,431));assert.equal(audio[1].volume,.6)
  ui.volume.value='47';ui.volume.oninput();assert.equal(audio[1].volume,.47)
  ui.station1.focus();sheet.onfocusin({target:ui.station1});assert.equal(changes.at(-1).focused,'screenStation1')
  assert(pick(110,46));assert.equal(m.state().phase,'playing');assert.equal(doc.activeElement,launcher);assert.deepEqual(opened,[true,false])
  doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'))
  assert(audio[1].removed);assert.equal(m.state().phase,'paused');assert.equal(audio.length,2)
  m.open();ui.station1.onclick();assert.equal(audio.length,3);w.dispatchEvent(new Event('pagehide'));assert.equal(m.state().phase,'ready');assert(audio[2].removed)
  m.open();ui.play.onclick();assert.equal(audio.length,4);m.reset();assert(audio[3].removed);m.destroy();assert(sheet.removed)
  const source=readFileSync(new URL('../src/controls/cockpit-media.js',import.meta.url),'utf8')
  assert(!/createObjectURL|showPicker|type\s*=\s*["']file|window\.open\(/.test(source))
})
