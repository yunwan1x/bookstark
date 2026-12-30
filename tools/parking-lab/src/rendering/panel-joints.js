import * as T from 'three'

// A physical strip narrower than one sample can vanish for several rows.
// Extend rasterisation by half a pixel on either side, then integrate the
// true projected width. Geometry used by picking and shadows stays intact.
const projection=`
  uniform vec4 viewport;
  attribute vec3 opposite,along;
  varying vec2 jointEdge;
  void widenJoint(inout vec4 p){
    vec4 q=projectionMatrix*modelViewMatrix*vec4(opposite,1.);
    vec4 t=projectionMatrix*modelViewMatrix*vec4(along,0.);
    vec2 d=(t.xy*p.w-p.xy*t.w)*viewport.zw;
    vec2 n=vec2(-d.y,d.x)/max(.000001,length(d));
    float width=dot(n,(p.xy/max(.0001,p.w)-q.xy/max(.0001,q.w))*viewport.zw*.5);
    float halfWidth=abs(width)*.5;
    float margin=.5*(abs(n.x)+abs(n.y));
    jointEdge=vec2(sign(width)*(halfWidth+margin),halfWidth);
    p.xy+=2.*n*sign(width)*margin*p.w/viewport.zw;
  }`

const integration=`
  varying vec2 jointEdge;
  float jointCoverage(){
    float pixel=max(.001,fwidth(jointEdge.x));
    float radius=jointEdge.y;
    float coverage=clamp(.5*pixel+radius-abs(jointEdge.x),0.,min(pixel,2.*radius))/pixel;
    if(coverage<.002)discard;
    return coverage;
  }`

// DM-i body coordinates, metres. The farthest corners are on the two
// bumpers, well below the centre of the roof-to-floor box. Fit around
// that belt and enclose every vertex, including both mirror housings.
// This also avoids submitting a whole shell outside a projector cone.
function shellBounds(positions){
  const sphere=new T.Sphere(new T.Vector3(0,.45,.02))
  const v=new T.Vector3()
  let r2=0
  for(let i=0;i<positions.count;i++)
    r2=Math.max(r2,v.fromBufferAttribute(positions,i).distanceToSquared(sphere.center))
  sphere.radius=Math.sqrt(r2)+.0001
  return sphere
}

// Keep the pooled stock buffers available to the mirror, the showroom
// and traffic. The player has its own index for the remaining opaque skin.
export function resolvePanelJoints(body){
  const source=body.geometry,runs=source?.userData.panelJoints
  if(!runs?.length||!source.index)return
  const indices=source.index.array,positions=source.attributes.position
  const skin=new T.BufferGeometry(),lines=new T.BufferGeometry()
  const keep=new indices.constructor(indices.length-runs.reduce((n,[a,b])=>n+b-a,0))
  const p=[],q=[],along=[],surfaces=[],triangles=[],uv=[]
  const optics=source.attributes.uv
  const a=new T.Vector3(),b=new T.Vector3(),t=new T.Vector3()
  let from=0,to=0,ia,ib
  for(const [first,end,across] of runs){
    keep.set(indices.subarray(from,first),to)
    to+=first-from;from=end
    // strip() writes A0 B0 B1, A0 B1 A1. A transverse trim quad
    // is ordered A0 A1 B1, A0 B1 B0 instead.
    const count=(end-first)/6
    const pair=i=>{
      const j=first+i*6
      ia=indices[across?first+i:i===count?j-1:j]
      ib=indices[across?first+(i?2:5):i===count?j-2:j+1]
      a.fromBufferAttribute(positions,ia)
      b.fromBufferAttribute(positions,ib)
    }
    pair(0)
    const start=a.clone().add(b)
    pair(count)
    const loop=start.distanceToSquared(a.add(b))<1e-9
    for(let i=0;i<=count;i++){
      pair(i<count?i+1:loop?1:count)
      t.addVectors(a,b)
      pair(i?i-1:loop?count-1:0)
      t.sub(a).sub(b).normalize()
      pair(i)
      const j=p.length/3
      p.push(a.x,a.y,a.z,b.x,b.y,b.z)
      q.push(b.x,b.y,b.z,a.x,a.y,a.z)
      along.push(t.x,t.y,t.z,t.x,t.y,t.z)
      const k=source.attributes.surface.getX(indices[first])
      surfaces.push(k,k)
      if(optics)for(const id of [ia,ib])uv.push(optics.array[2*id],optics.array[2*id+1])
      if(i<count){
        if(across)triangles.push(j,j+2,j+3,j,j+3,j+1)
        else triangles.push(j,j+1,j+3,j,j+3,j+2)
      }
    }
  }
  keep.set(indices.subarray(from),to)
  for(const [key,attr] of Object.entries(source.attributes))skin.setAttribute(key,attr)
  skin.setIndex(new T.BufferAttribute(keep,1))
  skin.boundingSphere=shellBounds(positions)
  body.geometry=skin
  lines.setIndex(triangles)
  for(const [name,values] of Object.entries({position:p,opposite:q,along}))
    lines.setAttribute(name,new T.Float32BufferAttribute(values,3))
  lines.setAttribute('surface',new T.Float32BufferAttribute(surfaces,1))
  if(optics)lines.setAttribute('uv',new T.Uint16BufferAttribute(uv,2,true))
  lines.computeVertexNormals()
  const viewport=new T.Vector4()
  const finish=body.material
  // Use the same live probe, lighting and fog as the adjacent body.
  const material=new T.ShaderMaterial({
    vertexShader:projection+finish.vertexShader.replace('#include <fog_vertex>','widenJoint(gl_Position);\n$&'),
    fragmentShader:integration+finish.fragmentShader.replace('gl_FragColor=vec4(c,1.);','gl_FragColor=vec4(c,jointCoverage());'),
    defines:{...finish.defines,PANEL_TRIM:1},uniforms:{...finish.uniforms,viewport:{value:viewport}},
    // Physical trim participates in measurement and depth diagnostics.
    fog:true,side:T.DoubleSide,transparent:true,forceSinglePass:true,depthWrite:true,
    polygonOffset:true,polygonOffsetFactor:-.5,polygonOffsetUnits:-1})
  const joints=new T.Mesh(lines,material)
  joints.name='Panel joints'
  joints.castShadow=body.castShadow
  joints.onBeforeRender=renderer=>renderer.getCurrentViewport(viewport)
  // releaseWorld disposes vehicle materials when changing scenes. The
  // index belongs to this car, but the attributes still serve the fleet.
  material.addEventListener('dispose',function release(){
    material.removeEventListener('dispose',release)
    for(const key of Object.keys(skin.attributes))skin.deleteAttribute(key)
    skin.dispose()
    lines.dispose()
  })
  body.add(joints)
  return joints
}
