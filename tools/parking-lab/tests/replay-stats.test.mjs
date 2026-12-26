import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {svg} from '../src/ui/icons.js'
import {movementText} from '../src/vehicles/drive-status.js'

// Run the actual driving and replay UI methods, without a renderer or a DOM
// implementation that happens to optimise same-value attribute setters.
const src=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
function part(first,last){
  const a=src.indexOf(first),b=src.indexOf(last,a+1)
  assert.ok(a>=0&&b>a,first)
  return src.slice(a,b)
}
const methods=[
  part('const clamp=','const degrees='),part('function meter(','function close()'),
  part('function leaveFilm(','const markApi='),part('function play(demo)','function beginSegment('),
  part('function jump(t)','function openFrame()'),part('function sync(){','function action(key,on)')
].join('\n')
const noop=()=>{},eyes={}
const forward={t:0,gear:'D',v:1.1,wheel:1,gap:.401,hold:false,pose:{yaw:0},eyes}
const reverse={...forward,t:.18,gear:'R',v:0,wheel:-1,gap:.3991,pose:{yaw:12},autoStopped:true}

function rig(){
  const elements=new Map(),paints=[]
  function element(){
    let hidden=false,html=''
    const attrs=new Map()
    return {htmlWrites:0,hiddenWrites:0,children:[],dataset:{},min:0,max:1,
      classList:{toggle:noop,contains:()=>false},style:{setProperty:noop},focus:noop,
      append(el){this.children.push(el)},replaceChildren(){this.children=[]},
      get childElementCount(){return this.children.length},
      setAttribute(k,v){attrs.set(k,v)},getAttribute(k){return attrs.get(k)},removeAttribute(k){attrs.delete(k)},
      get hidden(){return hidden},set hidden(v){
        if(hidden&&!v)this.revealed=html
        hidden=v;this.hiddenWrites++
      },
      get innerHTML(){return html},set innerHTML(v){html=v;this.htmlWrites++}}
  }
  function $(q){
    if(!elements.has(q)){
      const el=element();el.parentElement=el
      elements.set(q,el)
    }
    return elements.get(q)
  }
  const $$=q=>q==='#lesson button'?$('#lesson').children:[]
  const layout={target:{}}
  const frames=[forward,reverse,{...reverse,t:.4}]
  const cfg={view:0,expand:-1,camera:true,look:0,headPitch:0,warningVolume:65,mirrorSize:0}
  const c={svg,$,$$,cfg,layout,movementText,car:{id:'su7'},film:null,st:forward,settleViewAt:0,paused:false,rate:1,lookTime:0,history:frames,
    get s(){return c.st},
    renderer:{draw(){paints.push([$('#stats').hidden,$('#stats').innerHTML])}},
    state:()=>c.film?c.film.frames[c.film.i]:c.st,
    occupant:null,equipment:null,cockpit:null,measure:{active:false,draw:noop},freeLook:{active:()=>false,sync:noop},
    fitFov:noop,quiz:null,panel:'',kerbLook:false,head:{sync:noop,close:noop},actions:new Set,
    assess:p=>({angle:p.yaw,inside:false}),syncTrial:noop,syncGallery:noop,syncPrecise:noop,performance:{now:()=>1000},
    warnUntil:0,warnings:[],index:0,standard:layout,practice:()=>({report:null}),captureEyes:()=>eyes,
    record:noop,pedalFrame:()=>({}),placeGaze:noop,placeLesson:noop,driving:{sync:noop},quick:{sync:noop},
    markApi:noop,updateMarks:noop,outdoorCard:null,refresh:noop,trial:{submitted:false},
    notify:noop,assisted:noop,impactHUD:{reset:noop},close:noop,halt:noop,setObstacle:noop,restoreEyes:noop,
    demoFrames:()=>frames,milestones:()=>[[1,'倒车','对准边线']],goalLabel:()=> '车位',
    view:i=>{cfg.view=i;cfg.expand=-1},document:{createElement:element}}
  runInNewContext(methods,c)
  return {c,$,paints}
}

