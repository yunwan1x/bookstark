import * as T from 'three'

// Build one distance mesh per garage model. Cluster positions in physical
// space, but keep paint, trim, lenses and glass on separate normal islands.
// Seam vertices share their final position even on the edge of a material.
// Never edit the cached garage meshes or their attributes.
export function streetBody(car,spec,density=1){
  const shell=car.children[0].geometry
  const p=shell.attributes.position,n=shell.attributes.normal,k=shell.attributes.surface
  const cells=new Map(),samples=[],remap=new Uint32Array(p.count)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    // Use a finer vertical step to keep trim lines and brake lights.
    const key=(Math.round(x*7.6*density)+30)*16384+(Math.round(y*11.3*density)+12)*128+Math.round(z*7.6*density)+50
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
  function vertex(i){
    const tag=k.getX(i),j=remap[i],v=samples[j]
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
  const count=shell.index?.count??p.count,seen=new Set(),base=samples.length
  for(let i=0;i<count;i+=3){
    const a=shell.index?.getX(i)??i,b=shell.index?.getX(i+1)??i+1,c=shell.index?.getX(i+2)??i+2
    const u=remap[a],v=remap[b],w=remap[c]
    if(u===v||u===w||v===w)continue
    const first=Math.min(u,v,w),last=Math.max(u,v,w)
    const key=((first*base+u+v+w-first-last)*base+last)*32+k.getX(a)
    if(seen.has(key))continue
    seen.add(key);idx.push(vertex(a),vertex(b),vertex(c))
  }
  // Some imported shells have a separate plate insert. Keep its registration
  // sheet and its exact placement at both ends.
  const {left,right,rearLeft,rearRight}=car.userData
  if(car.children[1]!==left){
    const plate=car.children[1].geometry,{position:p,normal:n,surface:k}=plate.attributes
    for(let i=0;i<(plate.index?.count??p.count);i++){
      const j=plate.index?.getX(i)??i
      idx.push(emit(p.getX(j),p.getY(j),p.getZ(j),n.getX(j),n.getY(j),n.getZ(j),k.getX(j)))
    }
  }
  for(const wheel of [left,right,rearLeft,rearRight]){
    const {x,y,z}=wheel.position,side=Math.sign(x),r=spec.tireRadius
    // Small refinements around lamp clusters do not need more spokes.
    const steps=density<1?8:density>1.1?18:12
    let prior
    // Recess the brake disc behind a polished lip. The same instance
    // includes the spokes, so a distant wheel never becomes a silver disc.
    const rings=[[-.30,0,6],[-.30,.948,6],[.22,.984,6],[.31,.90,6],[.32,.68,6],
      [.33,.656,3],[.33,.592,3],[.244,.57,7],[.244,.13,7],[.346,.119,3],[.356,0,3]]
    for(const [axle,radius,tag] of rings){
      const start=part.length
      for(let i=0;i<steps;i++){
        const a=2*Math.PI*i/steps,c=Math.cos(a),s=Math.sin(a)
        const wall=radius<.935
        emit(x+axle*side*r,y+c*radius*r,z+s*radius*r,wall?side:0,wall?0:c,wall?0:s,tag)
        if(prior!==undefined){
          const j=(i+1)%steps
          idx.push(prior+i,prior+j,start+j,prior+i,start+j,start+i)
        }
      }
      prior=start
    }
    const count=spec.id==='golf'?5:spec.ev?8:6
    function spoke(a,t,h){
      return emit(x+side*r*h,y+Math.cos(a)*r*t,z+Math.sin(a)*r*t,side,0,0,3)
    }
    for(let i=0;i<count;i++){
      const a=2*Math.PI*i/count
      const u=spoke(a-.29,.101,.357),v=spoke(a+.29,.101,.357)
      const h=spoke(a+.214,.644,.339),k=spoke(a+.026,.644,.339)
      idx.push(u,v,h,u,h,k)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  g.setAttribute('surface',new T.Float32BufferAttribute(part,1))
  g.setIndex(idx)
  g.normalizeNormals();g.computeBoundingSphere()
  return g
}

// Use the very same garage optics, street reflections, licence atlas and
// signalling logic as the nearby car. Rebind per-car uniforms as attributes
// for the single draw shared by all other cars of that make.
export function streetFinish(material){
  const vary='flat varying vec4 fleetState; flat varying vec3 fleetPaint;\n'
  const patched=material.vertexShader
    .replace(/\bmodelMatrix\b/g,'vehicleMatrix')
    .replace(/\bmodelViewMatrix\b/g,'(viewMatrix*vehicleMatrix)')
    .replace(/\bnormalMatrix\b/g,'mat3(viewMatrix*vehicleMatrix)')
    .replace('float below=dot(contactPlane,vec4(p,1.));','float below=position.y;')
    .replace('void main(){',`void main(){
      fleetPaint=instanceColor;fleetState=trafficState;
      mat4 vehicleMatrix=modelMatrix*instanceMatrix;
    `)
    .replace('gl_Position = projectionMatrix * mvPosition;',`
      gl_Position = projectionMatrix * mvPosition;
      gl_Position.z-=projectionMatrix[3].z*max(0.,trafficState.w)*.31/max(1.,gl_Position.w);
    `)
  material.vertexShader=vary+'attribute vec4 trafficState;\n'+patched
  material.fragmentShader=vary+material.fragmentShader
    .replace('void main(){',`void main(){
      if(fleetState.w<0.&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))))>1.+fleetState.w)discard;
    `)
    .replace('uniform vec3 paint,dimensions;','uniform vec3 dimensions;\n#define paint fleetPaint\n')
    .replace('uniform float id,panorama;','uniform float panorama;\n#define id mod(fleetState.z,64.)\n')
    .replace('uniform float tallRoof,occupied;','uniform float tallRoof;\n#define occupied (fleetState.z>63.5?0.:1.)\n')
    .replace('uniform vec2 signalState,indicatorState;','uniform vec2 indicatorState;\n#define signalState vec2(0.,fleetState.y)\n')
    .replace('uniform float trafficBlink,trafficMix;','\n#define trafficBlink fleetState.x\n#define trafficMix 1.\n')
    .replaceAll('dot(contactPlane,vec4(p,1.))','local.y')
  return material
}
