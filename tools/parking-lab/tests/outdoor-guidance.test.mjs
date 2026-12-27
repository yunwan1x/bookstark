import {test} from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {advance} from '../src/physics/physics.js'
import {makeLayout,scenes} from '../src/scenes/garage/layout.js'
import {createOutdoorCard} from '../src/training/coach-card.js'

test('outdoor guidance changes at the stop and stays on the correct leg during short forward and reverse moves',()=>{
  const el={classList:{toggle(){}},querySelector:()=>null}
  const card=createOutdoorCard({el})
  for(const car of driverCars)for(const [index,scene] of scenes.entries()){
    if(!scene.outdoor)continue
    const layout=makeLayout(index,car)
    let start=layout.start
    for(const [i,{ds,wheel}] of layout.route.entries()){
      const expected=layout.phases[Math.min(layout.phases.length-1,i)].label
      const sign=Math.sign(ds),gear=ds>0?'D':'R'
      const edge=Math.min(.025,Math.abs(ds)/4)
      for(const amount of [0,edge,Math.abs(ds)/2,Math.abs(ds)-edge]){
        const pose=advance(start,car,wheel,amount*sign)
        const s={pose,v:amount?sign*.12:0,gear,wheel}
        card.sync({visible:true,layout,car,s})
        const label=el.innerHTML.match(/<span>(.+?)<\/span>/)?.[1]
        assert.equal(label,expected,[car.id,scene.name,gear,i+1,amount].join(' '))
      }
      start=advance(start,car,wheel,ds)
    }
  }
})