test('unchanged live readouts stay in place and hidden distances never build warning markup',()=>{
  const {c,$}=rig(),speed=$('#velocity'),gap=$('#distance')
  for(let i=0;i<5;i++)c.sync()
  assert.equal(speed.htmlWrites,1)
  assert.equal(gap.htmlWrites,0)
  assert.equal(gap.textContent,'行驶中')
  c.cfg.coach=true
  c.sync();c.sync()
  assert.equal(gap.htmlWrites,1)
  c.st=reverse
  c.sync()
  assert.equal(speed.htmlWrites,2)
  assert.equal(gap.htmlWrites,2)
  assert.match(gap.innerHTML,/class="warn"/)
  assert.match(speed.innerHTML,/<span>R<\/span>/)
})

test('a stationary wall contact reads blocked without asserting brake or Auto Hold',()=>{
  const {c,$}=rig()
  c.st={...c.st,v:0,hold:false,rigid:{still:true},gas:true}
  c.sync()
  assert.equal($('#distance').textContent,'受阻')
  c.st.hold=true
  c.sync()
  assert.equal($('#distance').textContent,'驻停')
})

test('live driving never builds replay stats or rewrites their hidden attribute once hidden',()=>{
  const {c,$,paints}=rig(),stats=$('#stats')
  for(const [view,expand] of [[0,-1],[0,3],[1,-1],[2,-1],[3,-1]]){
    Object.assign(c.cfg,{view,expand})
    for(let i=0;i<60;i++){
      c.st={...forward,v:i*.01,wheel:i,gap:.735-i*.007}
      c.sync()
      assert.equal(stats.hidden,true)
    }
  }
  assert.equal(stats.htmlWrites,0)
  assert.equal(stats.hiddenWrites,1) // initial element has no hidden attribute
  assert.equal(paints.length,300)
  assert.match($('#velocity').innerHTML,/<span>D<\/span><b>2\.1<\/b>/)
  assert.match($('#distance').innerHTML,/最近 32 cm/) // wider blind-zone view still keeps the readout
})

test('opening and reopening a replay paints fresh stats; same time or rounded distance do not hide changed values',()=>{
  const {c,$,paints}=rig(),stats=$('#stats')
  c.sync()
  c.play(true);c.jump(.11);c.sync()
  assert.equal(stats.hidden,false)
  assert.match(stats.innerHTML,/<span>示范<\/span><span>D/)
  assert.equal(stats.revealed,stats.innerHTML)
  assert.equal($('#time').textContent,'0:00.1')
  assert.equal(Number($('#seek').value),.11)

  const step=$('#lesson').children[0]
  step.onclick();c.sync()
  assert.equal(step.getAttribute('aria-expanded'),'true')
  assert.equal($('#lessonTip').hidden,false)
  $('#foldLesson').onclick();c.sync()
  assert.equal(step.getAttribute('aria-expanded'),'false')

  c.play(false);c.jump(.11);c.sync() // same exact time, but a different session and mode
  assert.match(stats.innerHTML,/<span>复盘<\/span><span>D.*class="">40 cm/)
  c.jump(.18);c.sync() // same displayed time and distance, different gear, direction, .4m warning and notice
  assert.equal($('#time').textContent,'0:00.1')
  assert.equal(Number($('#seek').value),.18)
  assert.match(stats.innerHTML,/<span>复盘<\/span><span>R.*class="warn">40 cm.*左1°/)
  assert.match($('#notice').textContent,/系统代停/)
  assert.deepEqual(paints.at(-1),[false,stats.innerHTML])

  const previous=stats.htmlWrites
  c.leaveFilm();c.sync()
  assert.equal(stats.hidden,true)
  assert.equal(stats.htmlWrites,previous)
  c.history=[{...forward,gear:'N'},{...reverse,t:.4}]
  c.play(false);c.sync()
  assert.equal(stats.hidden,false)
  assert.match(stats.innerHTML,/<span>复盘<\/span><span>N/)
  assert.equal(stats.revealed,stats.innerHTML)
  assert.deepEqual(paints.at(-1),[false,stats.innerHTML])
  assert.equal($('#playing').innerHTML,svg('pause'))
})
