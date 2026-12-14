// Use the playable stop order for line membership. Multiple lines can share
// the same elevator, so the line on a street portal alone is insufficient.
export const metroColors={1:'#c5364e',2:'#166bc1',3:'#08795c',4:'#bd510b',5:'#407b3b',6:'#7c518a',7:'#976604',8:'#476c90',S1:'#855d4c'};
// Verified operating order, frozen to the date below; no construction-only
// stops or proprietary coordinates. See docs/mingzhu-metro-full-network.md.
export const metroVerifiedDate='2026-12-14';
export const metroLineIds=Object.freeze(['1','2','3','4','5','6','7','8','S1']);
export const metroLineTitle=id=>id==='S1'?'S1线':id+'号线';
export const metroReference=Object.freeze(Object.fromEntries(Object.entries({
  1:'九联圩|丙子铺|万年埠|万达城|云谷路|金斗公园|塘西河公园|紫庐|滨湖会展中心|高王|骆岗|南站南广场|合肥南站|望湖城|葛大店|秋浦河路|朱岗|合工大南区|包公园|大东门|明光路|长淮|合肥火车站|瑶海公园|兴华苑|张洼',
  2:'南岗|桂庄|汽车西站|振兴路|蜀山西|大蜀山|天柱路|科学大道|十里庙|西七里塘|五里墩|三里庵|安农大|三孝口|四牌楼|大东门|三里街|东五里井|东七里|漕冲|东二十埠|龙岗|王岗|三十埠|三十埠东|祥和|桂王|对河|店埠河|排头|肥东站|和睦湖|马桥|南沙河|撮镇',
  3:'省儿童医院新区|乐平|芮祠|四十埠|李湾|凉亭|安医一附院南区|幸福坝|安大磬苑校区|工大翡翠湖校区|大学城北|繁华大道|安医大二附院|省博物院|图书馆|合肥大剧院|市政务中心|洪岗|国防科技大学|西七里塘|南新庄|合肥西站|杏花村|四泉桥|郑河|海棠|一里井|淮南路|鸭林冲|合肥火车站|竹丝滩|方庙|窦桥湾|新海大道|勤劳村|文浍苑|幼儿师范|职教城|职教城东|相城路',
  4:'综保区|安医一附院北区|陶冲湖东|十里村|新海公园|方庙|站塘|东七里|唐桥|五里庙|尧渡河路|工经学院|葛大店南|望湖城南|合肥南站|淝南|竹西|薛河|南屏路|姚公庙|天鹅湖东|天鹅湖|图书馆|柳树塘|金桂|玉兰大道|北雁湖|复兴集|长安集|桃花潭|金小郢|铜锣寨路|魏庄|烧脉岗',
  5:'汲桥路|六中菱湖校区|菱湖公园|北五里井|海棠|白水坝|杏花公园|三孝口|稻香楼|中国科大东区|市第三医院|休宁路|凌大塘|望湖城西|合肥南站|盛大|包河苑|义兴|大连路|花园大道|黄河路|扬子江路|义城|省行政中心东|方兴湖|渡江纪念馆|沈湾|华山路|云谷路|清水冲|云川公园|滨湖竹园|贵阳路',
  6:'青龙岗|合肥七中|量子科学中心|科大先研院|北雁湖|开福寺|梦城|松荫桥|洪岗|陆军兵种大学|南七里|市第三医院|卫岗|朱岗|尧渡河路|唐大楼|市儿童医院|钢红|大兴集|伏龙|龙塘',
  7:'翡翠公园|繁华大道|徽园|明珠广场|天都路|南艳湖北|一六八中学|合肥大学|南艳湖南|要素大市场|滨湖医院|紫庐|嵩山路|省文化和非遗馆',
  8:'一里井|杏林|庐阳经开区|六中菱湖校区|荷塘路|双凤|金梅路|梅冲湖|北城世纪城|双墩|省立医院北区|北城高铁站',
  S1:'省中医院西区|合肥西站|庐州公园|大杨|岗集|未来大科学城|长兴湖|未来湖|迎宾大道|新桥2号航站楼',
}).map(([key,text])=>[key,Object.freeze(text.split('|'))])));

