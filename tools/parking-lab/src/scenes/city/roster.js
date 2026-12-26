import {rand} from './geom.js'
import {AnimationClip} from 'three'

// The native Rocketbox meshes keep their own bind poses and limb lengths.
// Rotations share keyframes. Only the root motion has to be scaled to each
// skeleton. The glTF loader drops ':' from the names when binding tracks.
export const strides={mei:1.4565,kenji:1.214,casual:1.334,elder:1.306,hiker:1.267,worker:1.37}
const skeletons={pupil:'kenji',girl:'mei',resident:'kenji',mother:'mei',visitor:'mei',guard:'kenji',builder:'kenji'}
const pelvis=asset=>asset?.scene.getObjectByName('mixamorigHips')?.position.y

export function roster(models){
  const actors={}
  for(const [key,distance] of Object.entries(strides)){
    if(models[key]?.animations?.length)actors[key]={...models[key],distance}
  }
  for(const [key,source] of Object.entries(skeletons)){
    const target=models[key],base=actors[source]
    const ratio=pelvis(target)/pelvis(base)
    if(!(ratio>.5&&ratio<1.4))continue
    const animations=base.animations.map(clip=>{
      const tracks=clip.tracks.map(track=>{
        if(track.name!=='mixamorigHips.position')return track
        const root=track.clone()
        for(let i=0;i<root.values.length;i++)root.values[i]*=ratio
        return root
      })
      return new AnimationClip(clip.name,clip.duration,tracks)
    })
    actors[key]={scene:target.scene,animations,distance:base.distance*ratio}
  }
  return actors
}

const palette=[0xffffff,0xa5c0cc,0xd0b295,0xb3bfa8,0xd2a7a0,0x9fa7bb]
export function seed(id){
  if(typeof id==='number')return id
  let n=0
  for(const c of String(id))n=(Math.imul(n,31)+c.charCodeAt(0))|0
  return n
}

export function coat(key,n,delivery){
  const uniform=key==='guard'||key==='builder'||key==='resident'&&delivery
  return uniform?0xffffff:delivery?0xffbe1c:palette[Math.floor(rand(n,29)*palette.length)]
}
