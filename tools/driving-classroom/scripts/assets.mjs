import {cockpit} from "./scene/cockpit.mjs"
import {production} from './dirs.mjs'
import {save,group} from './scene/kit.mjs'
import {vehicles} from './scene/vehicle.mjs'
const low=!process.argv.includes('--master')
const protectFinish=low&&process.argv.includes('--close')
const base=production+(protectFinish?'/mobile-close':low?'/mobile':'/master')
const args=process.argv.slice(2).filter(a=>!a.startsWith('--'))
if(!args.length||args.includes('vehicle')){
  const car=group(null,'Library')
  await vehicles(car,low,{protectFinish})
  cockpit(car,low)
  await save(car,base+'/vehicles.glb')
}
if(!args.length||args.includes('garage')){
  const {garage}=await import('./scene/garage.mjs')
  const building=garage(low)
  await save(building,base+'/garage.glb')
}
