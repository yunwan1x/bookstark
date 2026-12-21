import * as T from 'three'
import {cloudDrift,daylightAt} from './highway-weather.js'
import {skyVault} from '../../rendering/sky-vault.js'
import {worldLight} from '../../rendering/world-light.js'
import {makeHighwayTraffic} from './highway-traffic.js'
import {crossingTraffic} from './highway-crossing.js'
import {roadPose} from './highway-sim.js'
import {movingEnvironment} from './highway-environment.js'

// The panorama supplies distant sky radiance only. The carriageways, passing
// traffic, mountains, signs and vegetation are all world-space geometry.
export function highwayLight(scene,textures,forest,hdr=false,headlamps=null,urban=false){
  const original=worldLight.sunDirW.value.clone()
  const sunDir=worldLight.sunDirW.value
  // Highway stations face their own world north, independent of the
  // orientation used for the street parking blocks.
  const azimuth=urban?1.967:Math.atan2(.55,.60)
  const elevation=(urban?58:47.7)*Math.PI/180
  sunDir.set(Math.sin(azimuth)*Math.cos(elevation),Math.sin(elevation),-Math.cos(azimuth)*Math.cos(elevation))
  const hemi=new T.HemisphereLight(0xdceaff,0x928576,.90)
  const sun=new T.DirectionalLight(0xfff0d8,2.61)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-55,right:55,bottom:-53,top:53,near:8,far:170})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.00024
  sun.shadow.normalBias=.022
  const fog=urban?new T.Fog(0xbfcfdb,110,352):new T.FogExp2(0xb9cfe0,.00096)
  scene.background=fog.color
  const {sky,map,skyDrift}=skyVault(textures.sky,azimuth,fog.color)
  const environment=movingEnvironment(hdr,headlamps)
  const flow=makeHighwayTraffic(map,sky.material.uniforms.rotation.value,textures,forest,skyDrift,environment.uniforms)
  scene.add(hemi,sun,sun.target,sky,flow)
  return {fog,map,skyDrift,sun,landscape:environment.uniforms,batches:flow.userData.batches,viewRange:urban?370:1700,rotation:sky.material.uniforms.rotation.value,update(sim){
    skyDrift.value.fromArray(cloudDrift(sim.ego.s,sim.time))
    const sunlit=daylightAt(sim.ego.s,sim.time)
    sun.intensity=2.69*sunlit
    hemi.intensity=.872+.097*(1-sunlit)
    const p=(sim.network?.pose??roadPose)(sim.ego.s+20,0,sim.ego.s)
    // Snap in light space to keep roadside shadows stable as the origin moves.
    const unit=110/2048
    sun.target.position.set(Math.round(p.x/unit)*unit,p.y,p.z)
    sun.position.copy(sun.target.position).addScaledVector(sunDir,91)
    const crossing=urban?[]:crossingTraffic(sim)
    this.exposureScene=crossing.length?{ego:sim.ego,time:sim.time,network:sim.network,traffic:sim.traffic.concat(crossing)}:sim
    flow.userData.update(this.exposureScene)
  },capture(renderer,traffic,actors){
    scene.fog=fog
    // Don't capture the riders in their own paint probe. Leaving a moving
    // rider in a cube would also freeze them in the next car's reflection.
    const visible=actors?.visible
    if(actors)actors.visible=false
    try{environment.capture(renderer,scene,flow,traffic,sun,this.exposureScene)}
    finally{if(actors)actors.visible=visible}
  },dispose(){
    scene.remove(hemi,sun,sun.target,sky,flow)
    flow.userData.dispose?.()
    environment.dispose()
    scene.background=null
    sun.shadow.dispose()
    sky.geometry.dispose();sky.material.dispose();map.dispose()
    sunDir.copy(original)
  }}
}
