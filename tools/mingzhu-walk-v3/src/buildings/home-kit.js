import {homeDecor} from './decor-styles.js';
import {city} from '../core/city-kit.js';

// Depths are in metres. Each string is read from the window end to the
// front door. The final plan is mirrored as a unit, including all doorways.
const spaces={
 A:['bed','主卧',3.85],B:['bed','次卧',3.4],C:['kids','儿童房',3.55],
 M:['bed','睡眠区',3.78,true],L:['lounge','客厅',4.48,true],
 K:['kitchen','厨房',3.12],O:['kitchen','开放厨房',3.02,true],
 D:['dining','餐厅',3.15,true],V:['balcony','生活阳台',2.08,true],
 F:['foyer','玄关',2.1,true],S:['study','书房',3.1],P:['studio','创作室',3.1],
 T:['tea','茶室',3.1,true],W:['closet','衣帽间',2.1],U:['utility','家政间',2.05],
 H:['bath','卫生间',2.4],R:['bath','客卫',2.33],
};
export const homeTypes=[
 ['单身公寓','MH','LO',4.46],
 ['一室一厅','AH','LK',4.5],
 ['一室一厅 · 生活阳台','VAH','LFO',4.62],
 ['一室一厅 · 独立书房','ASH','VLO',4.72],
 ['一室两厅 · 衣帽间','AWHK','VLD',4.84],
 ['两室一厅 · 紧凑型','ABH','VLO',4.65],
 ['两室一厅 · 玄关','AHK','BLF',4.78],
 ['两室两厅 · 餐客相连','ACHK','VLD',4.86],
 ['两室两厅 · 双卫','AHBK','LDRF',5.06],
 ['两室一厅 · 书房','ABHS','VLOF',5.04],
 ['两室两厅 · 家政间','ABHU','LDK',4.99],
 ['三室一厅','ABH','CLK',5.05],
 ['三室两厅 · 双卫','ABHRK','CLDF',5.21],
 ['三室两厅 · 景观阳台','ABHK','CVLD',5.31],
 ['三室两厅 · 书房','ABHS','CLDO',5.32],
 ['三室两厅 · 茶室','ABHTK','BVLD',5.48],
 ['四室两厅 · 双卫','ABCHU','BLDRK',5.55],
 ['四室两厅 · 画室','ABCPH','BLDK',5.59],
].map(([name,left,right,width],id)=>({id,name,left,right,width}));
const profiles=[
 ['浅橡木','#c29568','#ede4d3','#faf3e6','#668885','#f1d7aa','wood_floor_deck','#efd6ad'],
 ['胡桃木','#855637','#e2d6c4','#faf0df','#9d573e','#d3ac7a','wood_floor_deck','#ab835f'],
 ['青灰','#897667','#dbdedb','#f3f5f2','#486669','#bdc8bd','floor_tiles_06'],
 ['奶油白','#c4a47a','#f5ead6','#fff8ed','#ba835f','#edcfad','marble_01'],
 ['原木绿','#ad8156','#dfe9dc','#f6f5eb','#527067','#c9b977','wood_floor_deck','#d9b783'],
 ['暖陶','#a3573e','#edd5c1','#fff4e7','#a3533c','#e1b597','floor_tiles_02'],
 ['深蓝','#806554','#c9d5d7','#edf0ee','#4a6074','#8eabb5','wood_floor_deck','#dfc8ae'],
 ['水磨灰','#987861','#dcdad4','#f1efed','#6a7564','#9f9d92','floor_tiles_06']
].map(([name,wood,trim,wall,color,cloth,floorMat,floorTone='#ffffff'],id)=>({id,name,wood,trim,wall,color,cloth,floorMat,floorTone}));
const bands=[[0,1,2,3,5],[1,3,4,5,6,7,10],[6,7,8,9,10,11,12,13,14],[8,11,12,13,14,15,16,17]];
const decors=[[0,1,4,5],[1,4,5,7],[0,1,3,5],[1,3,4,7],[0,2,3,6],[0,2,3,7],[0,1,4,6],[1,2,6,7],[0,3,6,7],[0,1,4,5],[0,3,4,5],[1,2,6,7]];
export function roomStyle(entry,unit,floor,index){
 if(entry.facility){
  const f=entry.facility;
  const id=city.pick(entry.seed,'workplace style',({school:[0,1,4],hospital:[1,4],mall:[2,3,7],hotel:[0,3,5,6],industry:[1,2],office:[1,2,4,7]})[f.type]);
  const decor={...profiles[id],trim:f.trim,color:f.tone};
  if(f.type==='hospital'||f.type==='mall')decor.floorMat='marble_01';
  if(f.type==='industry')decor.floorMat='concrete_wall_004';
  return {decor,extra:city.pick(entry.seed+'/'+floor+'/'+index,'detail',[0,1,2,3,4,5])};
 }
 if(!entry.estate||entry.bay||entry.spec)return;
 const stack=entry.seed+'/'+unit+'/'+index,door=stack+'/'+floor;
 const decor=entry.kind?profiles[city.pick(door,'finish',decors[entry.estate.id])]:homeDecor(door,entry.estate.id);
 const extra=city.pick(door,'household',[0,1,2,3,4,5]);
 if(entry.kind)return {decor,extra};
 const ids=bands[entry.size];
 const plan=homeTypes[city.pick(stack,'home',ids)];
 const mirror=city.pick(stack,'side',[-1,1]);
 return {plan,mirror,decor,extra};
}

export function homePlan(plan,mirror){
 const {left,right,width:W}=plan;
 const length=wing=>[...wing].reduce((sum,k)=>sum+spaces[k][2],0);
 const D=Math.max(length(left),length(right))/2;
 const zones=[],walls=[],gaps=[];
 // Public rooms share an opening. Private rooms have full partitions.
 // The wider arrival gallery takes its width out of the bays, not walls.
 const aisle=plan.id%3===2?1.02:plan.id%3===1?.91:.81;
 for(const [wing,side] of [[left,-mirror],[right,mirror]]){
  let lo=-D;
  const flexible=[...wing].filter(k=>'ABCLMSPT'.includes(k)).length;
  const spare=(2*D-length(wing))/Math.max(1,flexible);
  for(let j=0;j<wing.length;j++){
   const key=wing[j],next=wing[j+1];
   const [type,label,minimum,open]=spaces[key];
   const hi=next?lo+minimum+('ABCLMSPT'.includes(key)?spare:0):D;
   const depth=hi-lo,z=(lo+hi)/2,width=W-aisle,x=side*(W+aisle)/2;
   const name=key==='B'&&zones.some(a=>a.name===label)?'客卧':label;
   const common=open&&next&&spaces[next][3];
   zones.push({x,z,width,depth,side,type,name,open:!!open,joined:common});
   if(next&&!common)walls.push([x,hi,width,.12]);
   // Give a screen or picture a solid back, leaving a wide balcony opening.
   if(common&&next==='L')walls.push([x,hi,2.18,.12]);
   if(!open){
    // Shift some openings towards the entrance. The clear width and
    // the lintels used by the renderer stay fixed.
    const edge=side*aisle,door=z+(plan.id%2?.16:0);
    const a=door-.66,b=door+.66;
    walls.push([edge,(a+lo)/2,.12,a-lo],[edge,(hi+b)/2,.12,hi-b]);
    gaps.push({x:edge,z:door,side,name});
   }
   lo=hi;
  }
 }
 return {W,D,zones,walls,gaps,aisle,layout:plan.id};
}
