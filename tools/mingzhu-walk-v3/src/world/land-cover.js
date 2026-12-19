import {seasonUniform} from './district-mods.js';
import {city} from '../core/city-kit.js';
// One registered 10 m raster for streets, low flight and the high-altitude atlas.
// Rows point south. Zero means "keep the original scene", never bare earth.
const side=3000, step=10, region=20, bands=side/region, tile=10, pitch=step*tile;
const colours=[0,0x647948,0x597043,0x506b40,0x49613b,0xb9a766,0xa7a555,0x91a84d,0x789343,
  0xa5a373,0x939f65,0x84985c,0x748c51];
const directions=Array.from({length:16},(_,code)=>{
  const a=Math.max(0,code-1)*Math.PI/15;
  return {c:Math.cos(a),s:Math.sin(a)};
});
const tau=Math.PI*2;
function hash(n){
  n=Math.imul(n^n>>>16,0x7feb352d);n=Math.imul(n^n>>>15,0x846ca68b);
  return ((n^n>>>16)>>>0)/4294967296;
}
function regionAt(i,j){return Math.floor(j/region)*bands+Math.floor(i/region);}
export function decodeCover(buffer){
  const v=new DataView(buffer),n=side*side,k=bands*bands;
  if(buffer.byteLength!==24+n+k||v.getUint32(0)!==0x4d5a4332||
    v.getUint16(4,true)!==side||v.getUint16(6,true)!==step)throw Error('地表网格版本不匹配');
  const west=v.getFloat64(8,true),north=v.getFloat64(16,true);
  const data=new Uint8Array(buffer,24,n),relief=new Uint8Array(buffer,24+n,k);
  function at(x,z){
    const i=Math.floor((x-west)/step),j=Math.floor((z-north)/step);
    return i<0||j<0||i>=side||j>=side?0:data[j*side+i]&15;
  }
  return {west,north,data,relief,at};
}

