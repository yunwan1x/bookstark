import {facilityPart,facilityFinish,fashionRack} from './facility-parts.js';
import {stockHanger} from './home-furniture.js';
import {interiorParts} from './interior-parts.js';
import {prop} from '../world/city-props.js';
import {packageDisplay,bakeryLoaf} from '../commerce/shop-layout.js';
import {retailRecipe,goods as catalogueGoods} from '../commerce/tenants.js';
import {toyParts} from '../gameplay/toy-models.js';
import {printBoard} from '../landmarks/landmark-kit.js';
import {mealTray} from '../commerce/meal-service.js';

const goods=['城市明信片','纪念手账','合肥画册'],prices=[8,14,22];
const jobs=['住户','店员','职员','老师','库管员','客房服务员','医生'];
const names=['方','沈','徐','梁','林','郑','周','陶','章','何','许','朱','马','顾','吴','陈'];
import {climate,heldPlot,household,householdAt,quarter} from '../world/district-mods.js';
const covers=['#6a888c','#c08067','#647a9d','#a99978','#9c837e'];

// Additional fixed priceboard eligibility. Share the existing daily artwork
// implementation only; the daily qualifier and existing sport display remain independent.
function genericOtherPriceboard(entry,info,plan){
 const t=info.tenant,r=entry.width*.5;
 return entry.genericOtherPriceboardQualified===true&&Number.isSafeInteger(entry.parent)&&entry.bay===true&&entry.generated===true&&!entry.facility&&!entry.spec&&
  !info.decor&&!info.program&&Number.isFinite(entry.x)&&Number.isFinite(entry.z)&&Number.isFinite(entry.width)&&entry.width>0&&!heldPlot(entry.x-r,entry.z-r,entry.x+r,entry.z+r)&&
  t===entry.tenant&&t&&Number.isInteger(t.brand)&&(
   t.category==='tech'&&t.display==='box'&&t.brand>=72&&t.brand<=80&&[0,1,2,3,5].includes(t.front)||
   t.category==='craft'&&t.display==='box'&&t.brand>=54&&t.brand<=62&&[0,1,3,4].includes(t.front)||
   t.category==='sport'&&t.display==='ball'&&t.brand>=63&&t.brand<=71&&[1,2,3,4,5].includes(t.front)||
   t.category==='books'&&t.display==='book'&&t.brand>=36&&t.brand<=44&&[1,2,3,4,5].includes(t.front))&&
  t===retailRecipe(t.brand)&&t.id==='chain/'+t.brand&&Array.isArray(t.items)&&t.items.length===3&&
  t.items.every(p=>[0,1,2,3,4].some(i=>p?.id===t.category+'-'+i)&&typeof p.name==='string'&&p.name.length>0&&Number.isFinite(p.price))&&new Set(t.items.map(p=>p.id)).size===3&&
  typeof info.color==='string'&&plan.zones.filter(z=>z.type==='shop').length===2;
}
// Static paired price artwork in this one ordinary generated room. No global
// texture cache, comparison paint/readback, font loading or change of text.
const dailyPriceSKUs=['daily-0','daily-1','daily-2','daily-3','daily-4'];
function genericDailyPriceboard(entry,info,plan){
 const t=info.tenant,r=entry.width*.5;
 return entry.genericDailyPriceboardQualified===true&&Number.isSafeInteger(entry.parent)&&entry.bay===true&&entry.generated===true&&!entry.facility&&!entry.spec&&
  !info.decor&&!info.program&&Number.isFinite(entry.x)&&Number.isFinite(entry.z)&&Number.isFinite(entry.width)&&entry.width>0&&!heldPlot(entry.x-r,entry.z-r,entry.x+r,entry.z+r)&&
  t===entry.tenant&&t?.category==='daily'&&t.display==='box'&&Number.isInteger(t.brand)&&t.brand>=0&&t.brand<=8&&t===retailRecipe(t.brand)&&
  t.id==='chain/'+t.brand&&[0,1,2,4,5].includes(t.front)&&Array.isArray(t.items)&&t.items.length===3&&
  t.items.every(p=>dailyPriceSKUs.includes(p?.id)&&typeof p.name==='string'&&p.name.length>0&&Number.isFinite(p.price))&&new Set(t.items.map(p=>p.id)).size===3&&
  typeof info.color==='string'&&plan.zones.filter(z=>z.type==='shop').length===2;
}
// Only original fixed shelf art; this qualifier does not select drink samples.
function genericBeveragePriceboard(entry,info,plan){
 const t=info.tenant,r=entry.width*.5;
 return entry.genericBeveragePriceboardQualified===true&&Number.isSafeInteger(entry.parent)&&entry.bay===true&&entry.generated===true&&entry.storeDoor===true&&entry.kind===1&&!entry.facility&&!entry.spec&&
  !info.decor&&!info.program&&!info.plan&&Number.isFinite(entry.x)&&Number.isFinite(entry.z)&&Number.isFinite(entry.width)&&entry.width>0&&!heldPlot(entry.x-r,entry.z-r,entry.x+r,entry.z+r)&&
  t===entry.tenant&&t?.display==='cup'&&Number.isInteger(t.brand)&&(
   t.category==='tea'&&t.brand>=18&&t.brand<=26&&[0,2,3,4,5].includes(t.front)||
   t.category==='coffee'&&t.brand>=27&&t.brand<=35&&[0,1,2,4,5].includes(t.front))&&
  t===retailRecipe(t.brand)&&t.id==='chain/'+t.brand&&Array.isArray(t.items)&&t.items.length===3&&
  t.items.every(p=>[0,1,2,3,4].some(i=>p?.id===t.category+'-'+i)&&catalogueGoods.get(p.id)===p&&typeof p.name==='string'&&p.name.length>0&&Number.isFinite(p.price))&&new Set(t.items.map(p=>p.id)).size===3&&
  typeof info.color==='string'&&Array.isArray(plan?.zones)&&plan.zones.filter(z=>z.type==='shop').length===2;
}
function dailyPriceFonts(){
 // With no registered web-font faces, the original synchronous owner uses
 // the same system fallback. Do not wait for fonts or trigger a font load.
 try{
  const f=globalThis.document?.fonts;
  return f&&f.status==='loaded'&&f.size===0?f:null;
 }catch{return null}
}
function dailyPriceCache(k,v,entry,info,plan){
 if((!genericDailyPriceboard(entry,info,plan)&&!genericOtherPriceboard(entry,info,plan)&&!genericBeveragePriceboard(entry,info,plan))||typeof k.face!=='function'||typeof k.staticFaceFromSource!=='function'||!Array.isArray(v.root?.children))return null;
 const fonts=dailyPriceFonts();
 return fonts?{fonts,rows:new Map(),disabled:false}:null;
}
function dailyPriceSource(source){
 return source?.isTextureSource===true&&source.version===1&&source.dataReady&&typeof source.data?.getContext==='function'&&source.data.width===384&&source.data.height===187;
}
function dailyPriceboard(k,v,cache,x,z,product,color){
 const title=product.name,sub='¥ '+product.price,old=()=>v.board(k,x,1.50,z,.74,.36,title,sub,'',color);
 if(!cache||cache.disabled)return old();
 const stop=()=>{cache.disabled=true;cache.rows.clear()};
 if(dailyPriceFonts()!==cache.fonts){stop();return old()}
 const signature=JSON.stringify(['',title,sub,color,.74,.36,384,0,true]),prior=cache.rows.get(product);
 if(prior){
  if(prior.signature!==signature||!dailyPriceSource(prior.source)){stop();return old()}
  const n=v.root.children.length;
  try{
   if(k.staticFaceFromSource(x,1.50,z,.74,.36,prior.source,0,true,384)===true){cache.rows.delete(product);return;}
  }catch(error){
   // If a renderer failed after actually mounting a mesh, preserve its
   // original exception; never insert a second face over that mesh.
   if(v.root.children.length!==n)throw error;
  }
  stop();return old();
 }
 const n=v.root.children.length;
 k.face(x,1.50,z,.74,.36,printBoard({tag:'',title,sub,color}),0,true,384,true);
 // This first original artwork is already painted even if the capture is
 // unsupported. Keep it, disable reuse and draw subsequent faces normally.
 try{
  const panel=v.root.children.at(-1),source=panel?.material?.map?.source;
  if(v.root.children.length===n+1&&panel.geometry===v.materials.panel&&dailyPriceSource(source)&&dailyPriceFonts()===cache.fonts){
   cache.rows.set(product,{signature,source});return;
  }
 }catch{/* Unavailable source provenance: leave the original first face. */}
 stop();
}

