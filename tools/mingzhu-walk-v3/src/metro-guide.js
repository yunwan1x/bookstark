import {metroColors} from './drive-metro.js';

// Search (line, stop) pairs. Transfers cost more than traversing the whole
// playable network, giving a lexicographic order of changes then stops.
export function metroPath(network,state,target){
 const queue=[{line:String(state.line),i:state.index,cost:0,path:[]}],seen=new Set();
 while(queue.length){
  queue.sort((a,b)=>a.cost-b.cost);
  const {line,i,cost,path}=queue.shift(),key=line+'/'+i;
  if(seen.has(key))continue;
  seen.add(key);
  const list=network.lines.get(line),station=list[i];
  if(station.name===target)return path;
  for(const id of station.lines)if(id!==line){
   queue.push({line:id,i:network.lines.get(id).indexOf(station),cost:cost+100,path});
  }
  for(const d of [-1,1]){
   const stop=list[i+d];if(!stop)continue;
   const legs=path.slice(),last=legs.at(-1);
   const segment=last?.line===line?legs.pop():{line,direction:d,from:station.name,towards:list.at(d===1?-1:0).name,count:0};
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
 n.style.background=metroColors[line];n.setAttribute('aria-label',line+'号线');return n;
}
export function metroControls(system,current,choose,reset){
 const el=id=>document.getElementById('metro-'+id);
 const {network,halls,byKey}=system;
 const dialog=el('board'),pill=el('open'),input=el('search'),stops=el('stops'),result=el('route'),exits=el('exits');
 let destination='',last='',hidden=true,filter='';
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
  if(!path.length){
   result.append(node('p',state.aboard?'已到目的站，开门后下车。':'已在目的站，可选择下方出口。'));return;
  }
  path.forEach((leg,i)=>{
   const row=node('div','','metro-leg');
   row.append(badge(leg.line),node('span',(i||state.line!=leg.line?'换乘，':'')+'往 '+leg.towards+' 方向'),node('b',leg.count+' 站 · '+leg.to));
   result.append(row);
  });
 }
 function list(){
  const state=current();if(!state)return;
  const q=input.value.trim().replace(/\s+/g,'');
  stops.replaceChildren();
  for(const st of network.stations.values()){
   if(filter&&!st.lines.includes(filter))continue;
   if(q&&!st.title.includes(q)&&!st.description.includes(q))continue;
   const button=node('button','','metro-stop');button.type='button';button.dataset.station=st.name;
   button.setAttribute('aria-pressed',String(destination===st.name));
   button.append(node('span',st.name));
   for(const line of st.lines)button.append(badge(line));
   if(st.name===state.name)button.append(node('small','本站'));
   button.onclick=()=>{destination=st.name;last='';showPlan(state);list();el('route').scrollIntoView({block:'nearest'});};
   stops.append(button);
  }
  if(!stops.childElementCount)stops.append(node('p','未找到车站，可换个站名或线路。'));
 }
 function tabs(){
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
   const chosen=p.key===state.exit&&state.viaLift===lift;
   btn.disabled=state.aboard;btn.setAttribute('aria-pressed',String(chosen));
   const name=node('b',label(p));
   const access=lift?'无障碍直梯':'扶梯 · 通道 '+walk+' m';
   const bus=p.bus?'公交 '+Math.round(Math.hypot(p.bus.spawn[0]-p.x,p.bus.spawn[1]-p.z))+' m':'';
   const extra=[p.local?'骑行 '+p.distance+' m':'',bus].filter(Boolean).join('　');
   const line=node('span',access);if(extra)line.append(node('small',extra));
   btn.append(name,line,node('i',chosen?'✓':'›'));
   btn.onclick=()=>{if(choose(p.key,lift)){last='';dialog.close();}};
   exits.append(btn);
   }
  }
  el('exit-info').textContent=state.aboard?'下车后可选择出口':'选好后，回站厅出口按 F 或点出站';
  input.value='';filter='';tabs();list();showPlan(state);
  dialog.showModal();dialog.scrollTop=0;stops.scrollTop=0;
 }
 function update(busy){
  const state=current();
  hidden=busy||!state;pill.hidden=hidden;
  if(hidden){
   if(dialog.open)dialog.close();
   if(!state){destination='';last='';}
   return;
  }
  const key=[state.name,state.line,state.aboard,state.direction,state.exit,state.viaLift,destination].join('/');
  if(last===key)return;
  last=key;
  const p=byKey.get(state.exit);
  const legs=destination?metroPath(network,state,destination):null;
  let text='乘车指南'+(p&&!state.aboard?' · '+label(p):'');
  if(legs){
   const first=legs[0];
   text=!first?(state.aboard?'到站请下车':'已到 '+destination+' · '+(p?label(p):'出站')):
    state.aboard&&(first.line!=state.line||first.direction!==state.direction)?'请下车换乘 · '+first.line+' 号线':
    (state.line!=first.line?'换乘 ':'往 ')+(state.line!=first.line?first.line+' 号线':first.towards)+' · '+first.count+' 站到 '+first.to;
  }
  pill.querySelector('span').textContent=text;
 }
 pill.onclick=open;el('close').onclick=()=>dialog.close();
 el('clear').onclick=()=>{destination='';last='';showPlan(current());list();};
 input.oninput=list;
 dialog.onclick=e=>{if(e.target===dialog&&!dialog.matches(':hover'))dialog.close();};
 dialog.onclose=()=>{reset();pill.blur();};
 window.addEventListener('keydown',e=>{
  if(dialog.open){
   if(e.key==='Escape'){e.preventDefault();dialog.close();}
   if(e.target===input&&e.key==='Enter'&&!e.isComposing){e.preventDefault();stops.querySelector('button')?.click();}
   e.stopImmediatePropagation();return;
  }
  if(e.code!=='KeyN'||hidden||e.repeat||e.ctrlKey||e.altKey||e.metaKey||document.querySelector('dialog[open]')||e.target.matches?.('input, textarea, [contenteditable]'))return;
  e.preventDefault();e.stopImmediatePropagation();open();
 },true);
 return {update,path:(state,target)=>metroPath(network,state,target)};
}
