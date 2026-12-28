// Fixed bin body and independent lid, in the caller’s local frame. Site-specific
// mouths, badges, slab, collision and gameplay stay with their original owner.
export function binBodyAndLid(box,u,v,{body,lid},bodyPaint,lidPaint){
  box(u,body.y,v,body.w,body.h,body.d,bodyPaint);
  box(u,lid.y,v,lid.w,lid.h,lid.d,lidPaint);
}

// Street-style round safety bollard: shaft and raised reflector only.
// The site chooses its existing proportions, colours, placement and collision.
const streetBollard={shaft:[.59,.14,.93],band:[.91,.15,.15]};
export function reflectiveBollard(cyl,x,z,bodyPaint,bandPaint,profile=streetBollard){
  const [y,w,h]=profile.shaft,[Y,W,H]=profile.band;
  cyl(x,y,z,w,h,w,bodyPaint);
  cyl(x,Y,z,W,H,W,bandPaint);
}

// Original static park lamp silhouettes. The shaft/base/hood/lens stay in
// the site's instanced landmark batch. The matching light-site descriptor only
// reports the old virtual light anchor to streetLighting (no dynamic housing).
// The anchor intentionally samples the ground at the shaft, not the offset lens.
// The regional park decoration is deliberately not a dynamic light site.
// Retain its authored height, three parts and lens-before-cap draw order.
const regionalPathLamp=h=>({shaft:[h*.5,.13,h,'#283e50'],
  hood:[h+.34,.72,.13,.72,'#283e50'],lens:[h,.49,.54,.45,'#ffe5ad'],lensFirst:true});
const pathLampProfiles={
  feicui:{shaft:[1.73,.087,3.45,'#4c6054'],hood:[3.56,.44,.11,.33,'#4e6155'],
    lens:[3.46,.31,.066,.23,'#ead9ab'],light:3.46},
  nanyan:{shaft:[1.94,.092,3.86,'#536962'],foot:[.13,.265,.26,'#9ea496'],
    hood:[3.88,.207,.13,.42,'#68807a'],lens:[3.807,.176,.024,.33,'#e9dfa9'],light:3.807},
  northAccess:{shaft:[2.23,.092,4.4,'#627478'],hood:[4.407,.23,.10,.55,'#61757a'],hoodBack:.18,
    lens:[4.347,.156,.021,.35,'#f1e4b9'],lensBack:.27,light:4.35,lightBack:.27},
  luogang:{shaft:[1.94,.093,3.87,'#556962'],hood:[3.86,.46,.11,.27,'#667975'],
    lens:[3.81,.39,.022,.21,'#e9dcb6'],light:3.81},
  regionalLow:regionalPathLamp(3.6),regionalHigh:regionalPathLamp(4.65)
};
export function pathLamp(k,x,z,profile,hoodTint){
  const p=pathLampProfiles[profile],[y,w,h,color]=p.shaft;
  k.cyl(x,y,z,w,h,w,color);
  if(p.foot){const [y,w,h,color]=p.foot;k.cyl(x,y,z,w,h,w,color);}
  const [Y,W,H,D,hood]=p.hood,[yy,ww,hh,dd,lens]=p.lens;
  if(p.lensFirst){
    k.box(x,yy,z,ww,hh,dd,lens);
    k.box(x,Y,z,W,H,D,hoodTint??hood);
  }else{
    k.box(x,Y,p.hoodBack?z-p.hoodBack:z,W,H,D,hood);
    k.box(x,yy,p.lensBack?z-p.lensBack:z,ww,hh,dd,lens);
  }
}
export function pathLampSite(x,z,ground,profile){
  const p=pathLampProfiles[profile];
  if(p.lensFirst)throw new TypeError('Decorative path lamp has no light site');
  return {x,z:p.lightBack?z-p.lightBack:z,y:ground(x,z)+p.light,kind:'path'};
}