// Only the two original middle-centre soup samples in a qualified anonymous
// food bay reuse the existing meal tray. Keep all other merchandise unchanged.
function genericFoodSoup(entry,info,plan){
 const t=info.tenant,r=entry.width*.5;
 return entry.genericFoodSoupQualified===true&&Number.isSafeInteger(entry.parent)&&entry.bay===true&&entry.generated===true&&entry.storeDoor===true&&entry.kind===1&&!entry.facility&&!entry.spec&&
  !info.decor&&!info.program&&Number.isFinite(entry.x)&&Number.isFinite(entry.z)&&Number.isFinite(entry.width)&&entry.width>0&&!heldPlot(entry.x-r,entry.z-r,entry.x+r,entry.z+r)&&
  t===entry.tenant&&t?.category==='food'&&t.display==='bread'&&Number.isInteger(t.brand)&&[81,82,83,84,85,86,88].includes(t.brand)&&t===retailRecipe(t.brand)&&
  t.id==='chain/'+t.brand&&[1,4,5].includes(t.front)&&Array.isArray(t.items)&&t.items.length===3&&
  t.items.every(p=>['food-0','food-1','food-2','food-3','food-4'].includes(p?.id)&&catalogueGoods.get(p.id)===p)&&new Set(t.items.map(p=>p.id)).size===3&&t.items.some(p=>p.id==='food-2')&&
  plan.zones.filter(z=>z.type==='shop').length===2;
}
function foodSoupTray(k,x,z){
 const scale=.70,y=.10+2*.54+.059/2+.0007;
 const part=emit=>(a,b,c,w,h,d,color,...rest)=>emit(x+a*scale,y+b*scale,z+c*scale,w*scale,h*scale,d*scale,color,...rest);
 mealTray({box:part(k.box),cyl:part(k.cyl),ball:part(k.ball),
  rod:(a,b,c,A,B,C,width,color)=>k.rod(x+a*scale,y+b*scale,z+c*scale,x+A*scale,y+B*scale,z+C*scale,width*scale,color)},'soup');
}

// Two existing middle-centre samples may reuse the meal-service drink tray.
// Recheck the original tenant, stock, ordinary room and positive producer.
function genericBeverageSample(entry,info,plan){
 const t=info.tenant,r=entry.width*.5;
 if(entry.genericBeverageSampleQualified!==true||!Number.isSafeInteger(entry.parent)||entry.bay!==true||entry.generated!==true||entry.storeDoor!==true||entry.kind!==1||entry.facility||entry.spec||
  info.decor||info.program||info.plan||!Number.isFinite(entry.x)||!Number.isFinite(entry.z)||!Number.isFinite(entry.width)||entry.width<=0||heldPlot(entry.x-r,entry.z-r,entry.x+r,entry.z+r)||
  !t||t!==entry.tenant||t.display!=='cup'||!Number.isInteger(t.brand)||!(
   t.category==='tea'&&t.brand>=19&&t.brand<=26&&[0,2,3,4,5].includes(t.front)||
   t.category==='coffee'&&[27,28,34].includes(t.brand)&&[0,5].includes(t.front))||
  t!==retailRecipe(t.brand)||t.id!=='chain/'+t.brand||!Array.isArray(t.items)||t.items.length!==3||
  !t.items.every(p=>[0,1,2,3,4].some(i=>p?.id===t.category+'-'+i)&&catalogueGoods.get(p.id)===p)||new Set(t.items.map(p=>p.id)).size!==3||
  !t.items.some(p=>t.category==='tea'?p.id==='tea-0'&&p.name==='桂花乌龙':p.id==='coffee-1'&&p.name==='燕麦拿铁')||
  !Array.isArray(plan?.zones)||plan.zones.filter(z=>z.type==='shop').length!==2)return null;
 return t.category==='tea'?'drink':'coffee';
}
function beverageSampleTray(k,x,z,kind){
 const scale=.80,y=.10+2*.54+.059/2-.0009;
 const part=emit=>(a,b,c,w,h,d,color,...rest)=>emit(x+a*scale,y+b*scale,z+c*scale,w*scale,h*scale,d*scale,color,...rest);
 mealTray({box:part(k.box),cyl:part(k.cyl),
  rod:(a,b,c,A,B,C,width,color)=>k.rod(x+a*scale,y+b*scale,z+c*scale,x+A*scale,y+B*scale,z+C*scale,width*scale,color)},kind);
}

