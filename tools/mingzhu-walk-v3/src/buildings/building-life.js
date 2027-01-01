import {assignFronts} from './frontage-plan.js';
import {groundFinish} from '../rendering/ground-finishes.js';
import {precinct,roll,streetStyles,heldPlot,quarter} from '../world/district-mods.js';
import {canopy,facadeDetails} from '../roads/street-detail-art.js';
import {frontage} from './roof-profile.js';
import {shopUnit,retailRecipe,goods} from '../commerce/tenants.js';
import {shopStatus} from '../commerce/shop-counter.js';
import {day} from '../gameplay/daily-life.js';
import {textureImage} from '../rendering/texture-image.js';
import {buildingCapacity,prepareFacilities} from './building-plan.js';
import {types} from './venue-data.js';
import {venueFront,facilityFront} from '../landmarks/venues/venue-style.js';
import {city} from '../core/city-kit.js';
import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';
import {loadProps,prop,surface} from '../world/city-props.js';

let palette=[],facilities=new Map();
const kinds=['住宅','商店','办公楼','教学楼','仓库','酒店','门诊'];
const accents=['#42635c','#934c39','#365369','#436845','#5d6167','#775745','#217880'];
const code=(x,z)=>Math.floor(x/60)*10000+Math.floor(z/60);

