import test from 'node:test'
import assert from 'node:assert/strict'
import {rainPaths,paintRain} from '../src/render/rain.js'

test('windshield beads stop on pause and sample the same trajectory after a camera cut',()=>{
  const direct=rainPaths(),live=rainPaths()
  for(let i=0;i<=300;i++)live.update(i/60,12*i)
  direct.update(5,3600)
  assert.equal(live.update(5,3600),false)
  assert.deepEqual(live.beads,direct.beads)
  assert.deepEqual(live.axes,direct.axes)
  live.update(100,0)
  live.update(5,3600)
  assert.deepEqual(live.beads,direct.beads)
})

test('gravity pulls beads down at rest and airflow drives them up at approach speed',()=>{
  const paths=rainPaths()
  for(const pressure of [0,3600]){
    paths.update(1,pressure)
    const before=paths.beads.slice()
    paths.update(1.1,pressure)
    let active=0
    for(let i=0;i<before.length;i+=4){
      if(before[i+3]<.2||paths.beads[i+3]<.2)continue
      const dy=paths.beads[i+1]-before[i+1]
      assert.ok(pressure?dy>0:dy<0)
      active++
    }
    assert.ok(active>60)
  }
})

test('moving drops stay on the original plane and respawn out of sight',()=>{
  const {beads,axes,update}=rainPaths()
  const prev=beads.slice()
  for(let j=0;j<600;j++){
    update(j/60,30000)
    for(let i=0;i<beads.length;i+=4){
      const r=beads[i+2]
      assert.ok(Math.abs(beads[i])+r*(1+Math.abs(axes[i/2]))<1045)
      assert.ok(Math.abs(beads[i+1])+r*axes[i/2+1]<965)
      if(j&&Math.hypot(beads[i]-prev[i],beads[i+1]-prev[i+1])>5)
        assert.ok(beads[i+3]<.03&&prev[i+3]<.03)
    }
    prev.set(beads)
  }
})

test('stationary drops retain their shapes on repaint and carry off-centre highlights',()=>{
  function sample(){
    const glints=[],arcs=[],stops=[]
    let depth=0
    const ctx={
      clearRect(){},translate(){},rotate(){},scale(){},beginPath(){},fillRect(){},stroke(){},fill(){},
      save(){depth++},restore(){depth--},
      createRadialGradient(){return {addColorStop(position,color){stops.push([position,color])}}},
      ellipse(...args){glints.push(args)},arc(...args){arcs.push(args)}
    }
    paintRain({getContext:()=>ctx,width:1440,height:840})
    assert.equal(depth,0)
    assert.ok(arcs.length>500&&arcs.length<glints.length)
    assert.ok(glints.some(([x])=>x<-.3)&&glints.some(([x])=>x>.3))
    assert.ok(arcs.every(([, , ,from,to])=>to-from<Math.PI))
    return [glints.slice(0,12),arcs.slice(-12),stops.slice(0,4)]
  }
  assert.deepEqual(sample(),sample())
})
