import assert from 'node:assert/strict'
import test from 'node:test'
import {narratedStep} from '../src/model/cadence.js'

test('a delayed driver view follows measured audio instead of alternating between lag and a triple step',()=>{
  // A section of a real Intel UHD/Edge trace, F332 to F360 on the entrance.
  // Elapsed time in ms, effective sound clock in 30 Hz sample units.
  const source=[
    [11148.7,332.77],[11187.3,333.93],[11223.9,335.02],[11264.1,336.22],
    [11310.1,337.60],[11349.7,338.78],[11388.2,339.94],[11427.2,341.11],
    [11466.3,342.28],[11504.9,343.44],[11543,344.58],[11597.1,346.20],
    [11634.3,347.32],[11674.6,348.54],[11712.5,349.68],[11751.4,350.84],
    [11791.2,352.04],[11836,353.38],[11887.2,354.91],[11939.2,356.47],
    [11977.8,357.64],[12016.1,358.8],[12055.1,359.96]]
  let at=332,before=11115
  for(const [time,clock] of source){
    const next=narratedStep(at,clock,time-before,1,960)
    assert.ok(next>=at&&next<=at+2)
    assert.ok(Math.abs(clock-next)<.67)
    before=time;at=next
  }
  assert.equal(at,360)
})
test('interactive rates, slow clocks and one-refresh lateness',()=>{
  assert.equal(narratedStep(20,21.53,43,1,500),21)
  assert.equal(narratedStep(20,21.53,43,2,500),22)
  assert.equal(narratedStep(20,21.53,58,1,500),22)
  assert.equal(narratedStep(20,22.27,40,1,500),22)
  assert.equal(narratedStep(20,19.7,14,1,500),20)
  assert.equal(narratedStep(20,24.01,190,.5,500),24)
  assert.equal(narratedStep(499,501,33,1,500),500)
  for(const speed of [.5,1,2]){
    for(const hz of [23,25,29,30,45,60,90,120]){
      let i=0,lastAdvance=0
      for(let n=0;n<=hz*20;n++){
        const t=n*1000/hz,clock=t*30*speed/1000
        const next=narratedStep(i,clock,t-lastAdvance,speed,1300)
        assert.ok(next>=i&&Math.abs(next-clock)<=.661)
        if(next>i)lastAdvance=t
        i=next
      }
      assert.equal(i,20*30*speed)
    }
  }
})
