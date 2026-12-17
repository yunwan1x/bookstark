// On-demand diagnostic pair. Both passes share one frozen scene, projection,
// cube resolution and nearest-texel sampling. No driving overlays or MSAA.
import * as T from 'three'
import {makeRearFeed} from '../mirrors/rear-feed.js'
import {rearSpec} from '../camera/camera.js'

export const sensorW=600,sensorH=330
// Range in millimetres in RG, object index in B. ID 0 means no surface.
// Clip instead of wrapping if a future garage is larger than 65.535 m.
function material(id,instance,side,planar,multi){
  const size=multi?[Math.round(sensorW*.8),Math.round(sensorW*.8)]:[sensorW,sensorH]
  return new T.ShaderMaterial({side,defines:planar?{PLANE_RANGE:1}:{},uniforms:{baseId:{value:id},split:{value:instance}},
    vertexShader:`
      uniform float baseId;
      uniform bool split;
      varying vec3 lensPoint;
      varying float label;
      #ifdef PLANE_RANGE
        flat varying vec4 plane;
        flat varying vec4 projection;
      #endif
      void main(){
        vec4 p=vec4(position,1.);
        label=baseId;
        #ifdef USE_INSTANCING
          p=instanceMatrix*p;
          if(split)label+=float(gl_InstanceID);
        #endif
        vec4 v=modelViewMatrix*p;
        lensPoint=v.xyz;
        #ifdef PLANE_RANGE
          vec3 n=normalize(normalMatrix*normal);
          plane=vec4(n,dot(n,v.xyz));
          projection=vec4(projectionMatrix[0].x,projectionMatrix[1].y,projectionMatrix[2].xy);
        #endif
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec3 lensPoint;
      varying float label;
      #ifdef PLANE_RANGE
        flat varying vec4 plane;
        flat varying vec4 projection;
      #endif
      void main(){
        // Large ground triangles lose precision when interpolated at grazing angles.
        #ifdef PLANE_RANGE
          vec2 uv=gl_FragCoord.xy/vec2(${size[0]}.,${size[1]}.);
          vec3 ray=vec3((2.*uv-1.+projection.zw)/projection.xy,-1.);
          float distanceM=abs(plane.w/dot(plane.xyz,ray))*length(ray);
        #else
          float distanceM=length(lensPoint);
        #endif
        float mm=floor(distanceM*1000.+.5);
        gl_FragColor=mm>65535.?vec4(0.,0.,0.,1.):vec4(floor(mm/256.),mod(mm,256.),label,255.)/255.;
      }`})
}
export function makeSensorCapture(renderer){
  const feed=makeRearFeed(renderer,true)
  const rt=new T.WebGLRenderTarget(sensorW,sensorH,{minFilter:T.NearestFilter,magFilter:T.NearestFilter})
  const cached=new Map()
  return function capture(scene,pose,car,paint){
    const previous=renderer.getRenderTarget(),background=scene.background,lens=rearSpec(car)
    const restore=[],objects=['未命中']
    function read(){
      const buf=new Uint8Array(sensorW*sensorH*4)
      feed(pose,car,rt,false,paint)
      renderer.readRenderTargetPixels(rt,0,0,sensorW,sensorH,buf)
      return buf
    }
    function classify(node,parent){
      if(!node.visible)return
      let id=parent,split=false
      if(node.userData.sensorLabel){
        id=objects.length
        split=!!node.userData.splitSensor
        if(split){
          for(let i=0;i<node.count;i++)objects.push(node.userData.sensorLabel+' '+(i+1))
        }else objects.push(node.userData.sensorLabel)
      }
      if(node.isMesh){
        const m=node.material
        // Parking shadows, lens halos and decals do not represent surfaces.
        if(m.depthWrite===false||m.visible===false){
          node.visible=false
          restore.push(()=>{node.visible=true})
          return
        }
        if(!id)throw Error('场景存在未分类的表面')
        if(objects.length>256)throw Error('场景中的物体超过核验范围')
        const planar=!node.isInstancedMesh&&node.geometry.type==='PlaneGeometry'
        const key=[id,split,m.side,planar,lens.multi].join('/')
        if(!cached.has(key))cached.set(key,material(id,split,m.side,planar,lens.multi))
        node.material=cached.get(key)
        restore.push(()=>{node.material=m})
      }
      for(const child of node.children)classify(child,id)
    }
    try{
      // The first render also selects exactly the same visible layers as
      // the live rear feed, including the current practice obstacle.
      const rgb=read()
      scene.background=new T.Color(0)
      classify(scene,0)
      const labels=read()
      return {width:sensorW,height:sensorH,objects,rgb,labels,lens}
    }finally{
      for(const undo of restore)undo()
      scene.background=background
      renderer.setRenderTarget(previous)
    }
  }
}