// Perforated public seating: the existing three silhouettes share the seat
// and back-panel row emitter, but retain their material, braces, pitch and
// original ordering. Shade, seat registration, collision and F stay with the
// station/transfer owner (and ordinary wooden benches remain separate).
const perforatedSeatProfiles={
  hall:{half:2,step:.78,pan:[.446,.75,.118,.59],back:[.784,.745,.678,.095]},
  metro:{half:1,step:.61,pan:[.49,.54,.072,.46],back:[.73,.54,.42,.066],
    panPaint:'#c2cbc6',backPaint:'#c3cfc7',backOffset:-.21,pitch:-.09},
  p4:{half:2,step:.46,pan:[.59,.445,.076,.44],back:[.831,.445,.447,.063],
    panPaint:'#c7d1d1',backPaint:'#bfced2',backOffset:-2.868-(-2.68),pitch:-.10}
};
export function perforatedSeatRow(k,{profile,x,y=0,z,seat,chrome,angle=0,tint,frame,onSeat}){
  const p=perforatedSeatProfiles[profile],hall=profile==='hall',p4=profile==='p4';
  const dir=hall?Math.cos(angle):1;
  if(hall)k.box(x,y+.298,z,4.15,.11,.27,frame);
  if(p4){
    for(const side of [-1,1]){
      const leg=x+side*.87;
      k.finishBox(chrome,leg,y+.325,z,.094,.41,.148,'#899499');
      k.finishBox(chrome,leg,y+.143,z,.133,.047,.436,'#abb6b8');
    }
    k.finishBox(chrome,x,y+.50,z,2.30,.10,.10,'#697984');
  }
  const [py,pw,ph,pd]=p.pan,[by,bw,bh,bd]=p.back;
  const backZ=hall?z-dir*.28:z+p.backOffset,pitch=hall?-dir*.106:p.pitch;
  for(let i=-p.half;i<=p.half;i++){
    const u=x+i*p.step;
    k.finishBox(seat,u,y+py,z,pw,ph,pd,hall?tint:p.panPaint);
    k.finishBox(seat,u,y+by,backZ,bw,bh,bd,hall?tint:p.backPaint,0,pitch);
    if(hall)k.box(u-.37,y+.64,z,.043,.054,.56,frame);
    if(p4)k.finishBox(chrome,u,y+.580,z+(-2.464-(-2.68)),.442,.035,.024,'#6b858e');
    onSeat?.(u);
  }
  if(hall)for(const u of [-1.43,1.43])k.box(x+u,y+.174,z,.24,.35,.67,frame);
  if(profile==='metro'){
    k.box(x,y+.37,z,1.85,.08,.10,'#677571');
    for(const d of [-.64,.64])k.box(x+d,y+.19,z,.12,.36,.31,'#68756f');
  }
}

// Ordered wood bench end frames. Keep each owner's local axes, original
// silhouette, exact width arithmetic and before/after slat placement.
const benchFrameProfiles={
  parkBefore:{sides:[-.37,.37],along:(side,w)=>side*w,rows:[
    [.37,0,.115,.48,.48,'#535852'],[.62,-.22,.08,.82,.076,'#535852']]},
  parkAfter:{sides:[-1,1],along:(side,w)=>side*w*.46,rows:[
    [.72,0,.047,.23,.047,'#565b52'],[.82,0,.06,.045,.4,'#6e7267']]},
  communityAfter:{sides:[-.86,.86],along:side=>side,rows:[
    [.426,-.20,.072,.46,.066],[.426,.20,.072,.46,.066],
    [.235,0,.12,.066,.58],[.825,0,.064,.054,.55],[.74,.22,.055,.20,.05]]}
};
export function benchFrame(box,profile,w,paint){
  const {sides,along,rows}=benchFrameProfiles[profile];
  for(const side of sides){
    const u=along(side,w);
    for(const [y,v,width,height,depth,color] of rows)box(u,y,v,width,height,depth,color??paint);
  }
}

