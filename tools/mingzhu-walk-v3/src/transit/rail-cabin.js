import {vehicleCamera} from './ride-window.js';
import {actor,seatActor,walk} from '../gameplay/daily-life.js';
import {interiorFinish,interiorLight} from '../buildings/interior-finishes.js';
import {coachDoor,coachSpacing,railRidePhase,southBoardingCars,southRideCoaches} from '../landmarks/south/south-rail.js';
import {clamp01,inRect,venueContactShadow,venueMap,venueScene,venueWalker} from '../landmarks/venues/venue-walk.js';

const half=Math.PI/2,first=-14.30,pitch=1.42,rows=10;
const seats=[[-1.32,'A'],[-.925,'B'],[-.53,'C'],[.61,'D'],[1.20,'F']];
export const railCoaches=2;
const carriage=i=>-i*coachSpacing;
const number=n=>String(n+1).padStart(2,'0');
const seatName=s=>number(s.car)+' 车 '+number(s.row)+s.letter;
const upholsteryGeometry=new WeakMap();
const passage=-19.89,passageHalf=1.86;
const vehicleNumber=(z,cars)=>Math.max(0,Math.min(cars-1,Math.ceil((-19.85-z)/coachSpacing)));
const compartmentEnds=[1.71,-17.99];
const bulkhead={x:.982,y:1.14,w:1.11,h:2.28,d:.126};

// The room is straight, but the actual cars are independently aligned to the
// surveyed rail. Align the outside camera to the car the observer is in.
// Through a flexible connection, blend the two true car frames without a jump.
export function southPassengerFrame(at,run,z,cars=southRideCoaches){
  function carPoint(i){
    const p=at(run+carriage(i)),d=z-carriage(i);
    return {x:p.x+Math.sin(p.yaw)*d,y:p.y,z:p.z+Math.cos(p.yaw)*d,yaw:p.yaw};
  }
  const j=Math.round((passage-z)/coachSpacing),u=(carriage(j)+passage+passageHalf-z)/(2*passageHalf);
  let eye;
  if(j>=0&&j<cars-1&&u>0&&u<1){
    const a=carPoint(j),b=carPoint(j+1),k=u*u*(3-2*u),angle=b.yaw-a.yaw;
    eye={x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,z:a.z+(b.z-a.z)*k,
      yaw:a.yaw+Math.atan2(Math.sin(angle),Math.cos(angle))*k};
  }else eye=carPoint(vehicleNumber(z,cars));
  // Match the unchanged local camera vector used by the two scene renders.
  return {eye,anchor:{x:eye.x-Math.sin(eye.yaw)*z,y:eye.y,z:eye.z-Math.cos(eye.yaw)*z,yaw:eye.yaw}};
}

function paddedSeat(T){
  if(upholsteryGeometry.has(T))return upholsteryGeometry.get(T);
  const geometry=new T.BoxGeometry(1,1,1,6,6,6),{position,normal}=geometry.attributes;
  const corner=new T.Vector3(),inner=new T.Vector3(),out=new T.Vector3(),core=.29;
  for(let i=0;i<position.count;i++){
    corner.fromBufferAttribute(position,i);
    inner.copy(corner).clampScalar(-core,core);
    out.subVectors(corner,inner).normalize();
    normal.setXYZ(i,out.x,out.y,out.z);
    inner.addScaledVector(out,.5-core);
    position.setXYZ(i,inner.x,inner.y,inner.z);
  }
  upholsteryGeometry.set(T,geometry);
  return geometry;
}

// The clear corridor stays visible for the full length. Only compact a seat
// if its whole bounding box is off screen or fits behind ONE real opaque
// side of an end partition. Never treat a whole coach as occluded by range.
function southSeatVisibility(v,cars,padding,cloth,enamel){
  const {T,root}=v,identity=new T.Matrix4(),draw=new T.Matrix4(),pr=new T.Matrix4(),
    prevView=new T.Matrix4(),prevProjection=new T.Matrix4(),clip=new Float64Array(16);
  const ends=Array.from({length:cars},(_,i)=>compartmentEnds.map(z=>carriage(i)+z)).flat();
  const inset=.018,inner=bulkhead.x-bulkhead.w*.5+inset,outer=bulkhead.x+bulkhead.w*.5-inset,
    bottom=bulkhead.y-bulkhead.h*.5+inset,top=bulkhead.y+bulkhead.h*.5-inset;
  if(!padding.boundingBox)padding.computeBoundingBox();
  const batches=[];
  for(const mesh of root.children){
    if(!mesh.isInstancedMesh||mesh.geometry!==padding||(mesh.material!==cloth&&mesh.material!==enamel))continue;
    const count=mesh.count,matrices=mesh.instanceMatrix.array.slice(),colors=mesh.instanceColor.array.slice();
    const bounds=Array.from({length:count},(_,i)=>{
      mesh.getMatrixAt(i,draw);
      return padding.boundingBox.clone().applyMatrix4(draw).expandByScalar(.002);
    });
    const mask=new Uint8Array(count).fill(1);
    for(const a of [mesh.instanceMatrix,mesh.instanceColor])a.setUsage(T.DynamicDrawUsage);
    batches.push({mesh,count,matrices,colors,bounds,mask,visible:mesh.visible});
  }
  function assign(b,count){
    const {mesh,matrices,colors,mask}=b;
    let to=0;
    for(let from=0;from<b.count;from++){
      if(!mask[from])continue;
      for(let j=0;j<16;j++)mesh.instanceMatrix.array[to*16+j]=matrices[from*16+j];
      for(let j=0;j<3;j++)mesh.instanceColor.array[to*3+j]=colors[from*3+j];
      to++;
    }
    mesh.count=count;mesh.visible=b.visible&&count>0;
    if(!count)return;
    for(const [a,width] of [[mesh.instanceMatrix,16],[mesh.instanceColor,3]]){
      a.clearUpdateRanges();a.addUpdateRange(0,count*width);a.needsUpdate=true;
    }
  }
  function restore(b){
    if(b.mesh.count===b.count)return;
    b.mask.fill(1);assign(b,b.count);
  }
  function offscreen(b){
    for(let i=0;i<16;i+=4){
      const x=clip[i],y=clip[i+1],z=clip[i+2];
      if(x*(x>0?b.max.x:b.min.x)+y*(y>0?b.max.y:b.min.y)+z*(z>0?b.max.z:b.min.z)+clip[i+3]<-1e-8)return true;
    }
    return false;
  }
  function blocked(b,x,y,z,fx,fy,fz,near){
    for(const wall of ends){
      const side=z-wall>=0?1:-1,face=wall+side*bulkhead.d*.5;
      if(side*(z-face)<.004||(side>0?b.max.z>=wall-bulkhead.d*.5:b.min.z<=wall+bulkhead.d*.5))continue;
      const lo=(face-z)/(b.min.z-z),hi=(face-z)/(b.max.z-z);
      const l=x+Math.min((b.min.x-x)*lo,(b.min.x-x)*hi),
        r=x+Math.max((b.max.x-x)*lo,(b.max.x-x)*hi);
      if(!((l>inner&&r<outer)||(l> -outer&&r< -inner)))continue;
      const down=y+Math.min((b.min.y-y)*lo,(b.min.y-y)*hi),
        up=y+Math.max((b.max.y-y)*lo,(b.max.y-y)*hi);
      if(down<=bottom||up>=top)continue;
      // A nearby wall whose visible face is cut by the camera near plane
      // doesn't prove occlusion. Test the entire projected rectangle.
      if(((fx>0?l:r)-x)*fx+((fy>0?down:up)-y)*fy+(face-z)*fz>near+.012)return true;
    }
    return false;
  }
  let valid=false,prevOpaque=false;
  return camera=>{
    root.updateWorldMatrix(true,false);
    if(!camera.isPerspectiveCamera||!root.matrixWorld.equals(identity)){
      valid=false;for(const b of batches)restore(b);return;
    }
    camera.updateMatrixWorld();
    const opaque=enamel.visible&&enamel.depthTest&&enamel.depthWrite&&!enamel.transparent&&!enamel.alphaTest&&
      !enamel.alphaHash&&!enamel.displacementMap&&!enamel.clippingPlanes?.length;
    if(valid&&prevOpaque===opaque&&prevView.equals(camera.matrixWorld)&&prevProjection.equals(camera.projectionMatrix))return;
    valid=true;prevOpaque=opaque;prevView.copy(camera.matrixWorld);prevProjection.copy(camera.projectionMatrix);
    const vp=pr.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements;
    // Clip-space left/right/top/bottom; safe in both depth conventions.
    for(let i=0;i<4;i++){
      const axis=i>>1,sign=i%2?1:-1;
      for(let j=0;j<4;j++)clip[4*i+j]=vp[4*j+3]+sign*vp[4*j+axis];
    }
    const e=camera.matrixWorld.elements,x=e[12],y=e[13],z=e[14],
      fx=-e[8],fy=-e[9],fz=-e[10];
    for(const b of batches){
      let count=0,changed=false;
      for(let i=0;i<b.count;i++){
        const q=b.bounds[i],shown=!offscreen(q)&&(!opaque||!blocked(q,x,y,z,fx,fy,fz,camera.near));
        count+=Number(shown);if(shown===Boolean(b.mask[i]))continue;
        b.mask[i]=Number(shown);changed=true;
      }
      if(changed)assign(b,count);
    }
  };
}

