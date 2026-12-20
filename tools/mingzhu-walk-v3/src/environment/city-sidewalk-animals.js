// Local ambient animals follow existing public paving. Nothing here claims an
// observed animal population or creates a sidewalk by offsetting a motor road.
import {roll} from '../world/district-mods.js';
import {parkNorthWalk} from '../world/regional-park.js';
import {zebraSpan} from '../roads/junction-surface.js';

const dry=()=>false,EMPTY=[],near=69,BIN=48,key=(x,z)=>Math.floor(x/BIN)+','+Math.floor(z/BIN);
const distances=(p,x,z)=>(p.x-x)**2+(p.z-z)**2;
const swath={0:{side:1.03,lead:.99},2:{side:.43,lead:.76},4:{side:.58,lead:1.25}};
// Keep the untouched half of a walking line passable even if the pet stops.
const clearWalk=1.12;
function contains(poly,x,z){
 let hit=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const [a,b]=poly[i],[c,d]=poly[j];if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
 }
 return hit;
}
// The area atlas covers the core/hand-built waters. The outer 30 km map
// additionally has independent water polygons WITH island holes. Index their
// bounding boxes once; query only local rings when validating one footprint.
export function regionalAnimalWater(rows=[]){
 const tiles=new Map(),size=256,k=(i,j)=>i*65536+j;
 for(const [,,outer,holes=[]] of rows){
  if(!outer?.length)continue;let x=Infinity,z=Infinity,X=-Infinity,Z=-Infinity;
  for(const [a,b] of outer){x=Math.min(x,a);z=Math.min(z,b);X=Math.max(X,a);Z=Math.max(Z,b);}
  const water={x,z,X,Z,outer,holes};
  for(let i=Math.floor(x/size);i<=Math.floor(X/size);i++)for(let j=Math.floor(z/size);j<=Math.floor(Z/size);j++){
   const key=k(i,j);if(!tiles.has(key))tiles.set(key,[]);tiles.get(key).push(water);
  }
 }
 return (x,z)=>(tiles.get(k(Math.floor(x/size),Math.floor(z/size)))??EMPTY).some(p=>
  x>=p.x&&x<=p.X&&z>=p.z&&z<=p.Z&&contains(p.outer,x,z)&&!p.holes.some(r=>contains(r,x,z)));
}
function bounded(spec,x,z){
 if(spec.ring)return contains(spec.ring,x,z);
 const u=(x-spec.cx)*spec.sn+(z-spec.cz)*spec.cs,v=(x-spec.cx)*spec.cs-(z-spec.cz)*spec.sn;
 return Math.abs(u)<=spec.len*.5+.001&&Math.abs(v)<=spec.width*.5+.001;
}
export function animalSpec(row){
 // Do not use short authored door landings, even if they are walkable.
 if(row.source!=='plaza'&&row.source!=='path'&&row.source!=='curb'&&row.source!=='park')return null;
 const [x,z]=row.a,[X,Z]=row.b,len=Math.hypot(X-x,Z-z);
 if(len<3.5)return null;
 const width=row.width??(row.source==='plaza'?5.4:0);if(width<1.99)return null;
 return {id:row.id,cx:(x+X)*.5,cz:(z+Z)*.5,sn:(X-x)/len,cs:(Z-z)/len,
  len,width,side:row.side??(roll(row.id,'ambient side',2)?1:-1),ring:row.ring,source:row.source,name:row.name,park:row.park};
}
export function animalCurb(p){
 if(!p.walk||Math.abs(p.slope)>.012||p.walk.index%8!==roll(p.walk.key,'animal slab',8))return null;
 const {x,z,a,b,half:h,radius:r,walk}=p;
 // Use a single fully rendered slab. Reject road junction interpolation and
 // kinks rather than extending a pet across a missing or unbuilt neighbour.
 return animalSpec({source:'curb',id:'slab/'+walk.key+'/'+walk.index,
  name:walk.name,width:2*r-.08,side:walk.side,a:[x-a*h,z-b*h],b:[x+a*h,z+b*h]});
}
export function animalPark(p){
 // Do not approach the gate, benches, play equipment, tram loop or its riders.
 // The first north spoke is straight even on the wavy regional-park rings.
 if(p.group!=='park'||!p.door||p.r<=26||p.kind==='theme'||p.kind==='kids')return null;
 const g=parkNorthWalk(p.r),a=[p.x,p.z+g.end*.34],b=[p.x,p.z+g.end*.57];
 return animalSpec({id:'park/'+p.key,source:'park',a,b,width:g.width,name:p.name,park:p});
}
export function animalPocket(s,zone,canStand,floor,clearZone){
 if(s.park)zone=s.park.kind==='wetland'?'lake':'park';
 const greenery=zone==='lake'||zone==='park',quiet=zone==='home'||zone==='village';
 const density=greenery?90:quiet?39:zone==='works'||zone==='industry'?38:64;
 if(roll(s.id,'ambient density',100)>=density)return null;
 const pick=roll(s.id,'ambient species',100);
 const room=s.width;
 let kind=pick<(greenery?47:18)?4:pick<(greenery?73:60)?0:2;
 // An owner and the leashed dog are a single wider moving unit, never a lone
 // dog on a narrow slab. A cat may use the edge of a narrower walk.
 if(room<2*swath[kind].side+clearWalk+.12)kind=2;
 const {side,lead}=swath[kind];
 if(room<2*side+clearWalk+.12)return null;
 const half=kind===4?0:Math.min(kind===0?3.4:2.4,s.len*.5-lead-.14);
 if(kind!==4&&half<.94)return null;
 const ext=half+lead,move=s.side*(room*.5-side-.10);
 const x=s.cx+s.cs*move,z=s.cz-s.sn*move;
 const n=Math.ceil(2*ext/.60),step=2*ext/n;
 const parkDeck=s.park?floor(s.park.x,s.park.z)+parkNorthWalk(s.park.r).top:undefined;
 let prev;
 for(let j=0;j<=n;j++){
  const along=-ext+step*j,cx=x+s.sn*along,cz=z+s.cs*along,h=floor(cx,cz);
  if(!Number.isFinite(h)||(prev!==undefined&&Math.abs(h-prev)>step*.20+.015))return null;prev=h;
  for(const w of [-side,0,side,-s.side*(side+clearWalk*.52),-s.side*(side+clearWalk)]){
   const X=cx+s.cs*w,Z=cz-s.sn*w;
   if(!bounded(s,X,Z)||!clearZone(X,Z)||!canStand(X,Z,s.source)||
      (parkDeck!==undefined&&floor(X,Z)>parkDeck-.028))return null;
  }
 }
 const seed=roll(s.id,'external family phase',0x40000000);
 return {id:'city-animal:'+s.id,seed,city:true,x,z,kind,half,sin:s.sn,cos:s.cs,yaw:Math.atan2(s.sn,s.cs),
  offset:roll(s.id,'start',710)*.1,cadence:.86+.023*roll(s.id,'cadence',12),rest:.37*roll(s.id,'rest',10),
  style:roll(s.id,'coat',6),deck:parkDeck,park:s.park,source:s.source,street:s.name,zone};
}