// Only the middle two shelves of original canonical model-paint stock reuse
// the existing tin artwork. The recipe, catalogue and all transactions stay old.
function genericModelPaint(entry,info,plan){
 const t=info.tenant,r=entry.width*.5;
 return entry.genericModelPaintQualified===true&&entry.arcade===true&&entry.bay===true&&entry.generated===true&&entry.storeDoor===true&&entry.kind===1&&
  Number.isSafeInteger(entry.parent)&&entry.parent>=0&&entry.parent<=0xffffffff&&Number.isSafeInteger(entry.unit)&&entry.unit>0&&
  Number.isSafeInteger(entry.seed)&&entry.seed===2**49+entry.parent*65536+entry.unit-1&&!entry.facility&&!entry.spec&&
  !info.decor&&!info.program&&!info.plan&&Number.isFinite(entry.x)&&Number.isFinite(entry.z)&&Number.isFinite(entry.width)&&entry.width>0&&!heldPlot(entry.x-r,entry.z-r,entry.x+r,entry.z+r)&&
  t===entry.tenant&&t?.category==='model'&&t.display==='car'&&[388,390,392,394,395].includes(t.brand)&&[0,1,4,5].includes(t.front)&&
  t===retailRecipe(t.brand)&&t.id==='chain/'+t.brand&&Array.isArray(t.items)&&t.items.length===3&&
  t.items.every(p=>/^model-[0-4]$/.test(p?.id)&&catalogueGoods.get(p.id)===p&&typeof p.name==='string'&&p.name.length>0&&Number.isFinite(p.price))&&new Set(t.items.map(p=>p.id)).size===3&&
  t.items.some(p=>p===catalogueGoods.get('model-4')&&p.name==='模型漆'&&p.price===8)&&Array.isArray(plan?.zones)&&plan.zones.filter(z=>z.type==='shop').length===2;
}

// Only the true canonical storage-box SKU gets the existing simple box
// stock shape. The producer proved original arcade/row/lot ownership.
function genericHouseStorage(entry,info,plan){
 if(!Object.hasOwn(entry,'genericHouseStorageQualified')||entry.genericHouseStorageQualified!==true||
  entry.arcade!==true||entry.bay!==true||entry.generated!==true||entry.storeDoor!==true||entry.building!==true||entry.kind!==1||entry.size!==0||entry.levels!==1||
  !Number.isSafeInteger(entry.parent)||entry.parent<0||entry.parent>0xffffffff||!Number.isSafeInteger(entry.unit)||entry.unit<1||entry.unit>65536||
  !Number.isSafeInteger(entry.seed)||entry.seed!==2**49+entry.parent*65536+entry.unit-1||entry.facility||entry.spec||
  info.decor||info.program||info.plan||!Number.isFinite(entry.x)||!Number.isFinite(entry.z)||!Number.isFinite(entry.width)||entry.width<=0)return false;
 const t=info.tenant,r=entry.width*.5;
 if(heldPlot(entry.x-r,entry.z-r,entry.x+r,entry.z+r)||quarter(entry.x,entry.z,entry.zone).key!=='business'||
  t!==entry.tenant||t?.category!=='house'||t.display!=='lamp'||![416,417,418,420,422].includes(t.brand)||![0,1,5].includes(t.front)||
  t!==retailRecipe(t.brand)||t.id!=='chain/'+t.brand||!Array.isArray(t.items)||t.items.length!==3||
  !Object.hasOwn(t.items,0)||!Object.hasOwn(t.items,1)||!Object.hasOwn(t.items,2)||
  !t.items.every(p=>/^house-[0-4]$/.test(p?.id)&&catalogueGoods.get(p.id)===p&&typeof p.name==='string'&&p.name.length>0&&Number.isFinite(p.price))||
  new Set(t.items.map(p=>p.id)).size!==3||!t.items.some(p=>p===catalogueGoods.get('house-2')&&p.name==='收纳盒'&&p.price===24))return false;
 // Ordinary suitePlan has both complete mirrored shops, lounge and reception.
 // Do not partially alter stock when a different/custom layout reaches it.
 if(plan?.W!==5||plan.D!==5.7||!Array.isArray(plan.zones)||plan.zones.length!==4||!Array.isArray(plan.walls)||plan.walls.length||
  !Array.isArray(plan.gaps)||plan.gaps.length||![-1,1].includes(info.mirror))return false;
 for(let i=0;i<4;i++){
  const d=Object.getOwnPropertyDescriptor(plan.zones,i);
  if(!d||!Object.hasOwn(d,'value'))return false;
  const z=d.value,side=(i%2?1:-1)*info.mirror;
  if(z?.type!==['lounge','reception','shop','shop'][i]||z.side!==side||z.x!==side*(plan.W+.92)/2||
   z.z!==(i<2?plan.D/2:-plan.D/2)||z.width!==plan.W-.92||z.depth!==plan.D)return false;
 }
 return true;
}

// Stock sports packages replace only the non-ball products on qualified bays.
// The ball products, original counters, prices and checkout remain unchanged.
const sportSKUs=['sport-0','sport-1','sport-2','sport-3','sport-4'];
function genericSportShelf(entry,info,index){
 const t=info.tenant,r=entry.width*.5;
 return entry.genericSportDisplayQualified===true&&Number.isSafeInteger(entry.parent)&&entry.bay===true&&entry.generated===true&&!entry.facility&&!entry.spec&&
  Number.isFinite(entry.x)&&Number.isFinite(entry.z)&&Number.isFinite(entry.width)&&entry.width>0&&!heldPlot(entry.x-r,entry.z-r,entry.x+r,entry.z+r)&&
  t===entry.tenant&&t?.category==='sport'&&t.display==='ball'&&Number.isInteger(t.brand)&&t.brand>=63&&t.brand<=71&&t===retailRecipe(t.brand)&&
  t.id==='chain/'+t.brand&&[1,2,3,4,5].includes(t.front)&&Array.isArray(t.items)&&t.items.length===3&&
  t.items.every(p=>sportSKUs.includes(p?.id))&&new Set(t.items.map(p=>p.id)).size===3&&sportSKUs.slice(2).includes(t.items[index]?.id);
}
function sportShelfStock(k,x,z,side,j,l,sku,accent){
 const i=sportSKUs.indexOf(sku)-2,floor=.10+j*.54+.059/2;
 const h=Math.min(j===3?.10:Infinity,[.108,.074,.13][i]);
 const emit=(u,y,v,w,H,d,c)=>k.box(x-side*v,y+floor-.5901,z+u,d,H,w,c);
 const label=(u,y,v,w,H,c)=>{if(l===0)emit(u,y,v,w,H,.006,c)};
 packageDisplay(emit,label,0,0,.20,h,.127,[covers[2],'#e0ded4',covers[1]][i],false,accent);
}

