import {city} from '../core/city-kit.js';
// Each family supplies compatible signs, inventory, display modules and shifts.
// A known name, category or hours from a surveyed storefront always wins.
import {additions,extraBrands,useGroups} from './market-mix.js';
import {roll,heldPlot} from '../world/district-mods.js';
export {useGroups};
const catalog=[
 ['daily','便利店',['朝夕','邻里','小满'],['#286452','#276883'],[0,0],'box',[['矿泉水',2],['酸奶',6],['纸巾',4],['饭团',7],['苏打水',4]]],
 ['bakery','烘焙坊',['麦序','暖炉','小麦田'],['#9c5735','#ac683d'],[390,1260],'bread',[['黄油面包',8],['红豆吐司',12],['蛋挞',6],['可颂',9],['鲜奶蛋糕',16]]],
 ['tea','茶饮',['青岚','山间','庐州'],['#427259','#80504b'],[540,1320],'cup',[['桂花乌龙',14],['茉莉奶绿',12],['柠檬茶',9],['红豆奶茶',13],['青提冰茶',16]]],
 ['coffee','咖啡',['半日','街角','松屿'],['#694638','#375358'],[420,1260],'cup',[['美式咖啡',12],['燕麦拿铁',18],['冷萃',17],['摩卡',20],['焦糖拿铁',19]]],
 ['books','书店',['纸间','拾页','山风'],['#345a77','#466552'],[540,1260],'book',[['城市图册',32],['随身手账',14],['彩色绘本',26],['明信片',6],['科普读物',23]]],
 ['flower','花店',['春信','花序','清露'],['#955664','#557560'],[480,1260],'vase',[['向日葵',9],['白玫瑰',12],['洋桔梗',16],['尤加利',10],['满天星',15]]],
 ['craft','文创',['徽印','江淮','山色'],['#983f32','#31525a'],[570,1290],'box',[['徽州冰箱贴',16],['城市徽章',12],['手绘帆布袋',35],['木质书签',9],['小夜灯',28]]],
 ['sport','运动',['跃动','原野','速风'],['#b44b2f','#294769'],[570,1290],'ball',[['训练球',38],['网球',9],['护腕',18],['运动毛巾',19],['跳绳',22]]],
 ['tech','数码',['星点','锐目','电盒'],['#43526d','#374b4d'],[570,1290],'box',[['耳机',59],['数据线',18],['充电器',39],['手机支架',15],['读卡器',25]]],
 ['food','小馆',['巷口','老街','家常'],['#ac532c','#863a33'],[600,1320],'bread',[['庐州蒸饺',12],['三河米饺',8],['牛肉粉丝汤',16],['手工汤包',10],['鲜肉锅贴',12]]],
 ['fashion','衣饰',['南栀','云舒','棉里'],['#845762','#485573'],[570,1290],'box',[['棉布帽',34],['丝巾',45],['短袖',65],['棉袜',12],['帆布腰包',42]]],
 ['play','玩具',['奇趣','积木屋','小火车'],['#286087','#ae4b32'],[540,1290],'ball',[['拼图',19],['积木',38],['回力车',22],['彩泥',12],['魔方',16]]]
];
export const goods=new Map(),families=new Map();
for(const [id,label,brands,tones,hours,display,products] of [...catalog,...additions]){
 const items=products.map(([name,price],i)=>{
  const key=id+'-'+i,item={id:key,name,price};
  goods.set(key,item);return item;
 });
 families.set(id,{label,brands,tones,hours,display,items});
}
export const sectors=[...families.keys()];
export const brandsByType=sectors.map((k,i)=>{
 const f=families.get(k);
 return [...new Set([...f.brands,...extraBrands[i%extraBrands.length]])].slice(0,9).map(b=>b+f.label);
});
const recipes=new Map();
export function retailRecipe(code){
 if(recipes.has(code))return recipes.get(code);
 const index=Math.floor(code/9),category=sectors[index],name=brandsByType[index][code%9];
 const t=tenant('chain/'+code,category,name);
 t.brand=code;t.front=roll(code,'sign',6);
 recipes.set(code,t);return t;
}
const byZone={
 home:['daily','bakery','flower','food','tea'],lake:['coffee','sport','craft','tea','flower'],
 old:['craft','food','tea','books','bakery'],industry:['daily','tech','food','bakery'],
 school:['books','daily','sport','tea'],hospital:['daily','flower','bakery','books'],
 business:['fashion','coffee','tech','sport','tea','bakery','daily','craft']
};
const byLevel=[['fashion','coffee','flower','craft','bakery'],['fashion','sport','tech','tea','coffee'],
 ['books','play','craft','sport','tech'],['tech','sport','play','books','coffee'],['food','tea','bakery','coffee','daily']];
