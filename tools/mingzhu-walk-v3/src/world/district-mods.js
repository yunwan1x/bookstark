import {makePrecincts} from '../buildings/precinct-kits.js';
export {precincts as streetStyles} from '../buildings/precinct-kits.js';

// Values select compatible parts, never move a wall or a route.
const profiles={
 mixed:[['linen','lake','clay'],['awning','lintel'],['sedan','suv','taxi'],['plane','camphor']],
 business:[['lake','linen'],['canopy','arcade'],['taxi','sedan','electric','suv'],['ginkgo','magnolia']],
 old:[['clay'],['awning','lintel'],['sedan','taxi'],['plane','camphor']],
 home:[['linen','clay'],['awning','canopy'],['sedan','suv','electric'],['camphor','goldenrain']],
 lake:[['lake'],['canopy','lintel'],['suv','electric'],['magnolia','ginkgo']],
 school:[['linen'],['lintel','canopy'],['sedan','electric'],['plane','ginkgo']],
 hospital:[['lake','linen'],['canopy'],['taxi','sedan'],['magnolia','camphor']],
 industry:[['lake','clay'],['ribbed','lintel'],['utility','sedan'],['plane','camphor']],
 works:[['clay'],['ribbed'],['utility','suv'],['camphor']],
 park:[['linen'],['awning'],['electric','suv'],['magnolia','ginkgo']]
};
let styleAt=makePrecincts(estateZone,roll);
export function precinct(x,z){return styleAt(x,z);}
let tiles=new Map(),step=160,mask;
export function installDistricts(data){
 if(!data)return;
 step=data.tile;mask=data.context;
 styleAt=makePrecincts(estateZone,roll);
 tiles=new Map(data.tiles.map(([k,i])=>[k,data.palette[i]]));
}
// Reject the entire bounding box when any protected 10 m cell overlaps it.
export function heldPlot(x,z,X=x,Z=z){
 if(!mask)return true;
 const {step,origin:[west,north],holds,n}=mask;
 const a=Math.floor((x-west)/step),b=Math.floor((X-west)/step);
 const c=Math.floor((z-north)/step),d=Math.floor((Z-north)/step);
 if(a<0||c<0||b>=n||d>=n)return true;
 for(let j=c;j<=d;j++){
  const row=holds[j];if(!row)continue;
  for(let i=0;i<row.length&&row[i]<=b;i+=2)if(row[i+1]>a)return true;
 }
 return false;
}
export function zoneAt(x,z){return tiles.get(Math.floor(x/step)*10000+Math.floor(z/step));}
// Sample at the centre of a district tile so the same block gets a
// consistent palette even when it straddles two land-cover samples.
export function estateZone(x,z){
 const i=Math.floor(x/step),j=Math.floor(z/step),key=i*10000+j;
 const zone=tiles.get(key);
 if(zone&&zone!=='mixed')return zone;
 if(mask?.zones?.[key])return mask.zones[key];
 if(!mask?.profile)return 'mixed';
 const {bands,origin,n}=mask,cell=n*mask.step/bands;
 const a=Math.floor(((i+.5)*step-origin[0])/cell),b=Math.floor(((j+.5)*step-origin[1])/cell);
 if(a<0||b<0||a>=bands||b>=bands)return 'mixed';
 const sample=mask.profile[b*bands+a],built=sample&7,green=(sample>>3)&7,fields=(sample>>9)&7;
 if(fields>=3&&built<4)return 'village';
 if(green>=5&&built<4)return 'park';
 if(built>=6)return 'dense';
 return 'mixed';
}
export function districtMods(zone){
 const [palettes,entries,traffic,trees]=profiles[zone]??profiles.mixed;
 return {palettes,entries,traffic,trees};
}

