import * as T from 'three'
import {lightPosition} from './light-position.js'
import {landingCones} from './light-cones.js'

// Relative emission and the outer scattering radius in metres. These
// are authored for the camera response, not measured lamp intensities.
const emitters={
  strobe:[12.8,.72],beacon:[8.7,.47],position:[3.8,.16],
  tail:[4.4,.18],taxi:[4.1,.14],landing:[6.9,.26]
}

function scatteredLight(count,field,wind,day){
  const spots=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  const locations=new T.InstancedBufferAttribute(new Float32Array(4*count),4)
  const flux=new T.InstancedBufferAttribute(new Float32Array(4*count),4)
  locations.setUsage(T.DynamicDrawUsage)
  flux.setUsage(T.DynamicDrawUsage)
  spots.setAttribute('lamp',locations)
  spots.setAttribute('energy',flux)
  const colour=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
    uniforms:{field:{value:field},cellOrigin:{value:new T.Vector2()},
      cloudAxes:{value:new T.Vector2(1,0)},extinction:{value:0}},
    vertexShader:`
      attribute vec4 lamp,energy;
      uniform vec2 cloudAxes,cellOrigin;
      varying vec2 disk,cell;
      varying vec4 emission;
      varying float path;
      void main(){
        vec4 source=modelViewMatrix*vec4(lamp.xyz,1.);
        path=length(source.xyz);
        disk=position.xy;
        vec3 local=vec3(disk*lamp.w,0.);
        vec3 p=lamp.xyz+local*mat3(viewMatrix);
        mat2 turn=mat2(cloudAxes.x,-cloudAxes.y,cloudAxes.y,cloudAxes.x);
        cell=(cellOrigin+turn*p.xz+vec2(.34,-.82)*p.y)/287.;
        emission=energy;
        source.xyz+=local;
        gl_Position=projectionMatrix*source;
      }`,
    fragmentShader:`
      uniform sampler2D field;
      uniform float extinction;
      varying vec2 disk,cell;
      varying vec4 emission;
      varying float path;
      void main(){
        float r2=dot(disk,disk);
        if(r2>=1.)discard;
        // Finite chord integral of a softened inverse square emitter.
        // Integrate just the surrounding air. The original sprite and
        // physical lens still draw the source at their actual sizes.
        float r=sqrt(r2+.0036);
        float chord=sqrt(max(0.,1.-r2));
        float flux=.075*atan(chord/r)/r;
        float depth=extinction*path;
        float amount=flux*chord*chord*exp(-.72*depth*depth-1.37*r);
        amount*=.73+.54*texture2D(field,cell).r;
        gl_FragColor=vec4(emission.rgb,min(1.,emission.a*amount));
        #include <colorspace_fragment>
      }`
  })
  const group=new T.Mesh(spots,colour)
  group.frustumCulled=false
  group.renderOrder=103
  group.name='Airborne light scatter'
  const point=new T.Vector3()
  function update(aircraft,sources,camera,air,basis){
    const haze=Math.min(1,air.contact+.105*air.rain)
    colour.uniforms.extinction.value=air.density
    let n=0
    if(haze>.0001&&aircraft.visible){
      // Keep the lens positions in metres around the aircraft. Uploading
      // Earth-scale runway coordinates in float separated a small strobe
      // from its halo during the HKG–HND cruise. Reduce only the periodic
      // noise lookup, never the coordinates used for distance attenuation.
      aircraft.getWorldPosition(group.position)
      if(basis)basis.point(group.position,point)
      else point.set(group.position.x-wind.value.x,group.position.y,group.position.z-wind.value.y)
      const angle=basis?.angle??0
      colour.uniforms.cloudAxes.value.set(Math.cos(angle),Math.sin(angle))
      colour.uniforms.cellOrigin.value.set((point.x+.34*point.y)%287,(point.z-.82*point.y)%287)
      for(const lamp of sources){
        let head=lamp
        while(head&&head.visible&&head!==aircraft)head=head.parent
        if(head!==aircraft)continue
        lightPosition(lamp,point)
        const distance=point.distanceTo(camera.position)
        if(distance>1800||air.density*distance>3.9)continue
        const [extent,intensity]=emitters[lamp.userData.airLight]
        const radius=extent*(.53+.47*Math.sqrt(haze))
        const {r,g,b}=lamp.material.color
        point.sub(group.position)
        locations.setXYZW(n,point.x,point.y,point.z,radius)
        flux.setXYZW(n,r,g,b,intensity*haze*(day?.31:1))
        n++
      }
    }
    spots.instanceCount=n
    group.visible=n>0
    if(n){
      locations.needsUpdate=true
      flux.needsUpdate=true
    }
  }
  return {group,update}
}

// Lights on the flexing wings, top and bottom beacons and fixed landing
// lights all have physical sources already. Read the visible hierarchy
// after the main airframe update and the camera-dependent lamp masks.
export function aircraftScatter(scene,aircraft,quality,field,wind,day){
  const sources=[],landing=[]
  aircraft.traverse(o=>{
    if(!o.userData.airLight)return
    sources.push(o)
    if(o.userData.airLight==='landing')landing.push(o)
  })
  const root=new T.Group()
  scene.add(root)
  const halos=scatteredLight(sources.length,field,wind,day)
  root.add(halos.group)
  const beam=landingCones(root,landing,quality)
  const air={contact:0,density:0,rain:0}
  return {
    root,
    update(camera,contact,rain,basis){
      air.contact=contact
      air.rain=rain
      air.density=scene.fog.density
      root.visible=!!(contact||rain)
      if(!root.visible)return
      halos.update(aircraft,sources,camera,air,basis)
      beam(aircraft,camera,air)
    }
  }
}
