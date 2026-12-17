import {shopUnit,retailRecipe} from '../commerce/tenants.js';
// Same traversal during packaging and gameplay. The catalogue uses two
// characters per bay, never stores doors, coordinates or full tenant records.
const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export const encodeStore=n=>chars[n>>6]+chars[n&63];
const indices=new Int16Array(128).fill(-1);
for(let i=0;i<64;i++)indices[chars.charCodeAt(i)]=i;
export function assignFronts(rows,strips,palette,packed=''){
 const bays=[];
 // Limit startup work to a small, stable catalogue shared across the map.
 const styles=new Map();
 // Keep the original six slot IDs, reserve independent numeric ranges for
 // extra units and perimeter shops. Never truncate the keys to 32 bits.
 const append=(row,list)=>{
  // Fix the art direction to a single door on this run. A tile boundary
  // can cut through the strip, but not through its architectural cornice.
  const anchor=list[Math.floor(list.length/2)];
  const zone=palette[row[13]-1],recent=[];
  const groupAt=n=>{
   const key=zone+'/'+(n%58);
   if(!styles.has(key)){
    const source={commercial:true,seed:key,zone};
    styles.set(key,Array.from({length:6},(_,j)=>shopUnit(source,1,j+1)));
   }
   return styles.get(key);
  };
  const start=bays.length;
  // Most runs have no held bays. Avoid constructing any legacy recipes for them.
  let complete=!!packed;
  for(let n=start;complete&&n<start+list.length;n++)if(packed[2*n]==='A'&&packed[2*n+1]==='A')complete=false;
  for(let i=0;i<list.length;i++){
   const seed=row.arcade?2**49+row[0]*65536+i:
      i<8?2**32+row[0]*8+i:2**36+row[0]*65536+i;
   if(complete){
    bays.push({row,pos:list[i],index:i,seed,anchor,shop:null});
    continue;
   }
   const base=row[0]+Math.floor(i/6)*37;
   let shop=groupAt(base)[i%6];
   // Keep the previous wall units. On new runs avoid neighbouring
   // duplicates, using only the existing deterministic tenant catalogue.
   if(row.arcade||i>=6){
    const fits=t=>t.category!==recent.at(-1)?.category&&!recent.some(r=>r.name===t.name);
    for(let j=0;j<58&&!fits(shop);j++)shop=groupAt(base+j).find(fits)??shop;
   }
   recent.push(shop);
   if(!row.arcade&&recent.length>7)recent.shift();
   bays.push({row,pos:list[i],index:i,seed,anchor,shop});
  }
 };
 for(const row of rows)if(row[14])append(row,row[14]);
 const numbers=new Set(),zones=['mixed','home','business'].map(name=>palette.indexOf(name)+1);
 for(const [seed,road,area,depth,units] of strips){
  let number=1000+seed%9000;
  while(numbers.has(road+'/'+number))number++;
  numbers.add(road+'/'+number);
  append({0:seed,9:road,13:zones[area],depth,number,arcade:true},units);
 }
 if(packed){
  if(packed.length!==bays.length*2)throw Error('店铺清单与地图不一致');
  for(let i=0;i<bays.length;i++){
   const code=(indices[packed.charCodeAt(i*2)]<<6)+indices[packed.charCodeAt(i*2+1)];
   if(code)bays[i].shop=retailRecipe(code-1);
  }
 }
 return bays;
}
