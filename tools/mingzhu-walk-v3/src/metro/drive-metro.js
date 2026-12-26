// Use the playable stop order for line membership. Multiple lines can share
// the same elevator, so the line on a street portal alone is insufficient.
export const metroColors={1:'#c5364e',2:'#166bc1',3:'#08795c',4:'#bd510b',5:'#407b3b',6:'#7c518a',7:'#976604',8:'#476c90',S1:'#855d4c'};
// Verified operating order, frozen to the date below; no construction-only
// stops or proprietary coordinates. See docs/mingzhu-metro-full-network.md.
export const metroVerifiedDate='2026-12-14';
export const metroLineIds=Object.freeze(['1','2','3','4','5','6','7','8','S1']);
export const metroLineTitle=id=>id==='S1'?'S1线':id+'号线';
// Existing portal priority stays stable; added lines take their normal ID
// and share the same ground interaction, including alphanumeric services.
export function metroPortalOrder(routes){
 const fallback=['7','3','4','2','1',...metroLineIds];
 return [...new Set([...fallback,...Object.keys(routes)])].filter(id=>routes[id])
  .map(id=>/^\d+$/.test(id)?Number(id):id);
}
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

// key, public name, approach street, game pose, station-area label, simulated travel seconds.
// The road-facing game pose is shared by the ground marker, exit and walking apron.
// OSM station centres are not real exit coordinates; see qa-auto/metro-binhu-surface.mjs.
const demoPortal=(key,name,street,x,z,yaw,t=18,destination=street)=>Object.freeze([key,name,street,
 Object.freeze([x,z,yaw]),destination,t]);
