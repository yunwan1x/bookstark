import {metroFacilities} from './metro-facilities.js';
import {metroColors,metroCoverage,metroDistrictReadiness,metroStationReadiness,metroTransferOptions,metroLineIds,metroLineTitle,metroOperatingPath,metroOperatingStations,metroOperatingStopCount,metroReference,metroVerifiedDate,auditedStationFlow,metroWalks} from './drive-metro.js';

// Search (line, stop) pairs. Transfers cost more than traversing the whole
// playable network, giving a lexicographic order of changes then stops.
export function metroPath(network,state,target){
 const queue=[{line:String(state.line),i:state.index,cost:0,path:[]}],seen=new Set();
 while(queue.length){
  queue.sort((a,b)=>a.cost-b.cost);
  const {line,i,cost,path}=queue.shift(),key=line+'/'+i;
  if(seen.has(key))continue;
  seen.add(key);
  const list=network.lines.get(line),station=list?.[i];if(!station)continue;
  if(station.name===target)return path;
  for(const id of station.lines)if(id!==line){
   queue.push({line:id,i:network.lines.get(id).indexOf(station),cost:cost+100,path});
  }
  for(const d of [-1,1]){
   const stop=list[i+d];if(!stop)continue;
   const legs=path.slice(),last=legs.at(-1);
   const towards=network.terminals?.get(line)?.[d===1?1:0]??list.at(d===1?-1:0).name;
   const segment=last?.line===line&&last.direction===d?legs.pop():{line,direction:d,from:station.name,towards,count:0};
   legs.push({...segment,to:stop.name,count:segment.count+1});
   queue.push({line,i:i+d,cost:cost+1,path:legs});
  }
 }
 return null;
}
function label(p){
 return /^[A-Z0-9]+$/.test(p.label)?p.label+' 口':p.label;
}
function node(tag,text,cls){
 const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el;
}
function badge(line){
 const n=node('span',line,'metro-badge');
 n.style.background=metroColors[line];n.setAttribute('aria-label',metroLineTitle(line));return n;
}
function groundGuide(name){
 const walks=metroWalks(name);
 return walks.length?'地面去向：'+walks.map(w=>w.exit+' 口往'+w.short).join('；')+'。':'';
}
function stationLabel(name,term){
 if(!term||term===name||term===name+'站')return name;
 const walk=metroWalks(name,term)[0];
 return walk?name+' · '+walk.short:name;
}
export function metroControls(system,current,choose,reset){
 const el=id=>document.getElementById('metro-'+id);
 const {network,halls,byKey}=system;
 metroOperatingControls(network);
 const dialog=el('board'),pill=el('open'),input=el('search'),stops=el('stops'),result=el('route'),exits=el('exits');
 input.placeholder='搜站名或地标，如合工大北门';
 let destination='',last='',hidden=true,filter='',transferChoice=null;
 const transferOptions=(name,currentLine)=>metroTransferOptions(name,currentLine,
   (id,station)=>network.lines.get(id)?.some(stop=>stop.name===station));
 function preferredTransfer(name,line){
  const id=String(line),options=transferOptions(name,id);
  if(transferChoice?.name===name&&transferChoice.line===id&&options.includes(transferChoice.to))return transferChoice.to;
  const index=network.lines.get(id)?.findIndex(stop=>stop.name===name)??-1;
  const first=destination&&index>=0?metroPath(network,{line:id,index},destination)?.[0]:null;
  return first&&first.from===name&&options.includes(first.line)?first.line:null;
 }
 function renderTransferChoice(state){
  const box=el('transfer-choice');if(!box)return;
  box.replaceChildren();
  const options=state.aboard?[]:transferOptions(state.name,state.line);
  box.hidden=options.length<2;if(box.hidden)return;
  box.append(node('small','选要换乘的线路，再按站内指引前往换乘点。'));
  for(const to of options){
   const button=node('button','换乘 '+metroLineTitle(to));button.type='button';
   button.setAttribute('aria-pressed',String((preferredTransfer(state.name,state.line)??options[0])===to));
   button.onclick=()=>{transferChoice={name:state.name,line:String(state.line),to};last='';renderTransferChoice(state);};
   box.append(button);
  }
 }

 function showPlan(state){
  const path=destination?metroPath(network,state,destination):null;
  result.replaceChildren();result.hidden=!destination;
  el('clear').hidden=!destination;
  if(!destination)return;
  result.append(node('strong','去 '+destination));
  if(!path){
   result.append(node('p','游戏中这两段线路尚未连通，请从本站出站后使用地面导航。'));
   return;
  }
  const walk=groundGuide(destination);
  if(walk)result.append(node('p',walk));
  if(!path.length){
   result.append(node('p',state.aboard?'已到目的站，开门后下车。':'已在目的站，可选择下方出口。'));return;
  }
  path.forEach((leg,i)=>{
   const row=node('div','','metro-leg');
   const real=metroOperatingStopCount(leg.line,leg.from,leg.to);
   row.append(badge(leg.line),node('span',(i||state.line!=leg.line?'换乘，':'')+'往 '+leg.towards+' 方向'),node('b',leg.count+' 站 · '+leg.to));
   result.append(row);
   if(real!==null&&real!==leg.count)result.append(node('p','游戏停靠 '+leg.count+' 站；现实同线 '+real+' 站。'));
  });
 }
 function list(){
  const state=current();if(!state)return;
  const q=input.value.trim().replace(/\s+/g,'');
  stops.replaceChildren();
  for(const st of network.stations.values()){
   if(filter&&!st.lines.includes(filter))continue;
   if(q&&!st.title.includes(q)&&!st.description.includes(q)&&!metroWalks(st.name,q).length)continue;
   const button=node('button','','metro-stop');button.type='button';button.dataset.station=st.name;
   button.setAttribute('aria-pressed',String(destination===st.name));
   button.append(node('span',stationLabel(st.name,q)));
   for(const line of st.lines)button.append(badge(line));
   if(st.name===state.name)button.append(node('small','本站'));
   button.onclick=()=>{destination=st.name;last='';showPlan(state);list();el('route').scrollIntoView({block:'nearest'});};
   stops.append(button);
  }
  if(!stops.childElementCount)stops.append(node('p','未找到车站，可换个站名或线路。'));
 }
 function tabs(){
  const coverage=metroCoverage(network,filter);
  const view=el('reference');
  view.hidden=!coverage;
  if(coverage){
   view.querySelector('summary').textContent='现实运营 '+coverage.operating+' 站 · 游戏可乘 '+coverage.playable+' 站';
   view.querySelector('p').textContent=coverage.unbuilt.length?'游戏未建：'+coverage.unbuilt.join('、')+'。不提供游戏乘降或出口。':'';
  }
  el('lines').replaceChildren();
  for(const id of ['',...network.lines.keys()]){
   const btn=node('button',id?id+' 号线':'全部');
   btn.setAttribute('aria-pressed',String(id===filter));
   btn.style.setProperty('--line',metroColors[id]||'#215d56');
   btn.onclick=()=>{filter=id;tabs();list();};
   el('lines').append(btn);
  }
 }
 function open(){
  const state=current();if(hidden||!state||dialog.open)return;
  reset();document.exitPointerLock?.();
  const st=network.stations.get(state.name);
  el('name').textContent=st.title;
  el('desc').textContent=st.description+(state.aboard?' · 车上':' · 站内');
  exits.replaceChildren();
  for(const p of halls.get(state.name)??[]){
   const {walk}=p.access;
   for(const lift of (p.access.lift?[false,true]:[false])){
   const btn=node('button','','metro-exit');btn.type='button';btn.dataset.exit=p.key;
   if(lift)btn.dataset.direct='true';
   const chosen=p.key===(state.exitApproach??state.exit)&&state.viaLift===lift;
   btn.disabled=state.aboard;btn.setAttribute('aria-pressed',String(chosen));
   const name=node('b',label(p));
   const access=lift?'游戏无障碍直梯':'扶梯 · 游戏通道 '+walk+' m';
   const bus=p.bus?'公交 '+Math.round(Math.hypot(p.bus.spawn[0]-p.x,p.bus.spawn[1]-p.z))+' m':'';
   const extra=[p.local?'骑行 '+p.distance+' m':'',bus].filter(Boolean).join('　');
   const line=node('span',access);if(extra)line.append(node('small',extra));
   if(p.key==='metroC'&&!lift)line.append(node('small','2026 年 7 月接驳公告列此口'));
   if((p.key==='metro'||p.key==='metroD1')&&!lift)line.append(node('small','运营方导引：D1 口前往欧风街'));
   if(!lift&&String(state.line)==='7'&&state.name==='明珠广场'&&p.key==='metroA'){
     line.classList.add('metro-exit-a-text');
     line.append(node('small','游戏内：出 A 口，沿同侧铺地绕开停放车辆，到时代天街南前场','metro-exit-a-note'));
   }
   if(p.key==='tianduStationNortheast')line.append(node('small','游戏导引：沿站棚南侧向西'),node('small','转入山姆南门步道'));
   const ground=metroWalks(state.name).find(w=>w.key===p.key&&w.exit===p.label);
   if(ground&&!lift)line.append(node('small','现实导引：往'+ground.to));
   btn.append(name,line,node('i',chosen?'✓':'›'));
   btn.onclick=()=>{if(choose(p.key,lift)){last='';dialog.close();}};
   exits.append(btn);
   }
  }
  const walked=byKey.get(state.exitApproach);
  const advice=state.aboard?'下车后可选择出口':
    walked?'已走到 '+label(walked)+'通道，继续前行按 F 出站；也可另选出口。':'选好后，回站厅出口按 F 或点出站';
  el('exit-info').textContent=groundGuide(state.name)+advice;
  el('facilities').replaceChildren(metroFacilities(state.name,state.line));
  const detail=el('audit'),audit=auditedStationFlow(state.name,state.line);
  detail.replaceChildren();detail.hidden=!audit;detail.open=false;
  if(audit){
   const steps=node('ol','');
   for(const step of audit.steps)steps.append(node('li',step));
   detail.append(node('summary',audit.title),steps,node('p',audit.verified),node('p',audit.limit));
   for(const ref of [audit,...(audit.references??[])]){
    const link=node('a',ref.sourceName);link.href=ref.source;link.target='_blank';link.rel='noopener noreferrer';
    if(ref!==audit)detail.append(node('br',''));
    detail.append(link);
   }
  }
  input.value='';filter='';tabs();list();showPlan(state);renderTransferChoice(state);
  dialog.showModal();dialog.scrollTop=0;stops.scrollTop=0;
 }
 function update(busy){
  const state=current();
  hidden=busy||!state;pill.hidden=hidden;
  if(hidden){
   if(dialog.open)dialog.close();
   if(!state){destination='';last='';transferChoice=null;}
   return;
  }
  const key=[state.name,state.line,state.aboard,state.direction,state.exit,state.viaLift,state.exitApproach,destination].join('/');
  if(last===key)return;
  last=key;
  const p=byKey.get(state.exitApproach??state.exit);
  const legs=destination?metroPath(network,state,destination):null;
  let text='乘车指南'+(p&&!state.aboard?' · '+label(p):'');
  if(legs){
   const first=legs[0];
   text=!first?(state.aboard?'到站请下车':'已到 '+destination+' · '+(p?label(p):'出站')):
    state.aboard&&(first.line!=state.line||first.direction!==state.direction)?'请下车换乘 · '+metroLineTitle(String(first.line)):
    (state.line!=first.line?'换乘 ':'往 ')+(state.line!=first.line?metroLineTitle(String(first.line)):first.towards)+' · '+first.count+' 站到 '+first.to;
  }
  pill.querySelector('span').textContent=text;
 }
 pill.onclick=open;el('close').onclick=()=>dialog.close();
 el('clear').onclick=()=>{destination='';last='';showPlan(current());list();};
 input.oninput=list;
 dialog.onclick=e=>{if(e.target===dialog&&!dialog.matches(':hover'))dialog.close();};
 dialog.onclose=()=>{reset();pill.blur();};
 window.addEventListener('keydown',e=>{
  if(el('live-board').open||document.getElementById('metro-wc-preview')?.open)return;
  if(dialog.open){
   if(e.key==='Escape'){e.preventDefault();dialog.close();}
   if(e.target===input&&e.key==='Enter'&&!e.isComposing){e.preventDefault();stops.querySelector('button')?.click();}
   e.stopImmediatePropagation();return;
  }
  if(e.code!=='KeyN'||hidden||e.repeat||e.ctrlKey||e.altKey||e.metaKey||document.querySelector('dialog[open]')||e.target.matches?.('input, textarea, [contenteditable]'))return;
  e.preventDefault();e.stopImmediatePropagation();open();
 },true);
 return {update,preferredTransfer,path:(state,target)=>metroPath(network,state,target)};
}