export function tenant(seed,category,name,hours){
 const family=families.get(category);
 const choose=(slot,parts)=>city.pick(seed,'commerce/'+slot,parts);
 const pool=family.items.slice(),items=[];
 while(items.length<3){
  const item=choose('goods/'+items.length,pool);
  items.push(item);pool.splice(pool.indexOf(item),1);
 }
 const [open,end]=family.hours,delta=choose('hours',[-15,0,15]);
 return {id:String(seed),category,label:family.label,name:name||choose('brand',family.brands)+family.label,
  tone:choose('sign',family.tones),display:family.display,items,
  hours:hours??(open===end?family.hours:[open+delta,end+delta])};
}
const mallMix=['glasses bags cakes watch beauty plants leaves','shoes audio phone bags care lighting','model comics music gifts stationery kids','puzzle computer audio ice photo sweet','local noodle rice dumpling cold grill'].map(s=>s.split(' '));
export function shopUnit(d,floor,index){
 if(!d.commercial)return null;
 const mall=d.spec==='mall',address=d.seed+'/'+floor;
 const level=mall&&d.facility?(floor===1?0:floor===d.levels?4:floor===d.levels-1&&floor>3?3:floor===2?1:2):Math.min(floor-1,4);
 const flexible=typeof d.seed==='number'&&!d.bay&&!heldPlot(d.x,d.z)&&(!d.spec||d.facility);
 const list=mall?byLevel[level]:(byZone[d.zone]??byZone.business);
 const pool=flexible?[...new Set([...list,...(mall?mallMix[level]:useGroups[d.zone]??useGroups.mixed)])]:list;
 const ordered=pool.slice(),used=[];
 // Draw without replacement so adjacent units on the same floor differ.
 for(let n=1;n<=index;n++){
  if(!ordered.length)ordered.push(...pool);
  const category=mall&&d.facility&&level===3&&n===1?'coffee':city.pick(address,'unit/'+n,ordered);
  used.push(category);ordered.splice(ordered.indexOf(category),1);
 }
 const name=mall&&d.facility&&level===3&&index===1?'光影放映厅':null;
 const cat=used.at(-1),id=address+'/'+index;
 if(flexible&&!name){
  const code=sectors.indexOf(cat)*9+roll(id,'brand',9);
  const recipe=retailRecipe(code);
  return {...tenant(id,cat,recipe.name,mall?[600,1320]:null),tone:recipe.tone,brand:code,front:recipe.front};
 }
 return tenant(id,cat,name,mall?[600,1320]:null);
}
const existing={grocery:'daily',books:'books',flowers:'flower',food:'bakery',cafe:'coffee',dining:'food'};
export function streetTenant(shop){
 const category=existing[shop.theme.category];
 return category?tenant('shop/'+shop.id,category,shop.theme.name,shop.hours):null;
}
export function plazaTenant(level,side){
 const candidates=[['craft','flower'],['coffee','tea'],['books','play'],['tech','sport'],['food','bakery'],['food','tea']];
 return tenant('zhengda/'+level+'/'+side,candidates[level][side>0?1:0],null,[600,1320]);
}
export function basket(raw){
 const out={};
 for(const key of goods.keys())if(Number.isInteger(raw?.[key])&&raw[key]>0)out[key]=Math.min(99,raw[key]);
 return out;
}