export function cityAnimalHabitat({index,sections,open,walkSurface,places={},parks=[],regionalWaterAt=dry,zone:zoneAt},ground,pilot=[]){
 // Both true section crosswalks and their tactile approach pads are excluded.
 // Another object is guaranteed not to rely on the same surface classifier.
 const blocked=new Map(),parkCells=new Map();
 for(const p of parks){const s=animalPark(p);if(!s)continue;const k=key(s.cx,s.cz);if(!parkCells.has(k))parkCells.set(k,[]);parkCells.get(k).push(s);}
 function protect(x,z,r,test){
  if(!Number.isFinite(x)||!Number.isFinite(z))return;
  for(let i=Math.floor((x-r)/BIN);i<=Math.floor((x+r)/BIN);i++)for(let j=Math.floor((z-r)/BIN);j<=Math.floor((z+r)/BIN);j++){
   const k=i+','+j;if(!blocked.has(k))blocked.set(k,[]);blocked.get(k).push(test);
  }
 }
 const disk=(x,z,r)=>protect(x,z,r,(X,Z)=>(X-x)**2+(Z-z)**2<r*r);
 for(const p of sections?.crossings??[]){
  const r=p.w/2+2.55,span=zebraSpan(p.w)*.5+1.25;
  protect(p.x,p.z,Math.hypot(r,span),(X,Z)=>Math.abs((X-p.x)*p.c-(Z-p.z)*p.s)<r&&Math.abs((X-p.x)*p.s+(Z-p.z)*p.c)<span);
 }
 for(const [id,p] of Object.entries(places))if(Array.isArray(p)&&(!p[3]||Math.abs(p[3])<.8)){
  disk(p[0],p[1],/fountain|pigeon/i.test(id)?39:3.25);
 }
 // Do not displace the original local families or the two hand-authored flocks.
 for(const p of pilot)disk(p.x,p.z,p.core?42:p.half+6);
 const clear=(x,z)=>!(blocked.get(key(x,z))??EMPTY).some(test=>test(x,z));
 const safe=(x,z,source)=>{const paint=sections?.surface(x,z);
  return !regionalWaterAt(x,z)&&(source==='curb'?paint==='walk':paint!=='cycle'&&(source==='park'||!!walkSurface?.(x,z)))&&open(x,z);};
 const stats={tested:0,cached:0,pets:0,birds:0,source:{},zoning:{},pockets:0};
 let stamp='',lastX=Infinity,lastZ=Infinity,pending=[],cursor=0,valid=[],current=EMPTY,bird=null;
 // All caps are local: no entity/rig per city tile. Hysteresis likewise uses
 // world distance, never view direction or a random spawn on a camera turn.
 const cache=new Map();
 function update(x,z,active,day){
  if(!active){stamp='';lastX=Infinity;lastZ=Infinity;current=EMPTY;bird=null;stats.pets=stats.birds=0;return {pets:current,bird};}
  const tx=Math.floor(x/26),tz=Math.floor(z/26),rev=sections?.revision??0;
  const stampNow=tx+'/'+tz+'/'+rev;
  if(stamp!==stampNow){
   const X=(tx+.5)*26,Z=(tz+.5)*26;
   const rows=(index?.near(X,Z,near+24)??EMPTY).map(animalSpec).filter(Boolean);
   for(let i=Math.floor((X-near-24)/BIN);i<=Math.floor((X+near+24)/BIN);i++)
    for(let j=Math.floor((Z-near-24)/BIN);j<=Math.floor((Z+near+24)/BIN);j++)rows.push(...(parkCells.get(i+','+j)??EMPTY));
   if(sections?.ready)for(const p of sections.walkBandsNear(X,Z,near+24)){const s=animalCurb(p);if(s)rows.push(s);}
   rows.sort((a,b)=>(a.cx-x)**2+(a.cz-z)**2-(b.cx-x)**2-(b.cz-z)**2||a.id.localeCompare(b.id));
   const local=new Set();pending=[];valid=[];cursor=0;
   for(const row of rows){
    if(local.has(row.id))continue;local.add(row.id);
    if(cache.has(row.id)){const r=cache.get(row.id);if(r)valid.push(r);}else pending.push(row);
   }
   if(cache.size>256)for(const id of cache.keys())if(!local.has(id))cache.delete(id);
   stamp=stampNow;
  }
  // Heavy masks run for at most one previously unseen local candidate per
  // update, and only when the stream is ready. Empty terrain is inexpensive.
  if(cursor<pending.length&&valid.length<9&&(!sections||sections.ready)){
   const s=pending[cursor++];stats.tested++;
   const r=animalPocket(s,zoneAt?.(s.cx,s.cz)??'mixed',safe,ground,clear);
   cache.set(s.id,r);if(r)valid.push(r);
  }
  const farJump=(x-lastX)**2+(z-lastZ)**2>120**2;
  const previous=new Set(current.map(p=>p.id));
  const eligible=valid.filter(p=>distances(p,x,z)<near**2&&(!p.park||p.park.node?.visible));
  // Existing candidates near the viewer retain their assignment. A newly
  // streamed site's crowd is never materialised directly under the player.
  let pets=eligible.filter(p=>p.kind!==4&&(day||p.kind===2||p.seed%4===0));
  pets.sort((a,b)=>(previous.has(a.id)?.5:1)*distances(a,x,z)-(previous.has(b.id)?.5:1)*distances(b,x,z)||a.id.localeCompare(b.id));
  current=[];
  for(const p of pets){
   if(!farJump&&!previous.has(p.id)&&distances(p,x,z)<12**2)continue;
   if(current.some(q=>distances(q,p.x,p.z)<(q.half+p.half+12)**2))continue;
   current.push(p);if(current.length===2)break;
  }
  const birds=day?eligible.filter(p=>p.kind===4).sort((a,b)=>distances(a,x,z)-distances(b,x,z)):EMPTY;
  if(!day||!bird||!birds.some(p=>p.id===bird.id)||distances(bird,x,z)>44**2)
   bird=birds.find(p=>(farJump||distances(p,x,z)>12**2)&&distances(p,x,z)<38**2)??null;
  lastX=x;lastZ=z;stats.pockets=valid.length;stats.cached=cache.size;stats.pets=current.length;stats.birds=bird&&distances(bird,x,z)<34**2?2:0;
  stats.source={};stats.zoning={};for(const p of bird?[...current,bird]:current){
   stats.source[p.source]=(stats.source[p.source]??0)+1;stats.zoning[p.zone]=(stats.zoning[p.zone]??0)+1;
  }
  return {pets:current,bird};
 }
 return {update,stats};
}