const northYanLakePortal=demoPortal('northYanLakeMetro','北雁湖','习友路',-6600.70,-4672.15,3.139683);
const honggangPortal=demoPortal('honggangMetro','洪岗','望江西路',370.84,-5939.48,3.022123);
const xiqilitangPortal=demoPortal('xiqilitangMetro','西七里塘','潜山路',305.44,-8131.59,-1.534013);
const sanxiaokouPortal=demoPortal('sanxiaokouMetro','三孝口','金寨路',4570.44,-9101.09,1.694618);
const thirdHospitalPortal=demoPortal('thirdHospitalMetro','市第三医院','宿松路',4055.17,-5483.90,-1.680077);
const hefeiWestPortal=demoPortal('hefeiWestMetro','合肥西站','潜山路',887.12,-10279.52,-2.178763,18,'潜山路 · 合肥西站片区');
const haitangPortal=demoPortal("haitangMetro","海棠","蒙城路",4782.66,-12018.93,-1.551834,18,"蒙城路 · 临泉路");
const yilijingPortal=demoPortal("yilijingMetro","一里井","阜阳路",5676.2,-12077.66,1.668278,18,"阜阳北路 · 临泉路");
const linghuCampusPortal=demoPortal("linghuCampusMetro","六中菱湖校区","清河路",4063.43,-16779.88,-2.950724,18,"清河路 · 太和路");
const ziluPortal=Object.freeze(['ziluMetro','紫庐','紫云路',Object.freeze([7143.96,4164.81,-3.139847]),'紫云路 · 庐州大道',17]);
export const metroInfillPortals=Object.freeze({
 '1':Object.freeze([
  ziluPortal,
  Object.freeze(['binhuExpoMetro','滨湖会展中心','庐州大道',Object.freeze([7066.11,2669.84,-1.571142]),'庐州大道 · 滨湖会展中心',18]),
  Object.freeze(['gaowangMetro','高王','青海路',Object.freeze([6049.66,685.67,-1.567071]),'青海路 · 高王',18]),
  Object.freeze(['luogangMetro','骆岗','青海路',Object.freeze([6046.51,-457.31,-1.567971]),'青海路 · 骆岗',17]),
  Object.freeze(['southSquareMetro','南站南广场','站旁支路',Object.freeze([6089.75,-1588.74,-1.615583]),'南站南广场 · 站旁支路',16])
 ]),
 '2':Object.freeze([
  xiqilitangPortal,
  demoPortal('wulidunMetro','五里墩','青阳路',1315.73,-7972.05,-1.574188,17,'青阳路 · 长江西路'),
  demoPortal('sanlianMetro','三里庵','官亭路',2724.52,-8476.61,-1.351081,20,'官亭路 · 三里庵商圈'),
  demoPortal('annongdaMetro','安农大','霍山路',3555.11,-8879.14,1.930051,17,'霍山路 · 安徽农业大学方向'),
  sanxiaokouPortal
 ]),
 '3':Object.freeze([
  demoPortal('adminCentreMetro','市政务中心','潜山路',457.52,-4704.31,1.599834),honggangPortal,
  demoPortal('nudtMetro','国防科技大学','潜山路',344.27,-6855.45,-1.543559),
  xiqilitangPortal,
  demoPortal('nanxinzhuangMetro','南新庄','潜山路',278.18,-9209.56,-1.544585),hefeiWestPortal,
  demoPortal("xinghuacunMetro","杏花村","临泉路",1733.31,-11350.24,-2.249039),
  demoPortal("siquanqiaoMetro","四泉桥","临泉路",2770.77,-11980.74,-3.121742),
  demoPortal("zhengheMetro","郑河","临泉路",3843.14,-11947.7,0.020188),
  haitangPortal,
  yilijingPortal,
 ]),
 '4':Object.freeze([
  northYanLakePortal,
  demoPortal('yulanRoadMetro','玉兰大道','习友路',-4899.34,-4679.01,3.084116),
  demoPortal('jinguiMetro','金桂','习友路',-3766.99,-4114.26,-.420025),
  demoPortal('liushutangMetro','柳树塘','习友路',-2718.14,-3654.02,2.647858)
 ]),
 '5':Object.freeze([
  demoPortal("jiqiaoRoadMetro","汲桥路","汲桥路",3399.36,-17959.52,0.185753),
  linghuCampusPortal,
  demoPortal("linghuParkMetro","菱湖公园","丽水路",4160.75,-15335.54,-1.357816),
  demoPortal("beiwulijingMetro","北五里井","蒙城路",4520.47,-13182.45,-1.352127),
  haitangPortal,
  demoPortal("baishuibaMetro","白水坝","蒙城路",4797.79,-11201.64,-1.553689),
  demoPortal("xinghuaParkMetro","杏花公园","阜南路",4854.71,-10212.53,-.082119),
  sanxiaokouPortal,
  demoPortal("daoxianglouMetro","稻香楼","芜湖路",4386.12,-7809.01,-0.121484),
  demoPortal("ustcEastMetro","中国科大东区","宿松路",4340.37,-6967.24,1.629026),
  thirdHospitalPortal,
  demoPortal('xiuningRoadMetro','休宁路','休宁路',3967.21,-4388.77,-.172615),
  demoPortal('lingdatangMetro','凌大塘','南二环路辅路',4656.05,-3968.92,3.079506),
  demoPortal('wanghuWestMetro','望湖城西','庐州大道',5770.22,-3358.61,-.923264)
 ]),
 '6':Object.freeze([
  northYanLakePortal,
  demoPortal('kaifuTempleMetro','开福寺','望江西路',-4031.55,-5877.21,3.138608),
  demoPortal('mengchengMetro','梦城','望江西路',-2349.71,-5981.44,-3.075024),
  demoPortal('songyinqiaoMetro','松荫桥','怀宁路',-529.86,-6055.91,-1.539117),
  honggangPortal,
  demoPortal('lujunBingzhongMetro','陆军兵种大学','望江西路',1807.27,-5772.78,3.007393,18,'望江西路 · 东至路'),
  demoPortal('nanqiliMetro','南七里','肥西路',2884.94,-5640.75,1.316472,18,'望江西路 · 肥西路'),
  thirdHospitalPortal
 ]),
 '7':Object.freeze([
  Object.freeze(['yaosuMarketMetro','要素大市场','南京路',Object.freeze([5540.47,3190.64,-.07255]),'南京路 · 徽州大道',18]),
  Object.freeze(['binhuHospitalMetro','滨湖医院','紫云路',Object.freeze([6060.93,4228.04,-.003296]),'紫云路 · 广西路',18]),
  ziluPortal,
  Object.freeze(['songshanRoadMetro','嵩山路','紫云路',Object.freeze([8302,4164.36,-3.141593]),'紫云路 · 嵩山路',18]),
  Object.freeze(['heritageHallMetro','省文化和非遗馆','紫云路',Object.freeze([9186.97,4232.99,-.001343]),'紫云路 · 滨湖文化片区',17])
 ]),
 8:Object.freeze([
  yilijingPortal,
  demoPortal("xinglinMetro","杏林","阜阳路",5324.48,-13826.7,-1.421354,18,"阜阳北路 · 灵璧路"),
  demoPortal("luyangZoneMetro","庐阳经开区","阜阳路",4945.55,-16012.76,-1.326853,18,"阜阳北路 · 耀远路"),
  linghuCampusPortal,
 ]),
 S1:Object.freeze([
  demoPortal('tcmWestMetro','省中医院西区','青阳路',1357.84,-9344.39,1.570052),
  hefeiWestPortal,
  demoPortal('luzhouParkMetro','庐州公园','黄桂路',-414.60,-12386.61,1.619967,20,'黄桂路 · 庐州公园'),
  demoPortal('dayangMetro','大杨','站旁支路',-1440.15,-15644.10,2.235571,24,'四里河路片区 · 站旁支路'),
  demoPortal('gangjiMetro','岗集','站旁支路',-3528.38,-18353.88,2.394096,24,'合淮路片区 · 站旁支路')
 ])
});
// A transfer can reference one shared surface entrance from several lines.
// Install and draw that entrance once per key, not once per line.
export const metroInfillSurface=()=>[...new Map(Object.values(metroInfillPortals).flat().map(row=>[row[0],row])).values()];
export const metroInfillTimings=id=>(metroInfillPortals[id]??[]).map(row=>row[5]);
export function metroInfillStops(id){
 return (metroInfillPortals[id]??[]).map(([key,name,street,_,destination])=>({
  name,surface:key,keys:[key],exits:[{key,label:'示意入口',destination:destination??street,east:false,z:0,
   hint:'游戏示意出入口',detail:'游戏乘降入口；不是现实口号或实测门位。'}]
 }));
}

