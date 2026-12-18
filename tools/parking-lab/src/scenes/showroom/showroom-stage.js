import * as T from 'three'
import {makeCar} from '../../vehicles/cars.js'
import {contactLight} from './showroom-contact.js'
import {showroomGlass} from './showroom-glass.js'

// The turntable is independent of the driving scene. The same exterior,
// wheel load and glass are visible from every angle, even when the current
// exercise starts between two walls. All distances below are in metres.
export function showroomLens(camera,{l,w,h},angle,aspect,natural=false){
  if(camera.view?.enabled)camera.clearViewOffset()
  const s=Math.sin(angle),c=Math.cos(angle)
  const span=Math.hypot(l*s,w*c)+Math.min(Math.abs(s*w),Math.abs(c*l))*.66
  const dist=natural?Math.max(15.5,l*3.34):Math.max(l*1.96,9.1)
  // A fixed tripod in the forecourt. Keep the ground and the optical
  // centre still as the vehicle turns and its projected width changes.
  const height=natural?Math.max(h*1.91,(Math.hypot(l,w)+.84)/aspect):
    Math.max(h*1.97,(span+.77+.55*c*c)/aspect)
  camera.aspect=aspect
  camera.fov=Math.atan(height/(2*dist))*360/Math.PI
  if(natural)camera.position.set(0,.836,-dist)
  else camera.position.set(dist*s,.946+.333*Math.abs(2*s*c),-dist*c)
  camera.lookAt(0,h*(natural?.476:.416),0)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}
// Move the projection window to a real point on the car. Draw the full
// framebuffer again at the shorter field of view, including reflections.
export function detailLens(camera,car,angle,w,h,natural){
  const {l,w:width,h:height,tireRadius:r,wb,rear}=car
  const side=Math.sin(angle)<0?-1:1,c=Math.cos(angle),aspect=w/h
  const eye=new T.Vector3()
  let span
  if(Math.abs(c)>.973){
    eye.set(0,height*.402,-Math.sign(c)*l*.47)
    span=Math.max(1.294,(width+.355)/aspect)
  }else if(Math.abs(c)<.28){
    const radius=r||.338
    eye.set(side*(width*.5-.028),radius+.036,l*.5-rear-wb)
    span=Math.max(3.11*radius,3.54*radius/aspect)
  }else{
    eye.set(side*width*.351,height*(c>0?.483:.606),l*(c>0?-.452:.46))
    span=Math.max(.816,1.251/aspect)
  }
  if(natural)eye.applyAxisAngle(new T.Vector3(0,1,0),angle)
  const depth=-eye.clone().applyMatrix4(camera.matrixWorldInverse).z
  const fraction=span/(2*depth*Math.tan(camera.fov*Math.PI/360))
  const p=eye.project(camera)
  camera.setViewOffset(w,h,(1+p.x-fraction)*w*.5,(1-p.y-fraction)*h*.5,w*fraction,h*fraction)
  return new T.Vector3(p.x*.5,p.y*.5,fraction)
}