// Slats only; legs, armrests, collision, materials and batching stay with the owner.
const parkBenchSlats={
  seat:{count:5,y:.595,z:-.20,step:.109,h:.062,d:.093},
  back:{count:3,y:.78,z:-.24,step:.11,h:.086,d:.06}
};
const seatTones=['#af8662','#9b7256'],backTones=['#b08865','#9c7151'];
export function benchSlats(box,x,z,w,{seat,back},seats,backs=seats){
  for(let i=0;i<seat.count;i++)box(x,seat.y,z+seat.z+i*seat.step,w,seat.h,seat.d,seats[i%seats.length]);
  for(let i=0;i<back.count;i++){
    const v=back.stepZ===undefined?z+back.z:z+back.z+i*back.stepZ;
    if(back.angles)box(x,back.y+i*back.step,v,w,back.h,back.d,backs[i%backs.length],...back.angles);
    else box(x,back.y+i*back.step,v,w,back.h,back.d,backs[i%backs.length]);
  }
}

// Local endpoints become a cylinder pose (yaw, then pitch). The caller owns
// geometry, tessellation, material, ground height, batching and collision.
export function rodBetween(cyl,x,y,z,X,Y,Z,width,color){
  const dx=X-x,dy=Y-y,dz=Z-z,len=Math.hypot(dx,dy,dz);
  cyl((x+X)/2,(y+Y)/2,(z+Z)/2,width,len,width,color,Math.atan2(dx,dz),Math.acos(dy/len));
}

// Static pieces of one location share geometry and materials. Keep the furniture in local metres.
// A completed, never-repainted CanvasTexture can share an existing Source
// only after a fresh paint proves identical, opaque sRGB texels and sampling.
// Do not retain readbacks, and never retarget an already exposed texture.
const fixedPaintSampling=['mapping','channel','wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy',
  'internalFormat','format','type','normalized','generateMipmaps','mipmapsAutoUpdate','premultiplyAlpha','flipY',
  'unpackAlignment','colorSpace','matrixAutoUpdate','rotation','compareFunction'];
const freshFixedPaint=map=>map?.isCanvasTexture&&(map.source?.isTextureSource===true||map.source?.isSource===true)&&map.version===1&&map.source.version===1&&
  map.source.dataReady&&!map.onUpdate&&!map.mipmaps.length;
function fixedPaintPixels(map){
  const image=map.image,{width:w,height:h}=image,g=image.getContext('2d');
  if(!w||!h)return null;
  const space=g.getContextAttributes?.()?.colorSpace;
  if(space&&space!=='srgb')return null;
  const data=g.getImageData(0,0,w,h).data;
  if(!(data instanceof Uint8ClampedArray)||data.length!==w*h*4||data.byteOffset%4)return null;
  for(let i=3;i<data.length;i+=4)if(data[i]!==255)return null;
  return new Uint32Array(data.buffer,data.byteOffset,w*h);
}
export function matchFixedPaint(owner,key,map){
  try{
    if(!freshFixedPaint(map))return;
    const first=owner.get(key);
    if(!freshFixedPaint(first)){owner.set(key,map);return;}
    if(first.source===map.source||map.image.width!==first.image.width||map.image.height!==first.image.height||
      !fixedPaintSampling.every(field=>map[field]===first[field])||!map.offset.equals(first.offset)||
      !map.repeat.equals(first.repeat)||!map.center.equals(first.center)||!map.matrix.equals(first.matrix))return;
    const a=fixedPaintPixels(first),b=fixedPaintPixels(map);
    if(!a||!b||a.length!==b.length)return;
    let i=0;while(i<a.length&&a[i]===b[i])i++;
    if(i===a.length)map.source=first.source;
  }catch{/* No readback proof: retain the newly painted independent source. */}
}

