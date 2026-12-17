// Independent equipment and carrier libraries. The old A apron retains its
// three original liveries. T2 combines these with two-colour vector tails.
import {airlines} from './airport-aircraft.js';
const liveries=[
 ['MF','厦航','厦门航空','XIAMEN AIR','#127eb7','#093972','arc'],
 ['KN','中联航','中国联合航空','CHINA UNITED','#397b91','#335886','stripe'],
 ['JD','首航','首都航空','CAPITAL AIRLINES','#ae2431','#c83528','fan'],
 ['NS','河北航','河北航空','HEBEI AIRLINES','#7d2479','#442975','arc'],
 ['HU','海航','海南航空','HAINAN AIRLINES','#c52327','#c93027','fan'],
 ['3U','川航','四川航空','SICHUAN AIRLINES','#c52c34','#9f1824','arc'],
 ['9C','春秋','春秋航空','SPRING AIRLINES','#78b245','#1c7860','stripe'],
 ['HO','吉祥','吉祥航空','JUNEYAO AIR','#91365a','#7f3046','fan'],
 ['GJ','长龙','长龙航空','LOONG AIR','#a22b39','#205687','stripe'],
 ['CF','中货邮','中国邮政航空','CHINA POST','#16724e','#196145','stripe'],
].map(([code,short,name,english,fin,stripe,motif])=>({id:code,code,short,name,english,fin,stripe,ink:stripe,motif}));
export const operators=[...airlines,...liveries];
const types={
 'A320neo':[37.6,35.8,11.8],'A321neo':[44.5,35.8,11.8],'A330-300':[63.7,60.3,16.8],
 'A350-900':[66.8,64.8,17.1],'787-9':[62.8,60.1,17],'737-800':[39.5,35.8,12.5],
 'C919':[38.9,35.8,11.95],'A319':[33.84,34.1,11.8],'737-800F':[39.5,35.8,12.5],
};
const assignments=[
 ['9C','A320neo'],['HU','A330-300'],['MU','C919'],
 ['CA','737-800'],['MF','787-9'],['KN','737-800'],
 ['CZ','A321neo'],['MU','A350-900'],['NS','737-800'],
 ['3U','A319'],['CZ','A350-900'],['JD','A320neo'],
 ['HO','A321neo'],['CA','A330-300'],['GJ','A320neo'],
 ['CZ','737-800'],['3U','A320neo'],['CF','737-800F']
];
// Use the same set of wide-body stands for all seeds and retain one example of
// each family. A local shuffle reassigns whole carrier/type pairs, never liveries alone.
export function schedule(r){
 const ids=assignments.map((_,i)=>i);
 for(const group of [[1,4,7,10,13],[0,3,5,6,8,9,11,12,14,15,16]]){
  for(let j=group.length-1;j>0;j--){
   const a=group[j],b=group[Math.floor(r()*(j+1))];
   [ids[a],ids[b]]=[ids[b],ids[a]];
  }
 }
 return ids;
}
export function equipment(i,gate,remote,r){
 const [code,model]=assignments[i%assignments.length],carrier=operators.find(s=>s.code===code);
 const [length,span,high]=types[model];
 const reg='B-'+(1100+Math.floor(r()*8500));
 return {airline:{...carrier,gate,remote,model,reg,scale:[span/34.1,high/12,length/37.57]},reg,model,length,span,high,wide:span>44};
}
