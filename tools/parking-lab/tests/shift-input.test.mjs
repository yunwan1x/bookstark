import test from 'node:test'
import assert from 'node:assert/strict'
import {bindGearPedals} from '../src/controls/driving-input.js'
import {shiftGear} from '../src/physics/motor.js'

function rig(){
  const state={gear:'P',v:0,hold:true},brakes=new Set(),calls=[]
  const gear=textContent=>({textContent,setPointerCapture(){},closest(){return this}})
  const gears=['P','R','N','D'].map(gear)
  const brake={dataset:{action:'brake'},setPointerCapture(){}}
  const event=(p,isPrimary=true)=>({button:0,pointerId:p,isPrimary,timeStamp:3,preventDefault(){}})
  bindGearPedals(gears,[brake],{gear:()=>state.gear,brakeHeld:id=>id?brakes.has(id):brakes.size>0,
    change:g=>{calls.push([g,brakes.size]);shiftGear(state,g,false,brakes.size>0)},
    input:(k,on,id)=>on?brakes.add(id):brakes.delete(id),cancel:()=>brakes.clear(),hit:x=>gears[x]})
  return {state,brakes,calls,gears,brake,event}
}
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