// Contiguous Float32 staging is valid only for the fixed internal renderer:
// its original setMatrixAt copies each Number into a Float32 instance array.
// Keep arbitrary other namespaces and non-Number inputs on the old clone path.
const landmarkMatrixStagingKey=Symbol.for('mz.landmark.matrix-staging');
const maxLandmarkStagedFloats=1<<24;
// Same internal-renderer capability gate for both landmark and street owners.
export function landmarkMatrixStaging(T,pose){
  const token=T[landmarkMatrixStagingKey];
  return token?.owner===T&&token.mesh===T.InstancedMesh&&typeof token.copy==='function'&&
    token.copy===T.InstancedMesh?.prototype?.setMatrixAt&&token.matrix===pose.matrix.constructor&&
    token.color===T.Color&&Array.isArray(pose.matrix.elements)&&pose.matrix.elements.length===16;
}
export function stageLandmarkMatrix(batch,matrix,color){
  const at=batch.colors.length*16, values=matrix.elements;
  let numeric=values.length===16;
  for(let i=0;numeric&&i<16;i++)numeric=typeof values[i]==='number';
  if(numeric&&!batch.capacityBlocked&&at+16<=maxLandmarkStagedFloats){
    if(!batch.matrices||batch.matrices.length<at+16){
      let capacity=Math.max(16,batch.matrices?.length??0);
      while(capacity<at+16)capacity*=2;
      try{
        const next=new Float32Array(capacity);
        if(batch.matrices)next.set(batch.matrices);
        batch.matrices=next;
      }catch(error){
        if(!(error instanceof RangeError))throw error;
        batch.capacityBlocked=true;
      }
    }
    if(batch.matrices&&batch.matrices.length>=at+16){
      batch.matrices.set(values,at);
      batch.colors.push(color);
      return;
    }
  }
  // Preserve the original Matrix4 and deferred coercion for unusual values
  // and for any row that cannot be staged. Do not disturb the row order.
  const clone=matrix.clone();
  (batch.legacy??=new Map()).set(batch.colors.length,clone);
  batch.colors.push(color);
}
// Only the owner's color conversion differs. Keep deferred legacy matrix
// coercion and color application interleaved in the original row order.
export function finishLandmarkMatrix(mesh,matrices,colors,legacy,makeColor){
  if(matrices)mesh.instanceMatrix.array.set(matrices.subarray(0,Math.min(matrices.length,colors.length*16)));
  if(legacy)colors.forEach((color,i)=>{
    const matrix=legacy.get(i);if(matrix)mesh.setMatrixAt(i,matrix);
    mesh.setColorAt(i,makeColor(color));
  });
  else colors.forEach((color,i)=>mesh.setColorAt(i,makeColor(color)));
}
export function landmarkKit(T, materials, root, floor, addBarrier = () => {}) {
  const batches = new Map(), pose = new T.Object3D();
  const staged=landmarkMatrixStaging(T,pose);
  const m = materials;
  function item(geometry, material, x, y, z, w, h, d, color, yaw=0, pitch=0, roll=0) {
    const key = geometry.id + '/' + material.id;
    if (!batches.has(key)) batches.set(key, staged
      ? {geometry,material,matrices:null,colors:[],legacy:null,capacityBlocked:false}
      : {geometry,material,parts:[]});
    pose.position.set(x, floor(x,z)+y, z);
    pose.rotation.set(pitch,yaw,roll,'YXZ'); pose.scale.set(w,h,d); pose.updateMatrix();
    const batch=batches.get(key);
    if(staged)stageLandmarkMatrix(batch,pose.matrix,color);
    else batch.parts.push([pose.matrix.clone(),color]);
  }
  const box=(...v)=>item(m.unit,m.shape,...v), cyl=(...v)=>item(m.round,m.shape,...v);
  const finishBox=(material,...parts)=>item(m.unit,material,...parts);
  const ball=(...v)=>item(m.ball,m.shape,...v);
  function rod(x,y,z,X,Y,Z,width,color) {
    rodBetween(cyl,x,y,z,X,Y,Z,width,color);
  }
  const printHeight=(w,h,resolution)=>Math.max(128,Math.round(resolution*h/w));
  function paintFace(draw,width,height,lit,source){
    const canvas=source?.data??document.createElement('canvas');
    if(!source){canvas.width=width;canvas.height=height;}
    const ctx=canvas.getContext('2d');if(!source)draw(ctx,canvas.width,canvas.height);
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
    // An existing completed source is immutable. Keep the new texture's UUID,
    // sampler, transform and independent disposal, without dirtying the source.
    if(source)texture.source=source;
    const mat=lit?new T.MeshBasicMaterial({map:texture,toneMapped:false}):new T.MeshStandardMaterial({map:texture,roughness:.76});
    return {mat,ctx,canvas,texture};
  }
  function placeFace(mat,x,y,z,w,h,angle){
    const panel=new T.Mesh(m.panel,mat);panel.scale.set(w,h,1);
    panel.position.set(x,floor(x,z)+y,z);panel.rotation.y=angle;root.add(panel);
  }
  // Modern renderer sources are accepted only when this kit authored an
  // explicitly immutable face. Ordinary repaintable faces never enter this set.
  let fixedFaceSources;
  function face(x,y,z,w,h,draw,angle=0,lit=false,resolution=768,captureStaticSource=false) {
    const {mat,ctx,canvas,texture}=paintFace(draw,resolution,printHeight(w,h,resolution),lit);
    placeFace(mat,x,y,z,w,h,angle);
    if(captureStaticSource===true){
      const source=texture.source;
      if(texture.isCanvasTexture&&source?.isTextureSource===true&&texture.version===1&&
        source.version===1&&source.dataReady&&source.data===canvas&&
        canvas.width===resolution&&canvas.height===printHeight(w,h,resolution)){
        fixedFaceSources??=new WeakSet();
        fixedFaceSources.add(source);
      }
      return; // An explicitly immutable face has no repaint handle.
    }
    return function repaint(next){next(ctx,canvas.width,canvas.height);texture.needsUpdate=true;};
  }
  // The caller owns both this small cache and every template that uses it.
  // Draw in the original sequence (including late font changes). Only this
  // new, unexposed texture may adopt the proved source; no repaint handle.
  function matchingStaticFace(owner,signature,x,y,z,w,h,draw,angle=0,lit=false,resolution=768){
    const height=printHeight(w,h,resolution);
    const {mat,texture}=paintFace(draw,resolution,height,lit);
    const key=JSON.stringify([signature,resolution,height,lit]);
    matchFixedPaint(owner,key,texture);
    placeFace(mat,x,y,z,w,h,angle);
  }
  // A caller that has already validated a fixed source can place another
  // distinct texture/material/mesh without a canvas draw or repaint handle.
  // The ordinary callback-based face() path remains independent.
  function staticFaceFromSource(x,y,z,w,h,source,angle=0,lit=false,resolution=768){
    const height=printHeight(w,h,resolution);
    // r187 renamed the marker. Modern sources need same-kit provenance;
    // retain the existing legacy marker contract for the vendored r185 path.
    if(!(source?.isTextureSource===true?fixedFaceSources?.has(source):source?.isSource)||
      source.version!==1||!source.dataReady||typeof source.data?.getContext!=='function'||
      source.data.width!==resolution||source.data.height!==height)return false;
    const {mat}=paintFace(null,resolution,height,lit,source);
    placeFace(mat,x,y,z,w,h,angle);
    return true;
  }
  // Only fixed, authored printBoard text; no callback, photo, repaint or global cache.
  // Each placement stays a separate mesh. Its peers have the same owner/lifetime.
  let fixedPrints;
  function staticBoard(x,y,z,w,h,{tag,title,sub='',color='#284e48',accent='#d6b682',art},angle=0,lit=false,resolution=768){
    if(art!=null||![tag,title,sub,color,accent].every(v=>typeof v==='string'))
      throw new TypeError('Use face() for non-text board artwork');
    const height=printHeight(w,h,resolution);
    const key=JSON.stringify([tag,title,sub,color,accent,resolution,height,lit]);
    fixedPrints??=new Map();
    let mat=fixedPrints.get(key);
    if(!mat){
      mat=paintFace(printBoard({tag,title,sub,color,accent}),resolution,height,lit).mat;
      fixedPrints.set(key,mat);
    }
    placeFace(mat,x,y,z,w,h,angle);
  }
  // Fixed hub signs share a completed panel bitmap only within this build.
  // No callback/repaint, separate Texture/material/mesh and no global cache.
  let fixedTransitSources;
  function staticTransitPanel(x,y,z,w,h,{title,sub='',bg='#283e50',accent='#ffc758',art},angle=0,lit=false,resolution=768){
    if(art!=null||![title,sub,bg,accent].every(v=>typeof v==='string'))throw new TypeError('Use face() for custom panel artwork');
    const height=printHeight(w,h,resolution),key=JSON.stringify([title,sub,bg,accent,resolution,height]);
    const source=fixedTransitSources?.get(key);
    const {mat,texture}=paintFace(transitPanel(title,sub,bg,accent),resolution,height,lit,source);
    placeFace(mat,x,y,z,w,h,angle);
    if(!source){
      fixedTransitSources??=new Map();
      fixedTransitSources.set(key,texture.source);
    }
  }
  function bench(x,z,w=2.2,yaw=0,elevation=0) {
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const piece=(u,y,v,...part)=>box(x+c*u+s*v,y+elevation,z-s*u+c*v,...part,yaw);
    benchFrame(piece,'parkBefore',w);
    benchSlats(piece,0,0,w,parkBenchSlats,seatTones,backTones);
    benchFrame(piece,'parkAfter',w);
    if(yaw)addBarrier(x,z,w/2,.29,1.08,0,yaw);
    else addBarrier(x,z,w/2,.29,1.08);
  }
  function planter(x,z,w,d,seed=0,profile) {
    if(profile){
      // Optional regional stone profile: keep the old Float32 outer height
      // and touching tier edges, with the original footprint at base and rim.
      const y=Math.fround(.28),h=Math.fround(.32),bottom=Math.fround(.16),rim=Math.fround(.40);
      const footH=2*(bottom-(y-h/2)),rimH=2*(y+h/2-rim);
      const waistH=(rim-rimH/2)-(bottom+footH/2);
      box(x,bottom,z,w,footH,d,profile.tone);
      box(x,y,z,w-.12,waistH,d-.12,'#a89d88');
      box(x,rim,z,w,rimH,d,profile.ground);
    }else box(x,.28,z,w,.32,d,'#a89d88');
    box(x,.45,z,w-.10,.04,d-.10,'#574e3e');
    addBarrier(x,z,w/2,d/2,.69);
    const count=Math.ceil(w*d*9);
    const sample=n=>{const a=Math.sin(n*17.853+seed*23.17)*43758.545;return a-Math.floor(a);};
    for(let i=0;i<count;i++){
      const px=x+(sample(i*5+1)-.5)*(w-.16),pz=z+(sample(i*5+2)-.5)*(d-.16),h=.31+.33*sample(i*5+3);
      for(let j=0;j<3;j++)item(m.panel,i%4?m.plant:m.grass,px,.46+h/2,pz,h*1.35,h,1,
        i%3?'#849565':'#a6b77a',j*Math.PI/3+sample(i*5));
      if(i%4===0)for(let j=0;j<3;j++)ball(px+.052*j,.47+h-.038*j,pz+.029*j,.075,.075,.072,i%3?(profile?.flower??'#dbb7bb'):'#ecdc9e');
    }
  }
  function leaves(x,y,z,w,h,angle){
    for(let i=0;i<3;i++)item(m.panel,m.plant,x,y,z,w,h,1,i===1?'#839879':'#9aa77d',angle+i*Math.PI/3);
  }
  // Most ground textures sit .43 m below the height used for walking.
  function tree(x,z,height,kind,seed,soilLevel=-.43,width=1,site='soil'){
    const planted=root.localToWorld(pose.position.set(x,floor(x,z)+soilLevel,z));
    m.treeCover.add(planted.x,planted.y,planted.z,height,kind,seed,width,site);
  }
  function shrub(x,z,width,height,depth,kind,seed,soilLevel=.05){
    const planted=root.localToWorld(pose.position.set(x,floor(x,z)+soilLevel,z));
    m.treeCover.shrub(planted.x,planted.y,planted.z,width,height,depth,kind,seed);
  }
  function finish(){
    fixedPrints=fixedTransitSources=fixedFaceSources=undefined; // Lookups end with this build; live panels still own their materials.
    for(const {geometry,material,parts,matrices,colors,legacy} of batches.values()){
      const mesh=new T.InstancedMesh(geometry,material,staged?colors.length:parts.length);
      if(staged)finishLandmarkMatrix(mesh,matrices,colors,legacy,color=>new T.Color(color));
      else parts.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(color));});
      mesh.castShadow=material===m.shape;mesh.receiveShadow=true;mesh.computeBoundingSphere();root.add(mesh);
    }
  }
  const plant=(material,...parts)=>item(m.panel,material,...parts);
  return {box,finishBox,part:item,cyl,ball,rod,face,matchingStaticFace,staticFaceFromSource,staticBoard,staticTransitPanel,bench,planter,leaves,tree,shrub,plant,finish,solid:addBarrier};
}

