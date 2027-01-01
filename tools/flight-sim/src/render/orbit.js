import * as T from 'three'
import {rad} from '../sim/regions.js'
import {halfWidth,sunVector,tangentBasis} from '../sim/orbit.js'
import {openTiles} from './geo-tiles.js'
import {mapWindow,patchPosition,drawPatch,shadeRelief,imageResolution} from './orbit-map.js'
import {orbitFragment} from './orbit-shader.js'
import day from '../../assets/orbit-day.webp'
import night from '../../assets/orbit-light.webp'
import sky from '../../assets/orbit-cloud.webp'
import city from '../../assets/orbit-city.webp'
import centre from '../../assets/orbit-centre.webp'
import delta from '../../assets/orbit-delta.webp'

function sheet(size){
  const image=document.createElement('canvas')
  image.width=image.height=size
  return new T.CanvasTexture(image)
}

// Only observers use this scene. The last kilometres overlap the airport
// pass in the default framebuffer. An orbital frame skips the airport,
// sky photo, ground fleet and local shadow maps altogether.
export function orbitRenderer(a,weather,software,field){
  const loader=new T.TextureLoader()
  const scene=new T.Scene(),camera=new T.Camera()
  const fix=a.route||a.region
  const patch=sheet(software?1024:1536),relief=sheet(160)
  const uniforms={lens:{value:new T.Vector4()},frame:{value:new T.Matrix3()},
    vertical:{value:new T.Vector2()},origin:{value:new T.Vector3()},
    sunlight:{value:new T.Vector3().fromArray(sunVector(fix,weather))},
    coast:{value:null},clouds:{value:null},lights:{value:null},tileMap:{value:patch},relief:{value:relief},
    opacity:{value:0},latitude:{value:0},band:{value:0}}
  const material=new T.ShaderMaterial({uniforms,transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:'varying vec2 screen; void main(){screen=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:orbitFragment})
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material)
  quad.frustumCulled=false
  scene.add(quad)
  const maps={}
  let loaded=false,disposed=false,change=false,failed=false,tiles,center
  let revision=-1,demRevision=-1,stamp=0,local=false,lastStatus
  const textures=[patch,relief]
  function texture(name,src){
    return loader.loadAsync(src).then(map=>{
      if(disposed){map.dispose();return}
      textures.push(map)
      map.wrapS=T.RepeatWrapping
      if(uniforms[name])uniforms[name].value=map
      else maps[name]=map.image
    })
  }
  Promise.all([texture('coast',day),texture('lights',night),texture('clouds',sky),texture('city',city),texture('centre',centre),texture('delta',delta),
    openTiles(a.launch?.onlineTerrain===true).then(store=>{
      if(disposed)store.dispose()
      else tiles=store
    })]).then(()=>{loaded=change=true}).catch(e=>{
    console.warn('Earth textures unavailable',e)
    failed=change=true
  })
  const statusKey=s=>[s.revision,!!s.pending,s.unavailable,s.fromCache].join('/')
  function updatePatch(p){
    const {fix,range}=p
    const visible=range<2100000&&Math.abs(fix.lat)<85
    uniforms.origin.value.set(0,0,0)
    if(!visible){
      if(local)tiles.update(0,0,3000000,0,true)
      local=false
      return
    }
    local=true
    tiles.update(fix.lat,fix.lon,range,0,true)
    const next=mapWindow(fix,range)
    const current=tiles.status(),now=performance.now()
    let pos=center&&patchPosition(center,fix)
    lastStatus=statusKey(current)
    const rebuild=!center||next.radius!==center.radius||Math.max(Math.abs(pos.x-.5),Math.abs(pos.y-.5))>.14
    if(rebuild||current.revision!==revision&&now-stamp>185){
      if(rebuild){
        center=next
        pos=patchPosition(center,fix)
      }
      drawPatch(patch.image,tiles.tiles,center,maps,field)
      patch.needsUpdate=true
      if(rebuild||demRevision!==current.demRevision){
        shadeRelief(relief.image,tiles,center)
        relief.needsUpdate=true
        demRevision=current.demRevision
      }
      revision=current.revision
      stamp=now
    }
    uniforms.origin.value.set(pos.x,pos.y,pos.scale*1000)
  }
  function draw(device,pose,aspect){
    change=false
    if(!pose.mix){
      if(local){tiles.update(0,0,3000000,0,true);local=false}
      return
    }
    if(!loaded)return
    const {fix,heading,dip,range,focusHeight,mix}=pose
    updatePatch(pose)
    uniforms.frame.value.fromArray(tangentBasis(fix.lat,fix.lon))
    uniforms.lens.value.set(aspect,heading*rad,dip,halfWidth)
    uniforms.latitude.value=fix.lat*rad
    uniforms.vertical.value.set(range/1000,focusHeight/1000)
    uniforms.band.value=halfWidth*2/(device.domElement.height*9.77)
    uniforms.opacity.value=mix
    const clear=device.autoClear
    device.autoClear=mix===1
    try{device.render(scene,camera)}finally{device.autoClear=clear}
  }
  function dispose(){
    disposed=true
    tiles?.dispose()
    for(const t of textures)t.dispose()
    patch.image.width=relief.image.width=0
    material.dispose()
    quad.geometry.dispose()
  }
  return {
    draw,dispose,uploadRoot:scene,
    get image(){return uniforms.coast.value?.image},
    get ready(){return loaded},
    get failed(){return failed},
    status:()=>local?tiles?.status():null,
    overzoom:pose=>loaded&&pose.range*2*halfWidth<imageResolution(pose.fix,tiles.tiles,field)*85,
    needsRefresh(){
      if(change)return true
      if(!local||performance.now()-stamp<185)return false
      const current=tiles.status()
      return current.revision!==revision||lastStatus!==statusKey(current)
    }
  }
}
