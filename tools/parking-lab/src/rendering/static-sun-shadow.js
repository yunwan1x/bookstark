import {Box3,Matrix4,Object3D,PCFShadowMap,Vector4} from 'three'

// The garden bakes this canvas once. No other alpha-sampled caster, canvas
// or external image gets an exemption merely for having the same dimensions.
const canopies=new WeakMap()
export function registerStreetCanopy(material,map){
  const image=map?.image
  if(image?.width===2048&&image.height===2048&&typeof image.getContext==='function')
    canopies.set(material,{map,source:map.source,image})
}

// A depth-map cache, not a camera cache. One exact, reusable signature of
// the scene the *original shadow-producing pass* is about to use. In
// particular, the exterior body and the housing-free mirror body are not
// interchangeable. Never change Three's per-light auto/needsUpdate flags.
export function makeStaticSunCache(){
  const saved=[],fixed=[],skipped=[]
  let valid=false,lastTarget=null,i,changed,unknown,countSun
  let moving,actor,full,restricted=false
  const current=new Box3(),previous=new Box3(),bounds=new Box3(),local=new WeakMap()
  const clip=new Matrix4(),project=new Matrix4(),oldRect=new Vector4()
  const reset=()=>{valid=false;saved.length=fixed.length=0;previous.makeEmpty()}
  function track(...roots){
    reset()
    moving=new WeakSet()
    for(const root of roots)root.traverse(o=>{if(o.isMesh)moving.add(o)})
  }
  const note=v=>{
    if(saved[i]!==v){changed=true;if(!actor)full=true}
    saved[i++]=v
  }
  // The native shadow pass uses the original position buffer, even for
  // wheels. Include the whole mesh, plus any updated wiper vertices.
  function projectedBounds(o){
    const pos=o.geometry.attributes.position
    if(o.isInstancedMesh||!pos||pos.isInterleavedBufferAttribute)return
    let item=local.get(pos)
    if(!item||item.version!==pos.version||item.array!==pos.array||item.count!==pos.count||
       item.size!==pos.itemSize||item.normalized!==pos.normalized){
      item={version:pos.version,array:pos.array,count:pos.count,size:pos.itemSize,
        normalized:pos.normalized,box:new Box3().setFromBufferAttribute(pos)}
      local.set(pos,item)
    }
    return bounds.copy(item.box).applyMatrix4(project.multiplyMatrices(clip,o.matrixWorld))
  }
  // WebGLRenderer clears the shadow target just before drawing into it.
  // Scissor BOTH operations to the union of old and new silhouettes. This
  // also redraws the static depth revealed by a departing car. Never move
  // the shadow camera, change the texel grid or reduce the PCF kernel.
  function restrict(rt){
    const {min,max}=bounds.copy(previous).union(current),w=rt.width,h=rt.height
    const x=Math.max(0,Math.floor((1+min.x)*w*.5)-2),y=Math.max(0,Math.floor((1+min.y)*h*.5)-2)
    const r=Math.min(w,Math.ceil((1+max.x)*w*.5)+2),t=Math.min(h,Math.ceil((1+max.y)*h*.5)+2)
    if(!(r>x&&t>y)||(r-x)*(t-y)>=w*h)return
    oldRect.copy(rt.scissor)
    rt.scissor.set(x,y,r-x,t-y)
    rt.scissorTest=restricted=true
    // Scissoring alone still runs all the vertex shaders. Exclude static
    // meshes whose complete projection misses the padded update rectangle.
    // Keep their colour pass, and leave instanced and wide lines alone.
    const left=2*x/w-1,right=2*r/w-1,bottom=2*y/h-1,top=2*t/h-1
    for(const o of fixed){
      const box=projectedBounds(o)
      if(box&&(box.min.x>right||box.max.x<left||box.min.y>top||box.max.y<bottom)){
        o.castShadow=false
        skipped.push(o)
      }
    }
  }
  function end(){
    if(!restricted)return
    for(const o of skipped)o.castShadow=true
    skipped.length=0
    lastTarget.scissor.copy(oldRect)
    lastTarget.scissorTest=restricted=false
  }
  const values=a=>{for(let n=0;n<a.length;n++)note(a[n])}
  function attr(a){note(a);if(!a)return;const b=a.isInterleavedBufferAttribute?a.data:a;note(b);note(b.version);note(b.array);note(a.count);note(a.offset);note(b.stride);note(a.itemSize);note(a.normalized)}
  function sphere(s){note(s);if(s){note(s.center.x);note(s.center.y);note(s.center.z);note(s.radius)}}
  function material(m,g){
    if(!m){unknown=true;return}
    note(m);note(m.visible);note(m.version);note(m.side);note(m.shadowSide);note(m.wireframe);note(m.wireframeLinewidth);note(m.linewidth)
    if(m.displacementMap||m.alphaMap||m.alphaHash||m.clippingPlanes?.length||m.clipShadows){unknown=true;return}
    if(!m.alphaTest&&!m.alphaToCoverage)return
    const k=canopies.get(m),t=m.map
    if(!k||t!==k.map||t.source!==k.source||t.image!==k.image||k.image.width!==2048||k.image.height!==2048||
      !m.isMeshLambertMaterial||m.alphaTest!==.32||!m.alphaToCoverage||t.isVideoTexture||t.channel!==0||!g.attributes.uv){unknown=true;return}
    note(t);note(t.source);note(t.version);note(t.source.version);note(m.alphaTest);note(m.alphaToCoverage);attr(g.attributes.uv)
    note(t.wrapS);note(t.wrapT);note(t.minFilter);note(t.magFilter);note(t.anisotropy);note(t.flipY);note(t.premultiplyAlpha)
    note(t.generateMipmaps);note(t.format);note(t.type);note(t.colorSpace);note(t.unpackAlignment);note(t.matrixAutoUpdate)
    note(t.offset.x);note(t.offset.y);note(t.repeat.x);note(t.repeat.y);note(t.center.x);note(t.center.y);note(t.rotation)
    // updateMatrix is done by Three for auto matrices. Its inputs above are
    // the source of truth; for a manual UV matrix the entries themselves are.
    if(!t.matrixAutoUpdate)values(t.matrix.elements)
  }
  function caster(o){
    if(!o.isMesh||o.isSkinnedMesh||o.isBatchedMesh||o.morphTargetInfluences?.length||o.morphTexture||
       o.customDepthMaterial||o.customDistanceMaterial||o.onBeforeShadow!==Object3D.prototype.onBeforeShadow||
       o.onAfterShadow!==Object3D.prototype.onAfterShadow){unknown=true;return}
    const g=o.geometry
    if(!g?.attributes?.position){unknown=true;return}
    values(o.matrixWorld.elements);note(o.layers.mask);note(o.frustumCulled)
    note(g);attr(g.attributes.position);attr(g.index);note(g.drawRange.start);note(g.drawRange.count)
    if(o.frustumCulled)sphere(o.boundingSphere===undefined?g.boundingSphere:o.boundingSphere)
    if(o.isInstancedMesh){note(o.count);attr(o.instanceMatrix)}
    if(Array.isArray(o.material)){
      note(o.material.length)
      for(const m of o.material)material(m,g)
      for(const group of g.groups){note(group.start);note(group.count);note(group.materialIndex)}
    }else material(o.material,g)
  }
  function needs(renderer,scene,camera,sun){
    const state=renderer.shadowMap,shadow=sun?.shadow
    if(!shadow||!sun.castShadow||state.type!==PCFShadowMap||!state.enabled||state.autoUpdate||!shadow.autoUpdate||
       renderer.localClippingEnabled||renderer.clippingPlanes?.length||scene.overrideMaterial||!shadow.map||shadow.map.scissorTest||
       scene.onBeforeRender!==Object3D.prototype.onBeforeRender&&Object.hasOwn(scene,'onBeforeRender')){
      reset();return true
    }
    if(lastTarget!==shadow.map){
      lastTarget?.removeEventListener('dispose',reset)
      lastTarget=shadow.map;lastTarget.addEventListener('dispose',reset);valid=false
    }
    i=0;full=changed=!valid||!!state.needsUpdate||!!shadow.needsUpdate;unknown=false;countSun=0;actor=false
    note(scene);note(sun);note(shadow);note(shadow.map);note(shadow.mapSize.x);note(shadow.mapSize.y);note(camera.layers.mask)
    const sc=shadow.camera
    current.makeEmpty()
    fixed.length=0
    if(moving)clip.multiplyMatrices(sc.projectionMatrix,sc.matrixWorldInverse)
    note(sc);values(sc.projectionMatrix.elements);note(sc.up.x);note(sc.up.y);note(sc.up.z)
    note(sc.left);note(sc.right);note(sc.top);note(sc.bottom);note(sc.near);note(sc.far);note(sc.zoom)
    note(shadow.bias);note(shadow.normalBias);note(shadow.radius);note(sc.coordinateSystem);note(sc.reversedDepth)
    // Read current transforms, not the previous pass's cached matrices.
    // This is local to one eligible stationary pass; no global freezing.
    if(scene.matrixWorldAutoUpdate)scene.updateMatrixWorld()
    values(sun.matrixWorld.elements);values(sun.target.matrixWorld.elements)
    scene.traverseVisible(o=>{
      if(unknown)return
      if(o.isLOD){unknown=true;return}
      if(!camera.layers.test(o.layers))return
      if(o.isLight&&o.castShadow){
        if(o===sun)countSun++
        else unknown=true // dynamic/projected light: use the original pass
      }else if(o.castShadow&&(o.isMesh||o.isLine||o.isPoints)){
        // Membership/order changes also invalidate the static region.
        note(o)
        actor=moving?.has(o)
        caster(o)
        if(actor&&!unknown){
          const box=projectedBounds(o)
          if(box)current.union(box)
          else unknown=true
        }else if(moving&&!unknown&&!o.isInstancedMesh&&!Array.isArray(o.material)&&!o.material.wireframe)
          fixed.push(o)
        actor=false
      }
    })
    if(unknown||countSun!==1){reset();return true}
    if(i!==saved.length)full=changed=true
    saved.length=i;valid=true
    if(moving&&changed&&!full&&sc.isOrthographicCamera&&!shadow.map.isWebGLCubeRenderTarget)
      restrict(shadow.map)
    previous.copy(current)
    return changed
  }
  return {needs,reset,track,end}
}
