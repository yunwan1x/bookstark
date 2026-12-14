// Local art direction, in the same metres as the district map. Anchors
// describe a catchment around in-game landmarks, never city boundaries.
// Name, cue, silhouette, compatible estates, finish, trim, stone, lamp,
// two local print subjects and a garden kit. No per-building textures.
const kits=[
 ['庐州老巷','黛瓦挑檐 · 朱红灯笼','tile',[0,1,3],'#453c3a','#b04431','#d3be9d','lantern','巷口茶会','庐州灯市','月洞花墙'],
 ['天鹅湖畔','香槟横檐 · 深蓝玻璃','blade',[4,5,8],'#243d58','#cd9954','#dedcd1','fork','湖边乐章','城市剧场','镜面水院'],
 ['翡翠书院','砖红连拱 · 青绿窗格','arch',[6,1,9],'#8c4135','#356858','#ead4ac','lantern','旧书漂流','校园放映','露天书架'],
 ['明珠商埠','酒红雨篷 · 黄铜线脚','arcade',[2,3,6],'#79323a','#dba35c','#d8bd95','lantern','周末花市','烘焙时光','音乐花台'],
 ['滨湖水岸','蓝白波浪檐 · 木栈道','wave',[4,8,5],'#145c75','#49b4b8','#ddd6bb','fork','湖风帆影','湿地观鸟','风帆凉亭'],
 ['骆岗花园','白翼顶棚 · 橘红灯带','wing',[5,8,4],'#495a61','#ec6937','#dcded4','fork','飞行记忆','草坪音乐','纸翼廊架'],
 ['铁路门户','钢桁架 · 琥珀色腰线','truss',[7,4,3],'#263f4c','#e19424','#bac2bd','truss','站台时光','下一站家','铁轨花境'],
 ['蜀山林麓','深绿木格 · 叠层花架','pergola',[2,10,6],'#254e42','#976939','#c5c1a5','lantern','山径晨光','四季花事','林间吊椅'],
 ['高新智谷','薄片格栅 · 蓝紫灯带','fin',[5,11,4],'#303865','#719cea','#c4cbd6','fork','天文之夜','创客工坊','星图广场'],
 ['瑶海工坊','红砖折顶 · 铆钉钢梁','saw',[1,7,3],'#623c31','#c5753d','#c5aea0','truss','厂房记忆','手作工场','铁轨花境'],
 ['经开厂街','灰蓝钢棚 · 黄黑斜纹','truss',[7,11,3],'#3d505c','#eeb947','#b6bcb7','truss','匠心制造','轮上城市','纸翼廊架'],
 ['淝河港湾','靛蓝折棚 · 白色索架','saw',[7,4,8],'#294664','#5a9fa7','#bfccce','truss','水上集市','桥下晚风','风帆凉亭'],
 ['田园集镇','浅瓦坡檐 · 竹木篱格','tile',[0,10,1],'#5d5640','#ba7336','#d8c19b','lantern','时令菜场','丰收之约','竹篱菜圃'],
 ['桂香邻里','木色花格 · 绿植廊架','pergola',[2,10,5],'#506046','#bc764c','#d5c6ac','lantern','邻里厨房','花木交换','竹篱菜圃'],
 ['梧桐里巷','暖灰圆拱 · 砖石墙裙','arch',[3,9,0],'#705546','#ac6843','#d4bfa9','lantern','街头影展','街坊棋赛','月洞花墙'],
 ['云庭新城','浅灰悬挑 · 青色灯带','blade',[8,11,5],'#255365','#35a6a0','#d0d6d5','fork','城市漫步','新城之夜','镜面水院'],
 ['杏林街坊','浅绿折翼 · 磨砂玻璃','wing',[5,4,8],'#135850','#4caba0','#cfd6ca','fork','健康慢行','公益市集','林间吊椅'],
 ['南艳水乡','湖绿波纹 · 木色栏杆','wave',[10,4,2],'#27574d','#98ac55','#ddc8a4','lantern','湖上荷风','芦花秋色','风帆凉亭'],
 ['科教街廊','赤陶格栅 · 白色挑梁','fin',[6,9,11],'#714139','#db7f50','#dec8ab','truss','科学展览','校园书市','露天书架'],
 ['里弄市集','墨绿布篷 · 黄铜招牌','arcade',[0,3,9],'#234a40','#d99741','#c6ae8d','lantern','老味新作','里巷夜游','音乐花台'],
 ['溪岸慢街','双弧雨檐 · 薄荷绿边','cove',[4,10,8],'#285454','#68b698','#cdc9ab','swan','水畔画会','桥边露营','风帆凉亭'],
 ['青枫绿廊','浅木坡架 · 苔绿横梁','gable',[2,10,3],'#405643','#bd8045','#d6c8a6','lantern','青枫小径','自然课堂','林间吊椅'],
 ['智造厂坊','钢制门架 · 钴蓝色带','frame',[7,11,3],'#213a51','#468ace','#b8b8b2','truss','机巧工场','工业巡展','铁轨花境'],
 ['百货艺街','阶梯檐口 · 釉彩线脚','steps',[9,5,8],'#5c3d58','#d58474','#dbcbc1','swan','版画展览','艺街放映','音乐花台']
];
export const precincts=kits.map(([name,cue,form,estates,ink,trim,stone,lamp,day,night,garden],id)=>
 ({id,name,cue,form,estates,ink,trim,stone,lamp,posters:[day,night],garden}));
