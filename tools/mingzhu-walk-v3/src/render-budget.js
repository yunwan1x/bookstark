// Keep the survey's vertex data and normals at tile boundaries. Each tile
// supplies its own draw range and bounds so the renderer can cull it.
export function addTerrain(T, scene, mesh) {
  const geometry = mesh.geometry;
  const {widthSegments, heightSegments, width, height} = geometry.parameters;
  const tileColumns = Math.max(1, Math.ceil(640 * widthSegments / width));
  const tileRows = Math.max(1, Math.ceil(640 * heightSegments / height));
  const source = geometry.index.array;
  const position = geometry.attributes.position;
  const index = geometry.index.clone();
  const point = new T.Vector3(), bounds = new T.Box3();
  let end = 0;
  for (let row = 0; row < heightSegments; row += tileRows) {
    for (let col = 0; col < widthSegments; col += tileColumns) {
      const rowEnd = Math.min(row + tileRows, heightSegments);
      const colEnd = Math.min(col + tileColumns, widthSegments);
      const start = end;
      bounds.makeEmpty();
      for (let z = row; z < rowEnd; z++) {
        const offset = 6 * (z * widthSegments + col);
        const length = 6 * (colEnd - col);
        index.array.set(source.subarray(offset, offset + length), end);
        end += length;
      }
      for (let z = row; z <= rowEnd; z++) {
        for (let x = col; x <= colEnd; x++) {
          point.fromBufferAttribute(position, z * (widthSegments + 1) + x);
          bounds.expandByPoint(point);
        }
      }
      const tile = new T.BufferGeometry();
      for (const [name, attribute] of Object.entries(geometry.attributes)) tile.setAttribute(name, attribute);
      tile.setIndex(index);
      tile.setDrawRange(start, end - start);
      tile.boundingBox = bounds.clone();
      tile.boundingSphere = bounds.getBoundingSphere(new T.Sphere());
      const part = new T.Mesh(tile, mesh.material);
      part.name = mesh.name;
      part.position.copy(mesh.position);
      part.renderOrder = mesh.renderOrder;
      part.receiveShadow = mesh.receiveShadow;
      part.updateMatrix();
      part.matrixAutoUpdate = false;
      scene.add(part);
    }
  }
}

// Size the actual drawing buffer, independently of the CSS and HUD. Never
// apply the adaptive factor twice (including after switching photo mode).
export function pixelRatio(w,h,dpr,coarse,smooth,scale=1,economy=false) {
  if(smooth&&economy)return Math.min(dpr,.60,960/Math.max(w,h,1),600/Math.max(1,Math.min(w,h)));
  const density = smooth ? Math.min(dpr,coarse?1.5:1.25) : Math.min(Math.max(1.14,dpr),coarse?2:1.75);
  const long = smooth ? (coarse?1440:1680) : (coarse?1920:2560);
  const short = smooth ? (coarse?960:945) : (coarse?1080:1440);
  return Math.min(density,long/Math.max(w,h,1),short/Math.max(1,Math.min(w,h)))*(smooth?scale:1);
}

export function createRenderScale(resize, renderer) {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const software = !!info && /swiftshader|llvmpipe|software rasterizer/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  const scales = [1,.91,.8];
  let tier=software?2:0, previous=0, lastChange=0, baseline=0, hold=false;
  let sum=0, samples=0, slow=0, fast=0;
  function reset(){sum=samples=slow=fast=0;}
  function change(delta,now){
    tier+=delta;lastChange=now;reset();resize();
  }
  return {
    software,
    get value(){return scales[tier];},
    get constrained(){return tier===2||hold;},
    frame(now,smooth,hidden){
      const elapsed=now-previous;
      previous=now;
      // Ignore a hidden tab, a suspended map, and streaming / shader stalls.
      if(software||!smooth||hidden||elapsed<=0||elapsed>180){reset();return;}
      sum+=elapsed;samples++;
      if(sum<1000||samples<8)return;
      const mean=sum/samples;
      sum=samples=0;
      if(baseline){
        // No gain from the last reduction: likely CPU limited or capped.
        // Keep the previous sharpness until the load actually changes.
        if(mean>baseline*.94){
          hold=true;baseline=0;change(-1,now);return;
        }
        baseline=0;
      }
      if(mean<31)hold=false;
      slow=mean>39?slow+1:0;
      fast=mean<28?fast+1:0;
      if(!hold&&slow>=3&&tier<scales.length-1&&now-lastChange>=3000){
        baseline=mean;change(1,now);
      }else if(fast>=4&&tier>0&&now-lastChange>=4400)change(-1,now);
    },
  };
}