export function transitPanel(title,sub='',bg='#283e50',accent='#ffc758'){
 return (g,w,h)=>{
  g.fillStyle=bg;g.fillRect(0,0,w,h);
  g.fillStyle=accent;g.fillRect(0,0,w*.015,h);
  g.textAlign='center';g.textBaseline='middle';g.fillStyle='#f6fcff';g.font='bold '+Math.floor(Math.min(h*(sub?.48:.67),w/(title.length+.5)))+'px sans-serif';
  g.fillText(title,w*.51,h*(sub?.365:.51),w*.925);
  if(sub){g.fillStyle=accent;g.font='bold '+Math.floor(Math.min(h*.21,w/Math.max(4,sub.length*.63)))+'px sans-serif';g.fillText(sub,w*.51,h*.784,w*.89);}
 };
}

export function printBoard({tag,title,sub='',color='#284e48',accent='#d6b682',art}){
  return (g,w,h)=>{
    g.save();g.scale(w/768,h/320);g.fillStyle=color;g.fillRect(0,0,768,320);
    g.fillStyle=accent;g.fillRect(24,26,6,39);g.font='600 24px sans-serif';g.fillText(tag,47,55,670);
    g.fillStyle='#f6f1df';g.font='bold 82px "Noto Sans CJK SC",sans-serif';g.fillText(title,28,174,art?450:704);
    g.fillStyle=accent;g.fillRect(29,214,art?440:706,2);
    g.font='500 31px "Noto Sans CJK SC",sans-serif';g.fillText(sub,29,272,art?445:705);
    art?.(g);g.restore();
  };
}

export function printMarquee({tag,title,sub,color,accent='#e2d7ab'},aspect){
  return (g,w,h)=>{
    const width=120*aspect;
    g.save();g.scale(w/width,h/120);
    g.fillStyle=color;g.fillRect(0,0,width,120);
    g.fillStyle=accent;g.fillRect(0,110,width,4);
    g.fillStyle='#f5f4e9';g.textBaseline='middle';g.textAlign='center';
    g.font='700 71px "Noto Sans CJK SC",sans-serif';g.fillText(title,width/2,57,width*.54);
    g.font='600 34px "Noto Sans CJK SC",sans-serif';g.textAlign='left';
    g.fillText(tag,24,57,width*.19);g.textAlign='right';
    g.fillText(sub,width-24,57,width*.19);g.restore();
  };
}
