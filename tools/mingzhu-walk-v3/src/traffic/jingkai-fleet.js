// Demand is a game simulation. Only ground carriageways serving the first walking
// corridor receive the extra traffic; the city-wide pool is not raised.
import {directionLanes,laneShift} from '../roads/street-navigation.js';
const segments=[
  [120,277,640,274,90], // Fanhua / Lianhua, D1 and the surface tunnel approach
  [219,267,300,-100,85], // Oufeng East
  [289,-101,135,-159,85], // Oufeng North and the mall frontage
  [135,-164,8,-270,80], // frontage toward the western approach
  [375,380,405,186,75], // ground approaches at the main intersection
];
const arterial=new Set(['繁华大道','莲花路','金寨路','金寨南路']);
const local=new Set(['欧风北街','欧风东街','北海路','金寨南路辅路']);
const cell=(x,z)=>Math.floor(x/96)+','+Math.floor(z/96);
function gap(x,z,[ax,az,bx,bz]){
  const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
  return Math.hypot(x-ax-dx*t,z-az-dz*t);
}
export function corridorRange(x,z,extra=0){
  return segments.some(line=>gap(x,z,line)<=line[4]+extra);
}
// Stable, directed lane slots are built once from the *actual* navigation graph.
// Never seed on tunnel decks, pedestrian areas, private yards or link/turn tapers.
export function jingkaiFeed(nav,tags){
  const bins=new Map();
  let next=240000000;
  for(const s of nav.segments){
    const main=arterial.has(s.name),info=tags[s.way]??{};
    if(!main&&!local.has(s.name)||s.len<17||s.width<4.2||info.tunnel==='yes'||info.bridge==='yes'||info.footway||info.access==='private')continue;
    const a=nav.nodes[s.a],b=nav.nodes[s.b];
    if(a.elevation||b.elevation||!corridorRange((a.x+b.x)/2,(a.z+b.z)/2,s.len/2+110))continue;
    for(const [from,to,allowed] of [[s.a,s.b,s.forward],[s.b,s.a,s.backward]]){
      if(!allowed)continue;
      const n=nav.nodes[from],m=nav.nodes[to],sn=(m.x-n.x)/s.len,cs=(m.z-n.z)/s.len;
      const lanes=Math.min(main?2:1,directionLanes(s,from));
      for(let lane=0;lane<lanes;lane++){
        const seed=(lane+.42)/lanes,offset=laneShift(s,from,seed);
        const spacing=main?37:56;
        for(let run=10+(lane?10:0);run<s.len-7;run+=spacing){
          const x=n.x+sn*run-cs*offset,z=n.z+cs*run+sn*offset;
          if(!corridorRange(x,z,115))continue;
          const entry={x,z,heading:Math.atan2(sn,cs),fleetLane:seed,id:next++,zone:s.block?.zone??'mixed',way:s.way,name:s.name,main};
          const key=cell(x,z);if(!bins.has(key))bins.set(key,[]);bins.get(key).push(entry);
        }
      }
    }
  }
  return {
    sources(observer,initial){
      if(!corridorRange(observer.x,observer.z,60))return [];
      const {x,z}=observer,i=Math.floor(x/96),j=Math.floor(z/96),list=[];
      for(let a=i-3;a<=i+3;a++)for(let b=j-3;b<=j+3;b++){
        for(const source of bins.get(a+','+b)??[]){
          const dx=x-source.x,dz=z-source.z,d=Math.hypot(dx,dz);
          const dot=(dx*Math.sin(source.heading)+dz*Math.cos(source.heading))/(d||1);
          if(d<(initial?16:165)||d>(initial?188:248)||!initial&&dot<.27)continue;
          // Mix road directions on startup, prefer approaching sources for replenishment.
          list.push([d+(source.main?0:18)+(initial?source.id%11:-32*dot),source]);
        }
      }
      list.sort((a,b)=>a[0]-b[0]);return list.map(row=>row[1]);
    },
    get slots(){let n=0;for(const row of bins.values())n+=row.length;return n;}
  };
}
export function corridorBudget(smooth,minute){
  const night=minute<360||minute>=1350;
  return (smooth?16:22)-(night?6:0);
}