// Stock bakery displays only for qualified anonymous generated bays. The
// tenant catalogue, stated prices, stock and checkout are still the old ones.
const bakerySKUs=['bakery-0','bakery-1','bakery-2','bakery-3','bakery-4'];
function genericBakeryShelf(entry,info,index){
 const t=info.tenant,r=entry.width*.5;
 return entry.genericBakeryDisplayQualified===true&&Number.isSafeInteger(entry.parent)&&entry.bay===true&&entry.generated===true&&!entry.facility&&!entry.spec&&
  Number.isFinite(entry.x)&&Number.isFinite(entry.z)&&Number.isFinite(entry.width)&&entry.width>0&&!heldPlot(entry.x-r,entry.z-r,entry.x+r,entry.z+r)&&
  t===entry.tenant&&t?.category==='bakery'&&t.display==='bread'&&Number.isInteger(t.brand)&&t.brand>=9&&t.brand<=17&&t===retailRecipe(t.brand)&&
  t.id==='chain/'+t.brand&&[0,1,2,3,4].includes(t.front)&&Array.isArray(t.items)&&t.items.length===3&&
  t.items.every(p=>bakerySKUs.includes(p?.id))&&new Set(t.items.map(p=>p.id)).size===3&&bakerySKUs.includes(t.items[index]?.id);
}
function bakeryTray(k,x,z,j){
 const floor=.10+j*.54+.059/2;
 // A shallow tray and paper insert fit inside the original steel sides.
 k.box(x,floor+.0099,z,.49,.020,1.406,'#9b9e99');
 k.box(x,floor+.0218,z,.474,.009,1.398,'#f4e6cc');
}
function bakeryShelfStock(k,x,z,side,j,l,sku){
 const id=bakerySKUs.indexOf(sku),floor=.10+j*.54+.059/2,rest=floor+(j===2?.0263:0);
 // Single label per row, kept on the outward facing side of the sample packs.
 if(j!==2||Math.abs(l)>(id===3?0:1)){
  const emit=(u,y,v,w,h,d,c)=>k.box(x-side*v,y+rest-.5901,z+u,d,h,w,c);
  const label=(u,y,v,w,h,c)=>{if(l===(j===2?-2:0))emit(u,y,v,w,h,.006,c)};
  packageDisplay(emit,label,0,0,.20,j===3?.10:[.155,.178,.115,.148,.125][id],.16,
   ['#b78a59','#e6d7bb','#f0d7a3','#b78a59','#efe4cf'][id],false,
   ['#9d7049','#894a39','#cc843b','#9d7049','#c7a879'][id]);
  return;
 }
 const B=(a,y,b,w,h,d,c,rot=0)=>k.box(x+a,rest+y,z+b,w,h,d,c,rot);
 const C=(a,y,b,w,h,d,c)=>k.cyl(x+a,rest+y,z+b,w,h,d,c);
 const S=(a,y,b,w,h,d,c)=>k.ball(x+a,rest+y,z+b,w,h,d,c);
 if(id===0){S(0,.060-.0001,0,.37,.12,.199,'#ce934e');for(const a of [-1,1])B(a*.054,.114,0,.014,.010,.117,'#e8b777',a*.14);}
 if(id===1){B(0,.068-.0001,0,.244,.136,.180,'#b9763c');B(-side*.121,.076,0,.006,.102,.151,'#eed7a8');B(-side*.124,.075,0,.005,.014,.081,'#884934');}
 if(id===2){C(0,.029-.0001,0,.195,.058,.195,'#c78b44');C(0,.058,0,.155,.012,.155,'#eeca70');}
 if(id===4){B(0,.034-.0001,0,.215,.068,.178,'#d3a063');B(0,.0735,0,.22,.014,.181,'#f4e5d9');S(0,.092,0,.111,.044,.086,'#f2e0c3');}
 if(id===3){
  // Same existing twelve-part croissant, with only the whole sample at
  // this local shelf support height. The central bulb is the lowest point.
  const bottom=-Math.fround(.22*.64)/2;
  bakeryLoaf({bulb:(u,y,v,w,h,d,c,yaw)=>k.ball(x+u,rest+y-bottom-.0001,z+v,w,h,d,c,yaw)},0,0,0,2,.64);
 }
}

// Only anonymous, ordinary generated toy displays. The room's stock and
// checkout remain the existing tenant products; these models are decorative.
const toyFronts=[0,1,3,4],toySKUs=['play-0','play-1','play-2','play-3','play-4'];
function genericToyShelf(entry,info,index){
 const t=info.tenant;
 return entry.genericToyDisplayQualified===true&&Number.isSafeInteger(entry.parent)&&entry.bay===true&&entry.generated===true&&!entry.facility&&!entry.spec&&Number.isFinite(entry.x)&&Number.isFinite(entry.z)&&!heldPlot(entry.x,entry.z)&&
  t===entry.tenant&&t?.category==='play'&&t.display==='ball'&&Number.isInteger(t.brand)&&t.brand>=99&&t.brand<=107&&
  t.id==='chain/'+t.brand&&toyFronts.includes(t.front)&&Array.isArray(t.items)&&t.items.length===3&&
  t.items.every(p=>toySKUs.includes(p?.id))&&new Set(t.items.map(p=>p.id)).size===3&&toySKUs.includes(t.items[index]?.id);
}
function toyShelfStock(k,x,z,side,j,l,tone,sku,accent){
 // The original steel edges, shelf, slot and blocked footprint are unchanged.
 // Sink each display by 0.1 mm into its original board, avoiding coplanar faces.
 const floor=.10+j*.54+.059/2;
 if(sku==='play-2'&&j===2&&l===0){
  const yaw=-side*Math.PI/2,scale=.26,bottom=.0145;
  for(const [shape,u,y,v,w,h,d,c]of toyParts({kind:'van',color:tone},false))
   k[shape](x+scale*(Math.cos(yaw)*u+Math.sin(yaw)*v),floor-.0001-bottom*scale+scale*y,z+scale*(-Math.sin(yaw)*u+Math.cos(yaw)*v),w*scale,h*scale,d*scale,c,yaw);
 }else{
  const h=j===3?.105:.18+((l+2)%3)*.03,dy=floor-.0001-.59;
  const emit=(u,y,v,w,H,d,c)=>k.box(x-side*v,y+dy,z+u,d,H,w,c);
  packageDisplay(emit,(u,y,v,w,H,c)=>emit(u,y,v,w,H,.006,c),0,0,.22,h,.127,tone,false,accent);
 }
}

// The catalogue has already excluded surveyed and protected bays. Only one
// existing apparel SKU gets hanging display; the stock and checkout stay put.
function genericShirtRack(entry,info,index){
 const t=info.tenant;
 return entry.bay===true&&entry.generated===true&&!entry.facility&&!entry.spec&&Number.isFinite(entry.x)&&Number.isFinite(entry.z)&&!heldPlot(entry.x,entry.z)&&
  t===entry.tenant&&t?.category==='fashion'&&Number.isInteger(t.brand)&&t.id==='chain/'+t.brand&&
  Number.isInteger(t.front)&&t.front>=0&&t.front<=5&&t.items?.[index]?.id==='fashion-2';
}
function shirtRack(k,x,z,paint){
 // Reuse the existing rack in the old shelf's axes, inside its blocked rectangle.
 const box=(u,y,v,w,h,d,c)=>k.box(x+.92*v,y,z+.59*u,.92*d,h,.59*w,c);
 const cyl=(u,y,v,w,h,d,c)=>k.cyl(x+.92*v,y,z+.59*u,.92*d,h,.59*w,c);
 const rod=(u,y,v,U,Y,V,w,c)=>k.rod(x+.92*v,y,z+.59*u,x+.92*V,Y,z+.59*U,w,c);
 fashionRack({box,cyl,rod},0,0,paint);
 for(let i=-2;i<=2;i++){
  const u=i*.415;
  stockHanger((a,y,b,A,Y,B,w,c)=>rod(u+b,y,a,u+B,Y,A,w,c),0,0,1.656,1.605,1.515,.31);
 }
}

