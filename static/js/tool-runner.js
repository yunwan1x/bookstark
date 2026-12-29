(function(){'use strict';
 const root=document.getElementById('toolRuntime');if(!root)return;
 const runtime=window.BookStarkToolRuntime||{},permissionsUI=BookStarkToolPermissions;
 const id=Number(root.dataset.toolId),store=BookStarkMarketStore,U=ToolMarketUI,t=key=>__('market.'+key),e=U.esc;
 const host=document.getElementById('marketFrameHost'),state=document.getElementById('toolRuntimeState'),message=document.getElementById('toolRuntimeMessage'),retry=document.getElementById('toolRuntimeRetry'),banner=document.getElementById('toolRuntimeSaveError'),retrySave=document.getElementById('toolRuntimeRetrySave');
 const back=document.getElementById('toolRuntimeBack'),fullscreen=document.getElementById('toolRuntimeFullscreen'),exit=document.getElementById('toolRuntimeExit'),more=document.getElementById('toolRuntimeMore'),info=document.getElementById('toolRuntimeInfo'),exportButton=document.getElementById('toolRuntimeExport'),clearDataButton=document.getElementById('toolRuntimeClearData'),newTab=document.getElementById('toolRuntimeNewTab');
 const params=new URLSearchParams(location.search);back.href=U.marketReturn(params.get('return')||'/market?status=installed');newTab.href=location.pathname+location.search;
 const hint=document.getElementById('toolRuntimeHint'),stateActions=document.getElementById('toolRuntimeStateActions'),stateBack=document.getElementById('toolRuntimeStateBack'),identity=document.getElementById('toolRuntimeIdentity');stateBack.href=back.href;
 const voxelView=params.get('view')==='voxel';
 if(voxelView){
  // Keep the return path available even if loading fails or the tool was uninstalled.
  back.href=stateBack.href='/world';
  const label=U.text('返回村庄','Back to village');
  back.querySelector('span').textContent=stateBack.textContent=label;
  back.setAttribute('aria-label',label);
 }
 let meta=null,frame=null,values=Object.create(null),operations=[],draining=false,failed=false,pendingFiles=0,allowLeave=false,navigating=false,stale=false,activeCloseSockets=()=>{};
 let loadPhase='loading',pendingWrites=0;
 const cachedShell=document.body.hasAttribute('data-local-state');
 function notify(message,type,key){
  window.BSDialog?.offlineToast?.(message,type,key);
 }
 let vaultOffline=false,vaultWritable=false;
 function showVaultOffline(){
  vaultWritable=false;
  if(vaultOffline)return;
  vaultOffline=true;
  notify(U.text('当前离线，正在使用本机加密副本','Offline. Using the encrypted copy on this device.'),'info','offline');
 }
 function queuedNotice(){
  notify(U.text('已存到本机，联网后自动同步','Saved on this device. Will sync when online.'),'info','queued');
 }
 function offlineCacheLimitation(){
  if(window.isSecureContext===false)return 'run_offline_secure_context';
  if(typeof caches==='undefined')return 'run_offline_cache_unavailable';
  return '';
 }
 const slowTimer=setTimeout(()=>{if(loadPhase!=='loading')return;loadPhase='slow';state.dataset.phase='slow';message.textContent=t('run_slow');hint.textContent=t('run_slow_hint');hint.hidden=false;stateActions.hidden=false;},8000);
 function completeLoading(){
  if(stale||loadPhase==='error'||loadPhase==='ready')return;
  clearTimeout(slowTimer);loadPhase='ready';state.dataset.phase='ready';state.hidden=true;host.setAttribute('aria-busy','false');
  store.markOpened(id);
  if(pendingWrites)queuedNotice();
  else if(meta._offline&&!meta.offline_vault)notify(navigator.onLine===false
   ?U.text('已离线，正在使用本机缓存','Offline. Using the cached copy.')
   :U.text('正在使用本机缓存','Using the cached copy.'),'info','offline');
 }
 function updateIdentity(row){
  document.title=row.title+' · BookStark';document.getElementById('toolRuntimeTitle').textContent=row.title;document.getElementById('toolRuntimeIcon').innerHTML=BookStarkToolAppearance.html(row,true);identity.classList.remove('is-pending');
  document.getElementById('toolRuntimeLaunchIcon').innerHTML=BookStarkToolAppearance.html(row);
  if(loadPhase==='loading')message.textContent=t('run_loading_named').replace('%s',row.title);
 }
 const waiters=new Set(),dirty=()=>operations.length>0||failed||pendingFiles>0;
 function settled(){if((!operations.length&&!pendingFiles)||failed){for(const resolve of waiters)resolve();waiters.clear();}}
 function showState(key){clearTimeout(slowTimer);loadPhase='error';state.dataset.phase='error';state.hidden=false;message.textContent=t(key);document.getElementById('toolRuntimeAnnouncement').setAttribute('role','alert');hint.hidden=true;stateActions.hidden=false;retry.hidden=key==='not_installed';host.setAttribute('aria-busy','false');frame?.remove();if(!meta){identity.classList.remove('is-pending');document.getElementById('toolRuntimeTitle').textContent=t('tools');document.getElementById('toolRuntimeIcon').innerHTML=BookStarkToolAppearance.html({});}}
 const pullRoot=document.getElementById('toolPullbar'),bar=BSPullbar(pullRoot);
 document.body.toggleAttribute('data-voxel',voxelView);
 state.toggleAttribute('data-voxel',voxelView);
 pullRoot.toggleAttribute('data-voxel',voxelView);
 bar.open();
 const isFullscreen=()=>document.body.classList.contains('tool-runtime-fullscreen');
 // The two standalone articles predate spatial templates. Limit the phone
 // layout to television viewers, leaving other tools and desktop windows alone.
 const tvTitles=new Set(['直播电视','电视直播 · 央视与卫视','世界电视 · 全球直播']);
 let tvSession=null;
 async function lockTV(session){
  if(!session||tvSession!==session||!screen.orientation?.lock)return;
  try{
   await screen.orientation.lock('landscape');
   if(tvSession===session)session.locked=true;
   else if(!tvSession)screen.orientation.unlock();
  }catch(_){ /* The viewport still rotates in CSS. */ }
 }
 function releaseTV(){
  if(tvSession?.locked)try{screen.orientation.unlock();}catch(_){}
  tvSession=null;
  root.removeAttribute('data-tv-landscape');
 }
 function setFullscreen(on){
  if(isFullscreen()===on)return;
  BSActionDropdown.close(more);
  document.body.classList.toggle('tool-runtime-fullscreen',on);
  fullscreen.setAttribute('aria-pressed',String(on));
  fullscreen.hidden=on;
  exit.hidden=!on;
  if(on){
   if(tvTitles.has(meta?.title)&&Math.min(innerWidth,innerHeight)<=760&&(navigator.maxTouchPoints>0||matchMedia('(pointer: coarse)').matches)){
    tvSession={};
    root.setAttribute('data-tv-landscape','');
   }
   bar.close();
   if(frame)frame.focus({preventScroll:true});
  }else{
   releaseTV();
   bar.open();
   fullscreen.focus({preventScroll:true});
  }
 }
 // Fullscreen the host, never its sandbox, so the exit and back actions stay
 // reachable. Embedded webviews without this API use the same in-page mode.
 fullscreen.onclick=async()=>{
  setFullscreen(true);
  const current=tvSession;
  if(document.fullscreenEnabled&&!document.fullscreenElement){
   try{await document.documentElement.requestFullscreen();}catch(_){ /* keep in-page mode */ }
  }
  lockTV(current);
 };
 window.addEventListener('pagehide',()=>{if(tvSession)setFullscreen(false);});
 function leaveFullscreen(){
  if(document.fullscreenElement===document.documentElement)document.exitFullscreen().catch(()=>{});
  setFullscreen(false);
 }
 exit.onclick=leaveFullscreen;
 document.addEventListener('fullscreenchange',()=>{
  if(!document.fullscreenElement&&isFullscreen())setFullscreen(false);
 });
 document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||event.defaultPrevented||document.querySelector('dialog[open]'))return;
  if(isFullscreen()){event.preventDefault();leaveFullscreen();}
  else if(bar.isOpen())bar.close();
 });
 async function navigate(action){
  if(navigating)return;navigating=true;
  try{
   if(dirty()&&!failed){let finish,timer;await Promise.race([new Promise(resolve=>{finish=resolve;waiters.add(resolve);}),new Promise(resolve=>{timer=setTimeout(resolve,1500);})]);clearTimeout(timer);waiters.delete(finish);}
   if(dirty()&&!await BSDialog.confirm2(t('run_leave_confirm')))return;
   allowLeave=true;action();
  }finally{navigating=false;}
 }
 back.onclick=event=>{if(event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();navigate(()=>location.assign(back.href));};
 stateBack.onclick=back.onclick;
 const refresh=()=>navigate(()=>location.reload());document.getElementById('toolRuntimeRefresh').onclick=refresh;document.querySelector('[data-runtime=refresh]').onclick=()=>{BSActionDropdown.close(more);refresh();};retry.onclick=refresh;
 window.addEventListener('beforeunload',event=>{if(!allowLeave&&dirty()){event.preventDefault();event.returnValue='';}});
 window.addEventListener('pagehide',()=>clearTimeout(slowTimer),{once:true});
 function exportData(){
  if(!meta)return;
  try{const blob=new Blob([JSON.stringify({tool:meta.id,values},null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='tool-data.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);}
  catch(_){BSDialog.toast(t('failed'),'error');}
  BSActionDropdown.close(more);
 }
 document.getElementById('toolRuntimeExportPackage').onclick=async()=>{
  if(!meta||meta.distribution!=='files')return;
  const button=document.getElementById('toolRuntimeExportPackage');button.disabled=true;BSActionDropdown.close(more);
  try{const query=new URLSearchParams({revision:meta.revision,instance:meta.instance}),response=await fetch('/api/tool-installs/'+id+'/export?'+query);
   if(!response.ok)throw Error('export_failed');const blob=await response.blob(),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='bookstark-tool-'+id+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  }catch(_){BSDialog.toast(t('failed'),'error');}finally{button.disabled=false;}
 };
 exportButton.onclick=exportData;document.getElementById('toolRuntimeExportError').onclick=exportData;
 function formatBytes(n){
  const v=Number(n)||0;
  if(v<1024)return v+' B';
  if(v<1048576)return (v/1024).toFixed(1)+' KB';
  if(v<1073741824)return (v/1048576).toFixed(2)+' MB';
  return (v/1073741824).toFixed(2)+' GB';
 }
 function webdavBrowseURL(davPath){
  return '/webdav?path='+encodeURIComponent(String(davPath||'').replace(/^\/+|\/+$/g,''));
 }
 info.onclick=()=>{
  if(!meta)return;BSActionDropdown.close(more);
  const p=meta.permissions||{},rawSource=meta.source||'',displaySource=/^https?:\/\//i.test(rawSource)?rawSource:rawSource&&rawSource!=='market'?location.origin+'/shares/'+encodeURIComponent(rawSource):location.origin+'/market';
  const offlineLimitation=meta.distribution==='files'?offlineCacheLimitation():'';
  const offlineInfo='<dt>'+t('run_offline_title')+'</dt><dd data-info-offline>'+
   e(offlineLimitation?t(offlineLimitation):U.text('缓存没有固定有效期。退出账号、卸载工具或清理缓存后，需要联网重新打开。部分功能需要联网。','No fixed expiry. Open online again after signing out, uninstalling or clearing the cache. Some features require a connection.'))+'</dd>';
  const offlineMode=meta._offline||navigator.onLine===false;
  const initialNote=offlineMode?e(t('run_storage_offline')):e(t('run_storage_loading'));
  const dialog=U.modal(t('run_info'),
   '<dl class="tool-runtime-info">'
   +'<dt>'+t('run_name')+'</dt><dd>'+e(meta.title)+'</dd>'
   +'<dt>'+t('run_version')+'</dt><dd>v'+e(meta.version)+'</dd>'
   +'<dt>'+t('run_source')+'</dt><dd>'+e(displaySource)+'</dd>'
   +'<dt>'+t('run_permissions')+'</dt><dd>'+permissionsUI.list(p)+'</dd>'
   +offlineInfo
   +'<dt>'+t('run_storage')+'</dt><dd data-info-storage>'+initialNote+'</dd>'
   +'<dt>'+t('run_install_path')+'</dt><dd data-info-install-path>'+initialNote+'</dd>'
   +'</dl>'
  );
  store.pendingCount?.(id,meta.revision,meta.instance).then(count=>{
   if(dialog.open&&count)dialog.querySelector('[data-info-offline]').prepend(U.text(count+' 项更改待同步。',count+' change(s) pending sync. '));
  }).catch(()=>{});
  if(offlineMode)return;
  store.storage(id).then(data=>{
   if(!dialog.open)return;
   const storageEl=dialog.querySelector('[data-info-storage]');
   const installEl=dialog.querySelector('[data-info-install-path]');
   const totalText=formatBytes(data.total_logical_bytes);
   const actualNote=data.total_stored_bytes!==data.total_logical_bytes
    ?' <span class="tool-runtime-info-muted">('+e(t('run_storage_actual').replace('%s',formatBytes(data.total_stored_bytes)))+')</span>':'';
   storageEl.innerHTML='<strong>'+e(totalText)+'</strong>'+actualNote
    +'<ul class="tool-runtime-storage-breakdown">'
    +'<li>'+e(t('run_storage_values').replace('%s',formatBytes(data.values_bytes)).replace('%d',String(data.values_key_count||0)))+'</li>'
    +(data.record_count?'<li>files.db · '+e(formatBytes(data.record_bytes))+' · '+Number(data.record_count)+'</li>':'')
    +'<li>'+e(t('run_storage_files').replace('%s',formatBytes(data.data_logical_bytes)).replace('%d',String(data.data_file_count||0)))+'</li>'
    +'<li>'+e(t('run_storage_assets').replace('%s',formatBytes(data.asset_logical_bytes)).replace('%d',String(data.asset_file_count||0)))+'</li>'
    +'</ul>';
   const installHref=webdavBrowseURL(data.install_path);
   let installHTML='<a class="tool-runtime-webdav-link" href="'+escAttr(installHref)+'" target="_blank" rel="noopener noreferrer" title="'+escAttr(t('run_webdav_open'))+'"><code>'+e(data.install_path)+'</code><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>';
   if(data.data_path&&data.data_path!==data.install_path+'/data'){
    const dataHref=webdavBrowseURL(data.data_path);
    installHTML+='<div class="tool-runtime-webdav-meta">'+e(t('run_data_path'))+': <a class="tool-runtime-webdav-link" href="'+escAttr(dataHref)+'" target="_blank" rel="noopener noreferrer"><code>'+e(data.data_path)+'</code><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a></div>';
   }
   installEl.innerHTML=installHTML;
  }).catch(()=>{
   if(!dialog.open)return;
   const failedText=t('run_storage_failed');
   dialog.querySelector('[data-info-storage]').textContent=failedText;
   dialog.querySelector('[data-info-install-path]').textContent=failedText;
  });
 };
 clearDataButton.onclick=async()=>{
  if(!meta)return;BSActionDropdown.close(more);
  if(meta._offline||navigator.onLine===false){notify(t('run_clear_offline'),'warning','unavailable');return;}
  if(!await BSDialog.confirm2(t('run_clear_confirm'),{description:t('run_clear_desc'),confirmLabel:t('run_clear_data')}))return;
  clearDataButton.disabled=true;
  const prevStale=stale;stale=true;cancelCamera?.();operations.length=0;failed=false;banner.hidden=true;activeCloseSockets();
  try{
   await store.clearData(id,meta.revision,meta.instance);
   Object.keys(values).forEach(key=>delete values[key]);
   allowLeave=true;
   BSDialog.toast(t('run_clear_done'),'success');
   location.reload();
  }catch(err){
   stale=prevStale;clearDataButton.disabled=false;
   BSDialog.toast(U.errorText(err),'error');
  }
 };
 async function drain(){
  if(draining)return;draining=true;failed=false;retrySave.disabled=true;
  try{while(operations.length){const item=operations[0];try{await store.writeData(id,meta.revision,meta.instance,item.op,item.key,item.value);operations.shift();}catch(_){failed=true;banner.hidden=false;break;}}}
  finally{draining=false;retrySave.disabled=false;if(!failed)banner.hidden=true;settled();}
 }
 retrySave.onclick=drain;
 // The opaque sandbox has no origin with which to request a camera. Only the
 // host owns the device. A photo and a live session require different consent.
 let cancelCamera = null;
 function requestCamera(port, live) {
  const reply = result => { port.postMessage(result); port.close(); };
  if (meta.permissions?.camera !== true || !frame.isConnected || document.hidden || stale ||
      (navigator.userActivation && !navigator.userActivation.isActive)) {
   return reply({error:'NotAllowedError'});
  }
  if (cancelCamera) return reply({error:'AbortError'});
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
   return reply({error:window.isSecureContext ? 'NotSupportedError' : 'InsecureContext'});
  }
  if ((document.permissionsPolicy || document.featurePolicy)?.allowsFeature('camera') === false) {
   return reply({error:'CameraPolicyError'});
  }
  const dialog = document.createElement('dialog');
  dialog.className = 'runtime-camera';
  dialog.setAttribute('aria-labelledby','runtimeCameraTitle');
  dialog.innerHTML = '<h2 id="runtimeCameraTitle"></h2><p></p><div hidden><video muted playsinline autoplay></video></div>'+
    '<footer><button type="button" class="bs-btn bs-btn-cancel"></button><button type="button" class="bs-btn bs-btn-primary"></button></footer>';
  const video = dialog.querySelector('video'), [cancel, action] = dialog.querySelectorAll('button');
  dialog.querySelector('h2').textContent = (live ? U.text('实时摄像头 · ','Live camera · ') : U.text('拍照 · ','Camera · ')) + meta.title;
  dialog.querySelector('p').textContent = live
   ? U.text('允许此工具持续接收摄像头画面吗？不使用麦克风。你可以随时停止，切到后台也会自动停止。','Share live video with this tool? No microphone. You can stop at any time. Sharing stops when this page is hidden.')
   : U.text('仅在你点击「拍摄并使用」后将照片交给此工具。','Only the photo you take will be shared with this tool.');
  cancel.textContent = U.text('取消','Cancel');
  action.textContent = live ? U.text('允许本次使用','Allow this session') : U.text('打开摄像头','Open camera');
  let stream, indicator, timeout, nextFrame, done = false;
  function finish(result) {
   if (done) return;
   done = true;
   cancelCamera = null;
   clearTimeout(timeout);
   if (nextFrame != null) {
    if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(nextFrame);
    else clearTimeout(nextFrame);
   }
   window.removeEventListener('pagehide', abort);
   document.removeEventListener('visibilitychange', onVisibility);
   frame.removeEventListener('load', abort);
   removed.disconnect();
   stream?.getTracks().forEach(track => track.stop());
   video.srcObject = null;
   indicator?.remove();
   dialog.close();
   dialog.remove();
   reply(result);
  }
  const abort = () => finish({error:'AbortError'});
  const onVisibility = () => { if (document.hidden) abort(); };
  const removed = new MutationObserver(() => { if (!frame.isConnected) abort(); });
  removed.observe(host, {childList:true});
  removed.observe(document.body, {childList:true});
  cancelCamera = abort;
  cancel.onclick = dialog.oncancel = abort;
  window.addEventListener('pagehide', abort);
  document.addEventListener('visibilitychange', onVisibility);
  frame.addEventListener('load', abort);
  if (live) {
   port.onmessage = ({data}) => { if (data === 'stop') abort(); };
   port.onmessageerror = abort;
  }
  function showLiveIndicator() {
   // Keep the stop button outside the sandbox and clear of the top toolbar.
   // Attach the video before play() so mobile browsers can start playback.
   indicator = document.createElement('div');
   indicator.className = 'runtime-camera-live';
   const status = document.createElement('span');
   status.setAttribute('role','status');
   status.textContent = U.text('摄像头使用中','Camera in use');
   cancel.textContent = U.text('停止共享','Stop sharing');
   // Never display an unfiltered thumbnail alongside the tool's output.
   video.setAttribute('aria-hidden','true');
   indicator.append(video, status, cancel);
   host.after(indicator);
   dialog.close();
   dialog.remove();
  }
  function startLive() {
   // Bound resolution and allow only one unacknowledged frame. Slow filters
   // drop frames instead of accumulating sensitive pixels in the port queue.
   const width = 640, height = 480;
   const surface = typeof OffscreenCanvas !== 'undefined' && OffscreenCanvas.prototype.transferToImageBitmap
    ? new OffscreenCanvas(width,height) : null;
   let ctx = surface?.getContext('2d', {alpha:false});
   const stalled = () => finish({error:'NotReadableError'});
   function postFrame() {
    if (ctx && ctx.canvas === surface) {
     let image;
     try {
      ctx.drawImage(video, 0, 0, width, height);
      image = surface.transferToImageBitmap();
      port.postMessage({image}, [image]);
      return;
     } catch (_) {
      // Some webviews support offscreen drawing but not bitmap transfer.
      image?.close();
      ctx = null;
     }
    }
    if (!ctx) {
     const canvas = document.createElement('canvas');
     canvas.width = width;
     canvas.height = height;
     ctx = canvas.getContext('2d', {alpha:false, willReadFrequently:true});
    }
    ctx.drawImage(video, 0, 0, width, height);
    const image = ctx.getImageData(0,0,width,height);
    port.postMessage({image}, [image.data.buffer]);
   }
   function sendFrame() {
    nextFrame = null;
    if (done || stale || document.hidden || !frame.isConnected) return abort();
    try {
     postFrame();
     clearTimeout(timeout);
     timeout = setTimeout(stalled, 10000);
    } catch (_) { stalled(); }
   }
   port.onmessage = ({data}) => {
    if (data === 'stop') return abort();
    if (done || data !== 'next' || nextFrame != null) return;
    nextFrame = video.requestVideoFrameCallback ? video.requestVideoFrameCallback(sendFrame) : setTimeout(sendFrame, 40);
   };
   sendFrame();
  }
  action.onclick = async event => {
   if (!event.isTrusted || done || stale || document.hidden || !frame.isConnected) return abort();
   action.disabled = true;
   try {
    if (!stream) {
     action.textContent = U.text('等待授权…','Waiting for permission…');
     const constraints = live ? {width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}} : {facingMode:'user',width:{ideal:1280},height:{ideal:960}};
     stream = await navigator.mediaDevices.getUserMedia({video:constraints, audio:false});
     if (done) return stream.getTracks().forEach(track => track.stop());
     if (stale || document.hidden || !frame.isConnected) return abort();
     const track = stream.getVideoTracks()[0];
     if (!track || track.readyState === 'ended') return finish({error:'NotReadableError'});
     track.onended = () => finish({error:'NotReadableError'});
     if (live) {
      showLiveIndicator();
      timeout = setTimeout(() => finish({error:'NotReadableError'}), 10000);
     } else video.parentElement.hidden = false;
     video.srcObject = stream;
     await video.play();
     if (done) return;
     if (live) return startLive();
     action.textContent = U.text('拍摄并使用','Take photo');
     action.disabled = false;
     return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    if (!canvas.width || video.readyState < 2) return finish({error:'NotReadableError'});
    const ctx = canvas.getContext('2d');
    ctx.translate(canvas.width,0);
    ctx.scale(-1,1);
    ctx.drawImage(video,0,0);
    canvas.toBlob(photo => finish(photo ? {photo} : {error:'NotReadableError'}));
   } catch (err) { finish({error:err.name || 'NotReadableError'}); }
  };
  document.body.append(dialog);
  dialog.showModal();
 }
  function storageBootstrap(initial,token,parentOrigin,assetBase,offlinePackage,cameraMode,offlineVault) {
    if (cameraMode) window.BookStarkTakePhoto = () => new Promise((resolve,reject) => {
      const {port1,port2} = new MessageChannel();
      port1.onmessage = ({data}) => {
        port1.close();
        if (data.error) reject(new DOMException(data.error,data.error));
        else resolve(data.photo);
      };
      parent.postMessage({market:token,takePhoto:true},parentOrigin,[port2]);
    });
    const values=Object.assign(Object.create(null),initial);
    window.addEventListener('load',()=>parent.postMessage({market:token,op:'runtime-ready'},parentOrigin),{once:true});
    const send=(op,key,value)=>parent.postMessage({market:token,op,key,value},parentOrigin);
    window.addEventListener('error',event=>{const node=event.target;if(node?.tagName==='SCRIPT'&&node.src||node?.tagName==='LINK'&&node.relList.contains('stylesheet'))send('resource-error');},true);
    window.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&!event.defaultPrevented&&!document.querySelector('dialog[open]'))send('exit-fullscreen');
    });
    // Frame events do not bubble to the host. Send only a dismissal and
    // display hints on the existing authenticated frame channel.
    window.addEventListener('pointerdown',()=>send('tool-activity'),{capture:true,passive:true});
    function reportAppearance(){
      const root=document.documentElement;
      let tone='';
      for(const node of [document.body,root]){
        const rgba=getComputedStyle(node).backgroundColor.match(/[\d.]+/g)?.map(Number);
        if(!rgba||rgba.length<3||rgba[3]===0)continue;
        tone=rgba[0]*.299+rgba[1]*.587+rgba[2]*.114<128?'dark':'light';
        break;
      }
      send('tool-appearance',root.hasAttribute('data-voxel'),tone);
    }
    window.addEventListener('DOMContentLoaded',()=>{
      reportAppearance();
      const observer=new MutationObserver(reportAppearance);
      observer.observe(document.documentElement,{attributeFilter:['data-voxel','data-theme','class']});
      observer.observe(document.body,{attributeFilter:['data-theme','class']});
    },{once:true});
    const methods={getItem:key=>Object.hasOwn(values,String(key))?values[String(key)]:null,setItem:(key,value)=>{key=String(key);value=String(value);const next={...values,[key]:value};if(new Blob([JSON.stringify(next)]).size>5*1024*1024)throw new DOMException('Storage quota','QuotaExceededError');values[key]=value;send('set',key,value);},removeItem:key=>{key=String(key);delete values[key];send('remove',key);},clear:()=>{Object.keys(values).forEach(k=>delete values[k]);send('clear');},key:index=>Object.keys(values)[index]??null};
    const storage=new Proxy(methods,{get:(target,key)=>key==='length'?Object.keys(values).length:key in target?target[key]:values[key],set:(target,key,value)=>{methods.setItem(key,value);return true;},deleteProperty:(target,key)=>{methods.removeItem(key);return true;},ownKeys:()=>Object.keys(values),getOwnPropertyDescriptor:(target,key)=>Object.hasOwn(values,key)?{enumerable:true,configurable:true,value:values[key]}:undefined});
    Object.defineProperty(window,'localStorage',{value:storage});
    let fileSequence=0;
    const files=new Map();
    window.addEventListener('message',event=>{
      const message=event.data;if(event.source!==parent||event.origin!==parentOrigin||!message||message.market!==token||!message.fileReply)return;
      const pending=files.get(message.request);if(!pending)return;files.delete(message.request);clearTimeout(pending.timer);
      if(message.error)pending.reject(Object.assign(Error(message.error),{code:message.error}));else pending.resolve(message.content?new Uint8Array(message.content):message.result);
    });
    function fileRequest(method,name,content,options){
      return new Promise((resolve,reject)=>{
        if(typeof name!=='string'||name.length>2048||(['rename','move','copy'].includes(method)&&typeof options?.to!=='string'))return reject(Object.assign(Error('invalid_path'),{code:'invalid_path'}));
        if(files.size>=32)return reject(Error('Too many file requests'));
        const request=++fileSequence,timer=setTimeout(()=>{files.delete(request);reject(Error('File request timed out'));},method==='syncNotes'?600000:method==='publishNote'?180000:30000);
        files.set(request,{resolve,reject,timer});parent.postMessage({market:token,file:true,request,method,name,content,options},parentOrigin);
      });
    }
    // Opaque origins require a classic Blob entry; dynamically imported modules
    // keep import.meta.url while relative fetches resolve to the original entry.
    function workerBootstrap(address,module){
      const resolve=value=>new URL(String(value),address).href,nativeFetch=self.fetch.bind(self),nativeImport=self.importScripts.bind(self);
      self.fetch=(value,options)=>nativeFetch(typeof value==='string'||value instanceof URL?resolve(value):value,options);
      self.importScripts=(...values)=>nativeImport(...values.map(resolve));
      if(module){
        const pending=[],hold=event=>{pending.push(event);event.stopImmediatePropagation();};self.addEventListener('message',hold);
        import(address).then(()=>{self.removeEventListener('message',hold);for(const event of pending)self.dispatchEvent(event);}).catch(error=>{setTimeout(()=>{throw error;});});
      }else self.importScripts(address);
    }
    if(window.Worker&&assetBase){
      const NativeWorker=window.Worker,allowed=new URL(assetBase,parentOrigin).href;
      window.Worker=class extends NativeWorker{
        constructor(address,options={}){
          const url=new URL(String(address),document.baseURI);
          if(url.origin!==location.origin&&url.href.startsWith(allowed)){
            const source='('+workerBootstrap.toString()+')('+JSON.stringify(url.href)+','+(options.type==='module')+');';
            const blob=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));super(blob,{...options,type:'classic'});setTimeout(()=>URL.revokeObjectURL(blob),30000);
          }else super(address,options);
        }
      };
    }
    window.BookStark={files:{read:name=>fileRequest('GET',name),write:async(name,value)=>{
      const content=typeof value==='string'?new TextEncoder().encode(value).buffer:value instanceof Blob?await value.arrayBuffer():value instanceof ArrayBuffer?value:value.buffer.slice(value.byteOffset,value.byteOffset+value.byteLength);
      return fileRequest('PUT',name,content);
    },list:(name='')=>fileRequest('list',name),stat:(name='')=>fileRequest('stat',name),exists:(name='')=>fileRequest('exists',name),
    mkdir:(name,options={})=>fileRequest('mkdir',name,undefined,{recursive:options.recursive===true}),
    remove:(name,options={})=>fileRequest('remove',name,undefined,{recursive:options.recursive===true}),
    rename:(name,to)=>fileRequest('rename',name,undefined,{to}),move:(name,to)=>fileRequest('move',name,undefined,{to}),
    copy:(name,to)=>fileRequest('copy',name,undefined,{to})},secrets:{get:name=>fileRequest('secret_get',name),set:(name,value)=>typeof value==='string'&&value.length<=1024*1024?fileRequest('secret_set',name,undefined,{value}):Promise.reject(Error('invalid_secret')),remove:name=>fileRequest('secret_remove',name)}};

    if(offlineVault){
      window.BookStark.secrets.getVaultSnapshot=()=>fileRequest('vault_read','vault-v1');
      window.BookStark.secrets.setVaultSnapshot=value=>fileRequest('vault_write','vault-v1',undefined,{value});
    }
    window.BookStark.syncNotes=(action,mode)=>fileRequest('syncNotes',action,undefined,{mode});
    if (cameraMode === 'live') window.BookStark.watchCamera = (onFrame, signal) => new Promise((resolve,reject) => {
      const {port1,port2} = new MessageChannel();
      let pixels;
      function close(error) {
        signal?.removeEventListener('abort',stop);
        port1.close();
        if (error) reject(new DOMException(error,error));
        else resolve();
      }
      function stop() {
        port1.postMessage('stop');
        close();
      }
      if (signal?.aborted) return close();
      signal?.addEventListener('abort',stop,{once:true});
      port1.onmessageerror = stop;
      port1.onmessage = ({data:{image,error}}) => {
        if (error) return close(error);
        try {
          if (image.data) {
            if (!pixels) {
              const canvas = document.createElement('canvas');
              canvas.width = image.width;
              canvas.height = image.height;
              pixels = canvas.getContext('2d');
            }
            pixels.putImageData(image,0,0);
          }
          onFrame(pixels?.canvas || image);
          if (!signal?.aborted) port1.postMessage('next');
        } catch (_) {
          port1.postMessage('stop');
          close('NotReadableError');
        } finally { image.close?.(); }
      };
      parent.postMessage({market:token,liveCamera:true},parentOrigin,[port2]);
    });
    window.BookStark.images={
      read:(key,preview=false)=>fileRequest('imageRead',key,undefined,{preview}),
      write:async(key,value)=>{
        const content=value instanceof Blob?await value.arrayBuffer():value instanceof ArrayBuffer?value:value.buffer.slice(value.byteOffset,value.byteOffset+value.byteLength);
        return fileRequest('imageWrite',key,content);
      }
    };
    window.BookStark.publishNote=id=>fileRequest('publishNote',id);
    window.BookStark.db={open(name){
      const call=options=>fileRequest('database',name,undefined,options);
      const batch=(rows,options={})=>call({op:'batch',rows,onlineOnly:!!options.onlineOnly});
      const get=async(bucket,id)=>(await call({op:'get',bucket,id})).rows[0]||null;
      const put=(bucket,value,version=0)=>batch([{bucket,id:value.id,version,value}]);
      return {batch,get,put,remove:(bucket,id,version)=>batch([{bucket,id,version,value:null}]),
        async update(bucket,id,patch){
          const row=await get(bucket,id);
          if(!row?.value)throw Error('not_found');
          return put(bucket,{...row.value,...patch,id},row.version);
        },
        query:(bucket,opts={})=>call({...opts,op:'query',bucket}),
        search:(bucket,search,opts={})=>call({...opts,op:'query',bucket,search}),
        changes:(after=0,limit=100)=>call({op:'changes',after,limit}),
        snapshot:(bucket='')=>call({op:'snapshot',bucket})};
    }};

    let socketSequence=0;
    const sockets=new Map();
    class ToolSocket extends EventTarget {
      constructor(id){super();this.id=id;this.readyState=0;this.binaryType='arraybuffer';this.bufferedAmount=0;this.pending=new Map();this.chain=Promise.resolve();this.closed=new Promise(resolve=>this.finish=resolve);}
      emit(type,event){this.dispatchEvent(event);if(typeof this['on'+type]==='function')this['on'+type](event);}
      async send(value){
        // Protocol clients can reuse their send buffers before the queued write runs.
        const view=value instanceof ArrayBuffer?new Uint8Array(value):ArrayBuffer.isView(value)?new Uint8Array(value.buffer,value.byteOffset,value.byteLength):null;
        if(view&&view.byteLength>1024*1024)throw new DOMException('Socket write exceeds 1 MiB','QuotaExceededError');
        const snapshot=view?.slice();
        const task=this.chain.then(async()=>{
          if(this.readyState!==1)throw Object.assign(Error('socket_closed'),{code:'socket_closed'});
          const bytes=snapshot??(typeof value==='string'?new TextEncoder().encode(value):value instanceof Blob?new Uint8Array(await value.arrayBuffer()):null);
          if(!bytes)throw TypeError('Expected string, Blob, ArrayBuffer or typed array');
          if(bytes.byteLength>1024*1024)throw new DOMException('Socket write exceeds 1 MiB','QuotaExceededError');
          this.bufferedAmount+=bytes.byteLength;
          try{for(let offset=0;offset<bytes.byteLength;offset+=65536){const data=bytes.slice(offset,offset+65536).buffer,request=++socketSequence;await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{this.pending.delete(request);reject(Error('socket_write_timeout'));},30000);this.pending.set(request,{resolve,reject,timer});parent.postMessage({market:token,socket:true,id:this.id,op:'send',request,data},parentOrigin);});}}
          finally{this.bufferedAmount-=bytes.byteLength;}
        });this.chain=task.catch(()=>{});return task;
      }
      close(){if(this.readyState>=2)return;this.readyState=2;parent.postMessage({market:token,socket:true,id:this.id,op:'close'},parentOrigin);}
      get readable(){if(!this.input)this.input=new ReadableStream({start:controller=>this.reader=controller,cancel:()=>this.close()},{highWaterMark:1024*1024,size:chunk=>chunk.byteLength});return this.input;}
      get writable(){if(!this.output)this.output=new WritableStream({write:data=>this.send(data),close:()=>this.close(),abort:()=>this.close()});return this.output;}
    }
    function finishSocket(socket,code,reason){
      if(socket.readyState===3)return;socket.readyState=3;clearTimeout(socket.timer);sockets.delete(socket.id);
      for(const job of socket.pending.values()){clearTimeout(job.timer);job.reject(Object.assign(Error(reason||'socket_closed'),{code:reason||'socket_closed'}));}socket.pending.clear();
      if(socket.reject){socket.reject(Object.assign(Error(reason||'connect_failed'),{code:reason||'connect_failed'}));socket.reject=null;}
      try{socket.reader?.close();}catch(_){}
      socket.finish({code,reason});socket.emit('close',new CloseEvent('close',{code,reason,wasClean:code===1000}));
    }
    window.addEventListener('message',event=>{
      const message=event.data;if(event.source!==parent||event.origin!==parentOrigin||message?.market!==token||message.socket!==true)return;
      const socket=sockets.get(message.id);if(!socket)return;
      if(message.op==='open'){clearTimeout(socket.timer);socket.readyState=1;socket.reject=null;socket.resolve(socket);socket.emit('open',new Event('open'));}
      else if(message.op==='data'&&message.data instanceof ArrayBuffer){
        if(socket.reader){if(socket.reader.desiredSize<0){socket.close();return;}socket.reader.enqueue(new Uint8Array(message.data));}
        const data=socket.binaryType==='blob'?new Blob([message.data]):message.data;socket.emit('message',new MessageEvent('message',{data}));
      }else if(message.op==='ack'){const job=socket.pending.get(message.request);if(!job)return;clearTimeout(job.timer);socket.pending.delete(message.request);if(message.error)job.reject(Object.assign(Error(message.error),{code:message.error}));else job.resolve();}
      else if(message.op==='error'){try{socket.emit('error',new Event('error'));}finally{finishSocket(socket,1011,message.error);}}
      else if(message.op==='close')finishSocket(socket,message.code||1000,message.reason||'');
    });
    window.BookStark.sockets={connect:(host,port)=>new Promise((resolve,reject)=>{
      if(typeof host==='object'&&host){port=host.port;host=host.host;}
      if(typeof host!=='string'||!Number.isInteger(port)||port<1||port>65535){reject(TypeError('Invalid TCP host or port'));return;}
      if(sockets.size>=8){reject(Error('socket_limit'));return;}
      const socket=new ToolSocket(++socketSequence);socket.resolve=resolve;socket.reject=reject;sockets.set(socket.id,socket);
      socket.timer=setTimeout(()=>{socket.close();finishSocket(socket,1011,'connect_timeout');},10000);
      parent.postMessage({market:token,socket:true,id:socket.id,op:'connect',host,port},parentOrigin);
    })};

    if(offlinePackage&&assetBase&&typeof window.fetch==='function'){
      const nativeFetch=window.fetch.bind(window),allowedAssetBase=new URL(assetBase,parentOrigin).href;
      let assetSeq=0;
      const assetPending=new Map();
      window.addEventListener('message',event=>{
        const msg=event.data;if(event.source!==parent||event.origin!==parentOrigin||!msg||msg.market!==token||!msg.assetReply)return;
        const job=assetPending.get(msg.request);if(!job)return;assetPending.delete(msg.request);clearTimeout(job.timer);
        if(msg.ok){
          job.resolve(new Response(msg.body||new ArrayBuffer(0),{status:msg.status||200,statusText:msg.statusText||'OK',headers:{'Content-Type':msg.contentType||'application/octet-stream'}}));
        }else{
          job.reject(new TypeError('offline_asset_miss'));
        }
      });
      window.fetch=function(input,init){
        try{
          const method=String((init&&init.method)||(input&&typeof input==='object'&&input.method)||'GET').toUpperCase();
          const rawUrl=typeof input==='string'||input instanceof URL?String(input):(input&&typeof input.url==='string'?input.url:'');
          if((method==='GET'||method==='HEAD')&&rawUrl){
            const resolved=new URL(rawUrl,document.baseURI);
            if(resolved.href.startsWith(allowedAssetBase)){
              return new Promise((resolve,reject)=>{
                const request=++assetSeq,timer=setTimeout(()=>{assetPending.delete(request);reject(new TypeError('offline_asset_timeout'));},15000);
                assetPending.set(request,{resolve,reject,timer});
                parent.postMessage({market:token,assetFetch:true,request,url:resolved.href},parentOrigin);
              }).catch(()=>nativeFetch(input,init));
            }
          }
        }catch(_){}
        return nativeFetch(input,init);
      };
    }
    let session=Object.create(null);
    Object.defineProperty(window,'sessionStorage',{value:{getItem:k=>session[String(k)]??null,setItem:(k,v)=>{session[String(k)]=String(v);},removeItem:k=>{delete session[String(k)];},clear:()=>{session=Object.create(null);},key:i=>Object.keys(session)[i]??null,get length(){return Object.keys(session).length;}}});
  }
 async function run(){
  try{
   meta=await store.snapshot(id,{cachedOnly:cachedShell});
   if(cachedShell&&document.body.dataset.localState==='locked')return;
   pendingWrites=await store.pendingCount?.(id,meta.revision,meta.instance)||0;
   updateIdentity(meta);
   if(meta.spatial?.template)pullRoot.dataset.room=meta.spatial.template;
   values=Object.assign(Object.create(null),meta.values||{});info.disabled=false;exportButton.disabled=false;clearDataButton.disabled=false;document.getElementById("toolRuntimeExportPackage").hidden=meta.distribution!=="files";
   newTab.hidden=!!window.BookStarkHost?.available;if(window.BookStarkClient)Promise.resolve(BookStarkClient.ready).then(ready=>{if(ready)newTab.hidden=true;}).catch(()=>{});
   frame=document.createElement('iframe');frame.title=meta.title;const isolated=!meta._offline&&!!runtime.url&&runtime.instance===meta.instance&&runtime.revision===meta.revision;
   if(!meta._offline&&runtime.url&&!isolated)throw Error('conflict');
   if(isolated&&new URL(runtime.url).origin===location.origin)throw Error('unsafe tool origin');
   frame.setAttribute('sandbox',permissionsUI.sandbox(meta.permissions,isolated));frame.setAttribute('allow',permissionsUI.allow(meta.permissions,isolated));frame.referrerPolicy='no-referrer';
   const token=typeof crypto.randomUUID==='function'
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
   const targetOrigin=isolated?runtime.origin:'*',json=value=>JSON.stringify(value).replace(/</g,'\\u003c'),assetPrefix='/api/tool-assets/'+meta.instance+'/';
   const doc=new DOMParser().parseFromString(meta.content.split(assetPrefix).join((meta.distribution==='files'&&isolated?runtime.origin:location.origin)+assetPrefix),'text/html');doc.querySelectorAll('base').forEach(el=>el.remove());
   // A room is still a normal installed tool. Only pass a display flag into
   // its existing sandbox; no credentials, DOM bridge or extra permissions.
   if(voxelView&&meta.spatial?.template)doc.documentElement.setAttribute('data-voxel','');
   const packageTool=meta.distribution==='files',assetRoot=packageTool&&isolated?runtime.origin+'/':location.origin+assetPrefix,policy=doc.createElement('meta');policy.httpEquiv='Content-Security-Policy';
   const cachedPackage=packageTool&&meta._offline;
   if(cachedPackage&&(!meta.asset_base?.startsWith(assetPrefix)||!/^\/api\/tool-assets\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\/$/.test(meta.asset_base)))throw Error('offline_unavailable');
   const network=permissionsUI.effective(meta.permissions).network?' http: https: ws: wss:':'',formAction=permissionsUI.effective(meta.permissions).network&&permissionsUI.effective(meta.permissions).forms?'http: https:':"'none'";
   policy.content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: "+assetRoot+network+"; style-src 'unsafe-inline' "+assetRoot+network+"; img-src data: blob: "+assetRoot+network+"; font-src data: "+assetRoot+network+"; media-src blob: data: "+assetRoot+network+"; connect-src "+assetRoot+network+"; form-action "+formAction+"; frame-src 'none'; object-src 'none'";
   doc.head.prepend(policy);
   if(!isolated){const base=doc.createElement('base');base.href=new URL(/^https?:\/\//.test(meta.source)?meta.source:'/market',location.origin).href;doc.head.prepend(base);}
   const blobUrls=[];window.addEventListener('pagehide',()=>{for(const u of blobUrls)try{URL.revokeObjectURL(u);}catch(_){}},{once:true});
   async function blobToDataURL(blob){
    return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result||''));r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});
   }
   async function inlineOfflineAssets(doc,baseHref){
    if(offlineCacheLimitation())return;
    const cache=await caches.open('bookstark-tools-v1');
    const resolveAsset=raw=>{
     if(!raw||raw.startsWith('data:')||raw.startsWith('blob:')||raw.startsWith('#'))return null;
     try{const u=new URL(raw,baseHref);return u.origin===location.origin&&u.pathname.startsWith(meta.asset_base)?u.href:null;}catch(_){return null;}
    };
    // 1. Inline stylesheets + embed url(...) fonts/images as data: URIs
    for(const link of Array.from(doc.querySelectorAll('link[rel="stylesheet"][href]'))){
     const href=resolveAsset(link.getAttribute('href'));if(!href)continue;
     const resp=await cache.match(href);if(!resp)continue;
     let css=await resp.text();
     const matches=Array.from(css.matchAll(/url\(\s*(['"]?)([^)'"\s]+)\1\s*\)/g));
     for(const m of matches){
      const sub=resolveAsset(new URL(m[2],href).href);if(!sub)continue;
      const subResp=await cache.match(sub);if(!subResp)continue;
      const dataUrl=await blobToDataURL(await subResp.blob());
      css=css.split(m[0]).join('url("'+dataUrl+'")');
     }
     const style=doc.createElement('style');style.textContent=css;link.replaceWith(style);
    }
    // 2. Inline <script src="..."> directly (opaque srcdoc iframes cannot always load parent-origin blob: URLs)
    // Preserve `defer` execution order by moving deferred non-module scripts to the end of <body>.
    const deferredInlineScripts=[];
    for(const el of Array.from(doc.querySelectorAll('script[src]'))){
     const href=resolveAsset(el.getAttribute('src'));if(!href)continue;
     const resp=await cache.match(href);if(!resp)continue;
     const code=(await resp.text()).replace(/<\/script/gi,'<\\/script');
     const inline=doc.createElement('script');
     if(el.type)inline.type=el.type;
     inline.textContent=code;
     const isDeferred=el.hasAttribute('defer')&&String(el.type||'').toLowerCase()!=='module';
     if(isDeferred&&doc.body){
      el.remove();
      deferredInlineScripts.push(inline);
     }else{
      el.replaceWith(inline);
     }
    }
    for(const inline of deferredInlineScripts)doc.body.appendChild(inline);
    // 3. Rewrite <img src="..."> to data: URIs
    for(const img of Array.from(doc.querySelectorAll('img[src]'))){
     const href=resolveAsset(img.getAttribute('src'));if(!href)continue;
     const resp=await cache.match(href);if(!resp)continue;
     img.setAttribute('src',await blobToDataURL(await resp.blob()));
    }
   }
   if(packageTool&&!isolated){doc.querySelectorAll('base').forEach(el=>el.remove());const base=doc.createElement('base');const baseHref=new URL('./',new URL(meta.entry||'index.html',location.origin+meta.asset_base)).href;base.href=baseHref;doc.head.prepend(base);if(meta._offline)await inlineOfflineAssets(doc,baseHref);}
   // Keep existing still-photo tools on their original contract. Live input
   // also requires an explicit opt-in in the installed entry document.
   const cameraMode = !isolated && meta.permissions?.camera === true
    ? (doc.head.querySelector('meta[name="bookstark-camera"][content="live"]') ? 'live' : 'photo') : null;
   const script=doc.createElement('script');script.textContent='('+storageBootstrap.toString()+')('+json(meta.values||{})+','+json(token)+','+json(location.origin)+','+json(location.origin+meta.asset_base)+','+json(Boolean(meta._offline&&packageTool))+','+json(cameraMode)+','+json(meta.offline_vault===true)+');';doc.head.insertBefore(script,policy.nextSibling);
   const sockets=new Map(),closeSockets=()=>{for(const record of sockets.values()){clearTimeout(record.timer);record.ws.close();}sockets.clear();};activeCloseSockets=closeSockets;
   window.addEventListener('pagehide',closeSockets,{once:true});
   window.addEventListener('message',event=>{
    const item=event.data;if(stale||event.source!==frame.contentWindow||event.origin!==(isolated?runtime.origin:'null')||!item)return;
    if(isolated&&item.toolFrame===runtime.nonce&&item.ready===true){frame.contentWindow.postMessage({toolFrame:runtime.nonce,html:'<!doctype html>'+doc.documentElement.outerHTML},runtime.origin);return;}
    if(item.market!==token)return;
    if (cameraMode && event.ports.length === 1) {
     if (item.takePhoto === true) return requestCamera(event.ports[0], false);
     if (cameraMode === 'live' && item.liveCamera === true) return requestCamera(event.ports[0], true);
    }
    if(item.assetFetch===true&&typeof item.url==='string'&&Number.isSafeInteger(item.request)){
     const reply=(payload,transfer)=>frame.contentWindow?.postMessage({market:token,assetReply:true,request:item.request,...payload},targetOrigin,transfer);
     (async()=>{
      try{
       if(offlineCacheLimitation()||!cachedPackage){reply({ok:false});return;}
       const u=new URL(item.url);
       if(u.origin!==location.origin||!u.pathname.startsWith(meta.asset_base)){reply({ok:false});return;}
       const cache=await caches.open('bookstark-tools-v1');
       const resp=await cache.match(u.href);
       if(!resp){reply({ok:false});return;}
       const body=await resp.arrayBuffer();
       reply({ok:true,status:resp.status,statusText:resp.statusText,contentType:resp.headers.get('Content-Type')||'application/octet-stream',body},[body]);
      }catch(_){reply({ok:false});}
     })();
     return;
    }
    if(item.op==='runtime-ready'){completeLoading();return;}
    if(item.op==='tool-activity'){bar.dismiss();return;}
    if(item.op==='tool-appearance'){
     pullRoot.toggleAttribute('data-voxel',!!meta.spatial?.template&&item.key===true);
     pullRoot.dataset.tone=item.value==='dark'||item.value==='light'?item.value:'';
     return;
    }
    if(item.op==='exit-fullscreen'){if(isFullscreen())leaveFullscreen();else bar.dismiss();return;}
    if(item.op==='resource-error'){if(loadPhase==='loading'||loadPhase==='slow')showState(meta._offline&&packageTool&&offlineCacheLimitation()||'run_resource_failed');return;}
    if(item.socket===true){
     if(!Number.isSafeInteger(item.id)||item.id<1)return;
     const reply=value=>frame.contentWindow?.postMessage({market:token,socket:true,id:item.id,...value},targetOrigin);
     if(!meta.permissions?.socket_tcp){reply({op:'error',error:'permission_denied'});return;}
     if(item.op==='connect'){
      if(sockets.has(item.id)||sockets.size>=8){reply({op:'error',error:'socket_limit'});return;}
      if(typeof item.host!=='string'||item.host.length>253||!Number.isInteger(item.port)||item.port<1||item.port>65535){reply({op:'error',error:'invalid_socket_target'});return;}
      if(!runtime.socket_proxy){reply({op:'error',error:'socket_proxy_disabled'});return;}
      const url=new URL('/api/tool-installs/'+id+'/socket',location.origin);url.protocol=location.protocol==='https:'?'wss:':'ws:';url.search=new URLSearchParams({revision:meta.revision,instance:meta.instance,host:item.host,port:String(item.port)});
      const ws=new WebSocket(url),record={ws,opened:false};ws.binaryType='arraybuffer';sockets.set(item.id,record);
      record.timer=setTimeout(()=>{reply({op:'error',error:'connect_timeout'});ws.close();},8000);
      ws.onmessage=event=>{if(!record.opened){let hello;try{hello=JSON.parse(event.data);}catch(_){}if(!hello?.connected){ws.close();return;}record.opened=true;clearTimeout(record.timer);reply({op:'open'});return;}if(event.data instanceof ArrayBuffer)reply({op:'data',data:event.data});};
      ws.onerror=()=>reply({op:'error',error:'connect_failed'});
      ws.onclose=event=>{clearTimeout(record.timer);sockets.delete(item.id);reply({op:'close',code:event.code,reason:event.reason||(!record.opened?'connect_failed':'')});};
     }else {
      const record=sockets.get(item.id);if(!record){reply({op:'error',error:'socket_closed'});return;}
      if(item.op==='close'){record.ws.close();return;}
      if(item.op==='send'&&Number.isSafeInteger(item.request)&&item.data instanceof ArrayBuffer&&item.data.byteLength<=65536){
       if((record.queued||0)>=16){reply({op:'ack',request:item.request,error:'socket_backpressure'});return;}
       record.queued=(record.queued||0)+1;
       const transmit=async()=>{const deadline=Date.now()+10000;while(record.ws.bufferedAmount>256*1024){if(record.ws.readyState!==WebSocket.OPEN||Date.now()>deadline)throw Error('socket_backpressure');await new Promise(resolve=>setTimeout(resolve,20));}if(record.ws.readyState!==WebSocket.OPEN)throw Error('socket_closed');record.ws.send(item.data);reply({op:'ack',request:item.request});};
       record.queue=(record.queue||Promise.resolve()).then(transmit).catch(error=>{reply({op:'ack',request:item.request,error:error.message});record.ws.close();}).finally(()=>record.queued--);
      }
     }
     return;
    }
    if(item.file===true){
     const requirements={imageRead:[true,false],imageWrite:[true,true],syncNotes:[true,true],publishNote:[true,true],database:[true,item.options?.op==='batch'],GET:[true,false],PUT:[false,true],list:[true,false],stat:[true,false],exists:[true,false],mkdir:[false,true],remove:[false,true],rename:[false,true],move:[false,true],copy:[true,true],vault_read:[true,false],vault_write:[true,true],secret_get:[true,false],secret_set:[false,true],secret_remove:[false,true]},required=Object.hasOwn(requirements,item.method)?requirements[item.method]:null;
     if(!required||typeof item.name!=='string'||item.name.length>2048||!Number.isSafeInteger(item.request)||(['PUT','imageWrite'].includes(item.method)&&!(item.content instanceof ArrayBuffer)))return;
     const reply=value=>frame.contentWindow?.postMessage({market:token,fileReply:true,request:item.request,...value},targetOrigin);
     if(required[0]&&!meta.permissions?.read_files||required[1]&&!meta.permissions?.save_files){reply({error:'permission_denied'});return;}
     const vaultRequest=item.method==='vault_read'||item.method==='vault_write';
     if(vaultRequest&&(!meta.offline_vault||item.name!=='vault-v1')){reply({error:'permission_denied'});return;}
     if(meta.offline_vault&&required[1]&&(!vaultWritable||navigator.onLine===false)){
      reply({error:'secret_online_required'});return;
     }
     if(required[1])pendingFiles++;
     const options=item.options||{},operation={op:item.method,path:item.name,to:options.to,recursive:options.recursive===true,value:options.value};
     const task=vaultRequest?store.vaultSnapshot(id,meta.revision,meta.instance,operation).then(result=>{
       if(result?.offline)showVaultOffline();
       else if(item.method==='vault_read'){vaultOffline=false;vaultWritable=navigator.onLine!==false;}
       return {result};
     }):item.method==='imageRead'?store.file(id,meta.revision,meta.instance,'GET',item.name,undefined,options.preview===true?'preview':'image').then(content=>({content})):
       item.method==='imageWrite'?store.file(id,meta.revision,meta.instance,'PUT',item.name,item.content,'image').then(result=>({result})):
       item.method==='syncNotes'?BookStarkSync.run(meta,item.name,options.mode).then(result=>({result})):
       item.method==='publishNote'?Promise.resolve().then(()=>BookStarkTransfer.publish(BookStarkTransfer.context(meta),item.name)).then(result=>({result})):
       item.method==='database'&&item.name.startsWith('host_')?Promise.reject(Error('reserved_database')):
       item.method==='database'?store.database(id,meta.revision,meta.instance,item.name,options).then(result=>({result})):['GET','PUT'].includes(item.method)?store.file(id,meta.revision,meta.instance,item.method,item.name,item.content,'file',meta.offline_vault===true).then(content=>content?.offlineQueued?{result:content}:{content}):store.fileOperation(id,meta.revision,meta.instance,operation).then(result=>({result}));
     task.then(reply).catch(error=>{
      if(vaultRequest)vaultWritable=false;
      if(error.code==='secret_online_required'){
       reply({error:'secret_online_required'});
       notify(ToolMarketUI.text('凭据仅支持在线操作，请联网后重试','Credentials require a connection. Retry online.'),'warning','unavailable');
       return;
      }
      reply({error:error.message||'storage'});
     }).finally(()=>{if(required[1])pendingFiles--;settled();});
     return;
    }
    if(!['set','remove','clear'].includes(item.op)||(item.op!=='clear'&&typeof item.key!=='string')||(item.op==='set'&&typeof item.value!=='string'))return;
    if(item.op==='set')values[item.key]=item.value;else if(item.op==='remove')delete values[item.key];else Object.keys(values).forEach(key=>delete values[key]);
    const last=operations.length-1;if(last>=(draining?1:0)&&item.op!=='clear'&&operations[last].op!=='clear'&&operations[last].key===item.key)operations[last]=item;else operations.push(item);
    if(operations.length>500){frame.remove();banner.hidden=false;failed=true;showState('failed');return;}
    if(!failed)drain();
   });
   frame.addEventListener('error',()=>showState('run_resource_failed'),{once:true});
   if(isolated)frame.src=runtime.url;else frame.srcdoc='<!doctype html>'+doc.documentElement.outerHTML;host.append(frame);
   const syncFrameSize=()=>{const h=host.clientHeight,w=host.clientWidth;if(h>0){frame.style.setProperty('height',h+'px','important');frame.style.setProperty('max-height',h+'px','important');}if(w>0){frame.style.setProperty('width',w+'px','important');}};
   const syncViewportShell=()=>{
    const vv=window.visualViewport;
    if(vv&&vv.height>0&&(!vv.scale||vv.scale<=1.05)){
     const kbOpen=window.innerHeight-vv.height>=80;
     document.body.classList.toggle('tool-runtime-kb-open',kbOpen);
     if(kbOpen||vv.offsetTop>0){
      document.body.style.top=Math.max(0,Math.round(vv.offsetTop))+'px';
      document.body.style.height=Math.round(vv.height)+'px';
      document.body.style.bottom='auto';
     }else{
      document.body.style.top='';
      document.body.style.height='';
      document.body.style.bottom='';
     }
    }else{
     document.body.classList.remove('tool-runtime-kb-open');
     document.body.style.top='';
     document.body.style.height='';
     document.body.style.bottom='';
    }
    syncFrameSize();
   };
   syncViewportShell();
   if(typeof ResizeObserver!=='undefined')new ResizeObserver(syncFrameSize).observe(host);
   window.addEventListener('resize',syncViewportShell);
   if(window.visualViewport){
    window.visualViewport.addEventListener('resize',syncViewportShell);
    window.visualViewport.addEventListener('scroll',syncViewportShell);
   }
   if(!cachedShell&&meta.permissions?.socket_tcp&&!runtime.socket_proxy){
    const note=document.getElementById('toolRuntimeCapabilities');
    note.textContent=U.text('此服务器未开启工具 TCP 代理。','The tool TCP proxy is disabled on this server.');
    note.hidden=false;
   }
   if(meta.offline_vault){
    const local=window.BookStarkLocal;
    const revoke=()=>{
     if(stale)return;
     stale=true;vaultWritable=false;frame.remove();showState('stale');
    };
    const verify=async()=>{
     if(stale||document.hidden||!local)return;
     try{
      const member=await local.ready;
      const account=await local.read(true);
      if(!account||account.auth||account.member_id!==member||document.body.dataset.marketWorkspace!=='member-'+member)return revoke();
      if(!document.hidden&&!stale)frame.style.removeProperty('visibility');
     }catch(_){revoke();}
    };
    window.addEventListener('bs:local-change',event=>{
     if(['locked','auth'].includes(event.detail?.state))revoke();
     else if(event.detail?.state==='account')verify();
    });
    window.addEventListener('bs:vault-clear',revoke);
    window.addEventListener('tool-market-changed',({detail})=>{
     if(detail&&Number(detail.id)===id&&['remove','install','clear'].includes(detail.action))revoke();
    });
    window.addEventListener('pagehide',()=>{frame.style.visibility='hidden';});
    window.addEventListener('pageshow',event=>{if(event.persisted)verify();});
    document.addEventListener('visibilitychange',()=>{
     if(document.hidden)frame.style.visibility='hidden';
     else verify();
    });
   }
   window.addEventListener('tool-offline-queue-changed',async({detail})=>{
    if(!detail||(detail.toolId&&detail.toolId!==id))return;
    const count=await store.pendingCount(id,meta.revision,meta.instance);
    const previous=pendingWrites;
    pendingWrites=count;
    if(count&&!previous)queuedNotice();
    if(previous&&!count&&detail.synced>0)notify(U.text('更改已同步','Changes synced'),'success','synced');
   });
   window.addEventListener('offline',()=>{
    if(meta.offline_vault){showVaultOffline();return;}
    notify(U.text('网络已断开，可继续使用当前工具','Offline. You can keep using this tool.'),'info','offline');
   });
   window.addEventListener('online',async()=>{
    meta._offline=false;
    if(!pendingWrites){
     if(!meta.offline_vault)notify(U.text('网络已恢复','Back online'),'success','online');
     return;
    }
    await store.flushOfflineQueue(id).catch(()=>{});
    if(await store.pendingCount(id,meta.revision,meta.instance)){
     notify(U.text('更改仍在本机，稍后再试同步','Changes are still on this device. Retry sync later.'),'warning','unavailable');
    }
   });
   if(!meta._offline&&!offlineCacheLimitation()&&store.warmToolAssets)store.warmToolAssets(meta);
   const check=async()=>{if(stale||navigator.onLine===false||meta._offline)return;try{const current=await store.get('tools',id);if(!current||current.revision!==meta.revision||current.instance!==meta.instance){stale=true;cancelCamera?.();closeSockets();frame.remove();showState('stale');}}catch(_){}};
   window.addEventListener('tool-market-changed',check);const timer=setInterval(()=>{if(!document.hidden&&navigator.onLine!==false)check();},15000);window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
   if(!meta._offline)store.patch(id,{used:Date.now()}).catch(()=>{});
  }catch(error){
   showState(error.message==='not_found'?'not_installed':'failed');
   if(error.message==='offline_unavailable')message.textContent=U.text('本机没有这个工具的缓存，请联网后打开一次。','No cached copy of this tool. Open it once while online.');
  }
 }
 run();
})();
