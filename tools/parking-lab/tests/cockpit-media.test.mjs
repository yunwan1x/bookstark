import test from 'node:test'
import assert from 'node:assert/strict'
import {localMusicPlayer,bindCockpitMedia,mediaUV,volumeFromU,drawCockpitMedia,COCKPIT_MEDIA_WIDTH,COCKPIT_MEDIA_HEIGHT} from '../src/controls/cockpit-media.js'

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
const W=COCKPIT_MEDIA_WIDTH,H=COCKPIT_MEDIA_HEIGHT
const hit=(x,y)=>mediaUV(x/W,y/H)
test('all media controls are picked within the physical screen and cannot bleed into one another',()=>{
  const controls=[
    [110,46,'screenBack'],[760,46,'screenClear'],[220,298,'screenSelect'],[642,298,'screenToggle'],
    [72,430,'screenVolumeDown'],[456,439,'screenVolume'],[794,431,'screenVolumeUp']
  ]
  for(const [x,y,id] of controls)assert.deepEqual(hit(x,y),{id,u:x/W,v:y/H})
  for(const [x,y] of [[-1,120],[900,290],[10,489],[435,300],[738,430],[100,174],[433,48],[12,439],[NaN,8]])assert.equal(hit(x,y),null)
  assert.equal(volumeFromU(130/W),0);assert.equal(volumeFromU(158/W),0);assert.equal(volumeFromU(707/W),1)
  assert.equal(volumeFromU(734/W),1);assert(Math.abs(volumeFromU(432.5/W)-.5)<1e-12);assert.equal(volumeFromU(NaN),null)
  // Strictly increasing slider interior represents the full [0,100] range.
  for(let i=0;i<=100;i++)assert(Math.abs(volumeFromU((158+5.49*i)/W)-i/100)<1e-12)
})
test('screen material paints a readable in-car page, no radio redirect or external assets',()=>{
  const text=[],tracks=[],strokes=[],c={save(){},restore(){},beginPath(){},rect(){},fill(){},moveTo(){},lineTo(){},
    stroke(){strokes.push(this.strokeStyle)},translate(){},arc(...a){tracks.push(a)},closePath(){},fillRect(){},
    createLinearGradient:()=>({addColorStop(){}}),measureText:s=>({width:Array.from(s).length*42}),
    fillText(s){text.push(s)}}
  drawCockpitMedia(c,{fileName:'城区夜间遛弯——'+ '测试'.repeat(34)+'.wav',phase:'playing',gain:.78,focused:'screenVolume'})
  for(const label of ['本地音乐','驾驶画面','选择音乐','暂停','音乐音量','78%','正在播放'])assert(text.includes(label))
  assert(text.some(t=>t.endsWith('…')));assert(!text.some(t=>/云听|https|直播/.test(t)))
  assert(tracks.some(([x,y,r])=>Math.abs(x-(158+.78*(707-158)))<1e-8&&y===439&&r===16))
  assert(strokes.includes('#ffd58d'),'keyboard focus is painted on actual center screen')
})

class NodeStub{
  constructor(doc){this.ownerDocument=doc;this.nodes={};this.hidden=false;this.children=[];this.isConnected=true}
  set innerHTML(v){this.markup=v;for(const m of v.matchAll(/data-media="([^"]+)"/g)){const n=new NodeStub(this.ownerDocument);n.dataset={media:m[1]};this.nodes[m[1]]=n}}
  querySelector(s){return this.nodes[s.match(/"([^"]+)"/)?.[1]]}
  setAttribute(k,v){this[k]=v}focus(){this.ownerDocument.activeElement=this}append(c){this.children.push(c)}
  contains(n){return n===this||Object.values(this.nodes).includes(n)}remove(){this.removed=true}
}
test('trusted physical screen events drive the same native local player, no visual HTML or external links',async()=>{
  const doc=new EventTarget(),w=new EventTarget(),audio=[],revoked=[],openStates=[],changes=[]
  doc.defaultView=w;doc.createElement=t=>{if(t==='audio'){const a=new AudioStub();audio.push(a);return a}return new NodeStub(doc)}
  w.URL={createObjectURL:()=> 'blob:unit',revokeObjectURL:u=>revoked.push(u)}
  const app=new NodeStub(doc),launcher=new NodeStub(doc);launcher.focus()
  const m=bindCockpitMedia({app,screenChanged:o=>openStates.push(o),changed:s=>changes.push(s)}),sheet=app.children[0],ui=sheet.nodes
  const pick=(x,y)=>{const a=hit(x,y);return a?m.handle(a.id,a.u):false}
  let picker=false,step='select'
  ui.file.showPicker=()=>{assert.equal(step,'select');picker=true}
  assert(!m.isOpen());assert(!m.toggle());assert(!pick(220,298));assert(!picker)
  m.open();m.open();assert(m.isOpen());assert.deepEqual(openStates,[true]);assert(!/<a[ >]|https|云听/.test(sheet.markup))
  assert(pick(220,298));assert(picker,'native chooser called synchronously under the trusted screen action')
  step='unchanged'
  let stopped=false
  sheet.onkeydown({key:' ',stopPropagation:()=>{stopped=true}});assert(stopped)
  for(const key of ['x','Z']){stopped=false;sheet.onkeydown({key,target:{tagName:'BUTTON'},stopPropagation:()=>{stopped=true}});assert(!stopped)}
  assert(!sheet.onkeyup,'keyup must still clear game brake/horn pressed before opening')
  ui.file.files=[file('<local>&.mp3')];ui.file.onchange();assert.equal(ui.track.textContent,'<local>&.mp3')
  assert.equal(audio[0].plays,0);assert(pick(642,298));await tick();assert.equal(m.state().phase,'playing')
  assert(pick(432.5,439));assert.equal(audio[0].volume,.50);assert(pick(794,431));assert.equal(audio[0].volume,.60)
  assert(pick(72,430));assert.equal(audio[0].volume,.50)
  ui.volume.value='47';ui.volume.oninput();assert.equal(audio[0].volume,.47)
  ui.volume.focus();sheet.onfocusin({target:ui.volume});assert.equal(changes.at(-1).focused,'screenVolume')
  assert(pick(110,46));assert.equal(m.state().phase,'playing');assert(!m.isOpen());assert.equal(doc.activeElement,launcher)
  assert.equal(m.state().focused,null);assert.deepEqual(openStates,[true,false])
  doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));assert(audio[0].paused)
  doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));assert(audio[0].paused)
  w.dispatchEvent(new Event('pagehide'));assert.equal(m.state().phase,'empty');assert.deepEqual(revoked,['blob:unit'])
  m.destroy();assert(sheet.removed)
})