// These two existing box-stock families use the same middle-shelf labels.
// The original anonymous priceboard producer is a required positive marker.
const otherBoxStockSKUs={tech:['tech-0','tech-1','tech-2','tech-3','tech-4'],craft:['craft-0','craft-1','craft-2','craft-3','craft-4']};
function qualifiedOtherBoxSKUs(entry,info,plan){
 const t=info.tenant,skus=t?.category==='tech'?otherBoxStockSKUs.tech:t?.category==='craft'?otherBoxStockSKUs.craft:null;
 return skus&&entry.storeDoor===true&&entry.kind===1&&!info.plan&&genericOtherPriceboard(entry,info,plan)&&
  t.items.every(p=>skus.includes(p?.id)&&catalogueGoods.get(p.id)===p)?skus:null;
}

// Reuse the existing package label proportions on the original shelf box.
// Only its label callbacks are needed; the body has already been emitted.
function dailyShelfPackageLabels(rows,x,y,z,side,tone,sku,skus=dailyPriceSKUs){
 const accent=covers[skus.indexOf(sku)];
 let line=false;
 packageDisplay(()=>{},(u,Y,v,w,h,c)=>{
  const e=line?.006:.002,depth=line?.004:.006;
  rows.push([x-side*(.225+e),y+Y-.59,z+u,depth,h,w,c]);
  line=true;
 },0,0,.22,.32,.45,tone,false,accent);
}