const shopsBySeed=new Map();
function entry([seed,x,z,exitYaw,kind,levels,size,width,name,road,spec,generated,height,area],style=true){
 const facility=facilities.get(seed);
 const zone=area?palette[Math.abs(area)-1]:null;
 const commercial=area<0||!!area&&spec==='mall';
 const first=shopsBySeed.get(seed)?.[0];
 if(first&&!spec){name=first.shop.name+' · '+(road||'街区')+' '+(seed%900+100)+'号';generated=true;}
 const type=types[spec],label=type?.label??kinds[kind];
 name=name||((road||'街区')+' '+label+' '+(seed%900+100));
 const estate=style?frontage({zone,spec,width,x,z}):undefined;
 return {building:true,estate,facility,zone,commercial,first:first?.shop,spec,generated:!!generated,height,seed,x,z,exitYaw,kind,levels,size,width,name,road,label,accent:facility?.tone??type?.tone??first?.shop.tone??accents[kind],
  text:generated?'模拟 · '+name:name,key:'block-'+seed,coords:[x,z,exitYaw+Math.PI,0]};
}
function facade(k,T,d,ground){
 const {seed,x,z,exitYaw:yaw,width,kind,accent}=d,c=Math.cos(yaw),s=Math.sin(yaw);
 const base=ground(x,z);
 const pt=(u,y,v)=>[x+c*u+s*(v-1.22),base+y,z-s*u+c*(v-1.22)];
 const piece=(u,y,v,w,h,t,color)=>k.box(...pt(u,y,v),w,h,t,color,yaw);
 const label=(u,y,v,w,h)=>k.face(...pt(u,y,v),w,h,printBoard({tag:d.label+'   '+d.levels+'F',title:d.name,sub:d.facility?d.facility.scale+'  ·  '+d.facility.wing:'入口',color:accent}),yaw,true,256);
 if(!width){
  piece(.68,.86,1.19,.062,1.72,.06,'#415054');label(.68,1.57,1.23,1,.48);return;
 }
 const w=Math.min(width-.08,kind===4?4:kind===0?1.95:3.1),span=Math.min(width,5+seed%6);
 facadeDetails(d,piece,span);
 const {estate}=d;
 const skin=city.building(d),cladding=estate?.brick??skin.wall;
 const tint=estate?city.pick(seed,'masonry',estate.walls):skin.tint;
 const frame=estate&&kind===0?city.pick(seed,'porch',['lintel','canopy','ribbed']):skin.frame;
 k.finishBox(surface(T,cladding,2),...pt(0,1.4,.035),span,3.05,.14,tint,yaw);
 if(kind===4)prop(k,'rollershutter_door',...pt(0,-.05,.15),w,2.4,.22,yaw);
 else {
  piece(0,1.12,.13,w,2.42,.1,'#263d46');
  for(const side of [-1,1]){
   piece(side*w*.246,1.22,.195,w*.45,2.07,.05,seed%2?'#708e95':'#53737b');
   piece(side*.107,1.17,.252,.032,.47,.047,'#e3d4a7');
   piece(side*w*.25,.36,.227,w*.46,.27,.025,accent);
  }
 }
 piece(0,2.69,.31,Math.min(w+.6,width),.47,.55,accent);
 label(0,2.69,.592,Math.min(w+.5,width),.46);
 const residentialHeight=d.height??d.levels*3.15;
 const porch=estate&&kind===0&&span>=3&&residentialHeight>=4;
 if(porch){
  if(residentialHeight>=4.45){
   canopy(k,(u,h,v)=>pt(u,h,.477+v),yaw,Math.min(span-.15,3.95),3.391,.85,precinct(x,z),seed);
  }
  // Everything below head height fits against the existing portal.
  const half=Math.min(span*.46,1.95),a=estate.accent,metal=estate.metal;
  for(const sign of [-1,1]){
   piece(sign*(half-.09),1.43,.138,.18,2.86,.16,estate.stone);
   piece(sign*(half-.09),.25,.235,.21,.48,.045,metal);
   piece(sign*(half-.09),2.32,.25,.113,.31,.055,'#ffefbf');
  }
  const depth=frame==='lintel'?.44:frame==='canopy'?1.21:.87;
  piece(0,3.19,depth*.5,half*2,.105,depth,metal);
  piece(0,3.23,depth,half*2,frame==='lintel'?.32:.18,.062,a);
  if(frame==='canopy')for(let n=-2;n<=2;n++)piece(n*half*.42,3.11,.58,.055,.058,.98,estate.stone);
  if(frame==='ribbed')for(const sign of [-1,1])for(let i=0;i<3;i++)
   piece(sign*(half-.155+.066*i),1.31,.24,.032,1.52,.068,a);
  // Project upper bays only above the portal. Keep all door and shop
  // clearances, and stop at the second storey on short elevations.
  if(residentialHeight>=8.5&&span>=4){
   const rail=frame!=='lintel',ledge=rail?.82:.32;
   const count=residentialHeight>=12.5&&seed%2?2:1;
   for(let j=0;j<count;j++){
    const y=3.37+j*3.02;
    piece(0,y-.064,ledge*.5,3.28,.20,ledge,estate.stone);
    piece(0,y+1.43,.073,3.14,2.95,.15,tint);
    for(const sign of [-1,1])piece(sign*1.415,y+1.36,.213,.19,2.66,.31,estate.stone);
    piece(0,y+1.35,.171,2.67,2.42,.06,metal);
    for(let n=-1;n<=1;n++){
     const closed=(seed+6*j+n)%4===0;
     piece(n*.86,y+1.35,.205,.798,2.29,.042,closed?'#899999':n?'#435461':'#304451');
     piece(n*.86,y+2.26,.233,.798,.41,.042,'#718690');
     if(closed)for(let c=-1;c<=1;c++)piece(n*.86+c*.186,y+1.15,.244,.032,1.8,.023,'#bac0b5');
    }
    piece(0,y+2.035,.25,2.63,.055,.062,metal);
    if(j===count-1){
     piece(0,y+2.71,.48,3.29,.157,.98,estate.stone);
     piece(0,y+2.78,.97,3.27,.064,.06,metal);
    }
    if(rail){
     for(let n=-4;n<=4;n++)piece(n*.37,y+.56,ledge-.04,.038,.99,.036,metal);
     piece(0,y+1.06,ledge-.04,3.06,.074,.074,metal);
     for(const sign of [-1,1])piece(sign*1.48,y+.565,ledge*.5,.099,1.03,ledge,estate.stone);
     if((seed+j)%3===1){
      piece(-.82,y+.27,.51,.85,.39,.32,'#a96b4b');
      for(let q=0;q<3;q++)k.leaves(...pt(-1.07+q*.245,y+.54,.52),.34,.51-q*.045,.28);
     }
    }else piece(0,y+.61,ledge*.5,2.91,1.07,ledge,a);
   }
  }
  if(half>1.52){
   const u=(w*.5+half)*.5;
   piece(u,1.25,.18,.275,.49,.075,metal);
   piece(u,1.36,.225,.17,.13,.02,'#9fc2c6');
   for(const y of [1.1,1.16,1.22])piece(u,y,.232,.16,.021,.022,'#d4d9d5');
  }
 }else if(d.facility)facilityFront(d,piece,span,w);
 else if(d.spec)venueFront(d,piece,span,w);
 else if(d.first||frame==='awning'){
  const n=Math.max(3,Math.floor(span/.5));
  for(let j=0;j<n;j++){
   const u=((j+.5)/n-.5)*span,col=j%2?'#f5e3bd':accent;
   piece(u,3.07,.53,span/n,.085,1.03,col);piece(u,2.975,1.01,span/n,.19,.07,col);
  }
 }else if(frame==='ribbed'||frame==='lintel'||frame==='arcade'){
  const edge=frame==='ribbed'?5:2;
  for(const sign of [-1,1])for(let i=0;i<edge;i++)
   piece(sign*(span*.5-.08-i*.13),1.46,.153,.073,2.92,.16,i%2?tint:accent);
  piece(0,3.06,.21,span,.14,.42,tint);
 }else if(seed%2)piece(0,2.94,.46,span,.075,.92,tint);
 if(span>w+1.5){
  prop(k,'industrial_wall_lamp',...pt(-w/2-.37,1.92,.23),.26,.42,.19,yaw);
  if(!porch&&seed%3===0)prop(k,'power_box_01',...pt(w/2+.42,.94,.21),.46,.5,.25,yaw);
  else prop(k,'planter_box_01',...pt(w/2+.41,0,.29),.75,.44,.36,yaw);
 }
 if(span>w+4){
  const side=(span+w)/4;
  for(const sign of [-1,1]){
   if(kind===4||kind===1&&seed%3===0)prop(k,'rollershutter_window_01',...pt(sign*side,.79,.16),(span-w)*.42,1.36,.17,yaw);
   else{
    piece(sign*side,1.51,.124,(span-w)*.38,1.38,.05,'#415868');
    piece(sign*side,1.51,.16,.05,1.4,.05,tint);
    piece(sign*side,1.85,.16,(span-w)*.39,.055,.05,tint);
   }
  }
 }
}
// A street unit has its own door and its own point on the map. It shares
// goods and opening hours with the shop simulation, never the lift address.
const windowTypes={daily:0,bakery:1,flower:2,food:3,tea:4,coffee:5,books:6,fashion:7,play:8,tech:0,craft:6,sport:7};
function shopAddress(row,index){
 const number=row.arcade?'街坊 '+row.number+' 号商铺 '+(index+1):(row[0]%900+100)+'号附'+(index+1)+'号';
 return (row[9]||'街区')+' '+number;
}
// Only actual generated arcade bay objects may opt into model-paint stock art.
// Arcade parents are CRC32 numbers; surveyed blocks, foreign outer parents and
// all lot/facility identities are excluded before creating the private proof.
function modelPaintRecipe(t){
 return t?.category==='model'&&t.display==='car'&&[388,390,392,394,395].includes(t.brand)&&[0,1,4,5].includes(t.front)&&
  t===retailRecipe(t.brand)&&t.id==='chain/'+t.brand&&Array.isArray(t.items)&&t.items.length===3&&
  t.items.every(p=>/^model-[0-4]$/.test(p?.id)&&goods.get(p.id)===p&&typeof p.name==='string'&&p.name.length>0&&Number.isFinite(p.price))&&new Set(t.items.map(p=>p.id)).size===3&&
  t.items.some(p=>p===goods.get('model-4')&&p.name==='模型漆'&&p.price===8);
}
function modelPaintArcadeBay(b){
 const {row,pos:[x,z,,width],index,seed,shop}=b,r=width*.5,parent=row[0];
 return row.arcade===true&&Number.isSafeInteger(parent)&&parent>=0&&parent<=0xffffffff&&!row[8]&&!row[10]&&!facilities.has(parent)&&
  Number.isSafeInteger(index)&&index>=0&&Number.isSafeInteger(seed)&&seed===2**49+parent*65536+index&&
  Number.isFinite(x)&&Number.isFinite(z)&&Number.isFinite(width)&&width>0&&!heldPlot(x-r,z-r,x+r,z+r)&&modelPaintRecipe(shop);
}
// The canonical house recipe and original arcade identity must both qualify.
// Do not infer family from a sign, an unrelated lamp vendor or a copied SKU.
function houseStorageRecipe(t){
 return t?.category==='house'&&t.display==='lamp'&&[416,417,418,420,422].includes(t.brand)&&[0,1,5].includes(t.front)&&
  t===retailRecipe(t.brand)&&t.id==='chain/'+t.brand&&Array.isArray(t.items)&&t.items.length===3&&
  Object.hasOwn(t.items,0)&&Object.hasOwn(t.items,1)&&Object.hasOwn(t.items,2)&&
  t.items.every(p=>/^house-[0-4]$/.test(p?.id)&&goods.get(p.id)===p&&typeof p.name==='string'&&p.name.length>0&&Number.isFinite(p.price))&&new Set(t.items.map(p=>p.id)).size===3&&
  t.items.some(p=>p===goods.get('house-2')&&p.name==='收纳盒'&&p.price===24);
}
function houseStorageArcadeBay(b){
 const {row,pos:[x,z,,width],index,seed,shop}=b,r=width*.5,parent=row[0];
 return row.arcade===true&&Number.isSafeInteger(parent)&&parent>=0&&parent<=0xffffffff&&!row[8]&&!row[10]&&!facilities.has(parent)&&
  Number.isSafeInteger(index)&&index>=0&&index<65536&&Number.isSafeInteger(seed)&&seed===2**49+parent*65536+index&&
  Number.isFinite(x)&&Number.isFinite(z)&&Number.isFinite(width)&&width>0&&!heldPlot(x-r,z-r,x+r,z+r)&&
  quarter(x,z,palette[row[13]-1]).key==='business'&&houseStorageRecipe(shop);
}
const houseStorageProofKey=Symbol('house-storage-bay-proof');
// Two existing anonymous screen-stock families get only the fixed side-window
// art. The compact stamp is the current canonical front plus three ordered
// SKU indices per recipe (459..476); it is not a second inventory catalogue.
const electronicsWindowRecipes='332042344240041002015230121410422304204152102103234114314021320151202140';
const electronicsWindowNames=[['手机壳','贴膜','指环扣','充电线','移动电源'],['鼠标','键盘','鼠标垫','网线','扩展坞']];
const electronicsWindowPrices=[[22,12,6,17,89],[49,79,15,13,69]];
const electronicsWindowConstructor=Symbol('electronics-window-constructor'),electronicsWindowSeal=Symbol('electronics-window-art');
class ElectronicsWindowProof{
 #members;
 constructor(key,members){
  if(key!==electronicsWindowConstructor)throw Error('private electronics-window proof');
  this.#members=members;Object.freeze(this);
 }
 static has(proof,b,key){
  return proof!==null&&typeof proof==='object'&&#members in proof&&
   Number.isSafeInteger(key)&&proof.#members.get(b)===key;
 }
}
Object.freeze(ElectronicsWindowProof.prototype);Object.freeze(ElectronicsWindowProof);
function electronicsWindowRecipe(t,brand=t?.brand){
 if(!t||!Number.isInteger(brand)||brand<459||brand>476||t.display!=='screen')return 0;
 const kind=brand<468?1:2,category=kind===1?'phone':'computer',offset=(brand-459)*4;
 if(t.category!==category||t.front!==Number(electronicsWindowRecipes[offset])||t!==retailRecipe(brand)||t.id!=='chain/'+brand)return 0;
 const items=t.items;
 if(!Array.isArray(items)||items.length!==3||!Object.hasOwn(items,0)||!Object.hasOwn(items,1)||!Object.hasOwn(items,2))return 0;
 for(let i=0;i<3;i++){
  const n=Number(electronicsWindowRecipes[offset+1+i]),id=category+'-'+n,p=items[i];
  if(!p||p!==goods.get(id)||p.id!==id||p.name!==electronicsWindowNames[kind-1][n]||p.price!==electronicsWindowPrices[kind-1][n])return 0;
 }
 return kind;
}
// Pack the validated CRC32 parent, unit index and recipe in one exact number.
// The maximum is below 2**53. Capture once; do not re-read them for insertion.
function electronicsWindowArcadeKey(b){
 if(!b||typeof b!=='object'||Array.isArray(b))return null;
 const {row,pos,index,seed,shop}=b;
 if(!row||!Array.isArray(pos)||pos.length!==4||!Object.hasOwn(pos,0)||!Object.hasOwn(pos,1)||!Object.hasOwn(pos,2)||!Object.hasOwn(pos,3))return null;
 const parent=row[0],x=pos[0],z=pos[1],yaw=pos[2],width=pos[3],zone=palette[row[13]-1];
 if(row.arcade!==true||!Number.isSafeInteger(parent)||parent<0||parent>0xffffffff||row[8]||row[10]||facilities.has(parent)||
  !Number.isSafeInteger(index)||index<0||index>=65536||!Number.isSafeInteger(seed)||seed!==2**49+parent*65536+index||
  !Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(yaw)||!Number.isFinite(width)||width<=.10||typeof zone!=='string'||
  quarter(x,z,zone).key!=='business')return null;
 const r=width*.5,brand=shop?.brand;
 return !heldPlot(x-r,z-r,x+r,z+r)&&electronicsWindowRecipe(shop,brand)?parent*2**21+index*32+(brand-458):null;
}
function electronicsWindowEntry(d,t,key,seal){
 if(seal!==electronicsWindowSeal||!d||d.tenant!==t||d.shared||d.facility||d.spec||d.plan||d.program||d.decor||
  d.arcade!==true||d.bay!==true||d.generated!==true||d.storeDoor!==true||d.building!==true||d.kind!==1||d.size!==0||d.levels!==1||
  !Number.isSafeInteger(d.parent)||d.parent<0||d.parent>0xffffffff||!Number.isSafeInteger(d.unit)||d.unit<1||d.unit>65536||
  !Number.isSafeInteger(d.seed)||d.seed!==2**49+d.parent*65536+d.unit-1||
  !Number.isFinite(d.x)||!Number.isFinite(d.z)||!Number.isFinite(d.exitYaw)||!Number.isFinite(d.width)||d.width<=.10||typeof d.zone!=='string')return 0;
 const brand=t?.brand,kind=electronicsWindowRecipe(t,brand),r=d.width*.5;
 return kind&&key===d.parent*2**21+(d.unit-1)*32+(brand-458)&&quarter(d.x,d.z,d.zone).key==='business'&&
  !heldPlot(d.x-r,d.z-r,d.x+r,d.z+r)?kind:0;
}
// Only the real generated-row exterior caller can take the private permit.
// Keep shopBay's public descriptor, search and nearby results unchanged.
function electronicsWindowPermit(b,d,proof){
 if(!d||!proof||(b?.shop?.category!=='phone'&&b?.shop?.category!=='computer'))return null;
 const key=electronicsWindowArcadeKey(b);
 if(key===null||!ElectronicsWindowProof.has(proof,b,key)||d.tenant!==b.shop||d.x!==b.pos[0]||d.z!==b.pos[1]||d.exitYaw!==b.pos[2]||d.width!==b.pos[3]||
  !electronicsWindowEntry(d,b.shop,key,electronicsWindowSeal))return null;
 return key;
}
function qualifiedArcadeMerchandiseBays(bays,rows,lots,includeHouse=false,includeElectronics=false){
 // One existing parent scan, with distinct weak membership for each domain.
 // Preserve the legacy model class even if a raw bay later changes recipe.
 const modelPaintBays=new WeakSet(),houseBays=includeHouse?new WeakSet():null,candidates=new Map();
 const houseStorageProof=houseBays?Object.freeze(Object.defineProperty({},houseStorageProofKey,{value:b=>houseBays.has(b)})):null;
 const result={modelPaintBays,houseStorageProof};
 const electronicsBays=includeElectronics?new WeakMap():null;
 if(electronicsBays)result.electronicsWindowProof=new ElectronicsWindowProof(electronicsWindowConstructor,electronicsBays);
 for(const b of bays)if(b.row.arcade===true){
  const model=b.shop?.category==='model'&&modelPaintArcadeBay(b);
  const house=!model&&includeHouse&&b.shop?.category==='house'&&houseStorageArcadeBay(b);
  let domain=model?0:house?1:-1,parent;
  if(domain>=0)parent=b.row[0];
  else{
   if(!electronicsBays||(b.shop?.category!=='phone'&&b.shop?.category!=='computer'))continue;
   const key=electronicsWindowArcadeKey(b);
   if(key===null)continue;
   parent=Math.floor(key/2**21);domain=1+key%2**21;
  }
  // The same temporary parent map and original flat pairs, with the new
  // unit/recipe stamp in the numeric domain field (old zero and one stay).
  if(!candidates.has(parent))candidates.set(parent,[]);
  candidates.get(parent).push(b,domain);
 }
 // rows still contains every original block and all appended outer doors.
 for(const row of rows)candidates.delete(row[0]);
 for(const lot of lots){if(!Array.isArray(lot?.[5]))return result;for(const seed of lot[5])candidates.delete(seed);}
 if(!electronicsBays){
  for(const list of candidates.values())for(let i=0;i<list.length;i+=2)
   (list[i+1]===0?modelPaintBays:houseBays).add(list[i]);
 }else candidates.forEach((list,parent)=>{
  for(let i=0;i<list.length;i+=2){
   const b=list[i],domain=list[i+1];
   if(domain<2){
    (domain===0?modelPaintBays:houseBays).add(b);
    if(electronicsBays.has(b))electronicsBays.set(b,null);
   }else{
    if(modelPaintBays.has(b)||houseBays?.has(b)){electronicsBays.set(b,null);continue;}
    const key=parent*2**21+domain-1,previous=electronicsBays.get(b);
    if(previous===undefined)electronicsBays.set(b,key);
    else if(previous!==key)electronicsBays.set(b,null);
   }
  }
 });
 return result;
}
// Keep the old three-argument model-only proof for its existing callers/tests.
function modelPaintArcadeBays(bays,rows,lots){
 return qualifiedArcadeMerchandiseBays(bays,rows,lots).modelPaintBays;
}
function shopBay(b,modelPaintBays,houseStorageProof){
 const {row,pos:[x,z,exitYaw,width],index,shop,seed}=b;
 const hint=shopAddress(row,index);
 const districtId=shop.front==null?null:precinct(b.anchor[0],b.anchor[1]).id;
 const out={bay:true,districtId,storeDoor:true,building:true,tenant:shop,seed,kind:1,size:0,levels:1,x,z,width,exitYaw,road:row[9],
  arcade:!!row.arcade,depth:row.depth,parent:row[0],unit:index+1,number:row.number??(row[0]%900+100),
  hint,accent:shop.tone,generated:true,zone:palette[row[13]-1],name:shop.name+' · '+hint,label:row.arcade?'街坊商铺':'沿街商铺',
  text:'模拟 · '+shop.name+' · '+hint,key:'block-'+seed,coords:[x,z,exitYaw+Math.PI,0]};
 // Only an explicitly eligible generated bay can enable decorative toy stock.
 // Consult the existing parent model map after the ordinary catalogue setup;
 // missing parent IDs, any named/spec mother record or mapped parent fail closed.
 if(shop?.category==='play'&&shop.display==='ball'&&Number.isInteger(shop.brand)&&shop.brand>=99&&shop.brand<=107&&
  shop.id==='chain/'+shop.brand&&[0,1,3,4].includes(shop.front)&&Array.isArray(shop.items)&&shop.items.length===3&&
  shop.items.every(p=>['play-0','play-1','play-2','play-3','play-4'].includes(p?.id))&&new Set(shop.items.map(p=>p.id)).size===3&&
  Number.isSafeInteger(row[0])&&!row[8]&&!row[10]&&!facilities.has(row[0])&&Number.isFinite(x)&&Number.isFinite(z)&&!heldPlot(x,z))
  out.genericToyDisplayQualified=true;
 // Bakery displays also require an actual nameless, unassociated generated mother.
 // The ordinary catalogue has already removed protected plots; fail closed if
 // the bay or mother metadata is incomplete, without adding a flag to other bays.
 const r=width*.5;
 if(shop?.category==='bakery'&&shop.display==='bread'&&Number.isInteger(shop.brand)&&shop.brand>=9&&shop.brand<=17&&
  shop===retailRecipe(shop.brand)&&shop.id==='chain/'+shop.brand&&[0,1,2,3,4].includes(shop.front)&&Array.isArray(shop.items)&&shop.items.length===3&&
  shop.items.every(p=>['bakery-0','bakery-1','bakery-2','bakery-3','bakery-4'].includes(p?.id))&&new Set(shop.items.map(p=>p.id)).size===3&&
  Number.isSafeInteger(row[0])&&!row[8]&&!row[10]&&!facilities.has(row[0])&&Number.isFinite(x)&&Number.isFinite(z)&&Number.isFinite(width)&&width>0&&
  !heldPlot(x-r,z-r,x+r,z+r)&&(row.arcade===true||!!row[11]&&Number.isFinite(row[1])&&Number.isFinite(row[2])&&!heldPlot(row[1],row[2])))
  out.genericBakeryDisplayQualified=true;
 // Sports displays apply only to original generic merchandise in an eligible
 // anonymous generated mother; do not grant the flag to any other bay.
 if(shop?.category==='sport'&&shop.display==='ball'&&Number.isInteger(shop.brand)&&shop.brand>=63&&shop.brand<=71&&
  shop===retailRecipe(shop.brand)&&shop.id==='chain/'+shop.brand&&[1,2,3,4,5].includes(shop.front)&&Array.isArray(shop.items)&&shop.items.length===3&&
  shop.items.every(p=>['sport-0','sport-1','sport-2','sport-3','sport-4'].includes(p?.id))&&new Set(shop.items.map(p=>p.id)).size===3&&
  Number.isSafeInteger(row[0])&&!row[8]&&!row[10]&&!facilities.has(row[0])&&Number.isFinite(x)&&Number.isFinite(z)&&Number.isFinite(width)&&width>0&&
  !heldPlot(x-r,z-r,x+r,z+r)&&(row.arcade===true||!!row[11]&&Number.isFinite(row[1])&&Number.isFinite(row[2])&&!heldPlot(row[1],row[2])))
  out.genericSportDisplayQualified=true;
 // Repeated fixed price artwork may share a source only in a qualified
 // nameless generated daily shop; every product and interaction stays original.
 if(shop?.category==='daily'&&shop.display==='box'&&Number.isInteger(shop.brand)&&shop.brand>=0&&shop.brand<=8&&
  shop===retailRecipe(shop.brand)&&shop.id==='chain/'+shop.brand&&[0,1,2,4,5].includes(shop.front)&&Array.isArray(shop.items)&&shop.items.length===3&&
  shop.items.every(p=>['daily-0','daily-1','daily-2','daily-3','daily-4'].includes(p?.id)&&typeof p.name==='string'&&p.name.length>0&&Number.isFinite(p.price))&&new Set(shop.items.map(p=>p.id)).size===3&&
  Number.isSafeInteger(row[0])&&!row[8]&&!row[10]&&!facilities.has(row[0])&&Number.isFinite(x)&&Number.isFinite(z)&&Number.isFinite(width)&&width>0&&
  !heldPlot(x-r,z-r,x+r,z+r)&&(row.arcade===true||!!row[11]&&Number.isFinite(row[1])&&Number.isFinite(row[2])&&!heldPlot(row[1],row[2])))
  out.genericDailyPriceboardQualified=true;
 // Additional fixed price artwork: only these four exact anonymous families
 // may share a source. Their existing geometry and merchandise stay unchanged.
 if(shop&&Number.isInteger(shop.brand)&&(
  shop.category==='tech'&&shop.display==='box'&&shop.brand>=72&&shop.brand<=80&&[0,1,2,3,5].includes(shop.front)||
  shop.category==='craft'&&shop.display==='box'&&shop.brand>=54&&shop.brand<=62&&[0,1,3,4].includes(shop.front)||
  shop.category==='sport'&&shop.display==='ball'&&shop.brand>=63&&shop.brand<=71&&[1,2,3,4,5].includes(shop.front)||
  shop.category==='books'&&shop.display==='book'&&shop.brand>=36&&shop.brand<=44&&[1,2,3,4,5].includes(shop.front))&&
  shop===retailRecipe(shop.brand)&&shop.id==='chain/'+shop.brand&&Array.isArray(shop.items)&&shop.items.length===3&&
  shop.items.every(p=>[0,1,2,3,4].some(i=>p?.id===shop.category+'-'+i)&&typeof p.name==='string'&&p.name.length>0&&Number.isFinite(p.price))&&new Set(shop.items.map(p=>p.id)).size===3&&
  Number.isSafeInteger(row[0])&&!row[8]&&!row[10]&&!facilities.has(row[0])&&Number.isFinite(x)&&Number.isFinite(z)&&Number.isFinite(width)&&width>0&&
  !heldPlot(x-r,z-r,x+r,z+r)&&(row.arcade===true||!!row[11]&&Number.isFinite(row[1])&&Number.isFinite(row[2])&&!heldPlot(row[1],row[2])))
  out.genericOtherPriceboardQualified=true;
 // Reuse the existing soup tray only for exact canonical stock in an
 // anonymous generated food bay. The tenant and all transactions stay original.
 if(shop?.category==='food'&&shop.display==='bread'&&Number.isInteger(shop.brand)&&[81,82,83,84,85,86,88].includes(shop.brand)&&
  shop===retailRecipe(shop.brand)&&shop.id==='chain/'+shop.brand&&[1,4,5].includes(shop.front)&&Array.isArray(shop.items)&&shop.items.length===3&&
  shop.items.every(p=>['food-0','food-1','food-2','food-3','food-4'].includes(p?.id)&&goods.get(p.id)===p)&&new Set(shop.items.map(p=>p.id)).size===3&&shop.items.some(p=>p.id==='food-2')&&
  Number.isSafeInteger(row[0])&&!row[8]&&!row[10]&&!facilities.has(row[0])&&Number.isFinite(x)&&Number.isFinite(z)&&Number.isFinite(width)&&width>0&&
  !heldPlot(x-r,z-r,x+r,z+r)&&(row.arcade===true||!!row[11]&&Number.isFinite(row[1])&&Number.isFinite(row[2])&&!heldPlot(row[1],row[2])))
  out.genericFoodSoupQualified=true;
 // Only actual canonical beverage stock from an anonymous generated mother
 // can enable two decorative samples. Never mark unrelated bays.
 if(shop?.display==='cup'&&Number.isInteger(shop.brand)&&(
  shop.category==='tea'&&shop.brand>=19&&shop.brand<=26&&[0,2,3,4,5].includes(shop.front)||
  shop.category==='coffee'&&[27,28,34].includes(shop.brand)&&[0,5].includes(shop.front))&&
  shop===retailRecipe(shop.brand)&&shop.id==='chain/'+shop.brand&&Array.isArray(shop.items)&&shop.items.length===3&&
  shop.items.every(p=>[0,1,2,3,4].some(i=>p?.id===shop.category+'-'+i)&&goods.get(p.id)===p)&&new Set(shop.items.map(p=>p.id)).size===3&&
  shop.items.some(p=>shop.category==='tea'?p.id==='tea-0'&&p.name==='桂花乌龙':p.id==='coffee-1'&&p.name==='燕麦拿铁')&&
  Number.isSafeInteger(row[0])&&!row[8]&&!row[10]&&!facilities.has(row[0])&&Number.isFinite(x)&&Number.isFinite(z)&&Number.isFinite(width)&&width>0&&
  !heldPlot(x-r,z-r,x+r,z+r)&&(row.arcade===true||!!row[11]&&Number.isFinite(row[1])&&Number.isFinite(row[2])&&!heldPlot(row[1],row[2])))
  out.genericBeverageSampleQualified=true;
 // Fixed shelf prices are independent of decorative beverage samples. Only
 // exact canonical cup stock in a safe, anonymous generated mother qualifies.
 if(shop?.display==='cup'&&Number.isInteger(shop.brand)&&(
  shop.category==='tea'&&shop.brand>=18&&shop.brand<=26&&[0,2,3,4,5].includes(shop.front)||
  shop.category==='coffee'&&shop.brand>=27&&shop.brand<=35&&[0,1,2,4,5].includes(shop.front))&&
  shop===retailRecipe(shop.brand)&&shop.id==='chain/'+shop.brand&&Array.isArray(shop.items)&&shop.items.length===3&&
  shop.items.every(p=>[0,1,2,3,4].some(i=>p?.id===shop.category+'-'+i)&&goods.get(p.id)===p&&typeof p.name==='string'&&p.name.length>0&&Number.isFinite(p.price))&&new Set(shop.items.map(p=>p.id)).size===3&&
  Number.isSafeInteger(row[0])&&!row[8]&&!row[10]&&!facilities.has(row[0])&&Number.isFinite(x)&&Number.isFinite(z)&&Number.isFinite(width)&&width>0&&
  !heldPlot(x-r,z-r,x+r,z+r)&&(row.arcade===true||!!row[11]&&Number.isFinite(row[1])&&Number.isFinite(row[2])&&!heldPlot(row[1],row[2])))
  out.genericBeveragePriceboardQualified=true;
 if(modelPaintBays instanceof WeakSet&&modelPaintBays.has(b)===true&&modelPaintArcadeBay(b))out.genericModelPaintQualified=true;
 if(shop?.category==='house'&&houseStorageProof){
  const check=Object.getOwnPropertyDescriptor(houseStorageProof,houseStorageProofKey)?.value;
  if(typeof check==='function'&&check(b)===true&&houseStorageArcadeBay(b))out.genericHouseStorageQualified=true;
 }
 return out;
}
// The stock photo sheet supplies the light and depth behind the glass. Draw
// specialist racks once into that same canvas, before mullions and reflections.
function displayWindow(g,t,W,H,electronics=0){
 const type=t.category;
 const hardware=['hardware','lighting','paint','kitchen'].includes(type);
 const spokes=['autoparts','bike'].includes(type);
 const pet=type==='pet',grocery=['veg','fruit'].includes(type);
 const optical=['glasses','watch','photo'].includes(type);
 const instruments=type==='music';
 const stationery=['art','print','stationery'].includes(type);
 if(!(hardware||pet||spokes||grocery||optical||stationery||instruments||electronics))return;
 g.save();g.scale(W/512,H/320);
 const dark='#293137',warm='#fcdda2',ink=t.tone;
 const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
 const oval=(x,y,w,h,c)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);g.fill();};
 const shine=(x,y,r)=>{
  const light=g.createRadialGradient(x,y,1,x,y,r);
  light.addColorStop(0,'#ffedc598');light.addColorStop(1,'#ffe4b000');
  rect(x-r,y-r,2*r,2*r,light);
 };
 for(const u of [0,335]){
  g.save();g.translate(u,0);
  g.beginPath();
  // The new Canvas artwork must leave a real device-pixel margin inside
  // the original side-window support, including fractional-height canvases.
  if(electronics){
   const top=(Math.ceil(89*H/320)+1)*320/H;
   g.rect(1,top,175,320-top);
  }else g.rect(0,89,177,231);
  g.clip();
  const wall=g.createLinearGradient(3,0,164,0);
  wall.addColorStop(0,'#302e2b');wall.addColorStop(.37,hardware?'#988a71':'#9d7d60');wall.addColorStop(1,'#493934');
  rect(0,90,177,230,wall);rect(6,105,165,5,warm);shine(86,112,102);
  if(electronics){
   // The same two clipped side displays, two shelves and the three real
   // canonical products. Abstract silhouettes, not logos or new textures.
   for(let row=0;row<2;row++){
    const base=187+row*92;
    for(let col=0;col<3;col++){
     const x=32+col*56,shape=Number(t.items[col].id.at(-1)),c=(col+row+t.front)%2?ink:'#dfddd0';
     if(electronics===1){
      if(shape===0){ // phone case
       rect(x-15,base-56,30,51,dark);rect(x-12,base-53,24,45,c);
       rect(x-10,base-50,9,10,dark);rect(x-8,base-48,5,6,warm);
       rect(x-6,base-12,12,2,warm);
      }else if(shape===1){ // protective film
       rect(x-16,base-54,32,48,'#526a79');rect(x-13,base-51,26,42,'#bcd4d8');
       rect(x-10,base-48,20,2,warm);rect(x+7,base-45,2,31,'#f0e6d3');
      }else if(shape===2){ // ring holder
       rect(x-14,base-37,28,31,c);oval(x,base-30,13,14,dark);
       oval(x,base-30,9,10,'#d4d9d0');oval(x,base-30,6,7,'#60564c');
      }else if(shape===3){ // charging cable
       oval(x,base-29,21,17,dark);oval(x,base-29,16,12,'#d4d5cb');oval(x,base-29,12,8,dark);
       rect(x-22,base-27,14,4,dark);rect(x-23,base-30,6,10,warm);
       rect(x+12,base-20,11,4,dark);rect(x+18,base-23,6,9,warm);
      }else{ // power bank
       rect(x-17,base-48,34,41,dark);rect(x-14,base-45,28,35,c);
       rect(x-10,base-14,20,5,dark);for(let j=0;j<3;j++)rect(x-6+j*5,base-12,2,2,'#a8e0c9');
      }
     }else{
      if(shape===0){ // mouse
       oval(x,base-29,18,23,dark);oval(x,base-31,15,19,c);
       rect(x-1,base-48,2,18,dark);rect(x-3,base-42,6,9,warm);
      }else if(shape===1){ // keyboard
       rect(x-24,base-30,48,24,dark);
       for(let y=0;y<3;y++)for(let j=0;j<5;j++)rect(x-21+j*9,base-27+y*6,7,4,'#b5bfc2');
       rect(x-12,base-9,24,2,warm);
      }else if(shape===2){ // mouse pad
       rect(x-24,base-39,48,32,dark);rect(x-21,base-36,42,26,c);
       rect(x-18,base-33,36,2,warm);rect(x-22,base-11,44,2,'#53646b');
      }else if(shape===3){ // network cable
       oval(x,base-28,21,17,dark);oval(x,base-28,17,13,'#7da6c2');oval(x,base-28,12,8,dark);
       rect(x-22,base-31,13,4,'#7da6c2');rect(x-23,base-35,8,11,'#c4c8c1');
       rect(x+11,base-20,13,4,'#7da6c2');rect(x+18,base-23,6,10,warm);
      }else{ // expansion hub
       rect(x-23,base-31,46,24,dark);rect(x-20,base-28,40,17,c);
       for(let j=0;j<3;j++)rect(x-15+j*12,base-25,8,6,dark);
       rect(x+19,base-20,6,4,warm);
      }
     }
    }
    rect(1,base,175,7,'#382b21');rect(1,base,175,2,'#d2ae7b');
   }
  }else if(spokes||instruments){
   if(instruments){
    for(let i=0;i<3;i++){
     const x=30+i*55;
     rect(x-4,118,8,113,dark);oval(x,205,15,19,ink);oval(x,239,24,28,ink);
     oval(x,213,8,8,dark);rect(x-1,120,2,126,warm);rect(x-8,244,16,4,dark);
    }
   }else{
    for(let row=0;row<2;row++)for(let j=0;j<2;j++){
     const x=j*83+47,y=159+row*91;
     oval(x,y,38,38,dark);oval(x,y,29,29,'#8b969a');oval(x,y,26,26,'#333c43');
     for(let n=0;n<8;n++){g.save();g.translate(x,y);g.rotate(n*.7854);rect(-2,-27,4,27,'#ccd2d3');g.restore();}
     oval(x,y,8,8,ink);
    }
   }
  }else for(let row=0;row<4;row++){
   const base=149+row*44;
   for(let col=0;col<6;col++){
    const x=19+col*27,c=[ink,'#ed9444','#7d9762','#d55c3b','#4895a1','#efe8cd'][(col+row*3+t.front)%6];
    if(pet){
     rect(x-11,base-31,22,31,c);rect(x-11,base-31,22,3,warm);
     oval(x,base-11,5,4,'#f7f4e5');
     for(let j=-1;j<=1;j++)oval(x+5*j,base-18+Math.abs(j)*2,2,2,'#f7f4e5');
    }else if(grocery){
     for(let j=-1;j<=1;j++){
      const y=base-10-(1-Math.abs(j))*14;
      oval(x+j*8,y,9,10,type==='veg'?['#86a449','#9ba733','#ce7146','#467844'][row]:['#faac31','#be4a24','#aad768','#d47223'][row]);
      oval(x+j*8-2,y-4,2,2,warm);
     }
    }else if(optical){
     if(type==='glasses'){
      for(const dx of [-6,6]){oval(x+dx,base-13,6,5,dark);oval(x+dx,base-13,4.5,3.5,'#8396a0');}
      rect(x-2,base-15,4,2,warm);
     }else{
      if(type==='photo')rect(x-12,base-24,24,20,dark);
      oval(x,base-14,10,10,dark);oval(x,base-14,7,7,type==='photo'?'#4e6f7f':warm);
      rect(x-1,base-20,2,7,dark);
     }
    }else if(stationery){
     for(let j=0;j<4;j++){
      rect(x-10+j*5,base-29-j*2,3,29+j*2,j%2?warm:ink);
      rect(x-9+j*5,base-32-j*2,1,4,dark);
     }
     rect(x-11,base-16,22,16,c);
    }else if(row<2&&type==='hardware'){
     rect(x-3,base-32,6,25,dark);rect(x-11,base-34,22,7,'#dedbd5');rect(x-4,base-19,8,16,'#cf7625');
    }else{
     rect(x-12,base-24,24,24,c);rect(x-12,base-21,24,9,'#e8d4ac');rect(x-10,base-19,11,4,dark);
    }
   }
   rect(0,base,177,7,'#382b21');rect(0,base,177,2,'#d2ae7b');
  }
  g.restore();
 }
 g.restore();
}
function signPainter(d,photo,open,windowKey=null,windowSeal=null,windowTenant=null){
 const t=d.tenant,front=t.front,kind=windowTypes[t.category]??({
  pet:0,grain:0,snacks:0,nuts:0,special:0,watch:6,glasses:6,stationery:6,art:6,print:6,photo:6,
  juice:4,bags:7,plants:2,kitchen:0,tailor:7,hardware:0,outdoor:7
 })[t.category]??({
  cake:1,dessert:1,steam:3,grill:3,bowl:3,fruit:2,greens:2,roll:3,tin:4,cup:4,vase:2,pot:2,
  pen:6,paper:6,book:6,shirt:7,bag:7,shoe:7,glasses:7,car:8,ball:8,guitar:8})[t.display]??0;
 return (ctx,W,H)=>{
  const h=Math.round(H*.254),head=(front==null?d.seed%4===0:front===1||front===4)?'#eee2cf':t.tone,ink=head===t.tone?'#fff5d8':t.tone;
  const district=streetStyles[d.districtId];
  ctx.fillStyle=head;ctx.fillRect(0,0,W,h);
  if(district){
   ctx.fillStyle=district.trim;ctx.fillRect(0,h*.927,W,h*.073);
   ctx.fillStyle=district.ink;ctx.fillRect(0,0,W*.029,h*.936);
   // A local seal in the existing sign texture, also visible after closing.
   ctx.fillStyle='#fff5d8';ctx.font='bold '+Math.floor(h*.178)+'px sans-serif';
   ctx.textAlign='center';ctx.textBaseline='middle';
   [...district.name].forEach((c,i)=>ctx.fillText(c,W*.0145,h*(.162+.199*i),W*.027));
  }
  ctx.fillStyle=ink;
  if(front===1||front===5){
   for(let x=0;x<W;x+=W/28)ctx.fillRect(x,0,W/70,h*.09);
  }else if(front===3||front===4){
   ctx.fillRect(.02*W,h*.09,.96*W,2);ctx.fillRect(.02*W,h*.91,.96*W,2);
  }
  ctx.font='bold '+Math.round(h*(front===4?.46:.52))+'px '+(front===4||front===3?'serif':'sans-serif');
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.shadowColor='rgba(0,0,0,.35)';ctx.shadowOffsetY=2;
  ctx.fillText(t.name,W*.50,h*.51,W*.67);
  ctx.shadowOffsetY=0;
  if(front===0||front===3)ctx.fillRect(W*.11-h*.3,h*.2,h*.60,h*.60);
  else{ctx.beginPath();ctx.arc(W*.11,h*.5,h*.28,0,Math.PI*2);ctx.fill();}
  ctx.fillStyle=head;ctx.font='bold '+Math.round(h*.36)+'px serif';ctx.fillText(t.name[0],W*.11,h*.52);
  ctx.fillStyle=ink;
  const small=Math.max(11,Math.round(h*.186));
  ctx.font='bold '+small+'px sans-serif';
  if(d.shared)ctx.fillText('门厅',W*.91,h*.51);
  else{
   ctx.fillText(d.number+'号',W*.91,h*.365,W*.122);
   ctx.font=Math.round(small*.93)+'px sans-serif';
   ctx.fillText(d.arcade?d.unit+'铺':'附'+d.unit,W*.91,h*.668,W*.115);
  }
  ctx.fillStyle='#30414a';ctx.fillRect(0,h,W,H-h);
  if(open&&photo.naturalWidth){
   const electronics=windowSeal===electronicsWindowSeal&&windowTenant===t&&front===t.front&&photo.naturalWidth===1344&&photo.naturalHeight===896&&W===512&&
    Number.isSafeInteger(H)&&H===Math.max(128,Math.round(512*3.074/(d.width-.10)))?electronicsWindowEntry(d,t,windowKey,windowSeal):0;
   const w=photo.naturalWidth/3,k=photo.naturalHeight/3;
   ctx.drawImage(photo,kind%3*w+5,Math.floor(kind/3)*k+5,w-10,k-10,0,h,W,H-h);
   if(t.category==='tech'||t.display==='screen'){
    ctx.fillStyle='rgba(17,28,42,.83)';ctx.fillRect(0,h,W,H-h);
    if(!electronics)for(const offset of [.03,.67]){
     for(let j=0;j<2;j++){
      const x=W*offset,y=h+H*(.17+.222*j);
      const display=ctx.createLinearGradient(x,y,x+W*.297,y+H*.171);
      display.addColorStop(0,j?'#ce975e':'#669ec8');display.addColorStop(.58,j?'#744576':'#244074');display.addColorStop(1,'#abdbce');
      ctx.fillStyle='#151b20';ctx.fillRect(x-3,y-3,W*.30+6,H*.174+6);
      ctx.fillStyle=display;ctx.fillRect(x,y,W*.30,H*.174);
      ctx.fillStyle='#bbb5a9';ctx.fillRect(x,y+H*.19,W*.30,H*.015);
     }
    }
   }
   if(front!=null&&t.items?.length){
    if(electronics)displayWindow(ctx,t,W,H,electronics);else displayWindow(ctx,t,W,H);
    // Printed product cards behind the windows reference the same SKU as checkout.
    const n=front%3+1;
    for(let j=0;j<n;j++){
     const X=W*(j===1?.917:.083),Y=H*(j===2?.708:.54),p=t.items[j];
     ctx.fillStyle=front%2?'#fcf4da':t.tone;ctx.fillRect(X-W*.069,Y-H*.066,W*.138,H*.13);
     ctx.fillStyle=front%2?t.tone:'#ffedce';ctx.font='bold '+Math.round(H*.043)+'px sans-serif';
     ctx.fillText(p.name,X,Y-H*.022,W*.126);ctx.font='bold '+Math.round(H*.048)+'px sans-serif';
     ctx.fillText('¥ '+p.price,X,Y+H*.028,W*.125);
    }
   }
   if(d.seed%3===0&&!(front%3)){
    // A small hanging hours card stays below the transom and behind the glass.
    const X=W*.916,Y=H*.49,A=W*.108,B=H*.18;
    ctx.fillStyle='#f8efdc';ctx.fillRect(X,Y,A,B);
    ctx.fillStyle=t.tone;ctx.fillRect(X,Y,A,B*.33);
    ctx.fillStyle='#fff9ec';ctx.font='bold '+Math.round(B*.19)+'px sans-serif';
    ctx.fillText('营业时间',X+A*.5,Y+B*.177,A*.86);
    const hour=v=>Math.floor(v/60)+':'+String(v%60).padStart(2,'0');
    ctx.fillStyle='#302e2a';ctx.font='bold '+Math.round(B*.214)+'px sans-serif';
    if(t.hours[0]===t.hours[1])ctx.fillText('24 小时',X+A*.5,Y+B*.66,A*.89);
    else t.hours.forEach((v,i)=>ctx.fillText(hour(v),X+A*.5,Y+B*(.51+i*.29),A*.87));
   }
   const glass=ctx.createLinearGradient(0,h,0,H);
   glass.addColorStop(0,'rgba(9,14,23,.77)');glass.addColorStop(.29,'rgba(123,165,186,.28)');
   glass.addColorStop(.79,'rgba(19,34,42,.28)');glass.addColorStop(1,'rgba(13,20,24,.65)');
   ctx.fillStyle=glass;ctx.fillRect(0,h,W,H-h);
   ctx.fillStyle='rgba(219,239,247,.115)';
   ctx.beginPath();ctx.moveTo(0,h);ctx.lineTo(W*.49,h);ctx.lineTo(0,H*.73);ctx.fill();
  }else if(!open){
   for(let y=h;y<H;y+=6){
    ctx.fillStyle='#858882';ctx.fillRect(0,y,W,5);ctx.fillStyle='#a6aaa5';ctx.fillRect(0,y,W,1);
   }
   ctx.fillStyle=t.tone;ctx.fillRect(.38*W,.49*H,.24*W,.092*H);
   ctx.font='bold '+Math.round(H*.048)+'px sans-serif';ctx.fillStyle='#fff8e7';
   ctx.fillText('休息中',W*.5,H*.54);
  }
 };
}
function drawBay(k,d,ground,photo,updates,pavers,windowKey=null,windowSeal=null){
 const {x,z,width:w,exitYaw:yaw,seed,tenant:t}=d;
 const c=Math.cos(yaw),s=Math.sin(yaw),base=ground(x,z);
 const point=(u,y,v)=>[x+c*u+s*(v-1.22),base+y,z-s*u+c*(v-1.22)];
 const block=(u,y,v,W,H,D,color)=>k.box(...point(u,y,v),W,H,D,color,yaw);
 // A baked tenant with a front comes only from an unprotected bay.
 const style=streetStyles[d.districtId];
 const trim=style?.ink??['#807666','#253139','#314646','#4d3f39','#766049'][seed%5],light='#ece5cb';
 if(d.arcade){
  const ht=3.63+d.parent%3*.11;
  const coping=style?.ink??['#4a5357','#4d4140','#354b4b','#525965'][d.parent%4];
  block(0,3.21+(ht-3.21)/2,.064,w+.032,ht-3.21,.21,coping);
  block(0,ht+.032,-d.depth/2,w+.035,.092,d.depth+.34,'#888780');
  block(0,ht+.11,.062,w+.035,.18,.18,trim);
  block(0,ht+.09,-d.depth,w+.035,.16,.18,coping);
  if(seed%3===0){
   // Vents with a screen on the service side of the roof.
   block(w*.26,ht+.37,-d.depth*.67,1.07,.61,.58,'#adaca4');
   block(w*.26,ht+.36,-d.depth*.67+.298,.88,.41,.031,'#495454');
   for(let j=-2;j<=2;j++)block(w*.26,ht+.36+j*.074,-d.depth*.67+.322,.87,.024,.036,'#8c9390');
  }
  block(w*.48,1.77,.173,.078,3.49,.096,'#a69c8d');
  // A lower apron bridges the setback under the raised walking/cycling
  // strips. Its surface is below both markings and the main paving.
  k.finishBox(pavers,...point(0,.008,3.20),w+.034,.118,2.12,'#aca292',yaw);
  if(seed%5===1||seed%5===3){
   const side=seed%2?1:-1;
   for(const u of [-.32,.32]){
    block(w*u,3.30,.49,.046,.046,.69,'#545450');
    block(w*u,3.245,.828,.295,.114,.183,'#404344');
    block(w*u,3.174,.828,.248,.032,.157,'#fff1c6');
   }
   block(side*(w/2-.07),.31,.144,.183,.53,.31,'#989286');
  }
 }
 let open=d.shared||shopStatus(t).open,ready=photo.naturalWidth;
 const repaint=k.face(...point(0,1.643,.107),w-.10,3.074,signPainter(d,photo,open,windowKey,windowSeal,t),yaw,true,512);
 updates.push(()=>{
  const state=d.shared||shopStatus(t).open;
  if(state===open&&ready===photo.naturalWidth)return;
  open=state;ready=photo.naturalWidth;repaint(signPainter(d,photo,open,windowKey,windowSeal,t));
 });
 block(0,1.51,.04,w,3.29,.102,trim);
 block(0,3.205,.219,w,.10,.47,trim);
 block(0,2.422,.197,w,.085,.39,trim);
 block(0,.113,.185,w,.20,.34,'#797775');
 const door=Math.min(1.7,w*.40);
 for(const side of [-1,1]){
  block(side*(w/2-.06),1.64,.14,.12,3.31,.25,trim);
  block(side*door*.5,1.30,.15,.074,2.31,.13,trim);
  block(side*(door+w)*.25,1.30,.14,.046,2.30,.074,trim);
  block(side*door*.068,1.16,.257,.028,.48,.04,light);
  block(side*(door+w)*.25,.938,.157,(w-door)/2-.10,.117,.024,t.tone);
 }
 block(0,1.24,.146,.031,2.29,.068,trim);
 block(0,2.10,.173,w-.10,.06,.113,trim);
 // A recessed shop apron occupies the 2.35 m clear strip checked in GIS.
 k.finishBox(pavers,...point(0,.036,1.19),w+.017,.126,2.22,style?.stone??(seed%2?'#b8af9f':'#acaeaa'),yaw);
 block(0,.096,2.216,w,.032,.125,'#797974');
 block(0,.117,.402,door+.19,.11,.52,'#c3bbaa');
 block(0,.104,.911,door*.91,.015,.52,'#524543');
 if(style){
  const {form,ink,trim:edge}=style;
  const depth=.68+roll(seed,'projection',4)*.09;
  // Main sign and transom remain legible. Repeat the joints in the
  // apron, leaving a flat walking surface and both door leaves clear.
  canopy(k,(u,h,v)=>point(u,h,v+.092+depth/2),yaw,w-.044,3.222,depth,style,seed);
  for(const a of [-1,1]){
   const u=a*(w*.5-.102);
   block(u,1.27,.242,.132,2.36,.174,ink);
   block(u,.405,.277,.195,.478,.211,edge);
   block(u,2.305,.283,.197,.195,.237,edge);
   if(['fin','pergola','tile'].includes(form))for(let i=0;i<3;i++)
    block(u-a*(.106+i*.065),1.46,.201,.032,1.81,.125,i===1?edge:ink);
   if(form==='truss'||form==='saw'||form==='wing')
    k.rod(...point(u,2.26,.32),...point(u,3.19,.81),.063,edge);
  }
  const finish=roll(seed,'apron',3);
  block(0,.107,2.043,w-.14,.015,.093,ink);
  if(finish===0)for(let j=-2;j<=2;j++)k.box(...point(j*.353,.108,1.785),.199,.015,.199,edge,yaw+.785);
  else for(const a of [-1,1])block(a*(w*.5-.136),.108,1.308,.102,.015,1.36,finish===1?edge:ink);
  if(form==='blade'||form==='wave'||form==='arch'){
   block(0,2.43,.432,w-.31,.063,.642,form==='arch'?edge:'#74969d');
   block(0,2.413,.755,w-.29,.066,.039,edge);
  }
 }else if(t.front===1||t.front===3){
  block(0,2.42,.49,w-.12,.085,.82,t.front===1?'#af916a':trim);
  for(const u of [-.36,.36])block(u*w,2.36,.78,.57,.055,.14,'#ffe9ad');
 }else if(t.front===4){
  for(const side of [-1,1])for(let j=0;j<3;j++)block(side*(w*.5-.14-j*.084),1.29,.226,.051,2.25,.115,'#946a48');
 }else if(t.front===5)block(0,3.14,.19,w-.14,.043,.14,'#fff4cf');
 const food=t.front!=null?[0,2].includes(t.front):['tea','bakery','food','coffee','flower'].includes(t.category);
 if(food&&seed%3!==1&&(!style||!['blade','wave','arch','arcade'].includes(style.form))){
  const n=2*Math.floor(w/.94)+1;
  for(let j=0;j<n;j++){
   const u=w*((j+.5)/n-.5),col=j%2?light:t.tone;
   k.box(...point(u,2.39,.49),w/n,.056,.85,col,yaw,.18);
   block(u,2.237,.90,w/n,.148,.046,col);
  }
 }else{
  block(0,2.365,.302,w-.18,.039,.062,'#ffe5b4');
 }
}
export async function cityBuildings(T,m,world,ground,regions=[],strips=[],outer=[],lots=[]){
 palette=regions;shopsBySeed.clear();
 const [rows]=await Promise.all([fetch(new URL('./assets/blocks.json',import.meta.url)).then(r=>r.json()),loadProps(T)]);
 for(const row of outer)rows.push(row);
 facilities=prepareFacilities(rows,lots);
 const retail=[],photo=textureImage();
 const pavers=groundFinish(new T.MeshStandardMaterial({roughness:.91}),'pavers');
 photo.src=new URL('./assets/shop-windows.webp',import.meta.url).href;
 if(Object.isExtensible(m))Object.defineProperty(m,'shopWindowPhoto',{value:photo,configurable:true});
 const bays=assignFronts(rows,strips,palette,'__MZ_SHOP_CODES__');
 const {modelPaintBays,houseStorageProof,electronicsWindowProof}=qualifiedArcadeMerchandiseBays(bays,rows,lots,true,true);
 // 916230736 is now four Xindi parts. Discard only its legacy inferred
 // office lobby AFTER the eight west-side bays have taken their stable IDs.
 const xindi=rows.findIndex(([seed])=>seed===2745318977);
 if(xindi!==-1){
  facilities.delete(rows[xindi][0]);
  rows.splice(xindi,1);
 }
 for(const row of rows)if(row[13]<0||row[13]&&row[10]==='mall'){
  const d=entry(row),suites=[];
  const {perFloor}=buildingCapacity(d);
  for(let f=1;f<=d.levels;f++)for(let i=1;i<=perFloor;i++){
   const shop=shopUnit(d,f,i);
   suites.push({shop,room:100*f+i,term:(shop.name+shop.label+shop.items.map(t=>t.name).join(' ')).toLowerCase()});
  }
  shopsBySeed.set(d.seed,suites);retail.push(row);
 }
 function stores(q,start){
  const text=q.trim().toLowerCase(),out=[];
  for(const row of retail){
   const d=entry(row),list=shopsBySeed.get(d.seed);
   const match=list.find(s=>s.term.includes(text))??((d.name+d.road+d.label).includes(text)?list[0]:null);
   if(match)out.push({...d,tenant:match.shop,unitNumber:match.room,
    distance:Math.hypot(d.x-start.x,d.z-start.z)});
  }
  // Partition by distance, then keep only nearby matches. The map does not
  // allocate scene entries for tens of thousands of off-screen doors.
  const found=[];
  const limit=180,token=text.replace(/\s/g,'');
  let cutoff=Infinity;
  for(const bay of bays){
   const dx=bay.pos[0]-start.x,dz=bay.pos[1]-start.z,dist=dx*dx+dz*dz;
   if(dist>cutoff)continue;
   if(token){
    bay.term??=[bay.shop.front!=null?precinct(bay.anchor[0],bay.anchor[1]).name:'',bay.shop.name+' · '+shopAddress(bay.row,bay.index),bay.row.arcade?'街坊商铺':'沿街商铺',bay.row[8],bay.shop.label,...bay.shop.items.map(t=>t.name)].join('/').replace(/\s/g,'').toLowerCase();
    if(!bay.term.includes(token))continue;
   }
   found.push({bay,dist});
   if(found.length===limit*2){
    found.sort((a,b)=>a.dist-b.dist);found.length=limit;cutoff=found[limit-1].dist;
   }
  }
  found.sort((a,b)=>a.dist-b.dist);
  for(const {bay,dist} of found.slice(0,limit))out.push({...shopBay(bay,modelPaintBays,houseStorageProof),distance:Math.sqrt(dist)});
  return out.sort((a,b)=>a.distance-b.distance);
 }
 const wings=new Map(rows.filter(r=>facilities.get(r[0])?.bridge).map(r=>[r[0],r]));
 const venues=rows.filter(r=>r[10]).map(r=>entry(r));
 const cells=new Map(),tiles=new Map();
 for(const row of rows){
  const k=code(row[1],row[2]);
  if(!cells.has(k))cells.set(k,[]);
  cells.get(k).push(row);
 }
 for(const bay of bays){
  const id=code(bay.pos[0],bay.pos[1]);
  if(!cells.has(id))cells.set(id,[]);
  cells.get(id).push(bay);
 }
 function around(x,z,range,fn){
  const key=code(x,z);
  for(let i=-range;i<=range;i++)for(let j=-range;j<=range;j++){
   const id=key+i*10000+j;
   if(cells.has(id))fn(id,cells.get(id));
  }
 }
 let last,queue=[],minute=-1;
 function update(x,z,hidden){
  const cell=hidden?null:code(x,z);
  if(cell!==last){
   last=cell;queue=[];
   const keep=new Set();
   if(!hidden)around(x,z,1,(id,list)=>{keep.add(id);if(!tiles.has(id))queue.push([id,list]);});
   queue.sort(([a],[b])=>Math.abs(a-cell)-Math.abs(b-cell));
   for(const [id,g] of tiles)if(!keep.has(id)){
    world.remove(g);tiles.delete(id);
    for(const o of g.children){
     if(o.isInstancedMesh)o.dispose();
     else {o.material.map.dispose();o.material.dispose();}
    }
   }
  }
  if(queue.length){
   const [id,list]=queue.shift(),g=new T.Group(),kit=landmarkKit(T,m,g,()=>0);
   const updates=g.userData.shopWindows=[];
   for(const row of list){
    if(row.pos){
     const d=shopBay(row,modelPaintBays,houseStorageProof),key=electronicsWindowPermit(row,d,electronicsWindowProof);
     if(key===null)drawBay(kit,d,ground,photo,updates,pavers);
     else drawBay(kit,d,ground,photo,updates,pavers,key,electronicsWindowSeal);
    }
    else{
     const d=entry(row);
     if(d.first&&!d.spec&&d.width>=3.2){
      // An existing commercial lobby remains open to other floors after hours.
      drawBay(kit,{...d,shared:true,tenant:d.first,width:Math.min(d.width-.08,5+d.seed%6)},ground,photo,updates,pavers);
     }else facade(kit,T,d,ground);
    }
   }
   kit.finish();world.add(g);tiles.set(id,g);
  }
  const clock=Math.floor(day.minute)+(photo.naturalWidth?1440:0);
  if(minute!==clock){
   minute=clock;
   for(const g of tiles.values())for(const repaint of g.userData.shopWindows)repaint();
  }
 }
 // Reuse the facade bins, including perimeter arcades and suburban
 // storefronts. Count an indoor shopping centre as a single entrance.
 function shopCount(x,z){
  let n=0;
  around(x,z,2,(_,list)=>{for(const row of list){
   if(!row.pos&&!shopsBySeed.has(row[0]))continue;
   const a=row.pos?row.pos[0]:row[1],b=row.pos?row.pos[1]:row[2];
   if((a-x)**2+(b-z)**2<120**2)n++;
  }});
  return n;
 }
 function nearby(x,z){
  const result=[];
  around(x,z,1,(_,list)=>{for(const row of list){
   if(row.pos){
    if(Math.hypot(row.pos[0]-x,row.pos[1]-z)<2.38)result.push(shopBay(row,modelPaintBays,houseStorageProof));
   }else if(Math.hypot(row[1]-x,row[2]-z)<2.5)result.push(entry(row));
  }});
  return result;
 }
 function search(q,start){
  const list=[],term=q.toLowerCase().replace(/\s/g,'');
  for(const row of rows){
   const dx=row[1]-start.x,dz=row[2]-start.z;
   if(term){
    // Search thousands of names without sampling materials or the mask.
    const d=entry(row,false);
    if(!(d.name+d.road+d.label+kinds[d.kind]+(d.facility?.lot?.name??"")+(d.facility?.wing??"")+(d.facility?.scale??"")).replace(/\s/g,'').toLowerCase().includes(term))continue;
   }
   list.push({row,r:dx*dx+dz*dz});
  }
  return list.sort((a,b)=>a.r-b.r).slice(0,100).map(({row,r})=>({...entry(row),distance:Math.sqrt(r)}));
 }
 return {update,nearby,search,venues,stores,shopCount,wing:seed=>wings.has(seed)?entry(wings.get(seed)):null,count:rows.length,facilityCount:facilities.size,bayCount:bays.length,arcadeCount:strips.length,commercialCount:retail.filter(r=>r[13]<0).length,get windowsReady(){return !!photo.naturalWidth;}};
}