// Read-only network explorer. The official station sequence is a separate
// graph: it cannot issue a gameplay travel command or create a portal.
export function metroOperatingControls(playable){
 const el=id=>document.getElementById('metro-live-'+id);
 const board=el('board'),lines=el('lines'),search=el('search'),list=el('list'),route=el('route');
 const stations=metroOperatingStations(),transfers=[...stations.values()].filter(x=>x.length>1).length;
 let line='',from='',to='',pick='from',visible=48,sorted=[];
 const badge=id=>{
  const s=node('span',id,'live-line');s.style.background=metroColors[id];s.setAttribute('aria-label',metroLineTitle(id));return s;
 };
 const fields=()=>[...board.querySelectorAll('[data-pick]')];
 el('date').textContent=metroVerifiedDate;
 const readiness=metroDistrictReadiness(playable);
 el('summary').textContent=metroLineIds.length+' 条运营线路 · '+stations.size+' 座站 · '+transfers+' 座换乘站。游戏中可乘 '+readiness.playable+' 站。';
 const coverage=el('coverage');
 if(coverage){
  const legend=coverage.querySelector('summary');
  legend.textContent='全部站点可玩度：'+readiness.playable+'/'+stations.size;
  const rows=el('coverage-list');
  for(const entry of readiness.lines){
   const row=node('li','');
   row.append(badge(entry.id),node('b',entry.playable+' / '+entry.operating+' 站'),
     node('span',!entry.gaps.length?'全线有进站口':entry.playable?'还有 '+entry.pending.length+' 站待做':'尚无可玩车站'));
   rows.append(row);
  }
 }

 for(const id of ['',...metroLineIds]){
  const button=node('button',id?metroLineTitle(id):'全网');
  button.type='button';button.dataset.liveLine=id;button.style.setProperty('--metro-color',metroColors[id]??'#365e55');
  button.onclick=()=>{line=id;visible=48;search.value='';render();};
  lines.append(button);
 }
 function drawPath(){
  route.replaceChildren();const path=metroOperatingPath(from,to);
  route.hidden=!from||!to;if(route.hidden)return;
  if(!path?.length){route.append(node('p',path?'起点和终点是同一站。':'当前快照没有可以核实的连接。'));return;}
  const changes=path.length-1,hops=path.reduce((sum,x)=>sum+x.count,0);
  route.append(node('p','少换乘方案：'+hops+' 站 · '+changes+' 次换乘。仅按站序，不是时刻表。'));
  for(const [i,leg] of path.entries()){
   const part=document.createElement('details'),title=document.createElement('summary');
   const matches=playable.lines.get(leg.line)?.map(s=>s.name)??[];
   const isModeled=[leg.from,...leg.via].every(s=>matches.includes(s));
   title.append(badge(leg.line),document.createTextNode((i?'在 '+leg.from+' 换乘':'从 '+leg.from+' 出发')+
    ' → '+leg.towards+' 方向 · '+leg.count+' 站至 '+leg.to+(isModeled?'':'（含资料站）')));
   part.append(title,node('p',[leg.from,...leg.via].join(' → ')));route.append(part);
  }
  const walk=groundGuide(to);
  if(walk)route.append(node('p',walk));
 }
 function select(name){
  if(pick==='from'){from=name;pick='to';}
  else{to=name;}
  render();el('route').scrollIntoView({block:'nearest'});
 }
 function render(){
  for(const b of lines.children)b.setAttribute('aria-pressed',String((b.dataset.liveLine??'')===line));
  for(const b of fields()){
   b.querySelector('b').textContent=(b.dataset.pick==='from'?from:to)||'请选择';
   b.setAttribute('aria-pressed',String(b.dataset.pick===pick));
  }
  drawPath();
  const term=search.value.trim().toLowerCase().replace(/\s/g,'');
  sorted=(line?metroReference[line]:[...stations.keys()]).filter(name=>{
   const ids=stations.get(name);
   const full=(name.endsWith('站')?name:name+'站').toLowerCase();
   return !term||full.includes(term)||metroWalks(name,term).length||(name==='明珠广场'&&/^莲花路站?$/.test(term))||
    ids.some(id=>metroLineTitle(id).toLowerCase().includes(term));
  });
  el('count').textContent=sorted.length+' 站 · 选'+(pick==='from'?'起点':'终点');
  list.replaceChildren();
  for(const name of sorted.slice(0,visible)){
   const item=node('li',''),button=node('button','');
   button.type='button';button.dataset.liveStation=name;
   const state=metroStationReadiness(playable,name);
   const canPlay=line?state.lines.includes(line):state.lines.length>0;
   const status=canPlay?(state.partial?'可乘 · 换乘待补':'游戏可乘'):'仅查资料';
   button.append(node('b',stationLabel(name,term)),...stations.get(name).map(badge),node('small',status));
   button.onclick=()=>select(name);item.append(button);list.append(item);
  }
  if(!sorted.length)list.append(node('li','没有匹配的站点。可清空筛选再试。'));
  if(sorted.length>visible){
   const item=node('li',''),more=node('button','继续显示 '+Math.min(48,sorted.length-visible)+' 站');
   more.type='button';more.onclick=()=>{const top=list.scrollTop;visible+=48;render();list.scrollTop=top;};item.append(more);list.append(item);
  }
 }
 function open(origin=''){
  if(board.open)return;
  line='';from=stations.has(origin)?origin:'';to='';pick=from?'to':'from';visible=48;search.value='';
  render();board.showModal();list.scrollTop=0;
 }
 for(const b of fields())b.onclick=()=>{pick=b.dataset.pick;render();search.focus();};
 search.oninput=()=>{visible=48;render();list.scrollTop=0;};
 search.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&sorted[0]){e.preventDefault();select(sorted[0]);}};
 el('reset').onclick=()=>{from=to='';pick='from';render();};
 el('close').onclick=()=>board.close();
 document.getElementById('metro-live-station').onclick=()=>{
  const title=document.getElementById('metro-name').textContent;
  open(stations.has(title)?title:title.replace(/站$/,''));
 };
 document.getElementById('drive-metro-real').onclick=()=>open();
 return {open};
}