function soilSurface(T){
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:1,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  mat.customProgramCacheKey=()=>'hefei-land';
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 plot; varying vec4 field; varying vec2 metres;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfield=plot; metres=position.xz;');
    shader.uniforms.mzSeason=seasonUniform;
    shader.fragmentShader='uniform float mzSeason; varying vec4 field; varying vec2 metres;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float footprint=length(fwidth(metres));
      float patchTone=sin(metres.x*.41+sin(metres.y*.64))*sin(metres.y*.32-metres.x*.15);
      float clumps=sin(metres.x*2.74+sin(metres.y*2.1))*cos(metres.y*1.76+sin(metres.x));
      if(field.w < .104+.084*patchTone+.042*clumps*(1.-smoothstep(.2,1.8,footprint)))discard;
      float grain=fract(52.9829*fract(dot(floor(metres*16.),vec2(.06711056,.00583715))))-.5;
      float scale=footprint;
      diffuseColor.rgb*=.99+.065*patchTone+(.065*clumps+.18*grain)*(1.-smoothstep(.04,.60,scale));
      vec3 grass=mzSeason<.5?vec3(1.04,1.12,.86):mzSeason<1.5?vec3(.91,1.02,1.):mzSeason<2.5?vec3(1.46,1.,.67):vec3(1.13,.816,.788);
      diffuseColor.rgb*=mix(vec3(1.),grass,field.z>.5?.95:.64);
      if(field.z>.5){
        // u runs down a planted row, v across it. Boundaries and stalks
        // share this transform, independent of the loaded tile boundaries.
        vec2 q=field.xy/vec2(59.,32.);
        vec2 ridge=abs(fract(q+.5)-.5)*vec2(59.,32.);
        float berm=1.-smoothstep(.22,.56+min(1.,scale*.45),min(ridge.x,ridge.y));
        float row=cos(7.8539816*field.y);
        float block=fract(dot(floor(q),vec2(.61803399,.317)));
        diffuseColor.rgb*=mix(vec3(.82,.93,.91),vec3(1.19,1.01,.88),block);
        diffuseColor.rgb*=.93+.21*row*(1.-smoothstep(.15,.98,scale));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.235,.163,.079),berm*.78);
      }
    `);
  };
  return mat;
}

// A single reusable tuft, bent at the tips, tinted from the local raster.
// Grouped instances only within walking distance, no new image atlas.
function blades(T){
  const p=[],color=[],idx=[];
  for(let i=0;i<13;i++){
    const a=i*2.39996,x=Math.sin(a),z=Math.cos(a),r=.34*Math.sqrt(i/13);
    const h=.65+.42*hash(i+72),w=.035+.045*hash(i+76),n=p.length/3;
    p.push(x*r-w*z,-.035,z*r+w*x,x*r+w*z,-.035,z*r-w*x,
      x*(r+.08)-.66*w*z,h*.68,z*(r+.08)+.66*w*x,x*(r+.08)+.66*w*z,h*.68,z*(r+.08)-.66*w*x,
      x*(r+.23),h,z*(r+.23));
    color.push(.48,.46,.31,.46,.51,.32,.96,1,.8,.88,.97,.74,1.38,1.18,.81);
    idx.push(n,n+1,n+2,n+1,n+3,n+2,n+2,n+3,n+4);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3));geo.setIndex(idx);geo.computeVertexNormals();
  return geo;
}

export function landCover(T,scene,height,trees,exclusions=[]){
  const root=new T.Group();root.name='合肥 · 林地、农田与草甸';root.userData.landCover=true;scene.add(root);
  const palette=colours.map(c=>new T.Color(c)),soil=soilSurface(T);
  const bladeMaterial=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.98});
  const endRange={value:52};
  bladeMaterial.customProgramCacheKey=()=>'hefei-blades';
  bladeMaterial.onBeforeCompile=shader=>{
    shader.uniforms.endRange=endRange;
    shader.vertexShader='uniform float endRange;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        float d=length((modelViewMatrix*instanceMatrix[3]).xyz);
        float visibleGrass=1.-smoothstep(endRange*.52,endRange,d);
        transformed.y=transformed.y*visibleGrass-.04*(1.-visibleGrass);
      #endif
    `);
  };
  const tuft=blades(T),pose=new T.Object3D(),active=new Map();
  const coarse=matchMedia('(pointer: coarse)').matches;
  let grid,streetAtlas,queue=[],last='',painted=false;
  const ready=fetch(new URL('./assets/hefei-cover.bin',import.meta.url))
    .then(async r=>{
      if(!r.ok)throw Error('地表覆盖 '+r.status);
      const bytes=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      grid=decodeCover(bytes);
      for(let i=0;i<exclusions.length;i+=2)grid.data.fill(0,exclusions[i],exclusions[i+1]);
      return true;
    }).catch(e=>{console.warn('地表数据不可用，保留原场景',e);return false;});

  function make(job){
    const {data,west,north,relief}=grid,{tx,tz,level}=job;
    const group=new T.Group(),positions=[],rgb=[],plot=[],index=[],plants=[];
    const coverage=[0,0,0];
    for(let j=tz*tile;j<(tz+1)*tile;j++)for(let i=tx*tile;i<(tx+1)*tile;i++){
      const id=j*side+i,value=data[id]&15;
      if(!value)continue;
      const kind=(value-1)>>2,strength=((value-1)&3)+1,x=west+step*i,z=north+step*j;
      const code=data[id]>>4,{c,s}=directions[code],start=positions.length/3;
      coverage[kind]++;
      // Average like neighbours at each corner. Keep intentionally different
      // ground types distinct and the edge of a stand slightly irregular.
      for(const [a,b] of corners){
        const X=x+step*a,Z=z+step*b,dx=a?1:-1,dz=b?side:-side;
        let count=0,tone=0,edge=0;
        for(const offset of [0,dx,dz,dx+dz]){
          const v=data[id+offset]&15;
          if(v)edge++;
          if(v&&((v-1)>>2)===kind){tone+=v;count++;}
        }
        const low=Math.floor(tone/count),f=tone/count-low,A=palette[low],B=palette[low+1]??A;
        positions.push(X,height(X,Z)+.048,Z);
        rgb.push(A.r+(B.r-A.r)*f,A.g+(B.g-A.g)*f,A.b+(B.b-A.b)*f);
        plot.push(X*c+Z*s,Z*c-X*s,kind===1?1:0,edge<4?.074:1);
      }
      index.push(start,start+1,start+2,start+2,start+1,start+3);
      if(level>2)continue;
      if(kind===0){
        const rough=relief[regionAt(i,j)];
        const density=.88+strength*.42;
        const count=Math.floor(density+hash(id));
        for(let n=0;n<count;n++){
          const seed=id*57+13*n;
          if(level===2&&n>0)continue;
          const X=x+1.1+((n*.38+hash(seed+1)*.29+hash(id*37))%1)*7.8;
          const Z=z+1.1+((n*.58+hash(seed+2)*.27+hash(id*41))%1)*7.8;
          if(trees.onRoad(X,Z)||trees.nearPlant(X,Z,3.4))continue;
          const h=5.7+strength*.85+hash(seed+3)*5.6-Math.min(1.5,rough*.035);
          const speciesSeed=hash(seed+5)<.65?Math.floor(i/5)*613+Math.floor(j/5):seed+4;
          const kind=city.woodland(code,speciesSeed);
          plants.push({x:X,y:height(X,Z)-.035,z:Z,h:kind==='poplar'?h*1.22:h,kind,
            width:(level===2?1.43:1.08)+.27*hash(seed+6),yaw:hash(seed+7)*tau,
            variation:0,tone:.75+.31*hash(seed+8),site:'soil'});
        }
      }
    }
    if(positions.length){
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      geo.setAttribute('plot',new T.Float32BufferAttribute(plot,4));
      geo.setIndex(index);geo.computeVertexNormals();
      const floor=new T.Mesh(geo,soil);floor.name='卫星地表 · 林下、田垄与草地';
      floor.receiveShadow=true;floor.renderOrder=-12;group.add(floor);
      if(plants.length)trees.stand(group,plants,level+1);
      group.name='地表 '+tx+','+tz;root.add(group);
    }
    return {...job,group,coverage,trees:plants.length};
  }

  // Fine grass has its own 20 m streaming grid. Large fields never allocate
  // blades for an entire forest tile when the camera crosses a corner.
  function grow(job){
    const {data,west,north}=grid,{tx,tz}=job,tufts=[],group=new T.Group();
    for(let j=tz*2;j<tz*2+2;j++)for(let i=tx*2;i<tx*2+2;i++){
      const id=j*side+i,value=data[id]&15;
      if(!value)continue;
      const kind=(value-1)>>2,strength=((value-1)&3)+1,x=west+step*i,z=north+step*j;
      const {c,s}=directions[data[id]>>4];
      if(kind===1){
        const U=x*c+z*s,V=z*c-x*s;
        // Work in integer row space, then clip to this pixel (no doubled seams).
        const loU=U+10*(Math.min(0,c)+Math.min(0,s)),loV=V+10*(Math.min(0,c)-Math.max(0,s));
        const span=10*(Math.abs(c)+Math.abs(s));
        for(let v=Math.floor(loV/.8);v*.8<loV+span+.05;v++)for(let u=Math.floor(loU);u<loU+span;u++){
          const seed=u*12289+v;
          const A=u+.37*hash(seed),B=.8*v+.08*(hash(seed+31)-.5);
          const X=A*c-B*s,Z=B*c+A*s;
          if(X<x+.002||X>=x+9.998||Z<z+.002||Z>=z+9.998||Math.abs(A-59*Math.round(A/59))<.48||v%40===0)continue;
          tufts.push([X,Z,.37+strength*.089+.22*hash(seed+12),value,seed]);
        }
      }else{
        for(let n=0;n<(kind===0?19:64);n++){
          const seed=id*223+n*3;
          tufts.push([x+.08+9.84*hash(seed),z+.08+9.84*hash(seed+1),.09+.31*hash(seed+2),kind===0?12:value,seed]);
        }
      }
    }
    if(tufts.length){
      const mesh=new T.InstancedMesh(tuft,bladeMaterial,tufts.length);
      mesh.name='田间作物与野草';mesh.receiveShadow=true;
      for(const [k,[x,z,h,v,seed]] of tufts.entries()){
        pose.position.set(x,height(x,z)+.035,z);pose.rotation.set(0,hash(seed+11)*tau,0);
        pose.scale.set(.92,h,.92);pose.updateMatrix();
        mesh.setMatrixAt(k,pose.matrix);mesh.setColorAt(k,palette[v]);
      }
      mesh.computeBoundingSphere();group.add(mesh);root.add(group);
    }
    return {...job,group,coverage:[0,0,0],tufts:tufts.length};
  }

  function remove(item){
    item.group.removeFromParent();
    for(const obj of item.group.children){
      // Instance buffers are per tile. Tree/tuft geometry and materials are shared.
      if(obj.isInstancedMesh)obj.dispose();else if(obj.isMesh)obj.geometry.dispose();
    }
    active.delete(item.key);
  }

  function update(x,z,alt=0,light=false){
    if(!grid)return;
    light=light||coarse;
    // Let the low-altitude fields dissolve into their own registered aerial
    // colours before their geometry is retired. Do not dither frame to frame.
    const fade=Math.max(0,Math.min(1,(alt-455)/290));
    soil.opacity=1-fade*fade*(3-2*fade);
    // The root is shared with the street renderer and must retain its visibility.
    soil.visible=alt<745;
    trees.forestRange.value=light?212:328;
    if(soil.transparent!==(fade>0)){
      soil.transparent=fade>0;soil.depthWrite=!soil.transparent;soil.needsUpdate=true;
    }
    endRange.value=light?31:52;
    const key=[Math.floor(x/10),Math.floor(z/10),Math.floor(alt/40),+(alt<22),+(alt>=780),+light].join('/');
    if(last!==key){
      last=key;queue=[];
      const requested=new Set(),range=alt>=780?0:light?310:440;
      const u=x-grid.west,v=z-grid.north;
      for(let tx=Math.max(0,Math.floor((u-range)/pitch));range&&tx<=Math.min(side/tile-1,Math.floor((u+range)/pitch));tx++)
        for(let tz=Math.max(0,Math.floor((v-range)/pitch));tz<=Math.min(side/tile-1,Math.floor((v+range)/pitch));tz++){
          const dx=Math.max(0,Math.abs(u-(tx+.5)*pitch)-pitch/2),dz=Math.max(0,Math.abs(v-(tz+.5)*pitch)-pitch/2);
          const d=Math.hypot(dx,dz);
          if(d>range)continue;
          const distance=Math.hypot(d,alt*.55),k=tz*(side/tile)+tx;
          const level=distance<(light?19:36)?0:distance<(light?78:139)?1:distance<(light?212:328)?2:3;
          requested.add(k);
          if(active.get(k)?.level!==level)queue.push({tx,tz,key:k,level,d});
        }
      if(alt<22){
        const near=light?32:54;
        for(let tx=Math.max(0,Math.floor((u-near)/20));tx<=Math.min(side/2-1,Math.floor((u+near)/20));tx++)
          for(let tz=Math.max(0,Math.floor((v-near)/20));tz<=Math.min(side/2-1,Math.floor((v+near)/20));tz++){
            const d=Math.hypot(u-20*tx-10,v-20*tz-10);
            if(d>near+9)continue;
            const k=-1-tz*(side/2)-tx;
            requested.add(k);
            if(!active.has(k))queue.push({tx,tz,key:k,level:-1,d});
          }
      }
      queue.sort((a,b)=>b.d-a.d);
      for(const entry of active.values())if(!requested.has(entry.key))remove(entry);
    }
    const start=performance.now();
    for(let i=0;i<6&&queue.length;i++){
      const job=queue.pop(),old=active.get(job.key),next=job.level<0?grow(job):make(job);
      if(old)remove(old);
      active.set(job.key,next);
      if(performance.now()-start>2.4)break;
    }
  }

  // Keep the satellite texture underneath. Blend only classified pixels once
  // per flight, also visible in the cockpit's moving map.
  function paint(g,size){
    if(!grid)return;
    const canvas=document.createElement('canvas');canvas.width=canvas.height=side;
    const ctx=canvas.getContext('2d'),im=ctx.createImageData(side,side),bytes=im.data;
    const data=grid.data;
    for(let i=0;i<data.length;i++){
      const v=data[i]&15;if(!v)continue;
      const rgb=colours[v],k=4*i;
      bytes[k]=rgb>>16;bytes[k+1]=(rgb>>8)&255;bytes[k+2]=rgb&255;bytes[k+3]=v<5?84:66;
    }
    ctx.putImageData(im,0,0);g.drawImage(canvas,0,0,size,size);
    canvas.width=canvas.height=1;painted=true;
  }
  // A 20 m schematic, built lazily on first map open. Roads, buildings
  // and labels are subsequently drawn on top in the map's own coordinate system.
  function paintMap(g){
    if(!grid)return;
    if(!streetAtlas){
      const n=side/2;
      streetAtlas=document.createElement('canvas');streetAtlas.width=streetAtlas.height=n;
      const ctx=streetAtlas.getContext('2d'),im=ctx.createImageData(n,n),bytes=im.data;
      const rgb=[0x83b287,0xdfc67c,0xbbd69b],d=grid.data;
      for(let z=0;z<n;z++)for(let x=0;x<n;x++){
        const p=z*side*2+x*2,k=(z*n+x)*4;
        const a=d[p]&15,b=d[p+1]&15,c=d[p+side]&15,e=d[p+side+1]&15;
        const value=a||b||c||e;if(!value)continue;
        const col=rgb[(value-1)>>2];
        bytes[k]=col>>16;bytes[k+1]=(col>>8)&255;bytes[k+2]=col&255;
        bytes[k+3]=52*(+!!a+!!b+!!c+!!e);
      }
      ctx.putImageData(im,0,0);
    }
    g.drawImage(streetAtlas,grid.west,grid.north,side*step,side*step);
  }
  return {root,ready,update,paint,paintMap,at:(x,z)=>grid?.at(x,z)??0,active,
    get mapped(){return !!streetAtlas;},get pending(){return queue.length;},get painted(){return painted;}};
}
const corners=[[0,0],[0,1],[1,0],[1,1]];
