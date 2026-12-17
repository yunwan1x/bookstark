import test from 'node:test'
import assert from 'node:assert/strict'
import {fleet,credits} from '../src/vehicles/fleet.js'
import {makeLayout,scenes} from '../src/scenes/garage/layout.js'
import {routeWarnings} from '../src/physics/dimensions.js'
for(const [index,scene] of scenes.entries())test(scene.name+' · filter neighbours with imported models only',()=>{
 const ids=(...args)=>new Set(makeLayout(index,...args).parked.map(c=>c.id))
 if(scene.outdoor){
   for(const id of ids(fleet[0],true))assert.ok(id in credits)
   for(const id of ids(fleet[0],true,['seal']))assert.ok(id in credits||id==='seal')
   for(const id of ids(fleet[0],false))assert.ok(fleet.some(c=>c.id===id))
 }else{
   assert.deepEqual(ids(fleet[0],true),new Set(Object.keys(credits)))
   assert.deepEqual(ids(fleet[0],true,['seal']),new Set([...Object.keys(credits),'seal']))
   assert.deepEqual(ids(fleet[0],false),new Set(fleet.map(c=>c.id)))
 }
})
for(const car of fleet)test(car.name+' · all demos clear the filtered garage',()=>{
 assert.deepEqual(routeWarnings(car,true),scenes.map(()=>''))
})