// Furniture is placed in the coordinates of its room. The inner edge at
// x = ±0.92 stays free so a doorway always opens onto walkable floor.
export function furnishSuite(ctx,plan,info){
 const {k,v,entry,block,spot,person,dispatch,startJob}=ctx;
 const {box,cyl,ball}=k,{wood,color,variant,staff}=info,{kind}=entry;
 const fixedDailyPriceboards=dailyPriceCache(k,v,entry,info,plan);
 const packageLabelSKUs=genericDailyPriceboard(entry,info,plan)?dailyPriceSKUs:qualifiedOtherBoxSKUs(entry,info,plan);
 const dailyPackageLabels=packageLabelSKUs?[]:null;
 const foodSoupSamples=genericFoodSoup(entry,info,plan)?[]:null;
 const beverageKind=genericBeverageSample(entry,info,plan),beverageSamples=beverageKind?[]:null;
 const modelPaintSamples=genericModelPaint(entry,info,plan)?[]:null;
 const houseStorageSamples=genericHouseStorage(entry,info,plan)?[]:null;
 const P=(...args)=>prop(k,...args);
 const sit=(x,z,yaw)=>()=>ctx.sit(x,z,yaw);
 const book=(x,y,z)=>P('book_encyclopedia_set_01',x,y,z,.47,.32,.25);
 const vase=(x,y,z)=>{
  cyl(x,y+.11,z,.21,.22,.21,'#dfdcd2');k.leaves(x,y+.37,z,.48,.53,.22);
 };
 const family=kind===0&&info.decor&&!entry.spec&&!heldPlot(entry.x,entry.z)?household(info.id):null;
 const pieces=info.decor&&interiorParts(ctx,plan,info,family);
 const name=kind===0?names[(staff>>>10)%names.length]+'家':jobs[kind];
 const resident=plan.zones.find(a=>a.type==='reception')??plan.zones.find(a=>a.type==='lounge');
 const rx=info.tenant?-1.12:resident.side*1.66,rz=info.tenant?1.19:resident.z-resident.depth*.32;
 person(rx,rz,staff,kind===0?'adult':'staff',family?{family}:null);
 spot(rx,rz,'交谈 · '+name,toast=>{
  if(family){
   const now=householdAt(family,climate.minute,climate.day);
   return toast(name+' · '+info.address,info.decor.name+' · '+family.size+' 人住 · 喜欢'+family.label+'，正在'+now.task+'。');
  }
  if(info.program)return toast(name+' · '+info.address,info.program.label+' · '+info.name+'，沿中央通道前往两侧设施。');
  toast(name+' · '+info.address,[
   '这是我家的'+info.name+'。'+(info.decor?'屋里用了'+info.decor.name+'风格的装修。':'进门这边是客厅，卧室在里面。'),
   info.tenant?'欢迎光临'+info.name+'，两侧货架都可以选购。':'货架旁可以挑选本地纪念品。','后排工位有文件需要整理。','可以去里面的书桌旁自习。',
   '到后面的货架旁帮忙整理包裹吧。','欢迎入住，客房内有独立卫浴。','里面有候诊座位，请先休息。'
  ][kind]);
 },1.33);
 if(entry.facility&&info.program)facilityFinish(ctx,plan,info);
 for(const zone of plan.zones){
  if(info.program&&facilityPart(ctx,zone,info))continue;
  if(pieces?.area(zone))continue;
  pieces?.finish(zone);
  const {type,x,z,side:s,width:w,depth:d}=zone;
  const far=z-d/2,outer=x+s*w/2,inner=x-s*w/2;
  const wallX=outer-s*.28,seatX=x+s*.28;
  if(type==='bed'){
   const bw=kind===5&&variant===1?1.41:d<4?1.55:1.91,bx=x+s*.38,bz=far+1.29;
   const shelf=outer-s*.21;
   box(shelf,1.55,z,.31,.058,1.72,wood);
   for(let i=0;i<6;i++){
    const h=.22+((staff>>>i)%13)*.009;
    box(shelf,1.58+h/2,z-.61+i*.081,.215,h,.077,covers[((staff>>>7)+i)%covers.length]);
   }
   vase(shelf,1.58,z+.5);
   const cover=info.decor?color:covers[((staff>>>4)+Math.round(z+10))%covers.length];
   box(bx,.24,bz,bw+.1,.42,2.14,wood);
   box(bx,.74,far+.18,bw+.13,1.09,.11,wood);
   if(ctx.finishSet){
    const {soft}=ctx.finishSet;
    const {headboard,trim,metal}=info.decor;
    if(headboard==='linen'||headboard==='flute'){
     const n=headboard==='flute'?7:2;
     for(let j=0;j<n;j++)soft('seat',bx+bw*((j+.5)/n-.5),.934,far+.244,bw/n-.008,.679,.109,trim);
    }else if(headboard==='slats'){
     for(let j=-7;j<=7;j++)box(bx+j*bw/15,.975,far+.238,bw/36,.571,.028,wood);
     box(bx,1.254,far+.265,bw,.021,.023,metal);
    }
    soft('quilt',bx,.538,bz,bw,.226,2.09,'#fffbf3');
    soft('quilt',bx,.679,bz+.334,bw+.048,.161,1.486,cover);
    soft('seat',bx,.749,bz-.257,bw+.064,.091,.307,'#fbf3e4');
    soft('quilt',bx,.758,bz+.717,bw+.087,.063,.488,info.decor.cloth);
    for(const sign of [-1,1]){
     soft('cushion',bx+sign*bw*.234,.783,bz-.768,bw*.418,.226,.482,'#fff9ea',.034*sign,.59);
     soft('cushion',bx+sign*bw*.218,.817,bz-.509,bw*.298,.151,.387,info.decor.cloth,-.042*sign,1.16);
    }
   }else{
    box(bx,.54,bz,bw,.22,2.09,'#f3ecdd');
    box(bx,.675,bz+.35,bw+.045,.12,1.42,cover);
    box(bx,.74,bz-.19,bw+.06,.06,.25,'#e9dfcf');
    for(const sign of [-1,1])ball(bx+sign*bw*.24,.735,bz-.69,bw*.41,.225,.46,'#fffbeb');
   }
   block(bx,bz,bw+.11,2.18);
   const bedside=bx-s*(bw/2+.37);
   box(bedside,.28,far+.5,.55,.56,.56,wood);
   if(ctx.finishSet){
    box(bedside,.321,far+.784,.506,.378,.031,info.decor.trim);
    box(bedside,.387,far+.819,.174,.029,.045,'#b8a16e');
    cyl(bedside,.586,far+.5,.204,.052,.204,wood);
    cyl(bedside,.783,far+.5,.032,.371,.032,'#a5814d');
    cyl(bedside,.966,far+.5,.318,.244,.318,'#ffe6b9');
    ctx.finishSet.glow(bedside,.841,far+.5,.145,.021,.145,'#fff0da');
   }else P('desk_lamp_arm_01',bedside,.56,far+.48,.32,.53,.31);
   block(bedside,far+.5,.55,.56);
   if(d>4){
    const wz=z+d/2-.36;
    box(x,1.09,wz,2.36,2.18,.52,wood);
    for(const i of [-1,0,1])box(x+i*.765,1.1,wz-.27,.75,2.1,.025,'#e6decc');
    block(x,wz,2.36,.56);
   }
   spot(bx-s*(bw/2+.25),bz+.49,'在床边休息',sit(bx-s*(bw/2-.17),bz+.49,-s*Math.PI/2),1.15);
  }else if(type==='bath'){
   if(!info.decor)box(x,.014,z,w-.07,.025,d-.09,'#ccd3cc');
   const sx=outer-s*.81;
   box(sx,.48,far+.36,1.24,.86,.59,'#b2a596');
   box(sx,.94,far+.36,1.32,.09,.65,'#f8f7f1');
   ball(sx,1.0,far+.36,.78,.14,.43,'#dfe7e2');
   box(sx,1.64,far+.09,1.17,.93,.064,'#97b6be');box(sx,2.14,far+.13,1.19,.06,.13,'#fff6d5');
   cyl(sx,1.1,far+.17,.062,.24,.062,'#889390');
   block(sx,far+.36,1.32,.65);
   const tz=z+d/2-.52;
   box(wallX,.54,tz,.29,.85,.57,'#eeeae3');ball(outer-s*.6,.28,tz,.78,.51,.54,'#faf9f4');
   cyl(outer-s*.57,.15,tz,.44,.27,.38,'#eeeee9');
   cyl(outer-s*.62,.485,tz,.72,.055,.54,'#f9f9f2');
   cyl(outer-s*.62,.516,tz,.48,.012,.33,'#c5d3d2');
   block(outer-s*.53,tz,.96,.62);
   const shower=inner+s*.64;
   cyl(shower,1.41,far+.12,.045,1.62,.045,'#495960');
   k.rod(shower,2.2,far+.12,shower,2.2,far+.47,.04,'#495960');
   cyl(shower,2.17,far+.47,.32,.06,.32,'#394947');
  }else if(type==='kitchen'){
   if(!pieces){
    box(wallX,.46,z,.61,.92,d-.32,wood);
    box(wallX,.96,z,.68,.085,d-.25,'#fff9ee');
    for(let i=0;i<4;i++){
     const az=z+(i-1.5)*(d-.34)/4;
     box(wallX,2.06,az,.55,.76,(d-.4)/4,'#ede7db');
     box(wallX-s*.318,.52,az,.03,.74,(d-.42)/4,'#ddd7c9');
    }
    for(const a of [-.2,.2])cyl(wallX,1.014,z-.64+a,.31,.02,.31,'#434747');
    box(wallX,1.016,z+.47,.46,.027,.65,'#798993');
    cyl(wallX+s*.17,1.18,z+.48,.048,.32,.048,'#9fa59d');
   }
   block(wallX,z,.72,d-.25);
   if(plan.zones.some(a=>a.type==='dining'))continue;
   const tx=info.decor?x:x-s*.54,tz=z+.28;
   box(tx,.74,tz,1.19,.085,.83,'#f4e8d1');box(tx,.37,tz,.33,.72,.41,wood);
   for(const sign of [-1,1])P('dining_chair_02',tx,0,tz+sign*.73,.51,.89,.55,sign===1?Math.PI:0);
   for(let j=0;j<4;j++)ball(tx+j*.104-.2,.83,tz,.12,.12,.12,j===2?'#b85135':'#edb55a');
   block(tx,tz,1.2,2.03);spot(tx+(info.decor?-s:s)*.68,tz+.61,'在餐桌旁坐下',sit(tx,tz+.73,Math.PI),1.22);
  }else if(type==='lounge'){
   const sz=z+.34;
   // A small landscape above the sideboard, drawn only while indoors.
   if((!kind||kind===5)&&!(info.decor&&(info.extra%3===0||far<=-plan.D+.01))){
    box(x,1.84,far+.096,1.96,1.17,.05,wood);
    const repaint=k.face(x,1.84,far+.126,1.88,1.09,(g,w,h)=>{
     g.fillStyle='#f6ead0';g.fillRect(0,0,w,h);
     g.fillStyle='#d98a5b';g.beginPath();g.arc(w*(.21+(staff%53)/100),h*.33,h*.16,0,Math.PI*2);g.fill();
     for(let row=0;row<3;row++){
      g.fillStyle=['#c7b99c',color,'#334e51'][row];g.beginPath();g.moveTo(0,h);
      for(let i=0;i<=w;i+=2)g.lineTo(i,h*(.51+row*.169+.12*Math.sin(i*.023+row*3+staff%31)+.04*Math.cos(i*.056+row)));
      g.lineTo(w,h);g.fill();
     }
    },0,false,ctx.gallery?512:256);
    ctx.gallery?.register('sideboard',false,repaint);
   }
   const tx=x-s*.22;
   if(family?.size>1)person(outer-s*.7,sz-.69,(staff^0x157b)>>>0,'adult',{family,seated:true,yaw:-s*Math.PI/2});
   if(pieces)pieces.salon(zone,tx,sz);
   else{
   box(x,.019,sz,w*.7,.025,2.75,color);
   for(const sign of [-1,1])box(x,.036,sz+sign*1.28,w*.67,.012,.042,'#e5d6bb');
   for(const i of [-1,0,1]){
    const center=sz+i*.78;
    box(outer-s*.11,1.87,center,.066,.99,.707,wood);
    box(outer-s*.15,1.87,center,.021,.92,.641,'#f3edde');
    const ink=[color,'#c38e63','#446467'][i+1];
    const r=i?.29:.42;
    ball(outer-s*.166,1.92+i*.115,center,.021,r,r,ink);
    for(let j=0;j<4;j++)box(outer-s*.17,1.55+j*.042,center,.013,.021,.45-j*.05,ink);
   }
   P('sofa_02',outer-s*.66,.035,sz,2.38,.96,1,-s*Math.PI/2);
   P('modern_coffee_table_01',tx,.04,sz,.72,.41,1.32);
   }
   block(outer-s*.66,sz,1,2.38);
   block(tx,sz,.72,1.32);spot(outer-s*1.26,sz+1.05,'坐下休息',sit(outer-s*.7,sz,-s*Math.PI/2),1.34);
   if(!kind||kind===5){
    P('modern_wooden_cabinet',x,0,far+.36,2.1,.78,.54);
    block(x,far+.36,2.1,.54);vase(x+s*.81,.78,far+.33);
    for(let i=0;i<3;i++)if(dispatch.state.cityLife.goods&(1<<i))box(x-.44+.43*i,.92,far+.38,.26,.29,.17,['#d5724c','#44756a','#316493'][i]);
    spot(x,far+.86,'查看纪念品',toast=>toast('纪念品柜',goods.filter((_,i)=>dispatch.state.cityLife.goods&(1<<i)).join('、')||'可在商店选购纪念品。'),1.15);
   }else vase(wallX,0,far+.62);
  }else if(type==='reception'){
   if(info.tenant){
    // Keep both side aisles open. Show the same products and prices as checkout.
    const items=info.tenant.items;
    box(0,.48,2,3.46,.96,.72,wood);block(0,2,3.46,.72);
    box(0,1,2,3.54,.1,.78,'#f8eada');
    box(0,.5,2.38,3.32,.76,.035,color);
    box(-1.18,1.22,2,.48,.34,.1,'#283336');vase(1.41,1.05,2);
    for(let i=0;i<3;i++){
     const u=(i-1)*1.28,t=items[i];
     box(u,2.51,-.06,1.27,.69,.09,wood);
     box(u,2.99,-.06,.026,.35,.026,'#323b40');
     v.board(k,u,2.51,.008,1.22,.63,t.name,'¥ '+t.price,info.name,color);
    }
    v.board(k,0,1.93,-plan.D+.14,3.64,1.32,info.name,items.map(t=>t.name).join('  '),info.address,color);
    v.board(k,0,.52,2.412,1.82,.61,info.name,'选购 · 结账',info.address,color);
    spot(0,2.94,'选购 · '+info.name,()=>ctx.checkout(info.tenant),1.17);
    continue;
   }
   const tx=x+s*.2;
   box(tx,.51,z,2.43,1.02,.79,wood);box(tx,1.06,z,2.51,.09,.84,'#e0ded4');
   box(tx,.57,z+.405,2.22,.71,.04,color);block(tx,z,2.51,.84);
   box(tx,1.34,z,.66,.39,.075,'#243b43');vase(tx+.89,1.11,z);
   v.board(k,tx,1.86,far+.085,2.52,.76,info.name,info.address,entry.label,color);
  }else if(type==='shop'||type==='stock'){
   for(let i=0;i<3;i++){
    const az=z+(i-1)*1.65,ax=x+s*.36;
    const hanging=type==='shop'&&genericShirtRack(entry,info,i);
    const toys=type==='shop'&&genericToyShelf(entry,info,i);
    const bakery=type==='shop'&&genericBakeryShelf(entry,info,i);
    const sports=type==='shop'&&genericSportShelf(entry,info,i);
    for(const sign of [-1,1])box(ax,.94,az+sign*.73,.78,1.88,.046,'#5a686b');
    for(let j=0;j<4;j++){
     if(hanging&&j)continue; // Keep the original bottom shelf and its five packages.
     box(ax,.10+j*.54,az,.78,.059,1.49,wood);
     if(bakery&&j===2)bakeryTray(k,ax,az,j);
     if(type==='stock')P('cardboard_box_01',ax,.14+j*.54,az,.70,.44,1.23);
     else if(info.tenant){
      const {display,tone}=info.tenant;
      for(let l=-2;l<=2;l++){
       const y=.16+j*.54,w=az+l*.27,c=(l+j)%2?tone:covers[(i+j+l+variant+5)%5];
       if(toys){toyShelfStock(k,ax,w,s,j,l,c,info.tenant.items[i].id,tone);continue;}
       if(bakery){bakeryShelfStock(k,ax,w,s,j,l,info.tenant.items[i].id);continue;}
       if(sports){sportShelfStock(k,ax,w,s,j,l,info.tenant.items[i].id,tone);continue;}
       if(modelPaintSamples&&type==='shop'&&(j===1||j===2)&&info.tenant.items[i]===catalogueGoods.get('model-4')){
        modelPaintSamples.push([ax,.10+j*.54+.059/2-.0001,w,c,l,wood]);continue;
       }
       if(houseStorageSamples&&type==='shop'&&info.tenant.items[i]===catalogueGoods.get('house-2')){
        houseStorageSamples.push([ax,.10+j*.54+.059/2-.0001+.16,w,.45,.32,.22,c]);continue;
       }
       if(info.tenant.front!=null&&merchandise(k,display,ax,y,w,c,l,wood))continue;
       if(display==='cup'||display==='vase'){
        if(beverageSamples&&type==='shop'&&display==='cup'&&info.tenant.items[i].id===(beverageKind==='drink'?'tea-0':'coffee-1')&&j===2&&l===0)beverageSamples.push([ax,w]);
        else{
         cyl(ax,y+.14,w,.18,.28,.18,c);
         if(display==='vase')k.leaves(ax,y+.34,w,.24,.19,.22);
         else cyl(ax,y+.29,w,.21,.03,.21,'#fef5dd');
        }
       }else if(display==='ball'||display==='bread'){
        if(foodSoupSamples&&type==='shop'&&info.tenant.items[i].id==='food-2'&&j===2&&l===0)foodSoupSamples.push([ax,w]);
        else ball(ax,y+.11,w,.24,display==='ball'?.24:.15,.24,display==='bread'?'#d69b57':c);
       }
       else{
        box(ax,y+.16,w,.45,.32,display==='book'?.13:.22,c);
        if(dailyPackageLabels&&type==='shop'&&(j===1||j===2))
         dailyShelfPackageLabels(dailyPackageLabels,ax,y,w,s,c,info.tenant.items[i].id,packageLabelSKUs);
       }
      }
     }else for(let l=-2;l<=2;l++)box(ax,.32+j*.54,az+l*.269,.57,.36,.23,covers[(i+j+l+variant+5)%5]);
    }
    if(hanging)shirtRack(k,ax,az,n=>{const l=n-2;return l%2?info.tenant.tone:covers[(i+l+variant+5)%5];});
    block(ax,az,.78,1.49);
    if(type==='shop'&&info.tenant){
     const product=info.tenant.items[i];
     if(info.tenant.front!=null){
      // A shop can change its shelving style without changing the blocked rectangle.
      const face=info.tenant.front%3;
      if(face===0)box(ax+s*.364,.98,az,.05,1.82,1.43,color);
      if(face===1)box(ax,1.92,az,.81,.095,1.51,wood);
      if(face===2)for(const side of [-1,1])box(ax-s*.35,.96,az+side*.67,.08,1.81,.075,color);
      dailyPriceboard(k,v,fixedDailyPriceboards,ax,az+.764,product,color);
     }
     spot(ax-s*.69,az,product.name+' · ¥'+product.price+' · 选购',()=>ctx.checkout(info.tenant),1.22);
    }else if(type==='shop')spot(ax-s*.69,az,goods[i]+' · ¥'+prices[i],toast=>{
     if(dispatch.state.cityLife.goods&(1<<i))toast('已收藏'+goods[i]);
     else if(dispatch.building({service:'buy',item:i}))toast('已购买'+goods[i],'可在住宅查看 · 余额 ¥'+dispatch.state.cash);
     else toast('未能购买','请检查余额与存档。');
    },1.22);
   }
   if(type==='stock')spot(x-s*.45,z,'整理包裹 · ¥30',startJob);
  }else if(type==='clinic'){
   for(const sign of [-1,1]){
    P(sign===1?'wheelchair_01':'dining_chair_02',x,0,z+sign,.78,1.02,.84,-s*Math.PI/2);
    block(x,z+sign,.84,.78);spot(x-s*.58,z+sign,'坐下候诊',sit(x,z+sign,-s*Math.PI/2));
   }
   box(wallX,1.06,z,.5,2.12,2.2,'#e6eae2');block(wallX,z,.5,2.2);
   for(const h of [1.29,1.72])box(wallX-s*.26,h,z,.04,.34,2,'#93b4ba');
  }else{
   for(const off of type==='study'?[0]:[-1.39,1.19]){
    const tz=z+off-.38;
    P('metal_office_desk',seatX,0,tz,1.94,.78,.85);block(seatX,tz,1.94,.85);
    book(seatX+.58,.78,tz);
    if(type==='office')box(seatX-.14,1.11,tz-.14,.76,.48,.06,'#344853');
    else P('desk_lamp_arm_01',seatX-.57,.78,tz,.31,.57,.31);
    P(type==='class'?'SchoolChair_01':'dining_chair_02',seatX,0,tz+.79,.64,.93,.64,Math.PI);
    block(seatX,tz+.79,.64,.64);
    spot(seatX-s*.87,tz+.81,type==='office'?'整理文件 · ¥30':'坐下自习',type==='office'?startJob:sit(seatX,tz+.79,Math.PI),1.32);
   }
   if(type==='class'){
    box(x,1.68,far+.097,2.87,1.18,.056,'#284f46');
    for(let j=0;j<5;j++)box(x-.34,1.98-.16*j,far+.13,1.54-j*.13,.018,.01,'#c6ded4');
   }
  }
 }
 // Keep every original instance in its original order within the room kit.
 if(dailyPackageLabels)for(const row of dailyPackageLabels)box(...row);
 // Append the samples only after all surviving original stock and fixtures.
 if(foodSoupSamples)for(const row of foodSoupSamples)foodSoupTray(k,...row);
 if(beverageSamples)for(const row of beverageSamples)beverageSampleTray(k,...row,beverageKind);
 if(modelPaintSamples)for(const row of modelPaintSamples)merchandise(k,'tin',...row);
 if(houseStorageSamples)for(const row of houseStorageSamples)box(...row);
}