// Near cars retain the stocked interactive shell. Further out, one paint and one
// detail instanced draw replace many copies of a full GLB, but share each car's
// exact pose/colour. The chassis, windows, wheels and paired lamps read separately.
export function distantCommuters(T,scene,capacity=30){
  const group=new T.Group();group.name='街区 · 远处车流';scene.add(group);
  const body=[], trim=[],colours=[],lens=[],colorTable=new Map();
  function quad(out,a,b,c,d,tint){
    let k;
    if(tint!==undefined){k=colorTable.get(tint);if(!k)colorTable.set(tint,k=new T.Color(tint));}
    for(const p of [a,b,c,a,c,d]){out.push(...p);if(k){colours.push(k.r,k.g,k.b);lens.push(tint===0xf2e9c9?1:tint===0xb33531?-1:0);}}
  }
  function box(x,y,z,w,h,l,tint){
    const a=[x-w/2,y-h/2,z-l/2],b=[x+w/2,y+h/2,z+l/2],point=(i)=>[(i&1?b:a)[0],(i&2?b:a)[1],(i&4?b:a)[2]];
    for(const face of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[2,6,7,3],[0,1,5,4]])quad(trim,...face.map(point),tint);
  }
  const rings=[[-2.12,.71,.67],[-1.81,.90,.90],[-.95,.92,.94],[.62,.91,.92],[1.51,.86,.82],[2.15,.70,.63]];
  const loop=([z,w,h])=>[[-w*.90,.27,z],[w*.90,.27,z],[w,h-.12,z],[w*.94,h,z],[-w*.94,h,z],[-w,h-.12,z]];
  function loft(rings,out,tint){
    for(let i=1;i<rings.length;i++){
      const a=rings[i-1],b=rings[i];
      for(let j=0;j<a.length;j++){const k=(j+1)%a.length;quad(out,a[j],b[j],b[k],a[k],tint);}
    }
  }
  const car=rings.map(loop);loft(car,body);
  for(const ring of [car[0],car.at(-1)])for(let i=1;i+1<ring.length;i++)quad(body,ring[0],ring[i],ring[i+1],ring[0]);
  const cabin=[[-1.41,.76,.91],[-.66,.66,1.42],[.38,.64,1.44],[1.18,.77,.92]]
    .map(([z,w,h])=>[[-.79,.88,z],[.79,.88,z],[w,h,z],[-w,h,z]]);
  loft(cabin,trim,0x475762);
  quad(body,cabin[1][3],cabin[1][2],cabin[2][2],cabin[2][3]);
  for(const side of [-1,1]){
    box(side*.725,1.14,-.12,.042,.45,.09,0x29343b);
    for(const end of [-1,1]){
      const z=end*1.31;
      // Far silhouette preserves the four wheels and circular alloys.
      for(let n=0;n<10;n++){
        const ring=(n,x,r)=>[side*x,.32+Math.cos(n*Math.PI/5)*r,z+Math.sin(n*Math.PI/5)*r];
        quad(trim,ring(n,.83,.319),ring(n,.945,.319),ring(n+1,.945,.319),ring(n+1,.83,.319),0x202429);
        quad(trim,ring(n,.945,.319),ring(n,.946,.18),ring(n+1,.946,.18),ring(n+1,.945,.319),0x282c2e);
        quad(trim,ring(n,.947,.18),[side*.947,.32,z],ring(n+1,.947,.18),ring(n,.947,.18),0x8b9090);
      }
    }
    box(side*.54,.61,2.145,.27,.095,.027,0xf2e9c9);
    box(side*.55,.60,-2.12,.28,.115,.03,0xb33531);
  }
  function mesh(positions,tints){
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    if(tints)g.setAttribute('color',new T.Float32BufferAttribute(tints,3));g.computeVertexNormals();
    const m=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:!!tints,roughness:.52,metalness:.12});
    const obj=new T.InstancedMesh(g,m,capacity);obj.frustumCulled=false;obj.count=0;obj.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(obj);return obj;
  }
  const shell=mesh(body),detail=mesh(trim,colours),stamp=new T.Object3D(),tint=new T.Color();let n=0;
  const lights=new T.InstancedBufferAttribute(new Float32Array(capacity*2),2);
  lights.setUsage(T.DynamicDrawUsage);
  detail.geometry.setAttribute('commuterLens',new T.Float32BufferAttribute(lens,1));
  detail.geometry.setAttribute('commuterLights',lights);
  detail.material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float commuterLens;attribute vec2 commuterLights;varying vec2 commuterGlow;\n'+shader.vertexShader
      .replace('#include <color_vertex>','#include <color_vertex>\ncommuterGlow=vec2(max(0.,commuterLens),max(0.,-commuterLens))*commuterLights;');
    shader.fragmentShader='varying vec2 commuterGlow;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=commuterGlow.x*vec3(.88,.84,.71)+commuterGlow.y*vec3(.76,.018,.009);');
  };
  detail.material.customProgramCacheKey=()=> 'jingkai-commuter-lamps-v1';
  return {begin(){n=0;},add(c,night){
    if(n===capacity)return;
    const p=c.pose;stamp.position.set(p.x,p.y+.093,p.z);stamp.rotation.set(-(p.pitch??0),p.heading,0,'YXZ');stamp.scale.set(c.suv?1.05:1,c.suv?1.14:1,1);stamp.updateMatrix();
    lights.setXY(n,night?1:0,c.braking?1:night?.36:0);
    shell.setMatrixAt(n,stamp.matrix);detail.setMatrixAt(n,stamp.matrix);shell.setColorAt(n,tint.set(c.colour));n++;
  },end(){shell.count=detail.count=n;group.visible=n>0;if(n){lights.needsUpdate=true;shell.instanceMatrix.needsUpdate=detail.instanceMatrix.needsUpdate=true;shell.instanceColor.needsUpdate=true;}},get count(){return n;}};
}
