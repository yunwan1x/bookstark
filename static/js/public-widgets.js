/* Small, opt-in player and local-time widgets for the public workspace. */
(function () {
 'use strict';
 const t = key => window.__('public.' + key);
 const locale = document.documentElement.lang === 'zh' ? 'zh-CN' : 'en-US';
 document.querySelectorAll('[data-visit-number]').forEach(el => { el.textContent = new Intl.NumberFormat(locale).format(Number(el.textContent)); });
 const clocks = [...document.querySelectorAll('[data-clock-zone]')].map(el => ({el,
  time: new Intl.DateTimeFormat(locale, {timeZone:el.dataset.clockZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}),
  parts: new Intl.DateTimeFormat('en-US', {timeZone:el.dataset.clockZone,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}),
  date: new Intl.DateTimeFormat(locale, {timeZone:el.dataset.clockZone,month:'short',day:'numeric'}),
  digital:el.querySelector('time'), dateLabel:el.querySelector('[data-clock-date]'), period:el.querySelector('[data-clock-period]'), icon:el.querySelector('i'),
  hourHand:el.querySelector('.public-clock-hour'), minuteHand:el.querySelector('.public-clock-minute'), secondHand:el.querySelector('.public-clock-second')
 }));
 function tick() {
  const now = new Date();
  clocks.forEach(({el,time,parts,date,digital,dateLabel,period,icon,hourHand,minuteHand,secondHand}) => {
   const values=Object.fromEntries(parts.formatToParts(now).map(p=>[p.type,p.value]));
   const hour=Number(values.hour), minute=Number(values.minute), second=Number(values.second);
   // Day/night is a local-time indicator (06:00–18:00), not a sunrise forecast.
   const day=hour>=6&&hour<18;
   digital.textContent=time.format(now); digital.dateTime=now.toISOString();
   dateLabel.textContent=date.format(now); period.textContent=t(day?'clock_day':'clock_night');
   icon.className='fa-regular '+(day?'fa-sun':'fa-moon'); el.classList.toggle('is-night',!day);
   hourHand.setAttribute('transform','rotate('+((hour%12)*30+minute*.5+second/120)+' 50 50)');
   minuteHand.setAttribute('transform','rotate('+(minute*6+second*.1)+' 50 50)');
   secondHand.setAttribute('transform','rotate('+(second*6)+' 50 50)');
  });
 }
 let clockTimer;
 function stopClock(){clearInterval(clockTimer);clockTimer=undefined;}
 function startClock(){stopClock();tick();if(!document.hidden)clockTimer=setInterval(tick,1000);}
 startClock();
 document.addEventListener('visibilitychange',()=>document.hidden?stopClock():startClock());
 window.addEventListener('pagehide',stopClock);
 window.addEventListener('pageshow',e=>{if(e.persisted)startClock();});
 const audio=document.getElementById('publicRadioAudio'); if(!audio)return;
 const play=document.getElementById('publicRadioPlay'),volume=document.getElementById('publicRadioVolume'),status=document.getElementById('publicRadioStatus');
 const volumeControl=document.getElementById('publicRadioVolumeControl'),volumeToggle=document.getElementById('publicRadioVolumeToggle'),volumePanel=document.getElementById('publicRadioVolumePanel'),volumeValue=document.getElementById('publicRadioVolumeValue');
 const volumeIcon=volumeToggle.querySelector('i'),volumeFormat=new Intl.NumberFormat(locale,{style:'percent'});
 const currentName=document.getElementById('publicRadioCurrent'),currentFavorite=document.getElementById('publicRadioFavorite'),favoriteList=document.getElementById('publicRadioFavorites'),cacheNote=document.getElementById('publicRadioCacheNote');
 const favoritesKey='bookstark:radio-favorites:v1';
 const mirrors=['https://de1.api.radio-browser.info','https://de2.api.radio-browser.info'];
 let preferred=0,countryCode='';
 const cnrSatSlugs=new Set(['zgzs','jjzs','yyzs','dszs','szzs','hxzs','wyzs','lnzs','xgzs','xczs','hitfm']);
 const presets=[
  {id:'cnr_zgzs',name:'CNR 中国之声',country:'CN',tags:t('radio_news'),url:'https://satellitepull.cnr.cn/live/wxzgzs/playlist.m3u8',hls:true,codec:'HLS',builtin:true},
  {id:'cnr_yyzs',name:'CNR 音乐之声',country:'CN',tags:t('radio_pop'),url:'https://satellitepull.cnr.cn/live/wxyyzs/playlist.m3u8',hls:true,codec:'HLS',builtin:true},
  {id:'cnr_dszs',name:'CNR 经典音乐广播',country:'CN',tags:t('radio_classical'),url:'https://satellitepull.cnr.cn/live/wxdszs/playlist.m3u8',hls:true,codec:'HLS',builtin:true},
  {id:'cnr_jjzs',name:'CNR 经济之声',country:'CN',tags:t('radio_news'),url:'https://satellitepull.cnr.cn/live/wxjjzs/playlist.m3u8',hls:true,codec:'HLS',builtin:true},
  {id:'cnr_wyzs',name:'CNR 文艺之声',country:'CN',tags:t('radio_talk'),url:'https://satellitepull.cnr.cn/live/wxwyzs/playlist.m3u8',hls:true,codec:'HLS',builtin:true},
  {id:'cri_905',name:'CRI 环球资讯',country:'CN',tags:t('radio_news'),url:'https://sk.cri.cn/905.m3u8',hls:true,codec:'HLS',builtin:true},
  {id:'cri_am846',name:'CRI 英语环球',country:'CN',tags:t('radio_news'),url:'https://sk.cri.cn/am846.m3u8',hls:true,codec:'HLS',builtin:true},
 ];
 const regionNames=new Intl.DisplayNames([locale],{type:'region'});
 function httpsURL(raw) {
  try { const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''; } catch(_){return '';}
 }
 function normalizeStreamUrl(raw) {
  const url=httpsURL(raw);
  if(!url)return '';
  const m=/^https:\/\/ngcdn\d*\.cnr\.cn\/live\/([a-z0-9_-]+)\/index\.m3u8(?:\?.*)?$/i.exec(url);
  if(m&&cnrSatSlugs.has(m[1].toLowerCase()))return 'https://satellitepull.cnr.cn/live/wx'+m[1].toLowerCase()+'/playlist.m3u8';
  return url;
 }
 function isBlockedHlsHost(url) {
  try {
   const h=new URL(url).hostname.toLowerCase();
   return /^ngcdn\d*\.cnr\.cn$/.test(h)||h==='live.xmcdn.com'||h==='live.ximalaya.com';
  } catch(_){return false;}
 }
 function isHlsStation(station) {
  return Boolean(station&&(station.hls||/\.m3u8(?:$|\?)/i.test(station.url||'')));
 }
 function normalizeStation(raw) {
  if(!raw||typeof raw!=='object'||typeof raw.name!=='string')return null;
  const primary=normalizeStreamUrl(raw.url_resolved||raw.url);
  const alt=normalizeStreamUrl(raw.fallbackUrl||raw.url);
  const url=primary||alt,name=raw.name.trim().slice(0,120);
  if(!url||!name||isBlockedHlsHost(url))return null;
  const isHls=Boolean(raw.hls===1||raw.hls===true||/\.m3u8(?:$|\?)/i.test(url));
  const codec=String(raw.codec||(isHls?'HLS':'')).toUpperCase(),types={MP3:'audio/mpeg',AAC:'audio/aac','AAC+':'audio/aac',OGG:'audio/ogg',OPUS:'audio/ogg; codecs="opus"',FLAC:'audio/flac'};
  if(!isHls&&types[codec]&&!audio.canPlayType(types[codec]))return null;
  const builtin=presets.find(station=>station.url===url||(raw.id&&station.id===raw.id));
  if(builtin)return builtin;
  const uuid=String(raw.stationuuid||raw.uuid||'').trim().slice(0,64);
  const fallbackUrl=alt&&alt!==url&&!isBlockedHlsHost(alt)?alt:'';
  return {id:'catalog:'+url,uuid,name,url,fallbackUrl,hls:isHls,codec,country:String(raw.countrycode||raw.country||'').toUpperCase().slice(0,2),tags:String(raw.tags||'').slice(0,100)};
 }
 function parseFavorites(raw) {
  const data=JSON.parse(raw||'null'),saved=new Map();
  if(data===null)return saved;
  if(data.version!==1||!Array.isArray(data.stations))throw Error('Invalid favorites');
  data.stations.forEach(raw=>{const station=normalizeStation(raw);if(station)saved.set(station.url,station);});
  return saved;
 }
 let current=presets[0],favorites=new Map(),active=false,generation=0,timeout,hlsInstance=null,hlsPromise=null,attemptRefreshed=false,refreshing=false,refreshAbort=null;
 function storageError(){cacheNote.hidden=false;cacheNote.textContent=t('radio_storage_error');cacheNote.dataset.state='error';}
 audio.volume=0.5;
 try {
  const saved=JSON.parse(localStorage.getItem('bookstark:public-radio')||'null');
  if(saved){current=presets.find(station=>station.id===saved.station)||normalizeStation(saved.selected)||current;}
  if(saved&&Number.isFinite(saved.volume)&&saved.volume>=0&&saved.volume<=1)audio.volume=volume.value=saved.volume;
 }catch(_){}
 try{favorites=parseFavorites(localStorage.getItem(favoritesKey));}catch(_){storageError();}
 function save(){try{localStorage.setItem('bookstark:public-radio',JSON.stringify({station:current.id,selected:current.builtin?null:current,volume:audio.volume}));}catch(_){storageError();}}
 function renderVolume(){
  const value=Number(volume.value),label=volumeFormat.format(value);
  volumeValue.textContent=label;
  volume.setAttribute('aria-valuetext',label);
  volumeIcon.className='fa-solid '+(value===0?'fa-volume-xmark':value<0.5?'fa-volume-low':'fa-volume-high');
 }
 function setVolumeOpen(open){
  volumePanel.hidden=!open;
  volumeToggle.setAttribute('aria-expanded',String(open));
 }
 volumeToggle.addEventListener('click',()=>setVolumeOpen(volumePanel.hidden));
 document.addEventListener('click',event=>{
  if(!volumePanel.hidden&&!volumeControl.contains(event.target))setVolumeOpen(false);
 });
 volumeControl.addEventListener('focusout',event=>{
  if(event.relatedTarget&&!volumeControl.contains(event.relatedTarget))setVolumeOpen(false);
 });
 volumeControl.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||volumePanel.hidden)return;
  event.preventDefault();
  volumeToggle.focus();
  setVolumeOpen(false);
 });
 renderVolume();
 function renderStars(){
  currentFavorite.dataset.radioSave=current.url;
  document.querySelectorAll('[data-radio-save]').forEach(button=>{
   const saved=favorites.has(button.dataset.radioSave),name=button.dataset.radioSave===current.url?current.name:button.dataset.stationName;
   button.setAttribute('aria-pressed',String(saved));button.setAttribute('aria-label',t(saved?'radio_remove_favorite':'radio_add_favorite')+' '+name);
   button.title=t(saved?'radio_remove_favorite':'radio_add_favorite');button.classList.toggle('is-favorite',saved);
   button.querySelector('i').className=(saved?'fa-solid':'fa-regular')+' fa-star';
  });
 }
 function renderRows(){
  document.querySelectorAll('[data-radio-play]').forEach(button=>{
   const selected=button.dataset.radioPlay===current.url,playing=selected&&active;
   button.closest('.public-radio-station-row').classList.toggle('is-current',selected);
   button.setAttribute('aria-pressed',String(playing));button.setAttribute('aria-label',t(playing?'radio_pause':'radio_play')+' '+button.dataset.stationName);
   button.querySelector('i').className='fa-solid '+(playing?'fa-pause':'fa-play');
  });
 }
 function render(state){
  currentName.textContent=currentName.title=current.name;status.textContent=t('radio_'+state);
  play.setAttribute('aria-label',t(active?'radio_pause':'radio_play'));play.setAttribute('aria-pressed',String(active));
  play.querySelector('i').className='fa-solid '+(active?'fa-pause':'fa-play');renderRows();renderStars();
 }
 function destroyHls(){
  if(hlsInstance){try{hlsInstance.destroy();}catch(_){}hlsInstance=null;}
 }
 function ensureHls(){
  if(window.Hls)return Promise.resolve(window.Hls);
  if(hlsPromise)return hlsPromise;
  const src=audio.dataset.hlsSrc||'/static/tv-preview/hls.min.js';
  hlsPromise=new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src=src;script.async=true;
   script.onload=()=>window.Hls?resolve(window.Hls):reject(Error('hls'));
   script.onerror=()=>reject(Error('hls'));
   document.head.appendChild(script);
  }).catch(err=>{hlsPromise=null;throw err;});
  return hlsPromise;
 }
 function persistFavorites(next){
  try{localStorage.setItem(favoritesKey,JSON.stringify({version:1,stations:[...next.values()]}));return true;}
  catch(_){storageError();return false;}
 }
 function replaceStationReference(oldUrl,updated){
  current=updated;
  save();
  if(favorites.has(oldUrl)){
   const next=new Map();
   favorites.forEach((st,key)=>{
    if(key===oldUrl)next.set(updated.url,updated);
    else if(key!==updated.url)next.set(key,st);
   });
   if(persistFavorites(next)){favorites=next;renderFavorites();}
  }
  document.querySelectorAll('[data-radio-play]').forEach(btn=>{
   if(btn.dataset.radioPlay===oldUrl)btn.dataset.radioPlay=updated.url;
  });
  document.querySelectorAll('[data-radio-save]').forEach(btn=>{
   if(btn.dataset.radioSave===oldUrl)btn.dataset.radioSave=updated.url;
  });
  renderRows();renderStars();
 }
 async function fetchRadioDirectory(pathAndQuery,signal){
  const firstMirror=preferred;
  for(let i=0;i<mirrors.length;i++){
   const mirror=(firstMirror+i)%mirrors.length;
   const controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),6000);
   const onAbort=()=>controller.abort();
   signal?.addEventListener('abort',onAbort,{once:true});
   try{
    const response=await fetch(mirrors[mirror]+pathAndQuery,{signal:controller.signal,credentials:'omit',cache:'no-store'});
    if(!response.ok)throw Error('directory');
    const rows=await response.json();
    if(!Array.isArray(rows))throw Error('directory');
    preferred=mirror;
    return rows;
   }catch(_){if(signal?.aborted)return null;}
   finally{clearTimeout(timer);signal?.removeEventListener('abort',onAbort);}
  }
  return null;
 }
 async function refreshStationUrl(station,signal){
  const fallbackCandidate=station.fallbackUrl&&station.fallbackUrl!==station.url&&!isBlockedHlsHost(station.fallbackUrl)
   ?{...station,id:'catalog:'+station.fallbackUrl,url:station.fallbackUrl,fallbackUrl:'',hls:/\.m3u8(?:$|\?)/i.test(station.fallbackUrl)||station.hls}
   :null;
  let rows=null;
  if(station.uuid){
   rows=await fetchRadioDirectory('/json/stations/byuuid?uuids='+encodeURIComponent(station.uuid),signal);
  }else if(station.name){
   const exact=new URLSearchParams({name:station.name,nameExact:'true',hidebroken:'true',limit:'5'});
   if(station.country)exact.set('countrycode',station.country);
   rows=await fetchRadioDirectory('/json/stations/search?'+exact,signal);
   if((!rows||!rows.length)&&!signal?.aborted){
    const loose=new URLSearchParams({name:station.name,hidebroken:'true',order:'votes',reverse:'true',limit:'8'});
    if(station.country)loose.set('countrycode',station.country);
    rows=await fetchRadioDirectory('/json/stations/search?'+loose,signal);
   }
  }
  if(signal?.aborted)return null;
  if(Array.isArray(rows)){
   const targetName=station.name.trim().toLowerCase();
   const candidates=rows.map(normalizeStation).filter(Boolean);
   const matched=candidates.find(c=>c.url!==station.url&&(station.uuid?c.uuid===station.uuid||true:c.name.trim().toLowerCase()===targetName))
    ||candidates.find(c=>c.url!==station.url);
   if(matched)return matched;
  }
  return fallbackCandidate;
 }
 function stop(state='idle'){
  active=false;generation++;attemptRefreshed=false;refreshing=false;
  clearTimeout(timeout);refreshAbort?.abort();refreshAbort=null;
  destroyHls();
  audio.pause();audio.removeAttribute('src');audio.load();
  render(state);
 }
 async function handleFailure(request){
  if(request!==generation||!active||refreshing)return;
  clearTimeout(timeout);
  destroyHls();
  if(!current.builtin&&!attemptRefreshed){
   attemptRefreshed=true;
   refreshing=true;
   render('refreshing');
   refreshAbort?.abort();
   const ac=new AbortController();
   refreshAbort=ac;
   const oldUrl=current.url;
   let updated=null;
   try{
    updated=await refreshStationUrl(current,ac.signal);
   }finally{
    if(refreshAbort===ac)refreshAbort=null;
    refreshing=false;
   }
   if(request!==generation||!active||ac.signal.aborted)return;
   if(updated&&updated.url&&updated.url!==oldUrl){
    replaceStationReference(oldUrl,updated);
    start(true);
    return;
   }
  }
  if(request===generation&&active)stop('error');
 }
 function failed(){handleFailure(generation);}
 function waitForStream(){clearTimeout(timeout);const req=generation;timeout=setTimeout(()=>handleFailure(req),15000);render('loading');}
 async function start(isRetry=false){
  active=true;
  if(!isRetry)attemptRefreshed=false;
  const request=++generation;
  refreshAbort?.abort();refreshAbort=null;
  destroyHls();
  waitForStream();
  try{
   const mseSupported=typeof window.MediaSource!=='undefined'||typeof window.ManagedMediaSource!=='undefined';
   if(isHlsStation(current)&&(mseSupported||!audio.canPlayType('application/vnd.apple.mpegurl'))){
    const HlsCtor=await ensureHls();
    if(request!==generation||!active)return;
    if(HlsCtor&&typeof HlsCtor.isSupported==='function'&&HlsCtor.isSupported()){
     const hls=new HlsCtor({enableWorker:true,lowLatencyMode:false,backBufferLength:15,maxBufferLength:20,manifestLoadingMaxRetry:2,levelLoadingMaxRetry:2,fragLoadingMaxRetry:3});
     hlsInstance=hls;
     let mediaRecovered=false;
     hls.on(HlsCtor.Events.MANIFEST_PARSED,()=>{
      if(request!==generation||!active)return;
      audio.play().catch(()=>{if(request===generation&&active)handleFailure(request);});
     });
     hls.on(HlsCtor.Events.ERROR,(_ev,data)=>{
      if(request!==generation||!active||!data||!data.fatal)return;
      if(data.type===HlsCtor.ErrorTypes.MEDIA_ERROR&&!mediaRecovered){
       mediaRecovered=true;
       hls.recoverMediaError();
       return;
      }
      handleFailure(request);
     });
     if(audio.getAttribute('src')){audio.removeAttribute('src');audio.load();}
     hls.loadSource(current.url);
     hls.attachMedia(audio);
    }else if(audio.canPlayType('application/vnd.apple.mpegurl')){
     audio.src=current.url;
     await audio.play();
    }else{
     handleFailure(request);
    }
   }else{
    audio.src=current.url;
    await audio.play();
   }
  }catch(_){if(request===generation&&active)handleFailure(request);}
 }
 function chooseStation(station){if(station.url===current.url&&active){stop();return;}stop();current=station;save();start();}
 function stationRow(station,kind){
  const row=document.createElement('div');row.className='public-radio-station-row';
  const button=document.createElement('button');button.type='button';button.className='row-action '+(kind==='result'?'public-radio-result':kind==='favorite'?'public-radio-favorite-play':'public-radio-preset');
  button.dataset.radioPlay=station.url;button.dataset.stationName=station.name;
  const icon=document.createElement('i');icon.className='fa-solid fa-play';icon.setAttribute('aria-hidden','true');
  const text=document.createElement('span'),title=document.createElement('strong'),meta=document.createElement('small');title.className='list-row-title';title.textContent=station.name;
  const region=/^[A-Z]{2}$/.test(station.country||'')?regionNames.of(station.country):'';meta.textContent=[region,station.tags].filter(Boolean).join(' · ');
  text.append(title,meta);button.append(icon,text);button.addEventListener('click',()=>chooseStation(station));
  const star=document.createElement('button');star.type='button';star.className='row-action public-radio-star';star.dataset.radioSave=station.url;star.dataset.stationName=station.name;
  const starIcon=document.createElement('i');starIcon.setAttribute('aria-hidden','true');star.append(starIcon);star.addEventListener('click',()=>toggleFavorite(station));
  row.append(button,star);return row;
 }
 function renderFavorites(){
  const needle=document.getElementById('publicRadioFavoriteQuery').value.trim().toLocaleLowerCase(locale);
  const matches=[...favorites.values()].filter(station=>[station.name,station.tags,station.country].join(' ').toLocaleLowerCase(locale).includes(needle));
  favoriteList.replaceChildren(...matches.map(station=>stationRow(station,'favorite')));
  document.getElementById('publicRadioFavoritesNoResults').hidden=!favorites.size||matches.length>0;
  document.getElementById('publicRadioFavoriteCount').textContent=String(favorites.size);
  document.getElementById('publicRadioFavoritesEmpty').hidden=favorites.size>0;renderRows();renderStars();
 }
 function toggleFavorite(station){
  const next=new Map(favorites);if(next.has(station.url))next.delete(station.url);else next.set(station.url,station);
  try{localStorage.setItem(favoritesKey,JSON.stringify({version:1,stations:[...next.values()]}));}
  catch(_){storageError();return;}
  favorites=next;cacheNote.textContent='';cacheNote.hidden=true;cacheNote.dataset.state='';renderFavorites();
 }
 document.getElementById('publicRadioFavoriteQuery').addEventListener('input',renderFavorites);
 document.getElementById('publicRadioFavoriteSearch').addEventListener('submit',event=>{event.preventDefault();renderFavorites();});
 currentFavorite.addEventListener('click',()=>toggleFavorite(current));
 play.addEventListener('click',()=>active?stop():start());
 volume.addEventListener('input',()=>{audio.volume=Number(volume.value);renderVolume();save();});
 audio.addEventListener('playing',()=>{if(active){clearTimeout(timeout);render('playing');}});
 audio.addEventListener('waiting',()=>{if(active)waitForStream();});audio.addEventListener('error',failed);audio.addEventListener('ended',()=>stop());
 window.addEventListener('storage',event=>{if(event.key!==favoritesKey)return;try{favorites=parseFavorites(event.newValue);renderFavorites();}catch(_){storageError();}});
 document.getElementById('publicRadioPresets').replaceChildren(...presets.map(station=>stationRow(station,'preset')));
 renderFavorites();render('idle');

 // Use the same directory mirrors as the full Radio page; fetch only on intent.
 const form=document.getElementById('publicRadioSearch'),query=document.getElementById('publicRadioQuery'),genre=document.getElementById('publicRadioGenre');
 const namePresets=document.getElementById('publicRadioPresets');
 function searchState(resultsId,statusId,moreId){
  return {
   results:document.getElementById(resultsId),status:document.getElementById(statusId),
   more:document.getElementById(moreId),params:null,seen:new Set(),offset:0,version:0,abort:null,
  };
 }
 const nameSearch=searchState('publicRadioResults','publicRadioSearchStatus','publicRadioMore');
 const browseSearch=searchState('publicRadioBrowseResults','publicRadioBrowseStatus','publicRadioBrowseMore');

 let countryPicker,countryPromise,globe,globeLoading=false;
 const countryNames=new Intl.DisplayNames([locale],{type:'region'}),englishNames=new Intl.DisplayNames(['en'],{type:'region'}),chineseNames=new Intl.DisplayNames(['zh'],{type:'region'});
 const countryAliases={US:'USA',GB:'UK'};
 const regionDialog=document.getElementById('publicRadioRegionDialog');
 const regionOpen=document.getElementById('publicRadioRegionOpen');
 const clearCountry=document.getElementById('publicRadioClearCountry');
 const countryLabel=document.getElementById('publicRadioSelectedCountryName');
 const countryItem=code=>({value:code,label:code?countryNames.of(code):t('radio_all_countries'),meta:code});
 function selectCountry(code,coordinates){
  closeGlobeChoices();
  countryCode=code;
  countryLabel.textContent=code?countryNames.of(code):t('radio_by_region');
  clearCountry.hidden=!code;
  countryPicker?.setSelected(countryItem(code));
  globe?.selectCountry(code,coordinates);
  if(regionDialog.open)regionDialog.close();
  searchBrowse();
 }
 clearCountry.addEventListener('click',()=>{
  selectCountry('');
  regionOpen.focus();
 });
 async function loadCountries() {
  for(const mirror of mirrors){
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),7000);
   try {
    const response=await fetch(mirror+'/json/countrycodes?hidebroken=true',{signal:controller.signal,credentials:'omit'});
    if(!response.ok)throw Error();
    const rows=await response.json();if(!Array.isArray(rows))throw Error();
    return [...new Set(rows.map(row=>String(row.name||'').toUpperCase()).filter(code=>/^[A-Z]{2}$/.test(code)))].map(code=>({...countryItem(code),keywords:[code,englishNames.of(code),chineseNames.of(code),countryAliases[code]].join(' ').toLowerCase()})).sort((a,b)=>a.label.localeCompare(b.label,locale));
   }catch(_){}finally{clearTimeout(timer);}
  }
  throw Error(t('radio_countries_error'));
 }
 const countryHost=document.getElementById('publicRadioCountry');
 function createCountryPicker(){
  countryPicker=window.BookStarkSearchSelect.create(countryHost,{
   inline:true,optionIcon:'fa-globe',searchPlaceholder:t('radio_country_search'),clearLabel:t('radio_clear_search'),loadingText:t('radio_searching'),emptyText:t('radio_country_empty'),errorText:t('radio_countries_error'),
   load:async text=>{
    if(!countryPromise)countryPromise=loadCountries().catch(error=>{countryPromise=null;throw error;});
    const countries=await countryPromise,needle=text.trim().toLowerCase();
    return [countryItem(''),...countries].filter(item=>!needle||(item.label+' '+(item.keywords||'')).toLowerCase().includes(needle));
   },
   onChange:(_,value)=>selectCountry(value)
  });
  if(countryCode)countryPicker.setSelected(countryItem(countryCode));
  countryPicker.search.addEventListener('input',()=>{
   // A previous result must not be selected while the search is debouncing.
   countryPicker.activeIndex=-1;
   updateRegionGlobe();
  });
  countryPicker.clearButton.addEventListener('click',updateRegionGlobe);
 }
 function updateRegionGlobe(){
  globePanel.hidden=Boolean(countryPicker.search.value.trim());
  if(globePanel.hidden)closeGlobeChoices();
 }
 regionOpen.addEventListener('click',()=>{
  if(!countryPicker)createCountryPicker();
  updateRegionGlobe();
  regionDialog.showModal();
  loadGlobe();
 });
 document.getElementById('publicRadioRegionClose').addEventListener('click',()=>regionDialog.close());
 regionDialog.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||event.defaultPrevented||event.isComposing)return;
  event.preventDefault();
  regionDialog.close();
 });
 regionDialog.addEventListener('close',()=>{
  closeGlobeChoices();
  pendingGlobeCountry=null;
  globeApply.hidden=true;
  globe?.selectCountry(countryCode);
  if(countryPicker.search.value){
   countryPicker.search.value='';
   countryPicker.clearButton.hidden=true;
   countryPicker.load('');
  }
  updateRegionGlobe();
  regionOpen.focus();
 });

 const globePanel=document.getElementById('publicRadioGlobePanel');
 const globeStage=document.getElementById('publicRadioGlobeStage');
 const globeCanvas=document.getElementById('publicRadioGlobe');
 const globeStatus=document.getElementById('publicRadioGlobeStatus');
 const globeChoices=document.getElementById('publicRadioGlobeChoices');
 const globeOptions=document.getElementById('publicRadioGlobeOptions');
 const globeApply=document.getElementById('publicRadioGlobeApply');
 let pendingGlobeCountry=null;
 function previewGlobeCountry(candidate,keyboard){
  pendingGlobeCountry=candidate;
  globe.selectCountry(candidate.code,candidate.coordinates);
  globeApply.textContent=t('radio_globe_apply').replace('{country}',countryNames.of(candidate.code));
  globeApply.hidden=false;
  if(keyboard)globeApply.focus();
 }
 globeApply.addEventListener('click',()=>{
  if(pendingGlobeCountry)selectCountry(pendingGlobeCountry.code,pendingGlobeCountry.coordinates);
 });
 function closeGlobeChoices(restoreFocus=false){
  if(globeChoices.hidden)return;
  globeChoices.hidden=true;
  globeOptions.replaceChildren();
  if(restoreFocus)globeCanvas.focus();
 }
 function pickGlobeCountry(candidates,keyboard){
  closeGlobeChoices();
  if(candidates.length===1){
   previewGlobeCountry(candidates[0],keyboard);
   return;
  }
  if(!candidates.length)return;
  for(const {code,coordinates} of candidates){
   const button=document.createElement('button');
   button.type='button';
   button.textContent=countryNames.of(code);
   button.addEventListener('click',event=>{
    closeGlobeChoices();
    previewGlobeCountry({code,coordinates},event.detail===0);
   });
   globeOptions.append(button);
  }
  globeChoices.hidden=false;
  if(keyboard)globeOptions.firstElementChild.focus();
 }
 document.getElementById('publicRadioGlobeDismiss').addEventListener('click',event=>closeGlobeChoices(event.detail===0));
 globePanel.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||globeChoices.hidden)return;
  event.preventDefault();
  closeGlobeChoices(true);
 });
 async function loadGlobe(){
  if(globe||globeLoading)return;
  globeLoading=true;
  globeStatus.hidden=false;
  globeStatus.textContent=t('radio_globe_loading');
  try{
   const {createRadioGlobe}=await import(globePanel.dataset.module);
   globe=await createRadioGlobe(globeStage,globePanel.dataset.countries,{
    onPick:pickGlobeCountry,onMove:closeGlobeChoices,regionName:code=>countryNames.of(code),
   });
   globe.selectCountry(countryCode);
   globeStage.hidden=false;
   globeStatus.hidden=true;
  }catch(_){
   globeStatus.textContent=t('radio_globe_error');
  }finally{globeLoading=false;}
 }
 async function search(state,filters) {
  const {results,status,more,seen}=state;
  const version=++state.version;
  state.abort?.abort();
  const append=filters===undefined;
  if(!append){
   state.params=filters;
   state.offset=0;
   seen.clear();
   results.replaceChildren();
  }
  const params=new URLSearchParams({
   hidebroken:'true',order:'votes',reverse:'true',limit:'40',offset:String(state.offset),
  });
  for(const [key,value] of Object.entries(state.params)){
   if(value)params.set(key,value);
  }
  results.setAttribute('aria-busy','true');
  status.textContent=t('radio_searching');
  status.hidden=false;
  more.hidden=true;
  let rows;
  const firstMirror=preferred;
  for(let i=0;i<mirrors.length;i++){
   const controller=new AbortController();state.abort=controller;
   const mirror=(firstMirror+i)%mirrors.length;
   const timer=setTimeout(()=>controller.abort(),7000);
   try {
    const response=await fetch(mirrors[mirror]+'/json/stations/search?'+params,{signal:controller.signal,credentials:'omit'});
    if(!response.ok)throw Error('directory');
    const entries=await response.json();
    if(version!==state.version)return;
    if(!Array.isArray(entries))throw Error('directory');
    rows=entries;preferred=mirror;break;
   }catch(_){if(version!==state.version)return;}finally{clearTimeout(timer);}
  }
  if(version!==state.version)return;
  results.setAttribute('aria-busy','false');
  if(!rows){status.textContent=t('radio_search_error');more.hidden=!append;return;}
  state.offset+=rows.length;
  rows.forEach(raw=>{
   const station=normalizeStation(raw);if(!station||seen.has(station.url))return;seen.add(station.url);
   results.append(stationRow(station,'result'));
  });
  renderRows();renderStars();
  status.textContent=seen.size?seen.size+' '+t('radio_results'):t('radio_no_results');
  more.hidden=rows.length<40;
 }
 function searchBrowse(){search(browseSearch,{tag:genre.value,countrycode:countryCode});}
 form.addEventListener('submit',event=>{
  event.preventDefault();
  namePresets.hidden=true;
  search(nameSearch,{name:query.value.trim()});
 });
 genre.addEventListener('change',searchBrowse);
 for(const state of [nameSearch,browseSearch]){
  state.more.addEventListener('click',()=>search(state));
 }
 const tabs=['Favorites','Name','Browse'].map(name=>document.getElementById('publicRadio'+name+'Tab'));
 function setPanel(index){
  tabs.forEach((tab,i)=>{
   tab.setAttribute('aria-selected',String(i===index));tab.tabIndex=i===index?0:-1;
   document.getElementById(tab.getAttribute('aria-controls')).hidden=i!==index;
  });
  if(index===2&&!browseSearch.params)searchBrowse();
 }
 tabs.forEach((tab,index)=>{
  tab.addEventListener('click',()=>setPanel(index));
  tab.addEventListener('keydown',event=>{
   let next;
   if(event.key==='ArrowRight')next=(index+1)%tabs.length;
   else if(event.key==='ArrowLeft')next=(index+tabs.length-1)%tabs.length;
   else if(event.key==='Home')next=0;
   else if(event.key==='End')next=tabs.length-1;
   else return;
   event.preventDefault();setPanel(next);tabs[next].focus();
  });
 });
 document.getElementById('publicRadioFindStations').addEventListener('click',()=>{setPanel(1);query.focus();});
 window.addEventListener('pagehide',()=>{
  for(const state of [nameSearch,browseSearch]){state.version++;state.abort?.abort();}
  setVolumeOpen(false);stop();
 });
 window.addEventListener('pageshow',event=>{
  if(!event.persisted)return;
  for(const state of [nameSearch,browseSearch]){
   if(state.results.getAttribute('aria-busy')==='true')search(state,state.params);
  }
 });
})();