// Build per-joint rest bounds from a geometry that has already been drawn.
// Skinning is a weighted blend: every deformed vertex is inside the union
// AABB of the posed joint bounds. This includes hair, clothing and eyes, not
// just the figure's root or a sampled idle pose.
function passengerSkinBounds(T,mesh,geometry){
  const {position,skinIndex:joint,skinWeight:weight}=geometry.attributes;
  const {bones,boneInverses}=mesh.skeleton;
  if(!position||!joint||!weight||joint.normalized||weight.normalized||geometry.morphAttributes.position?.length||
    position.itemSize!==3||joint.itemSize!==4||weight.itemSize!==4||
    position.count!==joint.count||position.count!==weight.count)return null;
  const boxes=bones.map(()=>new T.Box3()),p=new T.Vector3(),q=new T.Vector3();
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i).applyMatrix4(mesh.bindMatrix);
    let sum=0;
    for(let k=0;k<4;k++){
      const w=weight.getComponent(i,k);
      if(w===0)continue;
      const j=joint.getComponent(i,k);
      if(!(w>0)||!boxes[j])return null;
      sum+=w;boxes[j].expandByPoint(q.copy(p).applyMatrix4(boneInverses[j]));
    }
    if(!(Math.abs(sum-1)<1e-6))return null;
  }
  return boxes.map((box,i)=>({box,bone:bones[i]})).filter(({box})=>!box.isEmpty());
}

