// Only the dashboard control is mounted on first drive. The station adapter
// and the decoder used by the TV are loaded when the driver requests them.
export function carRadio(clearKeys){
 const storage='mz-car-radio-v1';
 const paths={
  radio:'M3 7h18v13H3z M4 7l15-5 M6 11h5 M6 15h3 M16 16a2.5 2.5 0 1 1 0-5 2.5 2.5 0 1 1 0 5',
  close:'M5 9l7 7 7-7',prev:'M5 5v14 M19 5L8 12l11 7z',next:'M19 5v14 M5 5l11 7-11 7z',
  play:'M7 4l13 8-13 8z',pause:'M7 5h3v14H7z M14 5h3v14h-3z',
  star:'M12 2l3 6.5 7 .9-5 4.9 1.2 7L12 18l-6.2 3.3L7 14.3l-5-4.9 7-.9z',
  volume:'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14'
 };
 const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
 const button=(id,label,shape=id)=>'<button data-radio="'+id+'" title="'+label+'" aria-label="'+label+'">'+icon(shape)+'</button>';
 const root=document.createElement('section');
 root.id='car-radio';root.hidden=true;root.dataset.state='off';root.setAttribute('aria-label','车载收音机');
 root.innerHTML=`
  <div class="cr-mini">
   <button type="button" id="car-beams" title="切换远近光 N" aria-label="切换远近光 N" aria-pressed="false">近光</button>
   <button data-radio="open" aria-label="打开收音机" aria-expanded="false" title="收音机 B">${icon('radio')}<span>收音机</span><kbd>B</kbd></button>
   ${button('quick','播放或暂停 K','play')}${button('skip','下一台 ]','next')}
  </div>
  <div class="cr-panel" hidden>
   <header>车载收音机 <small>ON AIR</small>${button('close','收起收音机 B')}</header>
   <div class="cr-display">
    <div><strong></strong><span role="status"></span></div>
    ${button('star','收藏电台')}
   </div>
   <div class="cr-controls">
    ${button('prev','上一台 [')}${button('play','播放或暂停 K')}${button('next','下一台 ]')}
    ${icon('volume')}<input type="range" min="0" max="100" aria-label="电台音量"><output></output>
   </div>
   <nav aria-label="电台分组"></nav>
   <form hidden><input type="search" placeholder="搜索全球电台名称" aria-label="电台名称" maxlength="64"><button>搜索</button></form>
   <div class="cr-list"></div>
  </div>`;
 const get=q=>root.querySelector(q),btn=id=>get('[data-radio="'+id+'"]');
 const panel=get('.cr-panel'),list=get('.cr-list'),volume=get('[type=range]'),form=get('form'),search=get('[type=search]');
 let active=false,adapter,current,group='中文',catalog=[],favorites=[],queue=[],loading;
 let audio,hls,watchdog,attempt=0,request,status='就绪',wanted=false;
 let prefs={};
 try{prefs=JSON.parse(localStorage.getItem(storage))||{};}catch{}
 volume.value=Number.isFinite(prefs.volume)?prefs.volume:55;
 function save(){
  try{localStorage.setItem(storage,JSON.stringify({volume:+volume.value,current,favorites}));}catch{}
 }
 function setVolume(){
  if(audio)audio.volume=volume.value/100;
  get('output').textContent=volume.value;

 }
 volume.onchange=()=>volume.blur();
 volume.oninput=()=>{setVolume();save();};
 setVolume();
 function valid(s){
  return typeof s?.id==='string'&&typeof s.name==='string'&&Array.isArray(s.streams)&&s.streams.length>0&&s.streams.every(adapter.isSafeHttps);
 }
 async function ready(){
  if(adapter)return true;
  try{
   loading??=import('./radio-sources.js');
   const {sources}=await loading;
   if(!adapter){
    adapter=sources;
    favorites=Array.isArray(prefs.favorites)?prefs.favorites.filter(valid).slice(0,60):[];
    queue=adapter.CNR_EVERGREEN;
    current=valid(prefs.current)?prefs.current:queue[0];
    if(!queue.some(s=>s.id===current.id))queue=[current,...queue];
    catalog=queue;
    draw();sync('按播放开始收听');
   }
   return active;
  }catch{loading=null;sync('电台目录加载失败，请重试');return false;}
 }
 function sync(next=status){
  status=next;
  root.dataset.state=status==='正在播放'?'playing':wanted?'connecting':'off';
  get('.cr-mini span').textContent=wanted?current.name:'收音机';
  get('.cr-display strong').textContent=current?.name||'车载广播';
  get('[role=status]').textContent=[status,current?.genre].filter(Boolean).join(' · ');
  btn('star').setAttribute('aria-pressed',String(favorites.some(s=>s.id===current?.id)));
  for(const id of ['quick','play']){
   btn(id).innerHTML=icon(wanted?'pause':'play');
   btn(id).setAttribute('aria-label',wanted?'暂停收听':'播放电台');
  }
  for(const b of list.querySelectorAll('[data-station]'))b.setAttribute('aria-current',String(b.dataset.station===current?.id));
 }
 function dispose(){
  ++attempt;clearTimeout(watchdog);
  hls?.destroy();hls=null;
  if(audio){audio.pause();audio.removeAttribute('src');audio.load();audio.remove();audio=null;}
 }
 function stop(message='已暂停'){
  wanted=false;dispose();sync(message);
 }
 async function play(station,index=0){
  if(!active||!station)return;
  dispose();const token=attempt,url=station.streams[index];
  current=station;wanted=true;save();sync(index?'切换备用线路':'正在连接');
  const player=audio=document.createElement('audio');
  root.append(player);setVolume();
  const live=()=>token===attempt;
  function fail(error){
   if(!live())return;
   if(error?.name==='NotAllowedError')return stop('请点播放继续');
   if(index+1<station.streams.length)return play(station,index+1);
   stop('连接失败，点播放重试或换台');
  }
  const timeout=()=>{clearTimeout(watchdog);watchdog=setTimeout(fail,16000);};
  timeout();
  player.onplaying=()=>{if(live()){clearTimeout(watchdog);sync('正在播放');}};
  player.onwaiting=()=>{if(live()){sync('正在缓冲');timeout();}};
  player.onerror=player.onended=fail;
  try{
   const stream=station.hls||/\.m3u8(\?|$)/i.test(url);
   if(stream){
    await import('./stream-hls.js');
    if(!live())return;
    const Hls=window.Hls;
    if(Hls?.isSupported()){
    const engine=hls=new Hls({enableWorker:false,maxBufferLength:16,backBufferLength:5,liveSyncDurationCount:3});
    let recovered=false;
    engine.on(Hls.Events.ERROR,(_,event)=>{
     if(!event.fatal||!live())return;
     if(!recovered&&event.type===Hls.ErrorTypes.MEDIA_ERROR){recovered=true;engine.recoverMediaError();}
     else fail();
    });
    engine.loadSource(url);engine.attachMedia(player);
    }else if(player.canPlayType('application/vnd.apple.mpegurl'))player.src=url;
    else return fail();
   }else player.src=url;
   await player.play();
  }catch(error){fail(error);}
 }
 function draw(message){
  list.replaceChildren();
  if(message||!catalog.length){
   const note=document.createElement('p');
   note.textContent=message||(group==='收藏'?'点台名旁的星标收藏电台':'没有找到电台');
   list.append(note);return;
  }
  catalog.forEach((s,i)=>{
   const b=document.createElement('button');
   b.dataset.station=s.id;
   b.setAttribute('aria-current',String(s.id===current.id));
   const num=document.createElement('small'),name=document.createElement('span'),tag=document.createElement('small');
   num.textContent=String(i+1).padStart(2,'0');name.textContent=s.name;tag.textContent=group==='全球'?s.country:s.genre;
   b.append(num,name,tag);b.onclick=()=>{queue=catalog;play(s);};list.append(b);
  });
 }
 async function browse(label){
  if(!await ready()||panel.hidden)return;
  request?.abort();
  const controller=request=new AbortController(),signal=controller.signal;
  group=label;form.hidden=group!=='全球';
  for(const b of get('nav').children)b.setAttribute('aria-pressed',String(b.textContent===group));
  list.scrollTop=0;
  if(group==='收藏'){catalog=favorites;draw();return;}
  if(group==='中文'){catalog=adapter.CNR_EVERGREEN;draw();}
  else if(group==='外语'){catalog=adapter.LANGUAGE_EVERGREEN.filter(valid);draw();return;}
  else draw('正在获取电台…');
  try{
   const data=group==='中文'?await adapter.fetchChineseLive('auto',signal):
    group==='音乐'?await adapter.fetchSomaFM(signal):
    await adapter.searchGlobalRadio({query:search.value.trim()},signal);
   if(signal.aborted)return;
   catalog=(data.stations||data).filter(valid);
   draw();
  }catch{if(!signal.aborted&&label!=='中文')draw('目录暂不可用，点分组重试');}
 }
 for(const label of ['中文','音乐','外语','全球','收藏']){
  const b=document.createElement('button');b.textContent=label;b.onclick=()=>browse(label);get('nav').append(b);
 }
 form.onsubmit=e=>{e.preventDefault();search.blur();browse('全球');};
 search.onfocus=clearKeys;
 function collapse(){
  request?.abort();search.blur();panel.hidden=true;
  btn('open').setAttribute('aria-expanded','false');
 }
 function expand(){
  if(document.pointerLockElement)document.exitPointerLock();
  panel.hidden=false;btn('open').setAttribute('aria-expanded','true');browse(group);
 }
 async function command(id){
  if(id==='close')return collapse();
  if(id==='open')return panel.hidden?expand():collapse();
  if(!await ready())return;
  if(id==='play'||id==='quick')return wanted?stop():play(current);
  if(id==='star'){
   const exists=favorites.some(s=>s.id===current.id);
   favorites=exists?favorites.filter(s=>s.id!==current.id):[current,...favorites].slice(0,60);
   if(group==='收藏'){catalog=favorites;draw();}
   save();sync();return;
  }
  const i=queue.findIndex(s=>s.id===current.id);
  play(queue[(i+(id==='prev'?-1:1)+queue.length)%queue.length]);
 }
 const beams=get('#car-beams');
 beams.onclick=()=>{
  const on=beams.getAttribute('aria-pressed')!=='true';
  beams.setAttribute('aria-pressed',String(on));beams.textContent=on?'远光':'近光';
 };
 for(const b of root.querySelectorAll('[data-radio]'))b.onclick=()=>command(b.dataset.radio);
 for(const type of ['pointerdown','mousedown','touchstart','wheel'])root.addEventListener(type,e=>e.stopPropagation());
 root.addEventListener('click',e=>{e.stopPropagation();if(e.target.closest('button')&&e.detail)e.target.closest('button').blur();});
 window.addEventListener('pointerdown',e=>{if(!panel.hidden&&!root.contains(e.target))collapse();},true);
 window.addEventListener('keydown',e=>{
  if(!active||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.target===search){
   e.stopImmediatePropagation();
   if(e.key==='Escape'){e.preventDefault();search.blur();collapse();}
   return;
  }
  if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.target.isContentEditable||!root.getClientRects().length)return;
  if(e.code==='KeyN'){e.preventDefault();if(!e.repeat)beams.click();return;}
  const key={KeyB:'open',KeyK:'play',BracketLeft:'prev',BracketRight:'next'}[e.code]||(e.key==='Escape'&&!panel.hidden?'close':'');
  if(!key)return;
  e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)command(key);
 },true);
 function leave(){if(beams.getAttribute('aria-pressed')==='true')beams.click();active=false;collapse();stop('已暂停');root.hidden=true;}
 window.addEventListener('pagehide',leave);
 return {
  update(driving){
   if(active===!!driving)return;
   if(!driving)return leave();
   if(!root.isConnected)document.body.append(root);
   active=true;root.hidden=false;
  },
  get high(){return beams.getAttribute('aria-pressed')==='true';},
  get tuned(){return wanted&&status==='正在播放'?current.name:'';}
 };
}
