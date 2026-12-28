import * as T from 'three'
import {wheelSpec} from '../../vehicles/alloys.js'
import {isRoadCar} from '../../vehicles/road-fleet.js'
import {tireWidth} from '../../physics/footprint.js'

// Build one distance mesh per garage model. Cluster positions in physical
// space, but keep paint, trim, lenses and glass on separate normal islands.
// The main skin stays on one grid. Thin parts layered on top of it
// need separate samples so the skin cannot pull them into the body.
// Never edit the cached garage meshes or their attributes.
export function streetBody(car,spec,density=1){
  const shell=car.children[0].geometry
  const p=shell.attributes.position,n=shell.attributes.normal,k=shell.attributes.surface
  const cells=new Map(),samples=[],remap=new Uint32Array(p.count)
  // The stock index preserves triangle order, but may share vertices
  // between the shell and close-up fittings. Only sample the prefix so
  // omitted details cannot pull a surviving panel towards their centre.
  const end=shell.userData.detailStart??shell.index?.count??p.count
  const filtered=shell.index&&end<shell.index.count
  if(filtered)
    for(let i=0;i<end;i++)remap[shell.index.getX(i)]=1
  const {left,right,rearLeft,rearRight}=car.userData
  const builtIn=car.children[1]===left,r=spec.tireRadius
  // The finely sampled shoulders and roof panels of the road-only cars
  // can share slightly wider cells. Leave the separate optical, trim,
  // arch and mirror samples at their original resolution.
  const skin=isRoadCar(spec.id)&&density>=1?density*.948:density
  // Physical coordinates in cells per metre. The extra byte selects the
  // layer, so a coarse cell and a fine one cannot share an accumulator.
  const cell=(x,y,z,layer=0)=>Math.round(x)*65536+Math.round(y)*256+Math.round(z)+(layer<<24)
  function cluster(i,x,y,z){
    const tag=k.getX(i),guide=tag===4||tag===5
    // Only 24 faces on both plates together. Retain the exact rectangle.
    if(tag===8)return -(1<<24)-i
    // Sample the arch and its liner at matching angles around each axle.
    // Separate radial bins preserve the lip on wide SUV fenders.
    if(builtIn&&density>=1&&Math.abs(x)>.43*spec.w&&y<r*2+.13){
      const dz=z-(z<0?left:rearLeft).position.z,dy=Math.max(0,y-r)
      const d=Math.sqrt(dz*dz+dy*dy)-r
      if(d>=.01&&d<=.13)
        return cell(Math.sign(x)*(1+d*20),y<r-.015?0:1,Math.atan2(dz,dy)*4,z<0?7:8)
    }
    // Sample vertically at 8 mm on generated LED guides. Keep dark
    // surrounds, grille and vents behind the optics and registration.
    if(builtIn){
      // Keep the thin central spoiler lip separate from the rear glass
      // and underside at all distances. It carries the high stop lamp.
      if(y>.9*spec.h&&z>.40*spec.l&&Math.abs(x)<.20*spec.w)
        return cell(x*24,y*72,z*21,24)
      if(guide)return cell(x*(density<1?12:16),y*128,z*(density<1?17:30),1)
      if(tag===15&&z<-.34*spec.l&&y>.27*spec.h)return cell(x*10,y*48,z*15,6)
      if(tag>=10&&tag<=12&&Math.abs(z)>.34*spec.l)return cell(x*9,y*48,z*15,2)
      if(Math.abs(z)>.42*spec.l&&tag>2){
        if(tag===3)return cell(x*9,y*15,z*11,tag+6)
        return cell(x*7,y*10,z*8,tag+6)
      }
    }else if((guide||tag>=10&&tag<=12)&&Math.abs(z)>.34*spec.l)
      return cell(x*8.6,y*(guide?67:37),z*11,guide?1:2)
    // The mirror pod, rocker, door seals and handles span only a few
    // body cells. Merging a seal with the paint makes it a dark wedge.
    if(density>=1&&Math.abs(x)>.49*spec.w&&y>.565*spec.h&&z<0)return cell(x*15,y*21,z*14,4)
    if(builtIn&&tag===6&&Math.abs(z)<.226*spec.l)
      return y<.245*spec.h?cell(x*8,y*14,z*9,3):cell(x*8,y*12,z*3,3)
    if(builtIn&&tag===7&&Math.abs(z)<.284*spec.l&&Math.abs(x)>.485*spec.w&&y>.43*spec.h&&y<.62*spec.h)
      return cell(x*14,y*35,z*17,22)
    if(y<.22*spec.h&&Math.abs(x)<.392*spec.w&&Math.abs(z)<.416*spec.l)
      return cell(x*3,y*5,z*4,23)
    return cell(x*7.6*skin,y*11.3*skin,z*7.6*skin,tag===15&&y<.53*spec.h?5:0)
  }
  for(let i=0,limit=shell.index?p.count:end;i<limit;i++){
    if(filtered&&!remap[i])continue
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),key=cluster(i,x,y,z)
    if(!cells.has(key)){
      cells.set(key,samples.length)
      samples.push({x:0,y:0,z:0,w:0})
    }
    const j=remap[i]=cells.get(key),v=samples[j]
    v.x+=x;v.y+=y;v.z+=z;v.w++
  }
  const xyz=[],normal=[],part=[],idx=[],vertices=new Map()
  function emit(x,y,z,nx,ny,nz,tag){
    xyz.push(x,y,z);normal.push(nx,ny,nz);part.push(tag)
    return part.length-1
  }
  function vertex(i,tag){
    const j=remap[i],v=samples[j]
    const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i)
    const face=Math.abs(ny)>.72?ny>0?0:1:Math.abs(nx)>.72?nx>0?2:3:nz>0?4:5
    const hash=(j*32+tag)*6+face
    let index=vertices.get(hash)
    if(index===undefined){
      index=emit(v.x/v.w,v.y/v.w,v.z/v.w,nx,ny,nz,tag)
      vertices.set(hash,index)
    }else{
      normal[index*3]+=nx;normal[index*3+1]+=ny;normal[index*3+2]+=nz
    }
    return index
  }
  const seen=new Set(),base=samples.length
  for(let i=0;i<end;i+=3){
    const a=shell.index?.getX(i)??i,b=shell.index?.getX(i+1)??i+1,c=shell.index?.getX(i+2)??i+2
    const u=remap[a],v=remap[b],w=remap[c]
    if(u===v||u===w||v===w)continue
    const first=Math.min(u,v,w),last=Math.max(u,v,w)
    // Surface is interpolated by the shared shader. A mixed triangle
    // can turn metal into a tail light or a piece of plate at its centre.
    const tag=k.getX(b)===k.getX(c)?k.getX(b):k.getX(a)
    const key=((first*base+u+v+w-first-last)*base+last)*32+tag
    if(seen.has(key))continue
    seen.add(key);idx.push(vertex(a,tag),vertex(b,tag),vertex(c,tag))
  }
  // Some imported shells have a separate plate insert. Keep its registration
  // sheet and its exact placement at both ends.
  if(!builtIn){
    const plate=car.children[1].geometry,{position:p,normal:n,surface:k}=plate.attributes
    for(let i=0;i<(plate.index?.count??p.count);i++){
      const j=plate.index?.getX(i)??i
      idx.push(emit(p.getX(j),p.getY(j),p.getZ(j),n.getX(j),n.getY(j),n.getZ(j),k.getX(j)))
    }
  }
  // Reuse the original tyre, cap, brake rotor and alloy material. A
  // wheel in the full car gets its coordinates from a separate mesh.
  // In this single batch store just its local YZ in the spare UV slot.
  const wheelStart=part.length,coords=[]
  const {lip,style,wheelFace}=wheelSpec(spec,r)
  const steps=density<1?8:density>1.1?20:16
  const spokes=[5,6,10,10][style]||5,split=style===0||style===3
  for(const wheel of [left,right,rearLeft,rearRight]){
    const {x,y,z}=wheel.position,side=Math.sign(x)
    const width=tireWidth(spec,wheel===rearLeft||wheel===rearRight)
    function point(axle,radius,a,tag,tilt=0,edge=0){
      const c=Math.cos(a),s=Math.sin(a),dy=c*r*radius,dz=s*r*radius
      coords.push(Math.round(32767*dy),Math.round(32767*dz))
      return emit(x+axle*side*width,Math.max(0,y+dy),z+dz,
        side*Math.sqrt(1-tilt*tilt-edge*edge),tilt*c-edge*s,tilt*s+edge*c,tag)
    }
    // Share positions along a material edge, not the interpolated tag.
    // One fan per solid cap avoids zero-area triangles at the hub.
    function profile(tag,path,n=steps){
      let prior
      for(const [axle,radius,tilt] of path){
        const start=part.length
        if(radius===0)point(axle,0,0,tag)
        else for(let i=0;i<n;i++)point(axle,radius,2*Math.PI*i/n,tag,tilt)
        if(prior!=null)for(let i=0;i<n;i++){
          const j=(i+1)%n
          if(!radius)idx.push(prior+i,prior+j,start)
          else idx.push(prior+i,prior+j,start+j,prior+i,start+j,start+i)
        }
        prior=start
      }
    }
    profile(6,[[.352,1,1],[-.352,1,1],[-.352,0]])
    profile(16,[[.352,1,.9],[.50,.874,.15],[.452,lip]])
    if(density<1){
      // Past 210 m the alloy atlas covers the whole face.
      profile(17,[[.452,lip],[.431,0]])
      continue
    }
    profile(17,[[.452,lip],[.431,lip-.046]])
    profile(21,[[.431,lip-.046],[.134,.77*lip,.7]])
    profile(18,[[.134,.77*lip],[.134,0]])
    profile(17,[[.394,.33*lip],[.421,0]],10)
    if(wheelFace){
      // Two halves per aero insert, one vane per swept blade. Keep their
      // bright edges on the same carrier for the transition to instancing.
      function strip(inner,lo,hi,a,b,tag){
        const x=tag===20?.423:.411
        const u=point(x,inner*lip,lo,tag,0,-.22),v=point(x,inner*lip,hi,tag,0,.22)
        const h=point(.446,.96*lip,b,tag,0,.22),k=point(.446,.96*lip,a,tag,0,-.22)
        idx.push(u,v,h,u,h,k)
      }
      if(wheelFace==='aero'){
        for(let j=0;j<5;j++){
          const a=j*.4*Math.PI
          strip(.30,a-.232,a,a-.313,a,19)
          strip(.30,a,a+.232,a,a+.313,19)
          strip(.30,a-.49,a-.232,a-.355,a-.313,20)
          strip(.30,a+.232,a+.49,a+.313,a+.355,20)
        }
      }else for(let j=0;j<10;j++){
        const a=j*.2*Math.PI
        strip(.28,a-.09,a+.159,a+.203,a+.576,19)
        strip(.28,a-.159,a-.09,a+.152,a+.203,20)
      }
      continue
    }
    // The same spoke count, split and swept tips as the garage wheel.
    const sweep=[.15,.32,.023,.09][style]||0
    const apex=[.059,.263,.094,.037][style]||.1
    for(let i=0;i<spokes;i++)for(const hand of split?[-1,1]:[0]){
      const a=2*Math.PI*(i+.25)/spokes
      const root=a+hand*.071,tip=a+sweep+hand*(style===0?.295:.142)
      const u=point(.41,.28*lip,root-.134,19,0,-.42),v=point(.41,.28*lip,root+.134,19,0,.42)
      const h=point(.433,.952*lip,tip+apex*1.14,19,0,.42),k=point(.433,.952*lip,tip-apex*1.14,19,0,-.42)
      idx.push(u,v,h,u,h,k)
    }
  }
  const uv=new Int16Array(part.length*2)
  uv.set(coords,wheelStart*2)
  const g=new T.BufferGeometry()
  g.setAttribute('uv',new T.BufferAttribute(uv,2,true))
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  // Pack unit normals and surface IDs to keep a vertex at 23 bytes
  // including the two wheel texture coordinates (previously 28).
  const axes=new Int16Array(normal.length)
  for(let i=0;i<normal.length;i+=3){
    const x=normal[i],y=normal[i+1],z=normal[i+2]
    const scale=32767/(Math.sqrt(x*x+y*y+z*z)||1)
    axes[i]=Math.round(scale*x);axes[i+1]=Math.round(scale*y);axes[i+2]=Math.round(scale*z)
  }
  g.setAttribute('normal',new T.BufferAttribute(axes,3,true))
  g.setAttribute('surface',new T.Uint8BufferAttribute(part,1))
  g.setIndex(idx)
  g.userData.wheelStart=wheelStart
  g.computeBoundingSphere()
  return g
}