function southPassengerDraw(v,crowd,enamel,glazing,boardable){
  const {T,root,scene}=v,identity=new T.Matrix4(),instance=new T.Matrix4();
  const bodyBox=new T.Box3(),jointBox=new T.Box3();
  const ends=[...new Set(crowd.flatMap(({seat})=>compartmentEnds.map(z=>carriage(seat.car)+z)))];
  const walls=[];
  const unit=v.materials.unit;
  if(!unit.boundingBox)unit.computeBoundingBox();
  for(const mesh of root.children){
    if(!mesh.isInstancedMesh||mesh.geometry!==unit||mesh.material!==enamel)continue;
    for(let index=0;index<mesh.count;index++){
      mesh.getMatrixAt(index,instance);
      const a=instance.elements;
      // Read the actual drawn solid side panels, never a sliding door or a
      // drawn window. The instance data is static for this room.
      if(Math.abs(a[0]-bulkhead.w)>1e-5||Math.abs(a[5]-bulkhead.h)>1e-5||Math.abs(a[10]-bulkhead.d)>1e-5||
        Math.abs(Math.abs(a[12])-bulkhead.x)>1e-5||Math.abs(a[13]-bulkhead.y)>1e-5||
        a[1]||a[2]||a[4]||a[6]||a[8]||a[9]||
        !ends.some(z=>Math.abs(z-a[14])<1e-5))continue;
      walls.push({mesh,index,version:mesh.instanceMatrix.version,box:unit.boundingBox.clone().applyMatrix4(instance)});
    }
  }
  // Static glazing uses the same eight-corner proof as the complete body.
  // Only remove a depth-occluded submission, never re-sort or batch glass.
  const frozenPose=mesh=>({mesh,auto:mesh.matrixAutoUpdate,matrix:mesh.matrix.clone(),
    point:mesh.position.clone(),quaternion:mesh.quaternion.clone(),scale:mesh.scale.clone()});
  const still=({mesh,auto,matrix,point,quaternion,scale})=>mesh.matrixAutoUpdate===auto&&
    (auto?mesh.position.equals(point)&&mesh.quaternion.equals(quaternion)&&mesh.scale.equals(scale):mesh.matrix.equals(matrix));
  const wallPoses=[...new Set(walls.map(({mesh})=>mesh))].map(frozenPose);
  const panel=v.materials.panel,panePositions=panel.attributes.position,paneVersion=panePositions.version;
  const finishVersion=glazing.version,finishDepth=glazing.depthFunc,finishSide=glazing.side,
    wallVersion=enamel.version,wallDepth=enamel.depthFunc,wallSide=enamel.side,
    panes=[],prevPaneView=new T.Matrix4(),prevPaneProjection=new T.Matrix4();
  let prevPaneNear=-1;
  if(!panel.boundingBox)panel.computeBoundingBox();
  for(const mesh of root.children){
    if(mesh.name!=='动车 · 夹胶车窗'||mesh.geometry!==panel||mesh.material!==glazing)continue;
    const pose=frozenPose(mesh);
    if(pose.auto)instance.compose(pose.point,pose.quaternion,pose.scale);
    else instance.copy(pose.matrix);
    panes.push({...pose,box:panel.boundingBox.clone().applyMatrix4(instance).expandByScalar(.002),hidden:false});
  }
  const bodies=[],hidden=[],activeWalls=[];
  // The stock body uses a 5.0/6.2m detail hysteresis (characters.js).
  // Stay on the guaranteed far side of both thresholds. A first draw,
  // a detail transition and all newly visible poses follow the usual path.
  const far=(mesh,camera)=>{
    const e=mesh.matrixWorld.elements,eye=camera.matrixWorld.elements;
    return (e[12]-eye[12])**2+(e[13]+.89-eye[13])**2+(e[14]-eye[14])**2>6.22**2;
  };
  function bonesOnly(node){return node.isBone&&node.children.every(bonesOnly);}
  const anatomyOnly=mesh=>mesh.children.every(bonesOnly);
  for(const {seat,person} of crowd){
    if(seat.car<boardable)continue; // leave the boarding/exiting actors alone
    const {group}=person,mesh=group.children[0];
    if(!group.userData.mzPortrait||group.children.length!==1||!mesh?.isSkinnedMesh||!anatomyOnly(mesh))continue;
    const original=mesh.onAfterRender,s={group,mesh,record:null};
    bodies.push(s);
    mesh.onAfterRender=function(renderer,view,camera,geometry,material,...args){
      original.call(this,renderer,view,camera,geometry,material,...args);
      if(view!==scene||camera!==v.camera||!this.skeleton.boneTexture||
        !far(this,camera)||this.geometry!==geometry){s.record=null;return;}
      if(s.record?.geometry!==geometry||s.record.renderer!==renderer||s.record.material!==material||
        s.record.version!==material.version)s.record={geometry,renderer,material,version:material.version,boxes:undefined};
    };
  }
  function shadowPass(renderer){
    if(!renderer.shadowMap?.enabled)return false;
    let any=false;
    scene.traverseVisible(o=>{if(o.isLight&&o.castShadow)any=true;});
    return any;
  }
  return (renderer,camera)=>{
    const clear=()=>renderer.render(scene,camera);
    if(!bodies.length||!walls.length||!renderer.isWebGLRenderer||renderer.xr?.isPresenting||
      renderer.clippingPlanes?.length||camera!==v.camera||!camera.isPerspectiveCamera||
      scene.overrideMaterial||scene.environment||root.parent!==scene||!root.visible||
      !enamel.visible||!enamel.colorWrite||!enamel.depthTest||!enamel.depthWrite||enamel.transparent||enamel.opacity!==1||
      enamel.alphaTest||enamel.alphaHash||enamel.alphaToCoverage||enamel.stencilWrite||enamel.polygonOffset||
      enamel.displacementMap||enamel.clippingPlanes?.length||
      shadowPass(renderer))return clear();
    camera.updateMatrixWorld();
    root.updateWorldMatrix(true,false);
    if(!root.matrixWorld.equals(identity))return clear();
    activeWalls.length=0;
    for(const w of walls){
      const m=w.mesh;
      if(m.visible&&m.parent===root&&m.material===enamel&&m.count>w.index&&
        m.instanceMatrix.version===w.version&&m.matrixWorld.equals(identity)&&camera.layers.test(m.layers))activeWalls.push(w.box);
    }
    if(!activeWalls.length)return clear();
    const e=camera.matrixWorld.elements,x=e[12],y=e[13],z=e[14],fx=-e[8],fy=-e[9],fz=-e[10],inset=.018;
    function blocked(b){
      for(const w of activeWalls){
        const side=z>w.max.z?1:z<w.min.z?-1:0;
        if(!side||(side>0?b.max.z>=w.min.z:b.min.z<=w.max.z))continue;
        const face=side>0?w.max.z:w.min.z;
        if(Math.abs(z-face)<.004)continue;
        const lo=(face-z)/(b.min.z-z),hi=(face-z)/(b.max.z-z),
          l=x+Math.min((b.min.x-x)*lo,(b.min.x-x)*hi),r=x+Math.max((b.max.x-x)*lo,(b.max.x-x)*hi);
        if(l<=w.min.x+inset||r>=w.max.x-inset)continue;
        const down=y+Math.min((b.min.y-y)*lo,(b.min.y-y)*hi),
          up=y+Math.max((b.max.y-y)*lo,(b.max.y-y)*hi);
        if(down<=w.min.y+inset||up>=w.max.y-inset)continue;
        if(((fx>0?l:r)-x)*fx+((fy>0?down:up)-y)*fy+(face-z)*fz>camera.near+.012)return true;
      }
      return false;
    }
    let budget=4; // warm actual far bodies gradually, without new graphics objects
    try{
      for(const {group,mesh,record} of bodies){
        if(!record||record.renderer!==renderer||!group.visible||!mesh.visible||group.parent!==root||
          !mesh.skeleton.boneTexture||mesh.bindMode!=='attached'||mesh.material!==record.material||
          mesh.material.version!==record.version||mesh.material.displacementMap||group.children.length!==1||
          !anatomyOnly(mesh)||mesh.geometry!==record.geometry)continue;
        group.updateMatrixWorld(true);
        if(!far(mesh,camera))continue;
        if(record.boxes===undefined&&budget>0){
          budget--;record.boxes=passengerSkinBounds(T,mesh,record.geometry);
        }
        if(!record.boxes?.length)continue;
        bodyBox.makeEmpty();
        for(const {box,bone} of record.boxes)bodyBox.union(jointBox.copy(box).applyMatrix4(bone.matrixWorld));
        // Bound float32 skin weights, transforms and depth rasterisation away
        // from the real partition edge. Defer whenever a portal is uncertain.
        bodyBox.expandByScalar(.012);
        if(blocked(bodyBox)){hidden.push(mesh);mesh.visible=false;}
      }
      if(walls.length===24&&activeWalls.length===walls.length&&wallPoses.every(still)&&
        panePositions===panel.attributes.position&&panePositions.version===paneVersion&&glazing.version===finishVersion&&
        glazing.depthFunc===finishDepth&&glazing.side===finishSide&&
        enamel.version===wallVersion&&enamel.depthFunc===wallDepth&&enamel.side===wallSide&&
        glazing.isShaderMaterial&&glazing.visible&&glazing.transparent&&glazing.depthTest&&!glazing.depthWrite&&
        !glazing.polygonOffset&&!glazing.stencilWrite&&!glazing.clippingPlanes?.length&&glazing.forceSinglePass){
        if(prevPaneNear!==camera.near||!prevPaneView.equals(camera.matrixWorld)||
          !prevPaneProjection.equals(camera.projectionMatrix)){
          prevPaneNear=camera.near;
          prevPaneView.copy(camera.matrixWorld);prevPaneProjection.copy(camera.projectionMatrix);
          for(const pane of panes)pane.hidden=blocked(pane.box);
        }
        for(const pane of panes){
          const {mesh}=pane;
          if(pane.hidden&&mesh.visible&&mesh.parent===root&&mesh.geometry===panel&&mesh.material===glazing&&
            !mesh.castShadow&&!mesh.children.length&&still(pane)){hidden.push(mesh);mesh.visible=false;}
        }
      }
      return clear();
    }finally{
      for(const mesh of hidden)mesh.visible=true;
      hidden.length=0;
    }
  };
}