// Stations supported by the shared concourse transfer interaction. A pair is
// not enabled until both physical in-game lines actually serve that name.
export const metroConcoursePairs=Object.freeze({
 '图书馆':Object.freeze(['3','4']),
 '合肥南站':Object.freeze(['1','4','5']),
 '紫庐':Object.freeze(['1','7']),
 '北雁湖':Object.freeze(['4','6']),
 '洪岗':Object.freeze(['3','6']),
 '合肥西站':Object.freeze(['3','S1']),
 '西七里塘':Object.freeze(['2','3']),
 '三孝口':Object.freeze(['2','5']),
 '市第三医院':Object.freeze(['5','6']),
 '海棠':Object.freeze(['3','5']),
 '一里井':Object.freeze(['3','8']),
 '六中菱湖校区':Object.freeze(['5','8'])
});
export function metroTransferOptions(name,current,serves){
 const ids=metroConcoursePairs[name],line=String(current);
 return ids?.includes(line)?ids.filter(id=>id!==line&&serves(id,name)):[];
}
export function metroConcourseTransfer(routes,name,current,preferred){
 const options=metroTransferOptions(name,current,(id,stop)=>routes[id]?.stops?.some(s=>s.name===stop));
 const next=options.includes(String(preferred))?String(preferred):options[0];
 return next??0;
}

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
// Public walking references, not extra destinations in the rail graph. The
// campus has two adjacent stations; never infer a letter from an old number.
const hfutGuide=new Map([
 ['大学城北',[
  {key:'universityNorthStationC',exit:'C',to:'合工大翡翠湖校区北门',short:'合工大北门',
   source:'https://jjxy.hfut.edu.cn/2024/0702/c9048a305174/page.htm',sourceName:'合工大经院 · 开放日交通'},
  {key:'universityNorthStationA',exit:'A',to:'铜冠广场2号楼 · 合肥经开富茂国际酒店',short:'铜冠广场',
   source:'https://ci.hfut.edu.cn/info/1063/16614.htm',sourceName:'合工大计算机与信息学院 · 酒店交通'}
 ]],
 ['工大翡翠湖校区',[
  {key:'hfutStationC',exit:'C',to:'合工大翡翠湖校区东南门',short:'合工大东南门',
   source:'https://www.amap.com/place/B0FFH4AAQF',sourceName:'高德地图 · 校区东南门'}
 ]]
]);
// Search and trip guidance only. Intentionally no surface key: D1 already
// renders the operator's caption, and driving to the street is a separate trip.
const walkGuide=new Map([...hfutGuide,['明珠广场',[
 {exit:'D1',to:'欧洲风情街',short:'欧风街',source:'https://weibo.com/2/detail/5338270042161404',sourceName:'合肥轨道交通 · 欧风街出行指南'}
]]]);
export function metroWalks(name,term=''){
 const walks=walkGuide.get(name);
 if(!walks)return [];
 const q=term.replace(/\s/g,'').replace('合肥工业大学','合工大');
 if(walkGuide.has(q)&&q!==name)return [];
 return q?walks.filter(w=>w.to.includes(q)||w.short.includes(q)):walks;
}
// Keep published circulation separate from the game's simplified rooms.
export function auditedStationFlow(name,line){
 const id=String(line);
 const walks=metroWalks(name);
 if(id==='3'&&hfutGuide.has(name)){
  const north=name==='大学城北';
  return {title:name+'站 · '+walks[0].short+'方向',steps:[name+'站下车','按站内导向从 C 口出站','步行往'+walks[0].to],
   verified:north?'校方交通指引把北门与大学城北站对应。开放日指引从 C 口步行到校；A 口是另一路线，往铜冠广场 2 号楼。':'校方指引从本站去东南门。高德公开门址标注从本站 C 口步行前往。',
   limit:'只核对地面去向，不代表校门开放。游戏通道长度和直梯位置均为模拟。',
   source:'https://wlxy.hfut.edu.cn/info/1047/3927.htm',sourceName:'合工大物理学院 · 两站与校门',references:walks};
 }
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
   limit:'游戏中，国铁 B1 可进入 1、4 号线，在地铁站厅可换乘 5 号线。未还原 1、5 号线同台换乘。',
   source:'https://m.thepaper.cn/newsDetail_forward_16424685',sourceName:'合肥发布 · 合肥南站换乘指南'};
 }
 if(name==='图书馆'&&(id==='3'||id==='4')){
  return {title:'图书馆站 · 3 / 4 号线换乘',
   steps:id==='3'?['3 号线站台','上至共用站厅','跟随 4 号线方向标识下行']:['4 号线站台','按 3 号线专用换乘通道标识上行','需无障碍通行时走共用站厅直梯'],
   verified:'合肥轨道的换乘导引确认共用站厅；无障碍换乘经共用站厅乘直梯到对应站台。',
   limit:'游戏为简化厅。专用通道、闸机、客服及电梯门位没有按实站测绘，不把导引文字当成可走的独立通道。',
   source:'https://www.thepaper.cn/newsDetail_forward_16036483',sourceName:'合肥轨道 · 4 号线换乘导引'};
 }
 if(name==='明珠广场'&&id==='7'){
  return {title:'明珠广场站 · 站厅与站台',steps:['街面出入口','站厅：安检、验票','下行至站台','按银杏黄 7 号线方向候车'],
   verified:'官方图可辨虹彩横拱与站台线性灯。开通资料确认无障碍电梯、无障碍卫生间。',
   limit:'安检和闸机布置、直梯连续走法、卫生间楼层与门位仍未核；这里展示一般进站顺序，不是实站平面图。',
   source:'https://m.thepaper.cn/newsDetail_forward_32915556',sourceName:'合肥发布 · 明珠广场站内图',references:walks};
 }
 if(name==='合肥大学'&&id==='7'){
  return {title:'合肥大学站 · 南艳湖公园',steps:['合肥大学站站厅','按导向选择 B 口','地面步行往南艳湖公园'],
   verified:'合肥轨道的游玩导引推荐在合肥大学站从 B 口出站去南艳湖公园。',
   limit:'不把它和南艳湖北站 B 口混为一处；未核公园门位、过街信号和完整无障碍路线。',
   source:'https://weibo.com/2/detail/5348786827954077',sourceName:'合肥轨道交通 · 南艳湖公园导引'};
 }
 if(name==='紫庐'&&(id==='1'||id==='7')){
  return {title:'紫庐站 · 1 / 7 号线换乘',steps:[id+' 号线站台','沿目标线路换乘标识','前往 '+(id==='1'?'7':'1')+' 号线站台'],
   verified:'已运营 1、7 号线换乘；施工资料记载 7 号线下穿既有 1 号线，呈十字交叉。',
   limit:'真实的换乘楼梯、电梯连续动线和必经层还未核实。游戏的换乘节点是示意，并非实站路径。',
   source:'https://stock.10jqka.com.cn/20260703/c677940212.shtml',sourceName:'中国建筑 · 紫庐站施工及运营资料'};
 }
 if(name==='要素大市场'&&id==='7'){
  return {title:'要素大市场 · 地面与乘降',steps:['徽州大道与南京路口附近思路定位','从游戏示意入口进站','沿站厅导引到 7 号线站台'],
   verified:'施工方记录了本站与 BRT 出入口的附属连接工程，资料位置为徽州大道与南京路交叉口。',
   limit:'本作仅实现 7 号线模拟乘降。游戏入口不是现实出口编号，未核实 BRT 现行通行条件，未加入 8 号线换乘。',
   source:'https://5b2.cscec.com/xwzx/dtxw/202404/3781310.html',sourceName:'中建五局 · 要素大市场站附属工程'};
 }
 if(name==='合肥西站'&&(id==='3'||id==='S1')){
  return {title:'合肥西站 · 公共换乘公告（现实参考）',steps:['2026 年 12 月 26 日起，E、F、J 口新增开放。','E、F 口面向铁路到达旅客换乘；J 口提供公共接驳服务。','实际开放情况以运营方公告及现场标识为准。'],
   verified:'12 月 25 日发布的公告确认上述新增服务。11 月报道曾提及 C 口；新公告未说明其状态是否变更，不据此判断当前开闭。',
   limit:'游戏中，3 号线和 S1 线可在站厅换乘。地面示意入口不对应真实出口编号，通往国铁站的换乘通道尚未还原。以上为公共参考，不作现实路线指引。',
   source:'https://www.thepaper.cn/newsDetail_forward_34788646',sourceName:'合肥市人民政府发布 · 2026-12-25 公告',
   references:[{source:'https://www.thepaper.cn/newsDetail_forward_34788645',sourceName:'轨道交通公告转发 · 2026-12-25'},{source:'https://ah.people.com.cn/n2/2026/1120/c337309-41755786.html',sourceName:'合肥晚报（人民网转载） · 2026-11-20 历史报道'}]};
 }
 if(name==='南艳湖北'&&id==='7'){
  return {title:'南艳湖北站 · 地面接驳区分',steps:['选择站内出口','出站后核对地面公交站名','公告接驳站名：南艳湖北站东'],
   verified:'开线消息列出的接驳起终点叫“南艳湖北站东”。',
   limit:'来源没有将接驳站绑定到 B 口；游戏 B 口的公园步行提示为模拟。',
   source:'https://i.ifeng.com/c/8uNkksEWD32',sourceName:'合肥公交开线信息 · 南艳湖北站东'};
 }
 if(name==='三里庵'&&id==='2'){
  return {title:"三里庵站 · 公共商业服务公告（现实参考）",steps:[],
   verified:"2026 年 12 月 25 日发布的公告介绍了三里庵站相关的公共商业服务，包括便利零售、特色餐饮、零售文创和便民服务。",
   limit:"仅作公告当时的公共服务类别参考，不代表实时营业情况，也不是出行指引。游戏保留原有模拟站点与交互，不据此改变游戏。",
   source:"https://www.thepaper.cn/newsDetail_forward_34788646",sourceName:"合肥市人民政府发布 · 2026-12-25 公告"};
 }
 return null;
}
export function metroCoverage(network,line){
 const reference=metroReference[line];if(!reference)return null;
 const playable=new Set((network.lines.get(line)??[]).map(s=>s.name));
 return {operating:reference.length,playable:reference.filter(s=>playable.has(s)).length,
  unbuilt:reference.filter(s=>!playable.has(s))};
}
// Count executable portal/line pairs, not the presence of a station name.
// Fully modeled connections, photo evidence and play testing are separate.
export function metroStationReadiness(network,name){
 const reference=activeStations.get(name);
 if(!reference)return null;
 const model=network.stations.get(name);
 const lines=(model?.keys?.length?model.lines:[]).map(String)
   .filter(id=>reference.includes(id)&&network.lines.get(id)?.some(s=>s.name===name));
 const missing=reference.filter(id=>!lines.includes(id));
 return {name,lines,missing,operating:reference,partial:lines.length>0&&missing.length>0};
}
export function metroDistrictReadiness(network){
 const stations=[...activeStations.keys()].map(name=>metroStationReadiness(network,name));
 const lines=metroLineIds.map(id=>{
  const lineStops=metroReference[id],ready=new Set(stations.filter(x=>x.lines.includes(id)).map(x=>x.name));
  const pending=lineStops.filter(name=>!ready.has(name)), gaps=[];
  for(const name of lineStops){
   if(ready.has(name))continue;
   const ix=lineStops.indexOf(name),prev=lineStops[ix-1];
   if(!prev||ready.has(prev))gaps.push([]);
   gaps.at(-1).push(name);
  }
  return {id,operating:lineStops.length,playable:lineStops.length-pending.length,pending,gaps};
 });
 return {stations,lines,playable:stations.filter(s=>s.lines.length).length,
  referenceOnly:stations.filter(s=>!s.lines.length).length,partialTransfers:stations.filter(s=>s.partial).length};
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
   const walk=metroWalks(station.name).find(w=>w.key===key&&w.exit===exit);
   byKey.set(key,{...item,station,label,kind:'rail',text:station.title+' · '+label+(walk?' · 往'+walk.short:'')});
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