// Use the very same garage optics, street reflections, licence atlas and
// signalling logic as the nearby car. Rebind per-car uniforms as attributes
// for the single draw shared by all other cars of that make.
export function streetFinish(material,spec,geometry){
  // Static sidewall polygons keep their circular silhouette between
  // frames. Move real spoke vertices, but only counter-rotate texture
  // coordinates on the distant closed hub. The original UV is the
  // offset from the axle, including the negative side of the wheel.
  material.uniforms.streetHub={value:new T.Vector3(geometry.userData.wheelStart,spec.track*.5,spec.rearTrack*.5)}
  const carrier=`
    vec2 wheelUV=uv;
    if(gl_VertexID>=int(streetHub.x)){
      float side=sign(position.x);
      bool front=position.z<0.;
      float hub=side*(front?streetHub.y:streetHub.z);
      float spin=trafficSpin.x+trafficSpin.y*hub;
      if(surface==19.||surface==20.){
        float c=cos(spin),s=sin(spin);
        mat2 roll=mat2(c,s,-s,c);
        vertex.yz+=roll*uv-uv;
        axis.yz=roll*axis.yz;
      }
      if(surface==17.||surface==16.){
        float c=cos(spin),s=sin(spin);
        wheelUV=mat2(c,-s,s,c)*uv;
        wheelUV.y*=side;
      }
      if(front){
        float steer=side<0.?trafficSpin.z:trafficSpin.w;
        float c=cos(steer),s=sin(steer);
        mat2 yaw=mat2(c,-s,s,c);
        vec2 pivot=vec2(hub,position.z-uv.y);
        vertex.xz=pivot+yaw*(vertex.xz-pivot);
        axis.xz=yaw*axis.xz;
      }
    }
  `
  const vary=`flat varying vec4 fleetState; flat varying vec3 fleetPaint;
  #ifdef FAIR_PAINT
  flat varying mat3 fleetNormal;
  #endif
  `
  const patched=material.vertexShader
    .replace(/\bmodelMatrix\b/g,'vehicleMatrix')
    .replace(/\bmodelViewMatrix\b/g,'(viewMatrix*vehicleMatrix)')
    .replace(/\bnormalMatrix\b/g,'mat3(viewMatrix*vehicleMatrix)')
    // The wheel shader samples local.yz. Keep height above the road in
    // local.x for contact shading so it doesn't darken the entire rim.
    .replace('vec3 vertex=position,axis=normal;','$&'+carrier)
    .replace('local=position;','local=surface>15.5?vec3(vertex.y,wheelUV):position;')
    .replace('float below=dot(contactPlane,vec4(p,1.));','float below=position.y;')
    .replace('void main(){',`void main(){
      fleetPaint=instanceColor;fleetState=trafficState;
      mat4 vehicleMatrix=modelMatrix*instanceMatrix;
      #ifdef FAIR_PAINT
      fleetNormal=mat3(viewMatrix*vehicleMatrix);
      #endif
    `)
    .replace('gl_Position = projectionMatrix * mvPosition;',`
      gl_Position = projectionMatrix * mvPosition;
      gl_Position.z-=projectionMatrix[3].z*max(0.,trafficState.w)*.31/max(1.,gl_Position.w);
    `)
  material.vertexShader=vary+'uniform vec3 streetHub;attribute vec4 trafficState,trafficSpin;\n'+patched
  material.fragmentShader=vary+material.fragmentShader
    .replace('void main(){',`void main(){
      if(fleetState.w<0.&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))))>1.+fleetState.w)discard;
    `)
    // The SU7 door normal belongs to the individual vehicle, even when
    // several cars with different headings share the same draw call.
    .replace('uniform mat3 normalMatrix;','')
    .replace(/\bnormalMatrix\b/g,'fleetNormal')
    .replace('uniform vec3 paint,dimensions;','uniform vec3 dimensions;\n#define paint fleetPaint\n')
    .replace('uniform float id,panorama;','uniform float panorama;\n#define id mod(fleetState.z,64.)\n')
    .replace('uniform float tallRoof,occupied;','uniform float tallRoof;\n#define occupied (fleetState.z>127.5?2.:fleetState.z>63.5?0.:1.)\n')
    .replace('uniform vec2 signalState,indicatorState;','uniform vec2 indicatorState;\n#define signalState vec2(0.,fleetState.y)\n')
    .replace('uniform float trafficBlink,trafficMix;','\n#define trafficBlink fleetState.x\n#define trafficMix 1.\n')
    .replaceAll('dot(contactPlane,vec4(p,1.))','(kind>15.5?local.x:local.y)')
  return material
}