export function metroOperatingStations(operating=metroReference){
 const stations=new Map();
 for(const [id,stops] of Object.entries(operating))for(const name of stops){
  if(!stations.has(name))stations.set(name,[]);
  stations.get(name).push(id);
 }
 return stations;
}
const activeStations=metroOperatingStations();
export function metroOperatingPath(from,to){
 if(!activeStations.has(from)||!activeStations.has(to))return null;
 if(from===to)return [];
 const queue=activeStations.get(from).map(line=>({line,index:metroReference[line].indexOf(from),cost:0,legs:[]}));
 const seen=new Set();
 while(queue.length){
  queue.sort((a,b)=>a.cost-b.cost);
  const {line,index,cost,legs}=queue.shift(),key=line+'/'+index;
  if(seen.has(key))continue;seen.add(key);
  const stops=metroReference[line],here=stops[index];
  if(here===to)return legs;
  for(const other of activeStations.get(here))if(other!==line){
   queue.push({line:other,index:metroReference[other].indexOf(here),cost:cost+1000,legs});
  }
  for(const direction of [-1,1]){
   const n=index+direction,next=stops[n];
   if(!next)continue;
   const path=legs.slice(),prev=path.at(-1);
   const leg=prev?.line===line&&prev.direction===direction?path.pop():
    {line,direction,from:here,towards:stops.at(direction===1?-1:0),count:0,via:[]};
   path.push({...leg,to:next,count:leg.count+1,via:[...leg.via,next]});
   queue.push({line,index:n,cost:cost+1,legs:path});
  }
 }
 return null;
}
// Orient the official endpoints to the direction of the preexisting game
// route. Underlying legacy game stop counts and positions never masquerade
// as newly built stations.
export function metroTerminals(id,stops,fallback){
 const actual=metroReference[id];if(!actual)return fallback;
 const ix=stops.map(s=>actual.indexOf(s.name)).filter(i=>i>=0);
 if(ix.length<2||ix.at(-1)===ix[0])return fallback;
 const ends=[actual[0],actual.at(-1)];
 return ix.at(-1)>ix[0]?ends:ends.reverse();
}
export function metroOperatingStopCount(line,from,to){
 const stations=metroReference[line];
 const a=stations?.indexOf(from)??-1,b=stations?.indexOf(to)??-1;
 return a>=0&&b>=0?Math.abs(a-b):null;
}
// Keep published circulation separate from the game's simplified rooms.
export function auditedStationFlow(name,line){
 const id=String(line);
 if(name==='繁华大道'&&(id==='3'||id==='7')){
  const other=id==='7'?'3':'7';
  return {title:'3 / 7 号线 · 经站厅换乘',steps:[id+' 号线站台','上行回站厅换乘层',other+' 号线方向通道',other+' 号线站台'],
   verified:'两条线经站厅层换乘，不是同站台过轨。7 号线车站为地下四层结构。',
   limit:'地下四层是构造说明，不等于每层都对乘客开放。扶梯、站台端部和卫生间具体门位未核。',
   source:'https://ccic.cscec.com/xwzx/gsyw/202210/3590916.html',sourceName:'中建安装 · 繁华大道站结构说明'};
 }
 if(name==='合肥南站'&&['1','4','5'].includes(id)){
  return {title:'合肥南站 · 三线换乘',steps:id==='4'?['4 号线独立站台','上行至共用站厅','按方向下至 1 / 5 号线站台']:['1 / 5 号线同方向同站台','换乘 4 号线走专用换乘梯','4 号线独立站台'],
   verified:'1、5 号线同方向同站台换乘；4 号线是独立站台，有经站厅和站台换乘梯两种走法。',
   limit:'游戏目前只做了 1 / 4 号线换乘。5 号线站台与同台换乘只展示已核实的运营资料，不生成传送口。',
   source:'https://m.thepaper.cn/newsDetail_forward_16424685',sourceName:'合肥发布 · 合肥南站换乘指南'};
 }
 if(name==='明珠广场'&&id==='7'){
  return {title:'明珠广场站 · 站厅与站台',steps:['街面出入口','站厅：安检、验票','下行至站台','按银杏黄 7 号线方向候车'],
   verified:'官方图可辨虹彩横拱与站台线性灯。开通资料确认无障碍电梯、无障碍卫生间。',
   limit:'安检和闸机布置、直梯连续走法、卫生间楼层与门位仍未核；这里展示一般进站顺序，不是实站平面图。',
   source:'https://m.thepaper.cn/newsDetail_forward_32915556',sourceName:'合肥发布 · 明珠广场站内图'};
 }
 if(name==='合肥大学'&&id==='7'){
  return {title:'合肥大学站 · 南艳湖公园',steps:['合肥大学站站厅','按导向选择 B 口','地面步行往南艳湖公园'],
   verified:'合肥轨道的游玩导引推荐在合肥大学站从 B 口出站去南艳湖公园。',
   limit:'不把它和南艳湖北站 B 口混为一处；未核公园门位、过街信号和完整无障碍路线。',
   source:'https://weibo.com/2/detail/5348786827954077',sourceName:'合肥轨道交通 · 南艳湖公园导引'};
 }
 if(name==='南艳湖北'&&id==='7'){
  return {title:'南艳湖北站 · 地面接驳区分',steps:['选择站内出口','出站后核对地面公交站名','公告接驳站名：南艳湖北站东'],
   verified:'开线消息列出的接驳起终点叫“南艳湖北站东”。',
   limit:'来源没有将接驳站绑定到 B 口；游戏 B 口的公园步行提示为模拟。',
   source:'https://i.ifeng.com/c/8uNkksEWD32',sourceName:'合肥公交开线信息 · 南艳湖北站东'};
 }
 return null;
}
export function metroCoverage(network,line){
 const reference=metroReference[line];if(!reference)return null;
 const playable=new Set((network.lines.get(line)??[]).map(s=>s.name));
 return {operating:reference.length,playable:reference.filter(s=>playable.has(s)).length,
  unbuilt:reference.filter(s=>!playable.has(s))};
}
export function metroNetwork(routes,portals){
 const stations=new Map(),lines=new Map(),terminals=new Map();
 for(const [id,route] of Object.entries(routes)){
  const order=[];
  for(const stop of route.stops){
   let s=stations.get(stop.name);
   if(!s){
    s={name:stop.name,title:stop.name.endsWith('站')?stop.name:stop.name+'站',lines:[],keys:[],coords:[0,0]};
    stations.set(s.name,s);
   }
   s.lines.push(id);order.push(s);
  }
  lines.set(id,order);
  const ends=metroTerminals(id,order,route.terminal);
  if(Array.isArray(ends)&&ends.length===2)terminals.set(id,ends);
 }
 for(const p of portals){
  const s=stations.get(p.name);
  if(!s||s.keys.includes(p.key))continue;
  s.keys.push(p.key);s.coords[0]+=p.x;s.coords[1]+=p.z;
 }
 for(const s of stations.values()){
  if(!s.keys.length)continue;
  s.coords=s.coords.map(n=>n/s.keys.length);
  s.description=s.lines.map(id=>id+'号线').join(' / ');
 }
 return {stations,lines,terminals};
}
export function metroEntries(network,byKey){
 for(const station of network.stations.values()){
  for(const key of station.keys){
   const item=byKey.get(key);if(!item)continue;
   const text=item.text.replace(/\s/g,'');
   const exit=text.match(/([A-E]\d*|\d+)号?口/)?.[1];
   const label=exit?exit+'口':text.split('·').at(-1).replace(/繁华大道|翡翠路|\d+号线/g,'')||'进站口';
   byKey.set(key,{...item,station,label,kind:'rail',text:station.title+' · '+label});
  }
 }
}
// Choose an entrance from the filtered set. Only use the station centroid
// for drawing. Every command still receives a real surface destination.
export function metroPins(rows,start){
 const pins=new Map();
 const distance=item=>Math.hypot(item.coords[0]-start.x,item.coords[1]-start.z);
 for(const item of rows){
  if(!item.station)continue;
  const prev=pins.get(item.station);
  if(!prev||distance(item)<distance(prev))pins.set(item.station,item);
 }
 return pins;
}
export function drawMetro({g,point,network,pins,line,metro,selected,box,free,targets,w,h,scale}){
 const visible=[];
 g.save();g.lineCap=g.lineJoin='round';
 if(metro&&!selected){
  g.fillStyle='#fffef65c';g.fillRect(0,0,w,h);
  for(const [id,order] of network.lines){
   if(line&&id!==line)continue;
   g.beginPath();
   for(const s of order)if(s.keys.length)g.lineTo(...point(s.coords));
   g.strokeStyle='#fff';g.lineWidth=7;g.stroke();
   g.strokeStyle=metroColors[id];g.lineWidth=4;g.stroke();
  }
 }
 const small=metro&&!selected&&scale<.035;
 for(const [s,item] of pins){
  if(s===selected?.station)continue;
  const [x,y]=point(s.coords);
  if(x<0||y<0||x>w||y>h)continue;
  const r=small&&!line?5:metro&&!line?7:9;
  visible.push({s,x,y,item,r});
  box.push([x-r-2,y-r-2,x+r+2,y+r+2]);
 }
 visible.sort((a,b)=>b.s.lines.length-a.s.lines.length);
 g.font='bold 12px "Noto Sans CJK SC",sans-serif';g.textAlign='left';g.textBaseline='middle';
 for(const {s,x,y,item,r} of visible){
  const colors=s.lines.map(id=>metroColors[id]);
  const color=colors[0],multi=colors.length>1;
  g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=multi?'#132c37':color;g.fill();
  g.lineWidth=2;g.strokeStyle='white';g.stroke();
  if(metro&&!line||multi){g.beginPath();g.arc(x,y,r*.49,0,7);g.fillStyle='white';g.fill();}
  else{g.fillStyle='white';g.fillText(s.lines[0],x-3.5,y);}
  const badge=multi||metro&&!line;
  const width=Math.ceil(g.measureText(s.name).width)+9+(badge?s.lines.length*17:0);
  const off=r+4;
  const options=[[off,-11],[-width-off,-11],[-width/2,-22-off],[-width/2,off],[off,-22-off],[-width-off,-22-off],[off,off],[-width-off,off]];
  if(metro&&!selected){
   for(const gap of [0,24]){
    for(const shift of [-width*.25,-width*.75,-width/2,off,-width-off]){
     options.push([shift,-22-off-gap],[shift,off+gap]);
    }
   }
  }
  for(const [dx,dy] of options){
   const l=Math.round(x+dx),t=Math.round(y+dy);
   const area=[l,t,l+width,t+22];
   if(!free(...area))continue;
   const endX=Math.max(l+5,Math.min(x,l+width-5)),endY=Math.max(t+1,Math.min(y,t+21));
   const length=Math.hypot(endX-x,endY-y);
   if(length>24&&[.4,.65,.85].some(f=>{
    const a=x+(endX-x)*f,b=y+(endY-y)*f;
    return !free(a-1,b-1,a+1,b+1);
   }))continue;
   box.push([l-2,t-2,l+width+2,t+24]);targets.push({area,item});
   if(Math.abs(dy)>11||dy>0){
    g.beginPath();g.moveTo(x,y);g.lineTo(endX,endY);g.lineWidth=1;g.strokeStyle=color;g.stroke();
   }
   g.fillStyle='#fffffff5';g.beginPath();g.roundRect(l,t,width,22,5);g.fill();
   let left=l+3;
   if(badge)for(const id of s.lines){
    g.fillStyle=metroColors[id];g.beginPath();g.roundRect(left,t+3,15,16,4);g.fill();
    g.fillStyle='#fff';g.fillText(id,left+4,t+11);left+=17;
   }
   g.fillStyle='#19343b';g.fillText(s.name,left+1,t+11);break;
  }
 }
 g.restore();return visible;
}