// Projected thickness of a 15 cm paint stripe. Separate the road surface
// from its paint so narrow features can fade without dimming the asphalt.
export const projectionHeight={value:720};
export function roadPaint(material) {
  const base=material.onBeforeCompile, key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+'|road-paint-pixels';
  material.depthWrite=false;
  material.transparent=true;
  material.polygonOffset=true;
  material.polygonOffsetFactor=-.35;
  material.polygonOffsetUnits=-1;
  material.forceSinglePass=true;
  material.onBeforeCompile=function(shader,renderer){
    base.call(this,shader,renderer);
    shader.uniforms.paintHeight=projectionHeight;
    shader.vertexShader='uniform float paintHeight; varying float paintWeight;\n'+shader.vertexShader.replace(
      '#include <project_vertex>','#include <project_vertex>\n'+
      'paintWeight=smoothstep(.10,.97,.075*paintHeight*projectionMatrix[1][1]/max(1.,gl_Position.w));');
    shader.fragmentShader='varying float paintWeight;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>','diffuseColor.a*=paintWeight;\n#include <opaque_fragment>');
  };
  return material;
}

// Collision rings, map paths and shops are registered immediately. Only the
// visual polygons are queued. Use world coordinates, independent of material
// keys (paving and building batches have different grid sizes).
export function surveyStream(spawn, append) {
  const cells = new Map(), size = 192;
  let pending = 0, prepared = 0, queue = [], lastX = Infinity, lastZ = Infinity, lastOverview, lastEconomy;
  function distance(cell, x, z) {
    const dx = Math.max(0, cell.x-x, x-cell.x-size);
    const dz = Math.max(0, cell.z-z, z-cell.z-size);
    return dx*dx+dz*dz;
  }
  function defer(ring, args, phase, building=false) {
    const [x,z] = ring[0];
    if ((x-spawn[0])**2+(z-spawn[1])**2 < 900**2) return false;
    // Long roads, water bodies and other polygons spanning many tiles must
    // remain visible even if their first vertex is outside the active area.
    if (!building&&ring.some(([a,b]) => Math.abs(a-x)>96 || Math.abs(b-z)>96)) return false;
    const i = Math.floor(x/size), j = Math.floor(z/size), key = i+','+j;
    let cell = cells.get(key);
    if (!cell) {
      cell = {key,x:i*size,z:j*size,jobs:[]};
      cells.set(key,cell);
    }
    let job = cell.jobs.at(-1);
    if (!job || job.phase!==phase || job.points>=320) {
      job = {phase,points:0,rows:[]};
      cell.jobs.push(job);
      pending++;
    }
    job.points+=ring.length;
    job.rows.push(args);
    return true;
  }
  function buildOne(cell) {
    const job=cell.jobs.shift();
    append(job.rows,job.phase);
    pending--;prepared++;
    if (!cell.jobs.length) cells.delete(cell.key);
  }
  function arrive(x,z) {
    lastX=Infinity;
    for (const cell of cells.values()) {
      if (distance(cell,x,z)>125**2) continue;
      while (cell.jobs.length) buildOne(cell);
    }
  }
  function update(x,z,yaw,speed,overview,economy=false) {
    if (!pending) return;
    if ((x-lastX)**2+(z-lastZ)**2>24**2 || overview!==lastOverview || economy!==lastEconomy) {
      lastX=x;lastZ=z;lastOverview=overview;lastEconomy=economy;
      const length=Math.max(-85,Math.min(85,speed*3.4));
      const ax=x+Math.sin(yaw)*length,az=z+Math.cos(yaw)*length;
      queue=[];
      for (const cell of cells.values()) {
        cell.rank=Math.min(distance(cell,x,z),distance(cell,ax,az)*.92);
        if(cell.rank<(overview?2750:economy?760:1720)**2)queue.push(cell);
      }
      queue.sort((a,b)=>b.rank-a.rank);
    }
    const end=performance.now()+(economy&&!overview?1:2);
    while(queue.length){
      const cell=queue.at(-1);
      buildOne(cell);
      if(!cell.jobs.length)queue.pop();
      if(performance.now()>=end)break;
    }
  }
  // Flying can see unvisited districts. Expose pending survey faces without
  // forcing a synchronous build of every street-level material and window.
  function* pendingFaces(){
    for(const cell of cells.values())for(const job of cell.jobs)yield* job.rows;
  }
  return {defer,arrive,update,pendingFaces,get pending(){return pending;},get prepared(){return prepared;}};
}