function cyclorama(camera,map,location){
  // A continuous light sweep from the near floor to the cove. The glossy
  // floor uses the actual car rendered from the reflected eye. A wider
  // filter with increasing distance keeps the reflection subtle.
  const material=new T.ShaderMaterial({
    uniforms:{reflection:{value:map},basis:{value:camera.matrixWorld},lens:{value:camera.projectionMatrixInverse},
      location:{value:location},photoWindow:{value:new T.Vector3(0,0,1)},outdoorStage:{value:false},imageScale:{value:new T.Vector2()},yaw:{value:0}},
    depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 film;
      void main(){film=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      uniform sampler2D reflection;
      uniform sampler2D location;
      uniform bool outdoorStage;
      uniform vec2 imageScale;
      uniform vec3 photoWindow;
      uniform float yaw;
      uniform mat4 basis,lens;
      varying vec2 film;
      void main(){
        vec3 eye=basis[3].xyz;
        vec3 d=mat3(basis)*(lens*vec4(2.*film-1.,0.,1.)).xyz;
        d=normalize(d);
        vec2 floorAt=eye.xz-d.xz*eye.y/min(-.001,d.y);
        float m=length(floorAt);
        vec2 local=floorAt/vec2(1.75,3.05);
        float shadow=exp(-dot(local,local)*1.33);
        float bounce=exp(-.013*m*m);
        float feather=smoothstep(.1,.83,1.-length(film-.5));
        float wall=smoothstep(.016,.149,d.y+.109);
        vec3 studio=mix(vec3(.27,.306,.347),vec3(.47,.507,.535),wall);
        studio+=vec3(.234,.228,.208)*exp(-3.8*dot(film-vec2(.39,.72),film-vec2(.39,.72)));
        vec3 c=mix(studio,vec3(.314,.339,.354)+.232*bounce,1.-smoothstep(4.2,11.9,m));
        c*=.818+.182*feather;
        c*=1.-.452*shadow;
        float t=smoothstep(.17,.478,film.y);
        vec4 reflected=textureLod(reflection,vec2(film.x,1.-film.y),mix(4.75,1.56,t));
        c+=.234*bounce*(reflected.rgb-c*reflected.a);
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        c+=.007*(grain-.5);
        if(outdoorStage){
          vec2 uv=((film-.5)*photoWindow.z+photoWindow.xy)*imageScale+.5;
          vec2 p=mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw))*(floorAt+vec2(.152,.11));
          vec2 a=abs(p)/vec2(1.14,2.37);
          float body=pow(a.x,3.2)+pow(a.y,3.2);
          float occlusion=.279*exp(-1.22*body)+.162*exp(-.27*body);
          vec3 ground=texture2D(location,uv).rgb;
          c=ground*mix(vec3(1.),vec3(.034,.041,.06),occlusion);
        }
        gl_FragColor=vec4(max(c,vec3(0.)),1.);
        #include <colorspace_fragment>
      }`
  })
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),material)
  plane.frustumCulled=false
  return plane
}
export function showroomStage(renderer,car,photo,panorama,cabin){
  const camera=new T.PerspectiveCamera(23,1,.15,50),under=new T.PerspectiveCamera()
  const display=new T.Scene(),vehicle=makeCar(car,{showroomMirrorShell:true})
  const floor=new T.Scene(),clear=new T.Color()
  const map=new T.WebGLRenderTarget(1,1,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const backdrop=photo?new T.Texture(photo):null
  if(backdrop){
    backdrop.colorSpace=T.SRGBColorSpace
    backdrop.needsUpdate=true
  }
  const surroundings=panorama?new T.Texture(panorama):null
  if(surroundings){
    surroundings.colorSpace=T.SRGBColorSpace
    surroundings.wrapS=T.RepeatWrapping
    surroundings.anisotropy=4
    surroundings.needsUpdate=true
  }
  const cove=cyclorama(camera,map.texture,backdrop),contact=vehicle.getObjectByName('Wheel contact')
  const finish=vehicle.userData.contactPlane?vehicle.children[0].material:null
  if(finish){
    finish.defines.SHOWROOM=1
    finish.uniforms.outdoorEnv={value:0}
    finish.uniforms.outdoorStage={value:false}
    finish.uniforms.location={value:surroundings}
    finish.uniforms.occupied.value=0
    vehicle.userData.signal(false,false)
  }
  display.add(vehicle)
  const glass=car.id==='sealdmi'&&cabin&&finish?showroomGlass(car,cabin,finish,renderer):null
  if(glass){
    const {location,photoWindow,imageScale}=cove.material.uniforms
    Object.assign(finish.uniforms,{passBack:location,passCrop:photoWindow,passScale:imageScale})
  }
  floor.add(cove)
  let occlusion
  return {
    draw(angle,w,h,natural=false,detail=false){
      natural=!!(natural&&backdrop&&surroundings)
      showroomLens(camera,car,angle,w/h,natural)
      const crop=cove.material.uniforms.photoWindow.value
      if(detail)crop.copy(detailLens(camera,car,angle,w,h,natural))
      else crop.set(0,0,1)
      vehicle.rotation.y=natural?angle:0
      cove.material.uniforms.outdoorStage.value=natural
      cove.material.uniforms.imageScale.value.set(Math.min(1,w/(h*1.5)),Math.min(1,h*1.5/w))
      cove.material.uniforms.yaw.value=angle
      if(finish)finish.uniforms.outdoorStage.value=natural
      if(natural){
        glass?.draw(camera,angle,w,h)
        occlusion??=contactLight(renderer,camera)
        occlusion.draw(floor,display,w,h)
        return
      }
      under.copy(camera)
      under.position.y*=-1
      under.lookAt(0,-car.h*.416,0)
      if(detail){
        under.view.offsetY=h-under.view.height-under.view.offsetY
        under.updateProjectionMatrix()
      }
      const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha()
      renderer.getClearColor(clear)
      map.setSize(Math.ceil(w/2),Math.ceil(h/2))
      renderer.setRenderTarget(map)
      renderer.setClearColor(0x000000,0)
      renderer.clear()
      contact.visible=false
      renderer.render(display,under)
      contact.visible=true
      renderer.setRenderTarget(previous)
      renderer.setClearColor(clear,alpha)
      glass?.draw(camera,0,w,h)
      renderer.clear()
      renderer.render(floor,camera)
      renderer.render(display,camera)
    },
    dispose(){
      // Car geometries, contact material and imported MODs are shared.
      finish?.dispose()
      glass?.dispose()
      occlusion?.dispose()
      backdrop?.dispose()
      surroundings?.dispose()
      map.dispose()
      cove.material.dispose()
      cove.geometry.dispose()
    }
  }
}
