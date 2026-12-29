import {garage,sparePier} from './scene/garage.mjs'
import {production} from './dirs.mjs'
import {save,group} from './scene/kit.mjs'
const building=group(null,'Modules')
building.add(garage(true),sparePier())
await save(building,production+'/mobile-props/garage.glb')
