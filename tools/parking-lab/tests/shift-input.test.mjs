import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {bindGearPedals} from '../src/controls/driving-input.js'
import {shiftGear} from '../src/physics/motor.js'

function rig(){
  const state={gear:'P',v:0,hold:true},brakes=new Set(),calls=[]
  const gear=textContent=>({textContent,setPointerCapture(){},closest(){return this}})
  const gears=['P','R','N','D'].map(gear)
  const brake={dataset:{action:'brake'},setPointerCapture(){}}
  const event=(p,isPrimary=true)=>({button:0,pointerId:p,isPrimary,timeStamp:3,preventDefault(){}})
  const reset=bindGearPedals(gears,[brake],{gear:()=>state.gear,brakeHeld:id=>id?brakes.has(id):brakes.size>0,
    change:g=>{calls.push([g,brakes.size]);shiftGear(state,g,false,brakes.size>0)},
    input:(k,on,id)=>on?brakes.add(id):brakes.delete(id),cancel:()=>brakes.clear(),hit:x=>gears[x]})
  return {state,brakes,calls,gears,brake,event,reset}
}

test('a gear request cannot carry over to a fresh brake press or another scene',()=>{
  for(const transition of ['lift','reset']){
    const {state,brakes,gears,brake,event,reset}=rig()
    brake.onpointerdown(event(7))
    gears[3].onpointerdown(event(9,false))
    if(transition==='lift')brake.onpointerup(event(7))
    else{brakes.clear();reset()}
    brake.onpointerdown(event(12))
    gears[3].onpointerup({...event(9,false),clientX:3})
    gears[3].onclick({...event(9,false),detail:1})
    assert.equal(state.gear,'P')
    brake.onpointercancel(event(7))
    assert.ok(brakes.has('p12'))
    brake.onpointerup({...event(12),clientX:1})
    assert.equal(state.gear,'R')
  }
})

function keyboard(){
  const src=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
  const window={},brakes=new Set()
  const buttons=readFileSync(new URL('../template.html',import.meta.url),'utf8')
    .match(/<div id="gears"[^>]*>([\s\S]+?)<\/div>/)[1]
  const gearKeys=new Map([...buttons.matchAll(/aria-keyshortcuts="([A-Z])"[^>]*>([A-Z])<\/button>/g)]
    .map(([,key,gear])=>[key.toLowerCase(),gear]))
  const ctx={window,brakes,actions:new Set(),journey:{active:()=>false},menu:{active:()=>false},
    measure:{active:false},cockpit:{keyDown:()=>false},equipment:{key:()=>false},
    $:id=>id==='#sceneLoading'?{open:false}:null,highway:null,occupant:null,layout:{},panel:'',
    s:{v:0,hold:true},cfg:{view:1},film:null,gearKeys,paused:false,keys:{d:'right'},isLocked:()=>false,
    inputAction:(action,on,id)=>{if(action==='brake'&&on)brakes.add(id)}}
  runInNewContext(src.slice(src.indexOf('window.onkeydown=e=>'),src.indexOf('window.onkeyup=e=>')),ctx)
  return ctx
}

test('the advertised PRNF keys select PRND, D steers, and typing or holding a shortcut cannot shift',()=>{
  const ctx=keyboard(),calls=[],actions=[]
  ctx.changeGear=(...args)=>calls.push(args)
  ctx.inputAction=action=>actions.push(action)
  const press=(key,extra={})=>ctx.window.onkeydown({key,target:{tagName:'BODY'},timeStamp:300,preventDefault(){},...extra})
  for(const key of ['P','r','N','f','d'])press(key)
  for(const extra of [{ctrlKey:true},{altKey:true},{isComposing:true},{repeat:true},{target:{isContentEditable:true}},
    {target:{tagName:'INPUT',closest:()=>null}},{target:{tagName:'SELECT'}}])press('f',extra)
  ctx.paused=true;press('n')
  ctx.paused=false;ctx.film={};press('r')
  assert.deepEqual(calls,[['P',300,'P'],['R',300,'R'],['N',300,'N'],['D',300,'F']])
  assert.deepEqual(actions,['right'])
})

test('arrow and range keys in driving settings keep focus on the volume slider until Escape',()=>{
  const {window,menu,brakes}=keyboard()
  let open=true
  menu.active=()=>open&&'more'
  menu.close=()=>{open=false}
  const target={tagName:'INPUT',type:'range',closest:q=>q==='.fly'?{}:null}
  for(const key of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End']){
    window.onkeydown({key,target,preventDefault:()=>assert.fail(key)})
    assert.ok(open,key)
    assert.equal(brakes.size,0)
  }
  window.onkeydown({key:'Escape',target})
  assert.equal(open,false)
})

test('a held brake key cannot press the pedal again by auto-repeat after closing a dialog',()=>{
  const {window,brakes}=keyboard()
  for(const key of ['s',' ']){
    const event={key,target:{tagName:'BODY'},preventDefault(){}}
    window.onkeydown(event)
    assert.ok(brakes.has(key))
    brakes.clear()
    window.onkeydown({...event,repeat:true})
    assert.equal(brakes.size,0)
    window.onkeydown(event)
    assert.ok(brakes.has(key))
    brakes.clear()
  }
})
test('one-pointer drag shifts while the pedal is still depressed, including without a mouse click',()=>{
  for(const [i,g] of [[1,'R'],[2,'N'],[3,'D']]){
    const {state,brakes,calls,brake,event}=rig()
    brake.onpointerdown(event(7));brake.onpointerup({...event(7),clientX:i})
    assert.deepEqual(calls,[[g,1]]);assert.equal(state.gear,g);assert.equal(brakes.size,0)
  }
})
test('a secondary touch changes gear with a held brake, without relying on a synthesized click',()=>{
  const {state,brakes,gears,brake,event}=rig()
  brake.onpointerdown(event(7))
  gears[3].onpointerdown(event(11,false));assert.equal(state.gear,'P');
  gears[3].onpointerup({...event(11,false),clientX:3});assert.equal(state.gear,'D');assert.equal(brakes.size,1)
  brake.onpointerup(event(7));assert.equal(brakes.size,0)
})
test('cancel, pointer identity, lost capture and release outside cannot leave Park',()=>{
  for(const fail of ['cancel','lost','outside','wrong-pointer','secondary-alone']){
    const {state,gears,brake,event}=rig()
    if(fail!=='secondary-alone')brake.onpointerdown(event(7))
    if(fail==='cancel')brake.onpointercancel(event(7))
    if(fail==='lost')brake.onlostpointercapture(event(7))
    if(fail==='secondary-alone')gears[3].onpointerdown(event(11,false))
    else brake.onpointerup({...event(fail==='wrong-pointer'?9:7),clientX:fail==='outside'?100:3})
    assert.equal(state.gear,'P')
  }
})

test('secondary release outside, canceled capture or releasing the brake first does not shift',()=>{
  for(const fail of ['outside','cancel','lost','brake-first']){
    const {state,gears,brake,event}=rig()
    brake.onpointerdown(event(7));gears[3].onpointerdown(event(9,false))
    if(fail==='cancel')gears[3].onpointercancel(event(9,false))
    if(fail==='lost')gears[3].onlostpointercapture(event(9,false))
    if(fail==='brake-first')brake.onpointerup(event(7))
    gears[3].onpointerup({...event(9,false),clientX:fail==='outside'?2:3})
    gears[3].onclick({...event(9,false),detail:1})
    assert.equal(state.gear,'P')
  }
})