function cabinArt(g,w,h,left,right,color='#304b57'){
  g.fillStyle=color;g.fillRect(0,0,w,h);
  g.fillStyle='#d9e9e0';g.textBaseline='middle';g.font='bold '+Math.floor(h*.53)+'px sans-serif';
  g.fillText(left,w*.046,h*.50,w*.59);
  g.textAlign='right';g.fillStyle='#eac57e';g.fillText(right,w*.948,h*.50,w*.29);g.textAlign='left';
}

function fixedSign(signs,key,group){
  if(!signs)return;
  const map=group.children.at(-1).material.map;
  if(signs.has(key))signs.get(key).push(map);
  else signs.set(key,[map]);
}

// Three shares a WebGL texture by Source and sampling key. The original
// textures/materials/meshes keep their identities and disposal listeners.
// Only never-repainted signs may share a Source, before any room draw.
function shareFixedSigns(signs){
  const fields=['mapping','channel','wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy',
    'internalFormat','format','type','normalized','generateMipmaps','mipmapsAutoUpdate','premultiplyAlpha','flipY',
    'unpackAlignment','colorSpace','matrixAutoUpdate','rotation'];
  const fresh=map=>map.isCanvasTexture&&map.source?.isSource&&map.version===1&&map.source.version===1&&
    map.source.dataReady&&!map.onUpdate&&!map.mipmaps.length;
  function pixels(map){
    try{
      const image=map.image,{width:w,height:h}=image,g=image.getContext('2d');
      if(!w||!h)return null;
      const space=g.getContextAttributes?.()?.colorSpace;
      if(space&&space!=='srgb')return null;
      const data=g.getImageData(0,0,w,h).data;
      if(!(data instanceof Uint8ClampedArray)||data.length!==w*h*4||data.byteOffset%4)return null;
      // Each label is painted on a solid background. Keep the originals if a
      // capture cannot establish exact opaque sRGB source texels.
      for(let i=3;i<data.length;i+=4)if(data[i]!==255)return null;
      return new Uint32Array(data.buffer,data.byteOffset,w*h);
    }catch{return null;}
  }
  for(const [first,...rest] of signs.values()){
    if(!fresh(first)||!rest.length)continue;
    const base=pixels(first);
    if(!base)continue;
    for(const map of rest){
      if(!fresh(map)||map.image?.width!==first.image.width||map.image?.height!==first.image.height||
        !fields.every(key=>map[key]===first[key])||!map.offset.equals(first.offset)||!map.repeat.equals(first.repeat)||
        !map.center.equals(first.center)||!map.matrix.equals(first.matrix))continue;
      const check=pixels(map);
      if(!check||check.length!==base.length)continue;
      let n=0;
      while(n<base.length&&base[n]===check[n])n++;
      if(n===base.length)map.source=first.source;
    }
  }
}

