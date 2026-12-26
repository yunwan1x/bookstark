import {loadCityModels} from './city-assets.js'
import {streetProps} from './street-props.js'
import * as T from 'three'
import {bindSkyline} from './skyline.js'
import {city} from './scenery.js'
import {materials} from './panels.js'
import {traffic} from './traffic.js'
import {cycleFinish} from './cycle-finish.js'

export function buildCity(scene,textures){
  const root=new T.Group()
  root.name='下班接人'
  const m=materials({...textures,
    slab:textures.pier,hills:textures.hillside,grass:textures.verge})
  const actors=new T.Group(),paint=cycleFinish()
  root.add(actors)
  root.userData.cityActors=actors
  // Model downloads can finish after the windscreen and mirrors are ready.
  actors.userData.cityBatches=root.userData.cityBatches=new Set()
  const tiles=city(root,m),people=traffic(actors,textures,paint.material)
  root.userData.prepareTransit=people.prepare
  let props
  const assets=loadCityModels(models=>{
    props=streetProps(root,models)
    people.attach(models)
    root.userData.propsReady=true
  })
  root.userData.modelsReady=assets.ready
  // The lighting rig supplies the same cars and optics as the other road trip.
  root.userData.canopy=m.leaf.map
  const bind=bindSkyline(m)
  root.userData.bindSky=sky=>{bind(sky);paint.bind(sky.landscape)}
  root.userData.update=(sim,viewer)=>{
    const {x,y,z}=sim.origin
    root.position.set(-x,-y,-z)
    tiles.update(sim.city)
    props?.update(sim.city.s,!!viewer)
    people(sim,viewer)
  }
  root.userData.dispose=()=>{
    // Markings outside the current streaming window can still own a texture.
    people.dispose()
    props?.dispose()
    assets.dispose()
    tiles.dispose()
    for(const mat of Object.values(m)){mat.map?.dispose();mat.roughnessMap?.dispose();mat.dispose()}
  }
  scene.add(root)
  return root
}
