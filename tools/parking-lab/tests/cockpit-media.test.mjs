import test from 'node:test'
import assert from 'node:assert/strict'
import {localMusicPlayer,bindCockpitMedia,OFFICIAL_RADIO} from '../src/controls/cockpit-media.js'

const file=(name,type='audio/mpeg',size=10)=>({name,type,size})
const tick=()=>new Promise(resolve=>setImmediate(resolve))
const deferred=()=>{let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j});return{promise,resolve,reject}}
class AudioStub{
  constructor(){this.volume=1;this.paused=true;this.ended=false;this.error=null;this.plays=0;this.loads=0;this.src=''}
  play(){this.plays++;this.paused=false;this.ended=false;this.onplaying?.();return this.playJob?.promise??Promise.resolve()}
  pause(){this.paused=true;this.onpause?.()}
  load(){this.loads++}
  removeAttribute(k){if(k==='src')delete this.src}
  remove(){this.removed=true}
}
function rig(options={}){
  const next=[],revoked=[],states=[]
  const p=localMusicPlayer({makeAudio(){const a=new AudioStub()
    if(options.locked)Object.defineProperty(a,'volume',{get:()=>1,set:()=>{},configurable:true});next.push(a);return a},
    urls:{createObjectURL:()=> 'blob:track'+next.length,revokeObjectURL:u=>revoked.push(u)},makeGain:options.makeGain,changed:s=>states.push(s)})
  return {p,next,revoked,states}
}
test('file remains local: select does not auto-play; actual explicit play, pause, volume and replay',async()=>{
  const {p,next,revoked}=rig()
  assert.equal(p.toggle(),false);assert(p.select(file('清晨.mp3')))
  const a=next[0];assert.equal(a.plays,0);assert.equal(a.src,'blob:track0');assert.equal(a.volume,.35)
  p.toggle();await tick();assert.equal(p.state().phase,'playing');assert.equal(a.plays,1)
  p.volume(.1);assert.equal(a.volume,.45);p.volume(-2);assert.equal(a.volume,0);assert(a.muted)
  p.volume(Infinity);p.volume(NaN);assert.equal(p.state().gain,0)
  p.volume(9);assert.equal(a.volume,1);assert(!a.muted)
  p.toggle();assert(a.paused);assert.equal(p.state().phase,'paused')
  p.toggle();await tick();a.paused=a.ended=true;a.onended();assert.equal(p.state().phase,'ended')
  a.currentTime=23;p.toggle();await tick();assert.equal(a.currentTime,0);assert.equal(p.state().phase,'playing')
  p.clear();p.clear();assert(!a.src);assert.equal(a.loads,1);assert(a.removed);assert.deepEqual(revoked,['blob:track0'])
  assert.equal(p.state().fileName,'');assert.equal(p.state().phase,'empty')
})
test('picker cancellation/invalid types do not dispose existing local source; empty files rejected',()=>{
  const {p,next,revoked}=rig();assert(p.select(file('a.wav','')));assert(!p.select(null))
  assert(!p.select(file('a.txt','text/plain')));assert(!p.select(file('garbage','',1)));assert(!p.select(file('empty.ogg','audio/ogg',0)))
  assert.equal(p.state().fileName,'a.wav');assert.deepEqual(revoked,[]);assert.equal(next.length,1)
  assert(p.select(file('音乐.m4a','video/mp4')));assert.deepEqual(revoked,['blob:track0'])
})
test('switching tracks while play is pending revokes old URL; late native callbacks cannot override new playback',async()=>{
  const {p,next,revoked}=rig();p.select(file('old.mp3'))
  const a=next[0],job=a.playJob=deferred(),oldStatus=a.onplaying
  p.toggle();p.select(file('new.ogg','audio/ogg'));const b=next[1];p.toggle()
  a.paused=false;oldStatus();job.resolve();await tick()
  assert(b!==a);assert.equal(p.state().fileName,'new.ogg');assert.equal(p.state().phase,'playing');assert(a.paused);assert(!b.paused)
  p.clear();assert.deepEqual(revoked,['blob:track0','blob:track1'])
})
test('pause or unload while starting never resumes after late success/rejection',async()=>{
  const {p,next}=rig();p.select(file('a.mp3'));const a=next[0];a.playJob=deferred()
  p.toggle();p.pause();a.paused=false;a.onplaying?.();assert(a.paused);a.playJob.resolve();await tick()
  assert.equal(p.state().phase,'paused');a.playJob=deferred();p.toggle();const late=a.playJob
  p.clear();late.reject(Error('old decoder'));await tick();assert.equal(p.state().phase,'empty')
})
test('a blocked play can be explicitly retried; decoder error has honest failure text',async()=>{
  const {p,next}=rig();p.select(file('a.mp3'));const a=next[0]
  a.playJob=deferred();p.toggle();a.playJob.reject(Object.assign(Error('blocked'),{name:'NotAllowedError'}));await tick()
  assert.equal(p.state().phase,'error');assert.match(p.state().detail,/再点/);assert(a.paused)
  a.playJob=null;p.toggle();await tick();assert.equal(p.state().phase,'playing')
  a.error={code:4};a.onerror();assert.equal(p.state().phase,'error');assert.equal(p.toggle(),false);assert.match(p.state().detail,/重新选择/)
})
test('mobile read-only media volume uses lazy local gain graph only after user Play and disposes it',async()=>{
  const set=[];let wake=0,dispose=0,contexts=0
  const {p,next}=rig({locked:true,makeGain:a=>{contexts++;return {set:v=>set.push(v),wake:()=>{wake++;return Promise.resolve()},dispose:()=>{dispose++}}}})
  p.select(file('a.mp3'));assert(p.state().deviceGain);assert.equal(contexts,0)
  p.volume(.15);assert.equal(contexts,0)
  p.toggle();await tick();assert.equal(contexts,1);assert.equal(wake,1);assert.equal(p.state().deviceGain,false);assert.deepEqual(set,[.5])
  p.volume(-.1);assert.equal(set.at(-1),.4);p.volume(-1);assert(next[0].muted);p.clear();assert.equal(dispose,1)
})
test('native volume probe still detects fixed mobile volume when first Play is at 100%',()=>{
  let wake=0;const {p}=rig({locked:true,makeGain:()=>({set(){},wake(){wake++},dispose(){}})})
  p.volume(1);p.select(file('a.mp3'));assert(p.state().deviceGain);p.toggle();assert.equal(wake,1)
})
test('without a software gain path, player reports hardware volume honestly and still mutes',()=>{
  const {p,next}=rig({locked:true});p.select(file('a.wav'));p.toggle();assert(p.state().deviceGain)
  p.volume(-1);assert(next[0].muted)
})
test('official station is a public HTTPS landing page, not an unverified raw stream',()=>{
  const u=new URL(OFFICIAL_RADIO);assert.equal(u.protocol,'https:');assert.equal(u.hostname,'www.radio.cn');assert.equal(u.pathname,'/');assert.equal(u.search,'')
})