// The outdoor image is painted first and its depth is discarded. Only trim
// the outer rectangle of that draw where a real opaque room shell must paint
// over the whole pixel, including MSAA samples. Never shrink the viewport.
function southExteriorClip(v,materials){
  const {T,root,scene}=v,unit=v.materials.unit,position=unit.attributes.position,index=unit.index;
  if(unit.type!=='BoxGeometry'||position.count!==24||index?.count!==36)return null;
  const verticesVersion=position.version,indexVersion=index.version;
  if(!unit.boundingBox)unit.computeBoundingBox();
  const selected=[],instance=new T.Matrix4(),p=new T.Vector3(),previous=new T.Matrix4(),projection=new T.Matrix4();
  const {rubber,acoustic,enamel,rib}=materials;
  const {onBeforeRender,onAfterRender}=T.Object3D.prototype;
  const rectangle=()=>({x:0,y:0,z:0,w:0,copy(a){this.x=a.x;this.y=a.y;this.z=a.z;this.w=a.w;return this;}});
  const viewport=rectangle(),oldScissor=rectangle(),physicalScissor=rectangle(),nodes=[],checkedMaterials=new Set();
  root.updateWorldMatrix(true,true);
  root.traverse(mesh=>{
    if(!mesh.isInstancedMesh||mesh.geometry!==unit)return;
    const parent=mesh.parent,mat=mesh.material,join=parent.parent===root&&parent.name.endsWith('车贯通风挡');
    if(parent!==root&&!join)return; // never use a movable leaf or a cab door
    const boxes=[];
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,instance);instance.premultiply(mesh.matrixWorld);
      const e=instance.elements,w=e[0],h=e[5],d=e[10];
      if(w<=0||h<=0||d<=0||e[1]||e[2]||e[4]||e[6]||e[8]||e[9])continue;
      if(!(mat===rubber&&d>3.6&&w>1.2&&h>.06||mat===acoustic&&w>3&&d>19&&h>.15||
        mat===enamel&&(w<.19&&h>.39&&d>.65||w>1.09&&h>2.25&&d<.13)||
        join&&(mat===rib&&h>2&&d>3.6||mat===v.materials.shape&&w>1.27&&d>3.6&&h>.21)))continue;
      boxes.push(unit.boundingBox.clone().applyMatrix4(instance));
    }
    if(boxes.length)selected.push({mesh,parent,mat,boxes,count:mesh.count,
      geometryVersion:mesh.instanceMatrix.version,buffer:mesh.instanceMatrix,world:mesh.matrixWorld.clone(),
      sphere:mesh.boundingSphere?.clone(),materialVersion:mat.version,compile:mat.onBeforeCompile});
  });
  const boxes=selected.flatMap(o=>o.boxes);
  if(boxes.length!==128)return null; // only the surveyed, fixed six-coach shell
  const opaque=m=>m.isMeshStandardMaterial&&m.visible&&m.opacity===1&&!m.transparent&&m.depthWrite&&m.colorWrite&&m.depthTest&&
    m.depthFunc===3&&m.side===0&&m.blending===1&&!m.wireframe&&!m.alphaMap&&!m.alphaTest&&!m.alphaHash&&
    !m.alphaToCoverage&&!m.stencilWrite&&!m.polygonOffset&&
    !m.displacementMap&&!m.clippingPlanes?.length&&!m.envMap&&!m.transmission&&!m.map?.isRenderTargetTexture;
  function intact(camera){
    if(root.parent!==scene||!root.visible||scene.overrideMaterial||scene.environment||
      unit.attributes.position!==position||position.version!==verticesVersion||unit.index!==index||index.version!==indexVersion||
      unit.drawRange.start!==0||unit.drawRange.count!==Infinity||unit.morphAttributes.position?.length)return false;
    for(const fixed of selected){
      const {mesh,parent,mat}=fixed;
      if(mesh.parent!==parent||!parent.visible||parent!==root&&parent.parent!==root||!mesh.visible||!camera.layers.test(mesh.layers)||
        mesh.geometry!==unit||mesh.material!==mat||mesh.count!==fixed.count||mesh.instanceMatrix!==fixed.buffer||
        mesh.instanceMatrix.version!==fixed.geometryVersion||!mesh.boundingSphere||!fixed.sphere||
        !mesh.boundingSphere.equals(fixed.sphere)||mesh.onBeforeRender!==onBeforeRender||mesh.onAfterRender!==onAfterRender||
        mat.version!==fixed.materialVersion||mat.onBeforeCompile!==fixed.compile||!opaque(mat))return false;
      mesh.updateWorldMatrix(true,false);
      if(!mesh.matrixWorld.equals(fixed.world))return false;
    }
    return true;
  }
  function plainWorld(world,camera,preparedSky){
    const env=world.environment;
    if(world.overrideMaterial||world.onBeforeRender!==onBeforeRender||world.onAfterRender!==onAfterRender||
      env&&(env!==preparedSky||!env.isPMREMTexture||!env.isCubeTexture||!env.isRenderTargetTexture)||world.background?.isTexture)return false;
    function safeMap(o){return !o?.isRenderTargetTexture&&(!Array.isArray(o)||o.every(safeMap));}
    function check(m){
      if(!m||!m.visible||checkedMaterials.has(m))return true;
      if(m.transmission>0||m.envMap||!safeMap(m.map)||Object.keys(m).some(key=>key.endsWith('Map')&&!safeMap(m[key])))return false;
      if(m.uniforms&&Object.values(m.uniforms).some(q=>!safeMap(q?.value)))return false;
      checkedMaterials.add(m);return true;
    }
    nodes.push(world);
    try{
      for(let budget=16000;nodes.length&&budget>0;budget--){
        const o=nodes.pop();if(!o.visible)continue;
        if(o.material&&camera.layers.test(o.layers)){
          if(o.isReflector||o.isRefractor||o.isWater||o.onAfterRender!==onAfterRender||
            o.onBeforeRender!==onBeforeRender&&!(o.isSkinnedMesh&&o.parent?.userData?.mzPortrait)||
            !(Array.isArray(o.material)?o.material.every(check):check(o.material)))return false;
        }
        for(const child of o.children)nodes.push(child);
      }
      return !nodes.length;
    }finally{nodes.length=0;checkedMaterials.clear();}
  }
  function clipZ(poly,z,closer){
    const out=[];
    let a=poly.at(-1);
    if(!a)return out;
    for(const b of poly){
      const ia=closer?a.z>=z:a.z<=z,ib=closer?b.z>=z:b.z<=z;
      if(ia!==ib){const t=(z-a.z)/(b.z-a.z);out.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z});}
      if(ib)out.push(b);
      a=b;
    }
    return out;
  }
  function atRow(poly,y){
    let lo=Infinity,hi=-Infinity,a=poly.at(-1);
    for(const b of poly){
      if((a.y<y)!==(b.y<y)){
        const x=a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y);
        lo=Math.min(lo,x);hi=Math.max(hi,x);
      }
      a=b;
    }
    return [lo,hi];
  }
  function measure(camera,w,h){
    const axes=['x','y','z'],e=camera.matrixWorld.elements,view=camera.matrixWorldInverse,
      eye=p.set(e[12],e[13],e[14]).toArray(),guard=.25,rows=Array.from({length:h},()=>[]);
    const nearGuard=Math.max(.16,camera.near*Math.hypot(1,1/camera.projectionMatrix.elements[0],
      1/camera.projectionMatrix.elements[5])+.025);
    if(boxes.some(b=>b.distanceToPoint(p)<nearGuard))return null;
    for(const box of boxes)for(let a=0;a<3;a++){
      const j=(a+1)%3,k=(a+2)%3,x=axes[a],y=axes[j],z=axes[k];
      const face=eye[a]>box.max[x]+.002?box.max[x]:eye[a]<box.min[x]-.002?box.min[x]:null;
      if(face===null)continue;
      const corners=[[box.min[y],box.min[z]],[box.min[y],box.max[z]],
        [box.max[y],box.max[z]],[box.max[y],box.min[z]]].map(([b,c])=>{
        p[x]=face;p[y]=b;p[z]=c;p.applyMatrix4(view);return {x:p.x,y:p.y,z:p.z};
      });
      const poly=clipZ(clipZ(corners,-camera.near-.018,false),-camera.far+.018,true).map(q=>{
        p.set(q.x,q.y,q.z).applyMatrix4(camera.projectionMatrix);
        return {x:(p.x*.5+.5)*w,y:(p.y*.5+.5)*h};
      });
      if(poly.length<3)continue;
      const begin=Math.max(0,Math.ceil(Math.min(...poly.map(q=>q.y))+guard)),
        end=Math.min(h-1,Math.floor(Math.max(...poly.map(q=>q.y))-1-guard));
      for(let row=begin;row<=end;row++){
        const [l0,r0]=atRow(poly,row-guard),[l1,r1]=atRow(poly,row+1+guard);
        const lo=Math.max(l0,l1)+guard,hi=Math.min(r0,r1)-guard;
        if(hi>lo&&hi>0&&lo<w)rows[row].push([lo,hi]);
      }
    }
    let minX=w,minY=h,maxX=0,maxY=0;
    function retain(lo,hi,y){
      minX=Math.min(minX,Math.floor(lo));maxX=Math.max(maxX,Math.ceil(hi));
      minY=Math.min(minY,y);maxY=Math.max(maxY,y+1);
    }
    for(let y=0;y<h;y++){
      rows[y].sort((a,b)=>a[0]-b[0]);
      let x=0;
      for(const [lo,hi] of rows[y]){
        if(lo>x)retain(x,lo,y);
        x=Math.max(x,hi);if(x>=w)break;
      }
      if(x<w)retain(x,w,y);
    }
    if(minY===h)return [0,0,1,1]; // keep the world draw and its callbacks even when none of its pixels can be seen
    minX=Math.max(0,minX-2);minY=Math.max(0,minY-2);maxX=Math.min(w,maxX+2);maxY=Math.min(h,maxY+2);
    const width=maxX-minX,height=maxY-minY;
    return width*height<=w*h*.83?[minX,minY,width,height]:null;
  }
  let w0=0,h0=0,near0,far0,rect;
  return (renderer,camera,world,outside,draw,preparedSky)=>{
    if(!renderer.isWebGLRenderer||renderer.xr?.isPresenting||renderer.autoClear||renderer.getRenderTarget?.()!==null||
      renderer.getScissorTest?.()!==false||renderer.clippingPlanes?.length||
      renderer.capabilities?.logarithmicDepthBuffer||renderer.capabilities?.reversedDepthBuffer||
      renderer.shadowMap?.enabled&&(renderer.shadowMap.autoUpdate!==false||renderer.shadowMap.needsUpdate!==false)||
      camera!==v.camera||outside.viewport||camera.viewport||camera.reversedDepth||camera.view?.enabled||!outside.isPerspectiveCamera)return draw();
    const ratio=renderer.getPixelRatio?.(),gl=renderer.getContext?.();
    if((ratio!==.6&&ratio!==.8&&ratio!==1)||!renderer.state?.scissor||!gl||gl.isContextLost?.()!==false)return draw();
    const {width:w,height:h}=renderer.domElement;
    renderer.getCurrentViewport(viewport);
    if(w<64||h<64||w*h>1800000||gl.drawingBufferWidth!==w||gl.drawingBufferHeight!==h||
      viewport.x||viewport.y||viewport.z!==w||viewport.w!==h||!intact(camera))return draw();
    camera.updateMatrixWorld();
    if(w0!==w||h0!==h||near0!==camera.near||far0!==camera.far||!previous.equals(camera.matrixWorld)||!projection.equals(camera.projectionMatrix)){
      w0=w;h0=h;near0=camera.near;far0=camera.far;previous.copy(camera.matrixWorld);projection.copy(camera.projectionMatrix);
      rect=undefined;return draw(); // don't spend time proving a camera that just moved
    }
    if(rect===null||!plainWorld(world,outside,preparedSky))return draw();
    if(rect===undefined)rect=measure(camera,w,h);
    if(!rect)return draw();
    // Default target setScissor rounds each logical component after scaling;
    // default-target restoration floors it. Keep both on the same exact pixel.
    const logical=rect.map(n=>(n+.125)/ratio);
    if(!logical.every((q,i)=>Math.round(q*ratio)===rect[i]&&Math.floor(q*ratio)===rect[i]))return draw();
    let raw;
    try{
      if(gl.isEnabled(gl.SCISSOR_TEST)===false)raw=gl.getParameter(gl.SCISSOR_BOX);
    }catch{}
    if(!(raw instanceof Int32Array)||raw.length!==4||raw[2]<0||raw[3]<0)return draw();
    renderer.getScissor(oldScissor);
    const prior=[oldScissor.x,oldScissor.y,oldScissor.z,oldScissor.w];
    if(prior[2]<0||prior[3]<0||!prior.every(q=>Math.abs(q*ratio)<=0x7fffffff&&Math.round(q*ratio)===Math.floor(q*ratio)))return draw();
    physicalScissor.copy({x:raw[0],y:raw[1],z:raw[2],w:raw[3]});
    try{renderer.setScissor(...logical);renderer.setScissorTest(true);return draw();}
    finally{
      renderer.setScissorTest(false);
      renderer.setScissor(...prior);
      // A resize can leave a disabled GL scissor at the old pixel ratio.
      // Restore that physical box through Three's cache as well as the logical one.
      renderer.state.scissor(physicalScissor);
    }
  };
}

