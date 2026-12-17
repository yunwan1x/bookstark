import {seedOf,randomStream} from '../core/city-simulation.js';

// The clearance envelope and door reference stay fixed. Change only the
// parts that fit it. The same train is seen on approach, the platform and departure.
export const noses=[
 {key:'stream',name:'流线蓝',ink:'#164b92',skin:'#f3f6f7',profile:[[0,1.67,4.13,.79],[.95,1.64,4.08,.77],[2.1,1.55,3.88,.75],[3.9,1.37,3.27,.74],[5.5,1.11,2.48,.74],[6.86,.86,1.97,.77],[7.92,.56,1.61,.82],[8.42,.31,1.35,.91],[8.53,.016,1.14,1.07]]},
 {key:'red',name:'银红',ink:'#be2635',skin:'#dce3e7',profile:[[0,1.67,4.13,.79],[1.3,1.64,4,.8],[2.6,1.60,3.62,.79],[3.82,1.49,3.09,.79],[5.22,1.26,2.41,.78],[6.05,1.08,2.06,.78],[6.74,.77,1.77,.81],[7.11,.53,1.45,.86],[7.24,.01,1.12,1.08]]},
 {key:'gold',name:'金翼',ink:'#d89528',skin:'#f1f3f5',profile:[[0,1.67,4.13,.79],[1,1.64,4.08,.8],[2.1,1.61,3.85,.80],[3.4,1.54,3.44,.80],[4.82,1.37,2.92,.80],[5.91,1.20,2.41,.81],[6.85,.99,1.88,.82],[7.21,.65,1.56,.89],[7.37,.03,1.26,1.08]]}
];
export function railProfile(kind,id){
 const n=seedOf('consist/'+id),r=randomStream('equipment/'+id),freight=kind==='freight';
 const liveries=freight?['#194680','#275687','#1d5467']:['#ab2434','#943643','#335783'];
 const wagon=String(id).startsWith('port/')?'箱车':['箱车','棚车','罐车','敞车'][n%4];
 return {kind,nose:noses[n%noses.length],ink:liveries[n%liveries.length],accent:freight?'#cbd7dc':'#ffcf8c',
  stock:freight?'HX 1':'HX 3',serial:String(1000+n%9000),ribs:6+Math.floor(r()*5),
  coach:['#224f3e','#22473c','#284438'][n%3],wagon,tank:r()>.5?'#d5dad4':'#636b6c',fan:r()>.5?3:2,
  strap:n%2===0};
}
export function boatProfile(kind,id){
 const seed=seedOf(kind+'/'+id),r=randomStream('builder/'+kind+'/'+id);
 const [name,w,length]=({barge:['集装箱船',8.9,48],bulk:['散货船',8.7,46],tug:['港作拖轮',4.5,12.6],
   ferry:['双层客轮',5.35,21],launch:['观光艇',3.5,12],canal:['画舫',3.5,11.8]})[kind];
 const ink=['#224766','#235950','#7c382d','#214e80','#457988'][seed%5];
 const top=['#f8f7ed','#cedadd','#ebede8'][seed%3],cab=kind==='barge'&&r()>.5?'fore':'aft';
 const stripe=['#d49434','#2099ac','#e07246','#3874aa'][seed%4];
 return {kind,name,w,length,ink,top,stripe,cab,sheer:.14+r()*.1,stacks:1+Math.floor(r()*2),
  letter:'皖 '+String(1000+seed%9000),shade:kind==='canal'||r()>.44,bridge:r()>.4?'raked':'square',radar:r()>.27};
}
export function waterService(site){
 if(site.ship)return 'ferry';
 if(/巢湖|大房郢/.test(site.name))return 'ferry';
 return seedOf('boat/'+site.key)%3===0?'canal':'launch';
}