// Small props share the room kit's batches. Insist on one shelf envelope per unit.
function merchandise(k,d,x,y,z,c,i,wood){
 const {box,cyl,ball}=k,ivory='#f8eddc',dark='#263338';
 const b=(u,h,w,H,D,color)=>box(x+u,y+h,z,w,H,D,color);
 const r=(h,w,H,color)=>cyl(x,y+h,z,w,H,w,color);
 switch(d){
  case 'bottle':case 'tin':r(.14,.15,.28,c);r(.31,d==='tin'?.156:.08,.062,ivory);break;
  case 'steam':case 'bowl':case 'cake':case 'pot':case 'dessert':
   r(.08,.23,.15,d==='steam'?wood:ivory);ball(x,y+.165,z,.21,.10,.21,d==='cake'?c:'#dea56a');
   if(d==='pot')k.leaves(x,y+.263,z,.21,.24,.24);break;
  case 'fruit':case 'greens':case 'grill':
   b(0,.068,.47,.126,.26,wood);
   for(const u of [-.11,.11])ball(x+u,y+.18,z,.17,.17,.19,d==='grill'?'#ba5838':d==='greens'?'#67924c':i%2?'#eb9a38':'#c45139');break;
  case 'screen':case 'speaker':case 'camera':case 'case':
   b(0,.17,.37,.31,.21,dark);b(0,.183,.33,.24,.219,d==='screen'?'#83b4ce':c);break;
  case 'roll':case 'pen':case 'lamp':r(.13,.11,.26,c);r(.30,d==='lamp'?.235:.09,.11,ivory);break;
  case 'shirt':case 'paper':case 'shoe':
   for(let n=0;n<(d==='shoe'?1:3);n++)b(0,.054+n*.088,.42,.084,.223,n%2?ivory:c);
   if(d==='shoe')b(.14,.147,.154,.116,.20,c);break;
  case 'car':b(0,.094,.45,.115,.20,c);b(.038,.186,.22,.084,.18,dark);break;
  case 'clock':case 'wheel':case 'glasses':
   ball(x,y+.166,z,.324,.32,.113,d==='wheel'?dark:c);ball(x,y+.166,z,.215,.215,.126,ivory);break;
  case 'bag':case 'tool':case 'guitar':
   b(0,.12,.31,.236,.148,c);b(0,.303,.092,.16,.082,wood);break;
  default:return false;
 }
 return true;
}