// Parks, station forecourts, water and streets from the existing Hefei map.
// Ellipse falloff gives adjacent anchors a shared boundary, not stripes of
// alternating styles from independently drawing every asset.
const anchors=[
 [0,5790,-9600,2280,1770],[1,0,-3670,2340,1610],[2,-3240,1040,1910,2410],
 [3,-36,-51,1590,1470],[4,6560,5500,4000,2640],[4,9100,8400,4900,3090],[4,14580,5970,3040,2500],
 [5,7120,100,2510,1940],[6,5810,-2250,1620,1030],[6,8487,-11878,1610,1270],
 [6,567,-10333,1420,1260],[6,-8028,6915,1190,1000],[7,-6320,-8120,2450,2790],
 [8,-8290,-4840,3800,2120],[9,10740,-10090,3350,2380],[10,760,2830,2500,1860],
 [11,15195,-2531,2860,2000],[11,40,7970,1740,1430],[17,3580,820,1860,1470]
];
// A school or a pond elsewhere in the city should never be reported
// as a shop in the university town or in Binhu. Named kits stay local.
const picks={old:[14,19,23],home:[13,14,15,19,21,23],school:[18],hospital:[16],business:[15,19,23],
 works:[22],industry:[22],lake:[20],park:[21,13],dense:[15,14,19,23],village:[12],
 mixed:[13,14,15,19,21,23]};
export function makePrecincts(at,roll){
 const cache=new Map(),groups=new Map();
 // Use the same 160 m cell as the estate and land-use data, but fill gaps
 // from a 3 x 3 neighbourhood. Keep the key independent of caller hints.
 return function precinct(x,z){
  const i=Math.floor(x/160),j=Math.floor(z/160),k=i*10000+j;
  if(cache.has(k))return cache.get(k);
  const X=i*160+80,Z=j*160+80;
  let best=1,id;
  for(const [n,u,v,w,h] of anchors){
   const dist=((X-u)/w)**2+((Z-v)/h)**2;
   if(dist<best){id=n;best=dist;}
  }
  if(id===undefined){
   const a=Math.floor(i/3),b=Math.floor(j/3),g=a*10000+b;
   const local=at(X,Z);
   if(!groups.has(g)){
    const votes=new Map([['mixed',1.4]]);
    for(let m=0;m<9;m++){
     const zone=at(a*480+80+160*(m%3),b*480+80+160*Math.floor(m/3));
     if(zone!=='mixed')votes.set(zone,(votes.get(zone)||0)+(zone==='park'?.64:1));
    }
    const key=[...votes].sort((a,b)=>b[1]-a[1])[0][0],pool=picks[key]??picks.mixed;
    groups.set(g,pool[roll(g,'group',pool.length)]);
   }
   // A specialised frontage may stand on its own in a mixed block.
   const pool=['old','school','hospital','industry','works','lake','village'].includes(local)&&picks[local];
   id=pool?pool[roll(g,'group',pool.length)]:groups.get(g);
  }
  const value=precincts[id];cache.set(k,value);return value;
 };
}
