import {roll,quarter,precinct} from '../world/district-mods.js';
import {yardStreet,yardBed} from '../buildings/roof-profile.js';
import {groundFinish} from '../rendering/ground-finishes.js';
import {cityFinish} from '../rendering/city-surfaces.js';
import {city} from '../core/city-kit.js';
import {joinStreets} from '../world/infill.js';

const names={runyuan:'华地润园内部路',home:'小区支路',school:'校园支路',hospital:'医院落客道',loop:'院内联络路',public:'场馆支路'};
const tile=160,key=(x,z)=>Math.floor(x/tile)*10000+Math.floor(z/tile);

export async function campusNetwork(T,world,ground,trees,routed,details){
 const {graph,cuts,garden}=await fetch(new URL('./assets/campus.json',import.meta.url)).then(r=>r.json());
 const streets=[],pavedStreets=[],dropoffs=new Map(),cells=new Map(),live=new Map();
 const bin=(map,k,row)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(row);};
 for(const [group,seed,path,override] of graph){
  const [x,z]=path[0];
  const court=yardStreet(group,path);
  const pavement=override??(court&&group==='home'?court.paving:city.pavement(x,z,group));
  const id='yard-'+streets.length;
  if(group!=='loop'&&group!=='runyuan')dropoffs.set(seed,id);
  // The car volume intersects a wall over the final 11.1 m on this
  // school drive. Leave a metre before contact and keep the full paving.
  let route=path;
  if(group==='school'&&seed===2791234670){
   const [u,v]=path[1],dx=u-x,dz=v-z,t=12.25/Math.hypot(dx,dz);
   route=[[x+t*dx,z+t*dz],...path.slice(1)];
  }
  const road=['road',id,names[group],'service',0,path];
  pavedStreets.push(road);
  streets.push(route===path?road:[...road.slice(0,5),route]);
  details[id]={surface:pavement,width:4.6,lanes:'2',access:'destination',maxspeed:15};
  bin(cells,key(...path[0]),[group,seed,path,pavement,court]);
 }

 const plots=new Map();
 const road=joinStreets(routed,cuts).concat(streets);
 const material=()=>new T.MeshStandardMaterial({vertexColors:true,roughness:.93,side:T.DoubleSide});
 const finishes=['asphalt','concrete','pavers'];
 const styles=[cityFinish(material(),'asphalt'),groundFinish(material(),'concrete'),
  groundFinish(material(),'pavers'),material()];
 const colors=['#626666','#a59f93','#a58c76'];
 const stone=new T.Color(),edge='#d6d1bc';
 function build(rows=[],lawns=[]){
  const pos=[],rgb=[],batches=styles.map(()=>[]);
  let idx,lift;
  function patch(a,b,w,offset,color,y){
   const [x,z]=a,dx=b[0]-x,dz=b[1]-z,len=Math.hypot(dx,dz)||1,s=dx/len,c=dz/len;
   const count=Math.ceil(len/4);
   stone.set(color);
   for(let i=0;i<=count;i++){
    const base=pos.length/3;
    for(const side of [offset-w/2,offset+w/2]){
     const X=x+dx*i/count+c*side,Z=z+dz*i/count-s*side;
     pos.push(X,ground(X,Z)+y+lift,Z);rgb.push(stone.r,stone.g,stone.b);
    }
    if(i)idx.push(base-2,base,base-1,base-1,base,base+1);
   }
  }
  for(const [group,seed,path,pavement,court] of rows){
   const finish=finishes.indexOf(pavement),estate=group==='runyuan';
   lift=(estate?.127:0)+finish*.003;
   for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    const at=d=>[a[0]+dx*d/len,a[1]+dz*d/len];
    idx=batches[finish];
    patch(at(estate?-1.13:-1.05),at(len+(estate?1.13:.45)),4.6,0,colors[finish],.067);
    idx=batches[3];
    if(len>6)for(const side of [-1,1]){
     patch(at(1.6),at(len-3.5),court?.id===2?.22:.105,side*2.12,court?.stone??edge,.089);
     if(court&&len>13&&court.id%2===1)patch(at(1.6),at(len-3.5),.075,side*1.92,court.accent,.089);
    }
    if(court&&len>12&&i===1){
     // A flat gateway inlay and four distinct edge patterns in the same
     // court batch. Keep turning space, route and loading zones intact.
     const motif=precinct(a[0],a[1]);
     for(const side of [-1,1]){
      const width=motif.id%4===0?.19:.096;
      patch(at(1.34),at(2.86),width,side*1.64,motif.trim,.098);
      const n=[3,5,4,2][motif.id%4];
      for(let j=0;j<n;j++)patch(at(1.34+j*1.51/n),at(1.34+(j+.55)*1.51/n),.78,side*1.088,j%2?motif.stone:motif.ink,.097);
     }
    }
    if(court&&len>18){
     const q=quarter(a[0],a[1]),age=roll(seed,'resurface',100);
     if(age<q.wear){
      // Inset repair patches, no extra walls or invisible collision.
      const d=3+roll(seed+i,'patch',Math.floor(len-7)),side=seed%2?1:-1;
      patch(at(d),at(d+1.78),1.32,side*.99,pavement==='asphalt'?'#555c5d':q.stone,.078);
      patch(at(d+.13),at(d+1.66),.041,side*1.52,'#786d61',.082);
     }
    }
    if(court&&pavement==='pavers'&&len>12){
     for(let d=4;d<len-4;d+=5.7)patch(at(d),at(d+.23),3.73,0,court.stone,.091);
    }
    // Keep surveyed courts and the bricks of pedestrian-priority drives
    // untouched. Break the low-speed centre dashes at gates and bends.
    if(!estate&&pavement!=='pavers'&&len>=11){
     for(let d=3;d+1.45<len-2;d+=4.6)patch(at(d),at(d+1.45),.095,0,pavement==='concrete'?'#ae873c':'#e4c77d',.089);
    }
    if(i===1&&group!=='loop'&&!estate){
     const color=group==='hospital'?'#f5aa50':group==='school'?'#f2dc82':'#d9dfdd';
     for(let j=0;j<3;j++)patch(at(.38*j),at(.38*j+.14),3.6,0,color,.095);
    }
   }
  }
  // Low, walkable beds share the lane batch. Even the largest bed fits
  // inside the 4.05 m setback minus a half lane, including its stone edge.
  idx=batches[3];
  for(const [x,z,group,court] of lawns){
   const seed=Math.round(100*x+37*z),round=court?(court.id%2===0):group===3||group===2;
   const bed=court?roll(seed,'border',4):0;
   const steps=round?(bed===3?6:10):8,r=round?1.39:1.49;
   const start=pos.length/3;
   function vertex(u,v,y,color){
    stone.set(color);
    pos.push(x+u,ground(x+u,z+v)+y+(x>430&&x<820&&z>-309&&z<-30?.094:0),z+v);rgb.push(stone.r,stone.g,stone.b);
   }
   vertex(0,0,.081,'#495f31');
   for(let i=0;i<=steps;i++){
    const a=i*Math.PI*2/steps;
    const u=round?Math.sin(a):[.62,.79,.79,.62,-.62,-.79,-.79,-.62][i%8];
    const v=round?Math.cos(a):[.79,.62,-.62,-.79,-.79,-.62,.62,.79][i%8];
    const j=pos.length/3;
    vertex(u*(r-.115),v*(r-.115),.073,(i+seed)%3?'#809952':'#72894b');
    const rim=bed===2?(i%2?court.stone:court.accent):court?.stone??edge;
    vertex(u*(r-.115),v*(r-.115),bed===1?.164:.073,rim);
    vertex(u*r,v*r,.047,court?.accent??'#a59e88');
    if(i)idx.push(start,j-3,j,j-2,j-1,j+1,j-1,j+2,j+1);
   }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  const all=[];
  batches.forEach((batch,i)=>{
   if(batch.length)geo.addGroup(all.length,batch.length,i);
   for(const index of batch)all.push(index);
  });
  geo.setIndex(all);geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,styles);mesh.name='院内车道与落客标线';mesh.receiveShadow=true;
  world.add(mesh);return mesh;
 }
 // Register once, before the shared tree LOD batches are built. A shrub
 // cluster fits inside the clearance reserved for this planting anchor.
 const beds=new Map();
 for(const [x,z,group] of garden){
  const court=yardBed(x,z,group);
  bin(plots,key(x,z),[x,z,group,court]);
  const id=(Math.floor(x/220)*10000+Math.floor(z/220))*4+group;
  if(!beds.has(id))beds.set(id,city.planting(x,z,group));
  const {spec,tree,low,count,angle}=beds.get(id);
  const seed=(Math.imul(Math.round(x*100),8191)^Math.round(z*100))>>>0;
  const h=spec.height+spec.spread*(seed%31)/30;
  const species=court&&spec.trees.includes(court.tree)&&seed%4?court.tree:tree;
  trees.add(x,ground(x,z)+.04,z,h,species,seed,.9);
  const shape=court?roll(seed,'grove',4):0;
  const n=shape===1?3:shape===2?4:group===3?spec.groups[seed%spec.groups.length]:count;
  for(let j=0;j<n;j++){
   const a=angle+Math.PI*2*j/n+(group===3?seed%11:0);
   const X=x+(shape===2?.79:.68)*Math.sin(a),Z=z+(shape===1?.47:.68)*Math.cos(a);
   trees.shrub(X,ground(X,Z)+.08,Z,.96,(group===2?.32:.45)+.027*((seed+j*5)%9),shape===1?.61:.85,shape===3&&j%2?'osmanthus':low,seed+j);
  }
 }
 let previous;
 function update(x,z,overview){
  const id=key(x,z),radius=overview?5:3;
  if(previous===id+':'+radius)return;
  previous=id+':'+radius;
  const keep=new Set();
  for(let i=-radius;i<=radius;i++)for(let j=-radius;j<=radius;j++){
   const k=id+i*10000+j;if(!cells.has(k)&&!plots.has(k))continue;
   keep.add(k);if(!live.has(k))live.set(k,build(cells.get(k),plots.get(k)));
  }
  for(const [k,m] of live)if(!keep.has(k)){world.remove(m);m.geometry.dispose();live.delete(k);}
 }
 // The same 160 m bins feed streaming and home traffic. The first
 // point is the building entrance, not necessarily the closest end.
 function* rideStreets(x,z){
  const id=key(x,z);
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
   for(const [group,seed,path] of cells.get(id+i*10000+j)??[]){
    if(group==='home'||group==='loop')yield path;
   }
  }
 }
 return {road,streets,pavedStreets,dropoffs,update,rideStreets,reserve(lanes){for(const row of pavedStreets)lanes.path(row[5],2.67);}};
}