function coachFitout(v,index,materials,boardable,signs){
  const {T}=v,k=v.kit(),Z=carriage(index);
  const {steel,rubber,acoustic,cloth,carpet,enamel,rib,lamp,shadow}=materials;
  const box=(x,y,z,...args)=>k.box(x,y,Z+z,...args);
  const part=(mat,x,y,z,...args)=>k.finishBox(mat,x,y,Z+z,...args);
  const gray='#ebece4',frame='#a7b3b1';
  const cabinSeats=[],doors=[];
  part(rubber,0,-.068,-8.14,3.22,.136,19.80,'#9ea8a8');
  part(carpet,0,-.006,-7.11,3.20,.023,15.40,'#e3e6e9');
  for(const z of [-14.80,.59])part(steel,0,.006,z,2.99,.022,.031,'#b3bfbe');
  part(acoustic,0,2.40,-8.14,3.18,.16,19.80,'#e1e4dd');
  for(const side of [-1,1]){
    part(enamel,side*1.59,.43, -7.86,.10,.86,15.98,gray);
    part(enamel,side*1.56,2.114,-7.86,.16,.397,15.98,gray);
    part(steel,side*1.56,.858,-7.86,.14,.037,15.98,frame);
    for(const [x,z,w] of [[1.59,-17.73,.86],[1.59,-15.91,.78],[1.59,-.29,1.23],[1.59,1.01,1.42]]){
      part(enamel,side*x,1.15,z,.107,2.30,w,gray);
    }
    box(side*.397,.011,-7.86,.024,.012,15.8,'#a4a18b');
    for(let row=0;row<rows;row++){
      const z=first+row*pitch;
      box(side*1.60,1.377,z+pitch*.5,.104,.99,.17,'#c2ccc8');
      box(side*1.567,1.815,z,.145,.060,1.23,frame);
      box(side*1.558,.894,z,.167,.065,1.23,frame);
      const window=v.mesh(v.root,v.materials.panel,materials.glazing,'动车 · 夹胶车窗');
      window.position.set(side*1.630,1.355,Z+z);
      window.rotation.y=-side*half;window.scale.set(1.27,.89,1);
      part(steel,side*1.24,1.936,z,.61,.054,1.39,'#bcc7c2');
      box(side*.954,1.986,z,.049,.102,1.39,'#a2aeaa');
      part(lamp,side*.96,2.27,z,.104,.044,1.36,'#fff8ee');
      if(row%3===1){
        const color=['#5d6d76','#9d6154','#a2a69e'][(row+index+(side>0))%3];
        box(side*1.24,2.08,z-.14,.39,.21,.59,color,side*.055);
        box(side*.998,2.09,z-.14,.044,.037,.145,'#56646a');
      }
    }
    for(const move of [-1,1]){
      const leaf=new T.Group(),join=Z+coachDoor;v.root.add(leaf);
      leaf.name='动车 · 车门';leaf.position.z=join;
      const door=v.kit(leaf);
      door.finishBox(enamel,side*1.593,1.146,0,.105,2.26,.64,'#cbd5d0');
      door.box(side*1.533,1.49,0,.026,.58,.345,'#657f89');
      door.box(side*1.522,1.002,move*.142,.024,.062,.086,'#bba266');
      doors.push({leaf,move,join,opens:side<0&&boardable});
    }
    part(rib,side*1.44,.018,coachDoor,.36,.044,1.35,'#a5adb0');
    box(side*1.552,2.215,coachDoor,.083,.095,1.38,'#657d82');
    for(const u of [-.68,.68])box(side*1.552,1.12,coachDoor+u,.084,2.24,.086,'#849c9c');
  }
  for(const z of compartmentEnds){
    for(const side of [-1,1])part(enamel,side*bulkhead.x,bulkhead.y,z,bulkhead.w,bulkhead.h,bulkhead.d,'#d6dcd3');
    box(0,2.196,z,.84,.179,.173,'#9aacab');
  }
  const padding=paddedSeat(T);
  for(let row=0;row<rows;row++){
    const z=first+row*pitch,tint=row%3?'#e9ecec':'#ccdbe2';
    for(const [x,letter] of seats){
      k.part(padding,cloth,x,.493,Z+z,.381,.145,.485,tint);
      k.part(padding,cloth,x,.869,Z+z-.229,.383,.723,.183,tint,0,-.11);
      k.part(padding,enamel,x,1.150,Z+z-.213,.318,.156,.187,index?'#d0dadb':'#e2dfd0',0,-.11);
      part(enamel,x,.864,z-.336,.284,.243,.030,'#c3cecd',0,-.11);
      box(x,.987,z-.359,.061,.016,.031,'#7d898c');
      box(x,.679,z-.342,.266,.146,.038,'#597079',0,-.11);
      box(x+.018,.245,z-.10,.093,.324,.356,'#688086');
      box(x-.185,.63,z,.025,.034,.395,'#929b95');
      if(letter==='C'||letter==='D')box(x+Math.sign(-x)*.178,.646,z-.029,.032,.041,.39,'#9baaa7');
      cabinSeats.push({x,z:Z+z,letter,car:index,row});
    }
    k.plant(shadow, .92,.003,Z+z,1.16,.82,1,'#fff',0,-half);
    k.plant(shadow,-.98,.003,Z+z,1.30,.82,1,'#fff',0,-half);
    const x=.24;
    k.face(x,2.167,Z+z+.24,.39,.105,(g,w,h)=>cabinArt(g,w,h,number(row),'座','#617477'),Math.PI,true,128);
    fixedSign(signs,'row:'+row,v.root);
  }
  part(enamel,1.18,1.13,-17.49,.69,2.23,.14,'#b6c8c4');
  box(1.22,1.19,-17.397,.065,.043,.045,'#6c7f83');
  k.face(1.18,1.60,Z-17.396,.48,.161,(g,w,h)=>cabinArt(g,w,h,'洗手间','WC'),0,true,224);
  fixedSign(signs,'washroom',v.root);
  box(1.24,.71,-15.58,.56,1.39,.40,'#a6b3b3');
  box(1.24,.911,-15.364,.405,.283,.062,'#425960');
  k.face(1.24,1.278,Z-15.355,.44,.13,(g,w,h)=>cabinArt(g,w,h,'饮水',''),0,true,192);
  fixedSign(signs,'water',v.root);
  for(const side of [-1,1]){
    box(side*.58,1.49,coachDoor-.71,.09,.31,.079,'#b99c60');
    part(lamp,side*.83,2.27,coachDoor,.62,.055,.25,'#fff7df');
  }
  const paint=k.face(0,2.082,Z+1.59,.84,.21,(g,w,h)=>cabinArt(g,w,h,number(index)+' 车',v.platform??'12A'),Math.PI,true,384);
  return {doors,seats:cabinSeats,paint};
}