// Shared across shops, pavement, courtyards, residents and sound. Keep salt
// local to one part so adding a coat or a poster doesn't move a doorway.
export function roll(key,salt,limit){
 let n=2166136261;
 const s='hefei/'+key+'/'+salt;
 for(let i=0;i<s.length;i++)n=Math.imul(n^s.charCodeAt(i),16777619);
 n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
 return ((n^(n>>>16))>>>0)%limit;
}
const precincts={
 old:['老城街巷','#97482e','#bba486',72,'craft','巷口早市','老街灯会'],
 business:['商务街区','#246075','#c0cbd0',15,'office','午间展销','下班市集'],
 industry:['产业园区','#3e5e74','#969e9c',49,'worker','货车到仓','晚班交接'],
 school:['校园街区','#326e62','#c3b697',28,'student','社团招新','校园球赛'],
 home:['居住街坊','#56705a','#c7b28c',38,'neighbor','社区早市','邻里纳凉'],
 lake:['滨水街区','#327689','#c6c1a8',18,'runner','湖畔写生','滨水夜跑'],
 village:['城乡接合部','#896644','#ab9880',61,'worker','农产品集市','收摊装车'],
 dense:['城市中心','#384d6e','#b4b6b3',32,'office','新品展览','街头演出'],
 park:['公园绿地','#486e48','#b99f74',31,'runner','亲子运动','草坪音乐会'],
 hospital:['医疗街区','#2a706e','#b0bbb8',19,'medic','健康咨询','志愿服务'],
 mixed:['综合街坊','#74564c','#b6afa4',42,'neighbor','旧物交换','社区夜市']
};
export const quarters=Object.fromEntries(Object.entries(precincts).map(([key,[label,ink,stone,wear,role,early,late]])=>[key,{key,label,ink,stone,wear,role,early,late}]));
export function quarter(x,z,hint){
 const mapped=estateZone(x,z);
 return quarters[hint==='works'?'industry':hint&&hint!=='mixed'&&quarters[hint]?hint:mapped==='works'?'industry':mapped]??quarters.mixed;
}
export const seasons=[
 {name:'春',leaf:'#a2c867',flower:'#f4b1bd',light:'#fff0da',coat:'#83a39b'},
 {name:'夏',leaf:'#458351',flower:'#db6577',light:'#f5fbff',coat:'#eee3bd'},
 {name:'秋',leaf:'#db9745',flower:'#efb53d',light:'#ffd5a1',coat:'#b57343'},
 {name:'冬',leaf:'#979375',flower:'#ede4cb',light:'#d2e3f2',coat:'#344763'}
];
// One simulation week per season. A manual preview only changes appearance.
export const climate={
 day:0,minute:630,override:-1,
 get index(){return this.override>=0?this.override:((Math.floor(this.day/7)%4)+4)%4;},
 get look(){return seasons[this.index];},
 sync(clock){this.day=clock.days;this.minute=clock.minute;}
};
export function occasion(x,z,zone,days=climate.day,minute=climate.minute,rain=false){
 const q=quarter(x,z,zone),block=Math.floor(x/320)+'/'+Math.floor(z/320);
 const hour=minute/60,late=hour>=16,weekend=(days%7+7)%7>=5;
 const id=roll(block,'occasion/'+days+'/'+Number(late),100);
 const peak=late?hour<21:hour>=7&&hour<14;
 const enabled=peak&&id<(weekend?48:29);
 const kind=!enabled?'normal':rain?'rain':id%11===0?'repair':id%9===0?'move':late?'evening':'fair';
 const title=({normal:'',rain:'雨天便民服务',repair:'路边养护',move:'搬家装运',fair:q.early,evening:q.late})[kind];
 return {id,kind,title,late,weekend,weight:enabled?(rain?.82:1.24):1};
}

const hobbyList=[
 ['烘焙','等醒面','整理食谱','给家人分点心','收拾烤盘'],
 ['阅读','读早报','查阅资料','陪孩子读绘本','听有声书'],
 ['园艺','给花浇水','修剪枝叶','换花盆','整理花种'],
 ['摄影','拍晨光','挑选相片','散步归来整理照片','给相机充电'],
 ['棋艺','摆好棋盘','练习残局','和家人下棋','复盘棋谱'],
 ['手作','挑选布料','裁剪纸样','一起做手工','收纳针线']
];
export function household(id){
 const hobby=roll(id,'hobby',hobbyList.length),size=1+roll(id,'size',4);
 const [label,...tasks]=hobbyList[hobby];
 return {size,hobby,label,tasks,late:roll(id,'worker',3)===0};
}
export function householdAt(h,minute,day){
 const hour=minute/60,weekend=day%7>=5;
 const stage=hour<6||hour>=21?3:hour<10?0:hour<17?1:2;
 return {task:h.tasks[stage],guest:h.size>1&&hour>=6&&hour<(h.late?23:21)&&(weekend||hour<8||hour>=(h.late?19:16))};
}

// Shared by every material, including the low-detail land-cover shader.
// Changing the week never disposes a mesh, rebuilds a shader or fetches an image.
export const seasonUniform={get value(){return climate.index;}};

// Derive both paint and navigation anchors from the surveyed envelope. The
// full row is retained for surveyed/protected sites and short car parks.
export function parkingRow(x,z,yaw,n){
 const radius=Math.hypot(n*1.3,2.6),id=x+'/'+z;
 const fixed=n<5||heldPlot(x-radius,z-radius,x+radius,z+radius);
 const q=quarter(x,z),draw=fixed?0:roll(id,'orientation',12);
 const shape=draw<8?0:draw<11?1:2,angle=[0,.32,Math.PI/2][shape];
 const count=shape===0?n:Math.floor(n*2.6/(shape===1?3.86:5.75));
 const pitch=2.6*n/count;
 const rate=fixed||q.key==='home'||q.key==='village'?0:roll(id,'rate',4)+2;
 const ev=fixed?-1:roll(id,'plug',count+1);
 const use=fixed?'':q.key==='home'?'住户':q.key==='industry'?'装卸':q.key==='hospital'?'就诊':'访客';
 return {fixed,shape,count,pitch,angle,rate,ev,use,band:fixed?null:precinct(x,z).trim};
}
