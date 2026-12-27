import {group} from './primitives.js'
import {concourseFloor,shell} from './terminal-shell.js'
import {terminalLibrary} from './terminal-kit.js'
import {roadPolish} from './terminal-curb.js'
import {terminalPeople} from './terminal-people.js'
import {departures} from './terminal-departures.js'
import {arrivals} from './terminal-arrivals.js'
import {airside} from './terminal-airside.js'
import {pickup,transport} from './terminal-transport.js'
import {movers} from './terminal-movers.js'
import {planarReflection} from './gate-reflection.js'
import {levels,stairs} from '../sim/terminal.js'

function layers(root){
  root.traverse(o=>{
    if(o.isMesh){
      o.layers.enable(5)
      if(!o.name.startsWith('Terminal stone'))o.layers.enable(4)
    }
  })
}
export function terminal(scene,station,gate,pilot,sources,disc,a,finishes){
  const root=group(station,-12,0,-92)
  root.name='Passenger terminal'
  const decks=[],machines=[]
  const library=terminalLibrary(a,finishes)
  const mirror=planarReflection(scene,!!a.wet,4)
  for(const light of scene.children)if(light.isLight)light.layers.enable(5)
  gate.traverse(o=>o.layers.enable(5))
  layers(pilot)
  const crowd=group(root)
  let people
  function deck(level){
    if(decks[level])return decks[level]
    const floor=group(root,0,levels[level],0)
    floor.name=['Car park and rail','Arrivals','Departures'][level]
    const stone=concourseFloor(floor,level,library.tile,!!a.wet)
    const k=library.make(floor,stone.shade)
    shell(k,level)
    if(level===2){departures(k);airside(k)}
    else if(level===1){arrivals(k);pickup(k)}
    else transport(k)
    k.finish()
    const polish=stone.finish()
    const moving=group(root,0,levels[level],0)
    const m=library.make(moving)
    const step=movers(m,level)
    m.finish()
    layers(floor);layers(moving)
    if(level)roadPolish(floor.getObjectByName('Asphalt'),polish,!!a.wet,scene.userData.aggregate)
    machines[level]={moving,update(t,w){step(t,w);m.tick(t,w)}}
    return decks[level]={floor,polish,drivers:k.drivers,tick:k.tick}
  }

  // Fixed doors slide into pockets before the passenger moves.
  const cab=group(root)
  cab.visible=false
  const kit=library.make(cab)
  for(const s of [-1,1]){
    kit.box(s*1.26,1.209,0,.07,2.42,2.36,0xbfc7c9,'alloy')
    kit.box(0,1.21,s*1.131,2.51,2.43,.053,0xbab9ad,'alloy')
    kit.box(s*.021,1.213,1.09,.021,2.425,.035,0x243242)
    kit.box(0,.96,s*1.037,2.37,.06,.055,0x778891,'alloy')
  }
  kit.box(0,2.41,0,2.52,.048,2.293,0xfff4cb,'lit')
  kit.box(0,.012,0,2.52,.032,2.293,0x424952,'rubber')
  kit.sign(0,1.72,1.077,1.42,.31,'B1   ·   L1   ·   L2')
  kit.sign(0,1.72,-1.077,1.42,.31,'B1   ·   L1   ·   L2','','N')
  kit.finish();layers(cab)

  function frame(camera,w){
    const here=w.zone==='terminal',l=here?w.level:2
    root.visible=here||w.zone==='gate'||w.zone==='entrance'
    gate.visible=!here||l===2
    if(!root.visible)return
    if(here)camera.layers.set(5)
    const t=w.time||0
    deck(l)
    const near=stairs.find(([u,d,top])=>(l===top||l===top-1)&&Math.hypot(w.x+11-u,w.z+98+d)<16)
    const pair=w.ramp||near
    if(pair){deck(pair[2]);deck(pair[2]-1)}
    cab.visible=!!w.ride&&t-w.ride.at>1.38&&t-w.ride.at<5.23
    if(w.ride)cab.position.set(w.ride.lift[0],w.height,-w.ride.lift[1])
    decks.forEach(({floor,tick,polish},level)=>{
      polish.on.value=0
      floor.visible=l===level||!!pair&&(pair[2]===level||pair[2]===level+1)
      if(floor.visible)tick(t,w)
      const {moving,update}=machines[level]
      moving.visible=floor.visible||level===l+1
      if(moving.visible)update(t,w)
    })
    if(!people){people=terminalPeople(crowd,sources,disc,a);layers(crowd)}
    people(w,l,decks[l].drivers)
    library.sync(t,w.stamps)
  }
  function draw(device,camera,w,software){
    const level=w.level
    const strength=w.ramp||w.ride?0:level===0?.29:1
    mirror.draw(device,camera,strength,software,levels[level],decks[level].polish)
  }
  return {frame,draw,ready:library.ready,dispose(){mirror.dispose();library.tile.dispose()}}
}