class NodeStub{
  constructor(doc){this.ownerDocument=doc;this.nodes={};this.hidden=false;this.children=[];this.isConnected=true}
  set innerHTML(v){this.markup=v;for(const m of v.matchAll(/data-media="([^"]+)"/g))this.nodes[m[1]]=new NodeStub(this.ownerDocument)}
  querySelector(s){return this.nodes[s.match(/"([^"]+)"/)?.[1]]}
  setAttribute(k,v){this[k]=v}focus(){this.ownerDocument.activeElement=this}append(c){this.children.push(c)}
  contains(n){return n===this||Object.values(this.nodes).includes(n)}remove(){this.removed=true}
}
test('console sheet lifecycle: keyboard scope, local file, close without stopping, visibility pause, page exit releases',async()=>{
  const doc=new EventTarget(),w=new EventTarget(),audio=[],revoked=[]
  doc.defaultView=w;doc.createElement=t=>{if(t==='audio'){const a=new AudioStub();audio.push(a);return a}return new NodeStub(doc)}
  w.URL={createObjectURL:()=> 'blob:unit',revokeObjectURL:u=>revoked.push(u)}
  const app=new NodeStub(doc),launcher=new NodeStub(doc);launcher.focus()
  const m=bindCockpitMedia({app}),sheet=app.children[0],ui=sheet.nodes
  assert(!m.isOpen());assert(!m.toggle());assert(m.isOpen());assert.equal(ui.radio.href,OFFICIAL_RADIO)
  let stopped=false
  sheet.onkeydown({key:' ',stopPropagation:()=>{stopped=true}});assert(stopped)
  for(const key of ['x','Z']){stopped=false;sheet.onkeydown({key,target:{tagName:'BUTTON'},stopPropagation:()=>{stopped=true}});assert(!stopped)}
  assert(!sheet.onkeyup,'keyup must still clear game brake/horn pressed before opening')
  ui.file.files=[file('<evil>&.mp3')];ui.file.onchange();assert.equal(ui.track.textContent,'<evil>&.mp3')
  assert.equal(audio[0].plays,0);ui.play.onclick();await tick();assert.equal(m.state().phase,'playing')
  m.close();assert.equal(m.state().phase,'playing');assert(!m.isOpen());assert.equal(doc.activeElement,launcher)
  doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));assert(audio[0].paused)
  doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));assert(audio[0].paused)
  w.dispatchEvent(new Event('pagehide'));assert.equal(m.state().phase,'empty');assert.deepEqual(revoked,['blob:unit'])
  m.destroy();assert(sheet.removed)
})