function gangway(v,rib,rubber,index,named){
  const root=named?new v.T.Group():v.root,centre=passage;
  if(named){
    root.name='动车 · '+number(index)+'–'+number(index+1)+' 车贯通风挡';
    v.root.add(root);root.position.z=carriage(index);
  }
  const k=v.kit(root);
  k.finishBox(rubber,0,-.034,centre,1.21,.068,2*passageHalf,'#a1adad');
  k.box(0,2.25,centre,1.28,.22,2*passageHalf,'#758487');
  for(const side of [-1,1]){
    k.finishBox(rib,side*.669,1.09,centre,.135,2.18,3.74,'#9ba7a7');
    for(let z=-21.50;z<-18.25;z+=.20)k.box(side*.602,1.07,z,.039,2.15,.052,'#738185');
  }
  k.finishBox(interiorLight(v.T),0,2.135,centre,.29,.046,2.86,'#fff8e5');
}

function staffDoor(v,index,front,materials,signs){
  const root=new v.T.Group(),s=front?-1:1,z=carriage(index)+(front?1.785:-18.04);
  root.name='动车 · '+(front?'前':'后')+'端驾驶室门（暂未开放）';v.root.add(root);
  const k=v.kit(root);
  k.finishBox(materials.enamel,0,1.105,z,.878,2.21,.124,'#c2cdca');
  for(const x of [-.427,.427])k.finishBox(materials.steel,x,1.105,z+s*.071,.029,2.21,.044,'#6e8586');
  k.box(0,1.64,z+s*.066,.303,.348,.029,'#54727a');
  k.box(.314,1.03,z+s*.081,.106,.029,.054,'#698481');
  k.face(0,1.31,z+s*.072,.60,.176,
    (g,w,h)=>cabinArt(g,w,h,'驾驶室','暂未开放','#43616c'),front?Math.PI:0,true,384);
  fixedSign(signs,'staff',root);
}

export function railCabin(T,kit,entry,makePerson,audio,viewWindow,{fullSouth=false}={}){
  const v=venueScene(T,kit,entry,0xc4d3db);
  const platform=viewWindow.platform??'12A',label=viewWindow.label??'动车',origin=viewWindow.origin??'合肥南站';
  const phase=t=>viewWindow.phase?.(t)??railRidePhase(t,viewWindow.limit);
  v.scene.background=null;v.sky.intensity=1.62;v.key.intensity=1.42;
  const cars=fullSouth?southRideCoaches:railCoaches,boardable=fullSouth?southBoardingCars:cars,signs=fullSouth?new Map():null;
  if(fullSouth){v.camera.far=157;v.camera.updateProjectionMatrix();}
  const shade=venueContactShadow(v);
  const materials={
    steel:interiorFinish(T,'steel'),rubber:interiorFinish(T,'rubberDeck'),acoustic:interiorFinish(T,'acoustic'),
    cloth:interiorFinish(T,'coachMoquette'),carpet:interiorFinish(T,'coachCarpet'),
    enamel:interiorFinish(T,'powderCoat'),rib:interiorFinish(T,'ribbedMetal'),
    lamp:interiorLight(T),glazing:v.glass(0xb7c9cf),shadow:shade,
  };
  v.platform=platform;
  const coaches=Array.from({length:cars},(_,i)=>coachFitout(v,i,materials,i<boardable,signs));
  for(let i=0;i<cars-1;i++)gangway(v,materials.rib,materials.rubber,i,fullSouth);
  if(fullSouth){staffDoor(v,0,true,materials,signs);staffDoor(v,cars-1,false,materials,signs);}
  const chairs=coaches.flatMap(c=>c.seats),ctx={T,materials:kit,seated:makePerson};
  const crowd=chairs.filter((s,i)=>i%9===4||i%13===7).map((seat,i)=>{
    const person=actor(ctx,v.root,i%4);
    person.group.name='动车 · '+seatName(seat)+' 旅客';
    seat.occupied=true;
    return {seat,person,slot:i};
  });
  const bounds=[-1.58,carriage(cars-1)-18.01,1.58,1.80],doors=coaches.flatMap(c=>c.doors);
  const pCase=(x,z)=>coaches.some((_,i)=>inRect(x,z,[-1.34,carriage(i)-17.90,1.34,carriage(i)-15.20],.07));
  const walker=venueWalker(v,[-.9,coachDoor,half],(x,z)=>{
    return pCase(x,z)||inRect(x,z,bounds,.142)&&Math.abs(x)<=.408?0:null;
  }),p=walker.p;
  const zones=coaches.map((_,i)=>[-1.46,carriage(i)-17.98,1.46,carriage(i)+1.75,
    i%2?'#68818d':'#526d7d',number(i)+' 车']);
  const boardingMarks=Array.from({length:boardable},(_,i)=>[-1.34,carriage(i)+coachDoor,'#e9bd74']);
  let time=0,ride=phase(time),boardedAt=0,seat=null,screen='',prevDoor=0;
  const atDoor=()=>coaches.findIndex((_,i)=>p.x<-.49&&Math.abs(p.z-(carriage(i)+coachDoor))<.93);
  const currentCoach=()=>vehicleNumber(p.z,cars);
  const atStaffDoor=()=>fullSouth&&Math.abs(p.x)<.47&&(p.z>.49||p.z<carriage(cars-1)-16.79);
  const windowFrame=()=>southPassengerFrame(viewWindow.pose,ride.run,p.z,cars);
  function nearSeat(){
    const side=Math.sign(Math.sin(p.yaw)),chooseWindow=Math.abs(Math.sin(p.yaw))>.55;
    const available=chairs.filter(c=>!c.occupied&&Math.abs(p.z-c.z)<.70&&(!chooseWindow||Math.sign(c.x)===side));
    return available.sort((a,b)=>(Math.abs(a.z-p.z)-Math.abs(b.z-p.z))*3+
      (Math.abs(a.x-p.x)-Math.abs(b.x-p.x))*(chooseWindow?-1:1))[0];
  }
  function stand(){
    walker.place(0,p.z,p.yaw,p.pitch);seat=null;
  }
  function use(notify){
    if(seat){stand();return;}
    if(atStaffDoor()){notify('司机室暂未开放','可在六节车厢内走动，像平时一样乘车。');return;}
    const car=atDoor();
    if(car>=0){
      if(car>=boardable){notify('本车门不办理上下车','请从 01 或 02 车进出 12A 站台。');return;}
      if(ride.door>.84&&(ride.arrived||time<46.8))return car;
      notify('车门锁定',ride.arrived?'正在开门，请稍等。':'列车回到 '+platform+' 站台后开门。');
      return;
    }
    const free=nearSeat();
    if(free){
      seat=free;
      const side=Math.sign(free.x);
      walker.place(free.x-side*.20,free.z+.077,side*(half-.16),-.09,0,true);
    }
  }
  v.finish();
  if(signs)shareFixedSigns(signs);
  const seatsInView=fullSouth?southSeatVisibility(v,cars,paddedSeat(T),materials.cloth,materials.enamel):null;
  const drawPassengers=fullSouth?southPassengerDraw(v,crowd,materials.enamel,materials.glazing,boardable):null;
  const trimOutside=fullSouth?southExteriorClip(v,materials):null;
  const transportView=vehicleCamera(T,'列车',24,.88);
  return {use,transportView,orbit(...args){(transportView.external?transportView:walker).orbit(...args);},dispose:v.dispose,
    board(car,start){
      time=boardedAt=start;seat=null;transportView.external=false;transportView.forward=false;prevDoor=0;
      ride=phase(time);
      walker.place(-.558,carriage(car)+coachDoor,.18,-.11);
    },
    get position(){return walker.position;},
    get windowPose(){return fullSouth&&!transportView.external?windowFrame().eye:viewWindow.pose(ride.run);},
    get compassYaw(){return p.yaw+this.windowPose.yaw;},
    get status(){return {time,seat:seat?seatName(seat):null,car:currentCoach(),...(fullSouth?{coaches:cars}:{}),...ride};},
    get prompt(){
      if(seat)return '起身';
      if(atStaffDoor())return '查看驾驶室门';
      const car=atDoor();
      if(car>=boardable)return '从 01 或 02 车上下车';
      if(car>=0)return ride.door>.84&&(ride.arrived||time<46.8)?'下车到 '+platform+' 站台':'查看车门状态';
      const open=nearSeat();
      return open?'入座 '+seatName(open):'';
    },
    get mode(){return label+' · '+number(currentCoach())+' 车'+(ride.speed>1?' · '+Math.round(ride.speed*3.6)+' km/h':'');},
    get detail(){return ride.phase+(transportView.forward?' · 线路前视，拖动环顾':seat?' · '+seatName(seat):
      fullSouth?' · 六节可走动，从 01 或 02 车下车 · V 切换视角':' · 可走动换座，V 切换车外和线路前视');},
    get sound(){return {kind:'rail',speed:ride.speed};},
    frame(renderer,aspect,keys,dt,t){
      time+=dt;ride=phase(time);
      if((prevDoor>.64&&ride.door<.64)||(prevDoor<.28&&ride.door>.28&&ride.arrived))audio.playDoorChime();
      prevDoor=ride.door;
      if(transportView.external)return transportView.render(viewWindow,renderer,aspect,ride.run,t,ride.door);
      if(seat&&(keys.has('KeyW')||keys.has('ArrowUp')))stand();
      walker.step(keys,dt);
      for(const door of doors)door.leaf.position.z=door.join+door.move*(.319+(door.opens?ride.door*.66:0));
      const text=ride.phase+'/'+Math.round(ride.speed*3.6);
      if(text!==screen){
        screen=text;
        coaches.forEach(({paint},i)=>paint((g,w,h)=>cabinArt(g,w,h,ride.phase,ride.speed>1?Math.round(ride.speed*3.6)+' km/h':number(i)+' 车')));
      }
      const cullSeated=fullSouth&&Math.abs(p.pitch)<.75,fx=cullSeated?Math.sin(p.yaw):0,fz=cullSeated?Math.cos(p.yaw):0;
      for(const {seat:spot,person,slot} of crowd){
        const start=carriage(spot.car)+coachDoor;
        const entry=spot.car<boardable&&slot%4===0&&boardedAt<42&&time<47;
        const leave=spot.car<boardable&&ride.arrived&&slot%4===0;
        if(entry||leave){
          const k=entry?clamp01((time-boardedAt-slot*.17)/4.9):1-clamp01((time-118-slot*.14)/5.6);
          const moving=k>0&&k<1;
          person.group.visible=leave?k>0:time>=boardedAt+slot*.17;
          if(!person.group.visible)continue;
          const x=k<.81?mixPath(-1.35,0,k/.22):mixPath(0,spot.x,(k-.81)/.19);
          const z=mixPath(start,spot.z,clamp01((k-.22)/.59));
          if(moving)walk(person,t,x,0,z,entry?0:Math.PI,.59);
          else if(k===1)seatActor(person,t,spot.x,spot.z,.01,.55-person.rig.thighL.position.y);
          else walk(person,t,x,0,z,half,0);
        }else {
          // Keep everyone in the seat plan; don't update a seated rig well
          // behind the camera when it cannot contribute to this view.
          const behind=(spot.x-p.x)*fx+(spot.z-p.z)*fz<-18;
          person.group.visible=!behind;
          if(!behind)seatActor(person,t,spot.x,spot.z,0,.55-person.rig.thighL.position.y);
        }
      }
      walker.look(renderer,aspect,dt,(gpu,camera)=>{
        camera.rotateZ(Math.sin(t*6.1)*.0022*clamp01(ride.speed/15));
        const auto=gpu.autoClear;
        try{
          gpu.autoClear=false;
          gpu.clear();
          const crop=trimOutside&&ride.run===0&&ride.speed===0&&(ride.door===0||ride.door===1)?trimOutside:undefined;
          viewWindow.render(gpu,camera,ride.run,t,undefined,fullSouth?windowFrame().anchor:undefined,crop);
          gpu.clearDepth();
          seatsInView?.(camera);
          if(drawPassengers)drawPassengers(gpu,camera);
          else gpu.render(v.scene,camera);
        }finally{gpu.autoClear=auto;}
      });
    },
    drawMap(g){venueMap(g,p,zones,bounds,label+' · '+origin+'往返',boardingMarks);},
  };
}

const mixPath=(a,b,k)=>a+(b-a)*clamp01(k);
