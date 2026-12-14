(function () {
  'use strict';
  const workspace=document.body.dataset.marketWorkspace||'guest';
  const authenticated=workspace!=='guest';
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('bookstark-market-'+workspace):null;
  const DB_NAME='bookstark-tool-offline-v1',DB_VERSION=1;
  const usagePrefix='bookstark:tool-usage:'+workspace+':';
  const temporaryUsage=new Map();

  function readUsage(id,field){
    const key=usagePrefix+id+':'+field;
    if(temporaryUsage.has(key))return temporaryUsage.get(key);
    try{return localStorage.getItem(key);}catch(_){return null;}
  }

  function writeUsage(id,field,value){
    const key=usagePrefix+id+':'+field;
    try{
      if(value===null)localStorage.removeItem(key);
      else localStorage.setItem(key,value);
      temporaryUsage.delete(key);
    }catch(_){temporaryUsage.set(key,value);}
  }

  function toolUsage(id){
    const opened=Number(readUsage(id,'opened'));
    return {
      pinned:readUsage(id,'pin')==='1',
      opened:opened>0&&opened<=8.64e15?opened:0
    };
  }

  function setPinned(id,pinned){writeUsage(id,'pin',pinned?'1':null);}
  function markOpened(id){writeUsage(id,'opened',String(Date.now()));}
  window.addEventListener('storage',event=>{
    if(event.key===null||event.key.startsWith(usagePrefix)){
      window.dispatchEvent(new Event('tool-usage-changed'));
    }
  });

  function announce(){window.dispatchEvent(new Event('tool-market-changed'));if(channel)channel.postMessage('changed');}
  if(channel)channel.onmessage=()=>window.dispatchEvent(new Event('tool-market-changed'));

  function isNetworkFailure(err){
    if(!err)return false;
    if(err.httpStatus)return false;
    if(err.name==='TypeError')return true;
    if(err.name==='AbortError'&&navigator.onLine===false)return true;
    return navigator.onLine===false&&!err.code;
  }

  let dbPromise=null;
  let dbInstance=null;
  function closeDB(){
    if(dbInstance){try{dbInstance.close();}catch(_){}dbInstance=null;}
    dbPromise=null;
  }
  try{
    if(typeof BroadcastChannel==='function'){
      const idbCloseCh=new BroadcastChannel('bookstark-idb-close');
      idbCloseCh.onmessage=ev=>{if(ev&&ev.data&&(ev.data.db===DB_NAME||ev.data.db==='*'))closeDB();};
    }
  }catch(_){}
  function openDB(){
    if(typeof indexedDB==='undefined')return Promise.resolve(null);
    if(dbPromise)return dbPromise;
    dbPromise=new Promise(resolve=>{
      try{
        const req=indexedDB.open(DB_NAME,DB_VERSION);
        req.onupgradeneeded=e=>{
          const db=e.target.result;
          if(!db.objectStoreNames.contains('lists'))db.createObjectStore('lists',{keyPath:'workspace'});
          if(!db.objectStoreNames.contains('runtimes'))db.createObjectStore('runtimes',{keyPath:'key'});
          if(!db.objectStoreNames.contains('resources'))db.createObjectStore('resources',{keyPath:'key'});
          if(!db.objectStoreNames.contains('queue'))db.createObjectStore('queue',{keyPath:'seq',autoIncrement:true});
        };
        req.onsuccess=e=>{
          const db=e.target.result;
          dbInstance=db;
          db.onversionchange=()=>{closeDB();};
          db.onclose=()=>{if(dbInstance===db){dbInstance=null;dbPromise=null;}};
          resolve(db);
        };
        req.onerror=()=>{dbPromise=null;dbInstance=null;resolve(null);};
      }catch(_){dbPromise=null;dbInstance=null;resolve(null);}
    });
    return dbPromise;
  }

  function idbGet(storeName,key){
    return openDB().then(db=>!db?null:new Promise(resolve=>{
      try{
        const tx=db.transaction(storeName,'readonly'),req=tx.objectStore(storeName).get(key);
        req.onsuccess=()=>resolve(req.result??null);
        req.onerror=()=>resolve(null);
      }catch(_){resolve(null);}
    }));
  }

  function idbPut(storeName,value){
    return openDB().then(db=>!db?undefined:new Promise(resolve=>{
      try{
        const tx=db.transaction(storeName,'readwrite');
        tx.objectStore(storeName).put(value);
        tx.oncomplete=()=>resolve();
        tx.onerror=()=>resolve();
      }catch(_){resolve();}
    }));
  }

  function idbDelete(storeName,key){
    return openDB().then(db=>!db?undefined:new Promise(resolve=>{
      try{
        const tx=db.transaction(storeName,'readwrite');
        tx.objectStore(storeName).delete(key);
        tx.oncomplete=()=>resolve();
        tx.onerror=()=>resolve();
      }catch(_){resolve();}
    }));
  }

  function idbGetAll(storeName){
    return openDB().then(db=>!db?[]:new Promise(resolve=>{
      try{
        const tx=db.transaction(storeName,'readonly'),req=tx.objectStore(storeName).getAll();
        req.onsuccess=()=>resolve(req.result||[]);
        req.onerror=()=>resolve([]);
      }catch(_){resolve([]);}
    }));
  }

  function idbAdd(storeName,value){
    return openDB().then(db=>!db?undefined:new Promise(resolve=>{
      try{
        const tx=db.transaction(storeName,'readwrite');
        tx.objectStore(storeName).add(value);
        tx.oncomplete=()=>resolve();
        tx.onerror=()=>resolve();
      }catch(_){resolve();}
    }));
  }

  const runtimeKey=id=>workspace+':'+String(id);
  const resourceKey=(id,kind,name)=>workspace+':'+String(id)+':'+kind+':'+String(name||'');

  const installProgressType='application/x-ndjson';

  async function readInstallProgress(response,onProgress){
    const reader=response.body.getReader(),decoder=new TextDecoder();
    let pending='';
    try{
      for(;;){
        const {done,value}=await reader.read();
        if(done)throw Error('install_interrupted');
        pending+=decoder.decode(value,{stream:true});
        const lines=pending.split('\n');
        pending=lines.pop();
        for(const line of lines){
          if(!line.trim())continue;
          const event=JSON.parse(line);
          if(event.stage==='done')return;
          if(event.stage==='error')throw Error(event.error||'storage');
          onProgress(event);
        }
      }
    }finally{reader.releaseLock();}
  }

  async function request(path,method='GET',body,headers,onProgress){
    if(!authenticated)throw Error('login');
    if(navigator.onLine===false)throw new TypeError('offline');
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),150000);
    try{
      const options={method,cache:'no-store',signal:controller.signal,headers};
      if(body!==undefined){options.headers={...headers,'Content-Type':'application/json'};options.body=JSON.stringify(body);}
      const response=await fetchWithCurrentCSRF('/api/tool-installs'+path,options);
      if(!response.ok){
        const error=await response.json().catch(()=>({}));
        const err=Error(response.status===401?'login':error.error||'storage');
        err.httpStatus=response.status;
        throw err;
      }
      if(onProgress&&response.headers.get('Content-Type')?.split(';')[0]===installProgressType){
        return await readInstallProgress(response,onProgress);
      }
      return await response.json();
    }finally{clearTimeout(timer);}
  }

  function applyValueOp(values,op,key,value){
    const next=Object.assign(Object.create(null),values||{});
    if(op==='set')next[key]=value;
    else if(op==='remove')delete next[key];
    else if(op==='clear')Object.keys(next).forEach(k=>delete next[k]);
    return next;
  }

  async function updateCachedRuntimeValues(id,op,key,value){
    const rec=await idbGet('runtimes',runtimeKey(id));
    if(!rec||!rec.data)return;
    rec.data.values=applyValueOp(rec.data.values,op,key,value);
    rec.updatedAt=Date.now();
    await idbPut('runtimes',rec);
  }

  async function pendingCount(toolId){
    const all=await idbGetAll('queue');
    return all.filter(item=>item.workspace===workspace&&(toolId==null||String(item.toolId)===String(toolId))).length;
  }

  function notifyOfflineQueue(toolId,count,synced){
    window.dispatchEvent(new CustomEvent('tool-offline-queue-changed',{detail:{toolId:Number(toolId),pending:count,synced:Number(synced||0)}}));
  }

  async function enqueueOp(item){
    await idbAdd('queue',Object.assign({workspace,ts:Date.now()},item));
    const count=await pendingCount(item.toolId);
    notifyOfflineQueue(item.toolId,count,0);
    return count;
  }

  async function sendFileDirect(id,revision,instance,method,name,content){
    if(navigator.onLine===false)throw new TypeError('offline');
    const url='/api/tool-installs/'+id+'/files/'+name.split('/').map(encodeURIComponent).join('/');
    const options={method,cache:'no-store',headers:{'X-Tool-Revision':revision,'X-Tool-Instance':instance}};
    if(method==='PUT'){options.headers['Content-Type']='application/octet-stream';options.body=content;}
    const response=await fetchWithCurrentCSRF(url,options);
    if(!response.ok){
      const body=await response.json().catch(()=>({}));
      const err=Error(body.error||'storage');
      err.httpStatus=response.status;
      throw err;
    }
    return method==='GET'?response.arrayBuffer():undefined;
  }

  async function sendFileOpDirect(id,revision,instance,operation){
    if(navigator.onLine===false)throw new TypeError('offline');
    const response=await fetchWithCurrentCSRF('/api/tool-installs/'+id+'/files',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Tool-Revision':revision,'X-Tool-Instance':instance},body:JSON.stringify(operation)});
    const data=await response.json().catch(()=>({}));
    if(!response.ok){
      const err=Error(data.error||'storage');
      err.httpStatus=response.status;
      throw err;
    }
    return data.result;
  }

  let flushPromise=null;
  async function flushOfflineQueueUnlocked(targetToolId){
    if(!authenticated||navigator.onLine===false)return 0;
    let synced=0;
    const all=await idbGetAll('queue');
    const items=all
      .filter(item=>item.workspace===workspace&&(targetToolId==null||String(item.toolId)===String(targetToolId)))
      .sort((a,b)=>a.seq-b.seq);
    if(!items.length)return 0;

    const latestMeta=new Map();
    async function resolveTarget(item){
      if(latestMeta.has(item.toolId))return latestMeta.get(item.toolId);
      let rev=item.revision,inst=item.instance;
      try{
        const live=await request('/'+item.toolId);
        if(live&&live.revision&&live.instance){rev=live.revision;inst=live.instance;}
      }catch(_){}
      const pair={revision:rev,instance:inst};
      latestMeta.set(item.toolId,pair);
      return pair;
    }

    for(const item of items){
      try{
        const target=await resolveTarget(item);
        if(item.kind==='data'){
          await request('/'+item.toolId+'/data','POST',{revision:target.revision,instance:target.instance,op:item.op,key:item.key,value:item.value});
        }else if(item.kind==='file_put'){
          await sendFileDirect(item.toolId,target.revision,target.instance,'PUT',item.name,item.content);
        }else if(item.kind==='file_op'){
          await sendFileOpDirect(item.toolId,target.revision,target.instance,item.operation);
        }
        await idbDelete('queue',item.seq);
        synced++;
      }catch(err){
        if(isNetworkFailure(err))break;
        // Drop permanent 4xx errors (except 401/409 which may recover after re-auth/reload)
        if(err.httpStatus&&err.httpStatus>=400&&err.httpStatus<500&&err.httpStatus!==401&&err.httpStatus!==409){
          await idbDelete('queue',item.seq);
        }else{
          break;
        }
      }
    }
    if(synced>0){
      const remaining=await pendingCount(targetToolId);
      notifyOfflineQueue(targetToolId??0,remaining,synced);
    }
    return synced;
  }

  async function flushOfflineQueue(targetToolId){
    if(!authenticated||navigator.onLine===false)return 0;
    if(navigator.locks&&typeof navigator.locks.request==='function'){
      return navigator.locks.request('bookstark-tool-offline-flush:'+workspace,()=>flushOfflineQueueUnlocked(targetToolId));
    }
    if(flushPromise)return flushPromise;
    flushPromise=flushOfflineQueueUnlocked(targetToolId).finally(()=>{flushPromise=null;});
    return flushPromise;
  }

  async function applyPendingDataOps(id,values){
    let next=Object.assign(Object.create(null),values||{});
    const allQ=await idbGetAll('queue');
    allQ
      .filter(q=>q.workspace===workspace&&String(q.toolId)===String(id)&&q.kind==='data')
      .sort((a,b)=>a.seq-b.seq)
      .forEach(q=>{next=applyValueOp(next,q.op,q.key,q.value);});
    return next;
  }

  function normalizeRelPath(name){
    return String(name||'').replace(/^\/+|\/+$/g,'');
  }

  async function syncCachedFileWrite(id,name,size){
    const clean=normalizeRelPath(name);
    if(!clean)return;
    const nowIso=new Date().toISOString();
    const parts=clean.split('/');
    const baseName=parts[parts.length-1];
    const parentDir=parts.slice(0,-1).join('/');
    const fileInfo={name:baseName,path:clean,is_directory:false,size:Number(size||0),mime_type:'application/octet-stream',modified:nowIso};
    await idbPut('resources',{key:resourceKey(id,'exists',clean),workspace,toolId:Number(id),kind:'exists',name:clean,value:true,updatedAt:Date.now()});
    await idbPut('resources',{key:resourceKey(id,'stat',clean),workspace,toolId:Number(id),kind:'stat',name:clean,value:fileInfo,updatedAt:Date.now()});
    // Mark ancestor directories as existing and keep cached directory listings coherent
    let dirPrefix='';
    for(let i=0;i<parts.length-1;i++){
      const prevDir=dirPrefix;
      dirPrefix=dirPrefix?dirPrefix+'/'+parts[i]:parts[i];
      await idbPut('resources',{key:resourceKey(id,'exists',dirPrefix),workspace,toolId:Number(id),kind:'exists',name:dirPrefix,value:true,updatedAt:Date.now()});
      const cachedParentList=await idbGet('resources',resourceKey(id,'list',prevDir));
      if(cachedParentList&&Array.isArray(cachedParentList.value)){
        const filtered=cachedParentList.value.filter(entry=>entry&&entry.path!==dirPrefix);
        filtered.push({name:parts[i],path:dirPrefix,is_directory:true,size:0,modified:nowIso});
        await idbPut('resources',{key:resourceKey(id,'list',prevDir),workspace,toolId:Number(id),kind:'list',name:prevDir,value:filtered,updatedAt:Date.now()});
      }
    }
    const cachedList=await idbGet('resources',resourceKey(id,'list',parentDir));
    if(cachedList&&Array.isArray(cachedList.value)){
      const filtered=cachedList.value.filter(entry=>entry&&entry.path!==clean);
      filtered.push(fileInfo);
      await idbPut('resources',{key:resourceKey(id,'list',parentDir),workspace,toolId:Number(id),kind:'list',name:parentDir,value:filtered,updatedAt:Date.now()});
    }
  }

  async function invalidateToolFileMeta(id){
    const all=await idbGetAll('resources');
    for(const item of all){
      if(item&&item.workspace===workspace&&String(item.toolId)===String(id)&&item.kind!=='secret'){
        await idbDelete('resources',item.key);
      }
    }
  }

  async function list(){
    if(!authenticated)return [];
    try{
      const tools=(await request('')).tools||[];
      await idbPut('lists',{workspace,tools,updatedAt:Date.now()});
      return tools;
    }catch(err){
      if(!isNetworkFailure(err))throw err;
      const cached=await idbGet('lists',workspace);
      if(cached&&Array.isArray(cached.tools))return cached.tools;
      throw err;
    }
  }

  async function get(name,id){
    try{
      return await request('/'+id+(name==='packages'?'?part=package':name==='data'?'?part=data':''));
    }catch(error){
      if(error.message==='not_found')return undefined;
      if(isNetworkFailure(error)){
        const cached=await idbGet('runtimes',runtimeKey(id));
        if(cached&&cached.data)return cached.data;
      }
      throw error;
    }
  }

  async function snapshot(id){
    if(navigator.onLine!==false){
      try{await flushOfflineQueue(id);}catch(_){}
    }
    const cached=(await idbGet('runtimes',runtimeKey(id)))?.data;
    try{
      const path='/'+id+'?part=runtime';
      const hint=typeof cached?.content==='string'&&cached.revision&&cached.asset_base
        ?{'X-BookStark-Tool-Content':cached.revision+' '+cached.asset_base}:undefined;
      let data=await request(path,'GET',undefined,hint);
      if(data.content_unchanged){
        if(hint&&data.instance===cached.instance&&data.revision===cached.revision&&data.asset_base===cached.asset_base){
          data.content=cached.content;
          delete data.content_unchanged;
        }else{
          data=await request(path);
        }
      }
      data.content=data.content??'';
      // Preserve any still-unsynced local data ops if flushOfflineQueue could not drain them.
      data.values=await applyPendingDataOps(id,data.values);
      await idbPut('runtimes',{key:runtimeKey(id),workspace,toolId:Number(id),data,updatedAt:Date.now()});
      return data;
    }catch(err){
      if(!isNetworkFailure(err))throw err;
      if(cached){
        const copy=Object.assign({},cached,{_offline:true,values:await applyPendingDataOps(id,cached.values)});
        return copy;
      }
      throw err;
    }
  }

  async function install(pkg,expected,instance,onProgress){
    const stream=typeof onProgress==='function'&&typeof ReadableStream!=='undefined'&&typeof ReadableStream.prototype.getReader==='function';
    await request('/'+pkg.id,'PUT',{revision:pkg.revision,hash:pkg.hash||'',expected:expected||'',instance:instance||''},
      stream?{Accept:installProgressType}:undefined,stream?onProgress:undefined);
    announce();
  }

  async function remove(id,revision,instance,keep_data=false){
    await request('/'+id,'DELETE',{revision,instance,keep_data});
    await idbDelete('runtimes',runtimeKey(id));
    const resources=await idbGetAll('resources');
    for(const item of resources){
      if(item&&item.workspace===workspace&&String(item.toolId)===String(id)){
        await idbDelete('resources',item.key);
      }
    }
    const queue=await idbGetAll('queue');
    for(const item of queue){
      if(item&&item.workspace===workspace&&String(item.toolId)===String(id)){
        await idbDelete('queue',item.seq);
      }
    }
    const cachedList=await idbGet('lists',workspace);
    if(cachedList&&Array.isArray(cachedList.tools)){
      await idbPut('lists',{workspace,tools:cachedList.tools.filter(t=>String(t.id)!==String(id)),updatedAt:Date.now()});
    }
    if(instance&&typeof caches!=='undefined'){
      try{
        const cache=await caches.open('bookstark-tools-v1');
        const prefix='/api/tool-assets/'+instance+'/';
        const keys=await cache.keys();
        await Promise.all(keys.filter(req=>{
          try{return new URL(req.url).pathname.startsWith(prefix);}catch(_){return false;}
        }).map(req=>cache.delete(req)));
      }catch(_){}
    }
    notifyOfflineQueue(id,0,0);
    announce();
  }

  async function patch(id,values){
    try{
      return await request('/'+id,'PATCH',values);
    }catch(err){
      if(isNetworkFailure(err))return;
      throw err;
    }
  }

  async function writeData(id,revision,instance,op,key,value){
    try{
      const res=await request('/'+id+'/data','POST',{revision,instance,op,key,value});
      await updateCachedRuntimeValues(id,op,key,value);
      return res;
    }catch(err){
      if(!isNetworkFailure(err))throw err;
      await updateCachedRuntimeValues(id,op,key,value);
      await enqueueOp({toolId:Number(id),kind:'data',revision,instance,op,key,value});
      return {offlineQueued:true};
    }
  }

  function storage(id){
    return request('/'+id+'/storage','GET');
  }

  async function clearData(id,revision,instance){
    const res=await request('/'+id+'/data','DELETE',{revision,instance});
    await updateCachedRuntimeValues(id,'clear');
    const resources=await idbGetAll('resources');
    for(const item of resources){
      if(item&&item.workspace===workspace&&String(item.toolId)===String(id)){
        await idbDelete('resources',item.key);
      }
    }
    const queue=await idbGetAll('queue');
    for(const item of queue){
      if(item&&item.workspace===workspace&&String(item.toolId)===String(id)){
        await idbDelete('queue',item.seq);
      }
    }
    notifyOfflineQueue(id,0,0);
    return res;
  }

  async function file(id,revision,instance,method,name,content){
    try{
      const result=await sendFileDirect(id,revision,instance,method,name,content);
      if(method==='GET'&&result instanceof ArrayBuffer){
        await idbPut('resources',{key:resourceKey(id,'file',name),workspace,toolId:Number(id),kind:'file',name,value:result.slice(0),updatedAt:Date.now()});
      }else if(method==='PUT'&&content instanceof ArrayBuffer){
        await idbPut('resources',{key:resourceKey(id,'file',name),workspace,toolId:Number(id),kind:'file',name,value:content.slice(0),updatedAt:Date.now()});
        await syncCachedFileWrite(id,name,content.byteLength);
      }
      return result;
    }catch(err){
      if(!isNetworkFailure(err))throw err;
      if(method==='GET'){
        const cached=await idbGet('resources',resourceKey(id,'file',name));
        if(cached&&cached.value instanceof ArrayBuffer)return cached.value.slice(0);
        throw Object.assign(Error('offline_unavailable'),{code:'offline_unavailable'});
      }
      if(method==='PUT'){
        const copy=content instanceof ArrayBuffer?content.slice(0):new ArrayBuffer(0);
        await idbPut('resources',{key:resourceKey(id,'file',name),workspace,toolId:Number(id),kind:'file',name,value:copy,updatedAt:Date.now()});
        await syncCachedFileWrite(id,name,copy.byteLength);
        await enqueueOp({toolId:Number(id),kind:'file_put',revision,instance,name,content:copy});
        return {offlineQueued:true};
      }
      throw err;
    }
  }

  async function fileOperation(id,revision,instance,operation){
    const op=operation&&operation.op,name=normalizeRelPath(operation&&operation.path||'');
    try{
      const result=await sendFileOpDirect(id,revision,instance,operation);
      if(op==='secret_get'){
        await idbPut('resources',{key:resourceKey(id,'secret',name),workspace,toolId:Number(id),kind:'secret',name,value:result??null,updatedAt:Date.now()});
      }else if(op==='secret_set'){
        await idbPut('resources',{key:resourceKey(id,'secret',name),workspace,toolId:Number(id),kind:'secret',name,value:operation.value,updatedAt:Date.now()});
      }else if(op==='secret_remove'){
        await idbDelete('resources',resourceKey(id,'secret',name));
      }else if(op==='list'||op==='exists'||op==='stat'){
        await idbPut('resources',{key:resourceKey(id,op,name),workspace,toolId:Number(id),kind:op,name,value:result,updatedAt:Date.now()});
      }else if(op==='remove'||op==='rename'||op==='move'||op==='copy'||op==='mkdir'){
        await invalidateToolFileMeta(id);
      }
      return result;
    }catch(err){
      if(!isNetworkFailure(err))throw err;
      if(op==='secret_get'){
        const cached=await idbGet('resources',resourceKey(id,'secret',name));
        return cached?cached.value:null;
      }
      if(op==='secret_set'){
        await idbPut('resources',{key:resourceKey(id,'secret',name),workspace,toolId:Number(id),kind:'secret',name,value:operation.value,updatedAt:Date.now()});
        await enqueueOp({toolId:Number(id),kind:'file_op',revision,instance,operation});
        return true;
      }
      if(op==='secret_remove'){
        await idbDelete('resources',resourceKey(id,'secret',name));
        await enqueueOp({toolId:Number(id),kind:'file_op',revision,instance,operation});
        return true;
      }
      if(op==='list'){
        const cached=await idbGet('resources',resourceKey(id,'list',name));
        if(cached&&Array.isArray(cached.value))return cached.value;
        // Synthesize directory entries from locally cached/written files if list wasn't primed online
        const allRes=await idbGetAll('resources');
        const seen=new Map();
        const prefix=name?name+'/':'';
        for(const item of allRes){
          if(!item||item.workspace!==workspace||String(item.toolId)!==String(id)||item.kind!=='file')continue;
          const rel=normalizeRelPath(item.name);
          if(!rel||(prefix&&!rel.startsWith(prefix)))continue;
          const rest=rel.slice(prefix.length);
          const slash=rest.indexOf('/');
          if(slash===-1){
            seen.set(rel,{name:rest,path:rel,is_directory:false,size:item.value instanceof ArrayBuffer?item.value.byteLength:0,mime_type:'application/octet-stream',modified:new Date(item.updatedAt||Date.now()).toISOString()});
          }else{
            const dirName=rest.slice(0,slash);
            const dirPath=prefix+dirName;
            if(!seen.has(dirPath))seen.set(dirPath,{name:dirName,path:dirPath,is_directory:true,size:0,modified:new Date(item.updatedAt||Date.now()).toISOString()});
          }
        }
        return Array.from(seen.values());
      }
      if(op==='exists'||op==='stat'){
        const cached=await idbGet('resources',resourceKey(id,op,name));
        if(cached)return cached.value;
        return op==='exists'?false:null;
      }
      throw Object.assign(Error('offline_unavailable'),{code:'offline_unavailable'});
    }
  }

  // A CacheStorage hit is not revalidation.
  function reusableToolAsset(r){
    return r && r.status===200 && !r.redirected &&
      !/(?:^|,)\s*(?:private|no-store|no-cache|must-revalidate)\b/i.test(r.headers.get('Cache-Control')||'') &&
      !/(?:^|,)\s*(?:cookie|authorization|\*)\s*(?:,|$)/i.test(r.headers.get('Vary')||'');
  }
  async function warmToolAssets(meta){
    if(!meta||meta._offline||meta.distribution!=='files'||!meta.asset_base||typeof caches==='undefined')return;
    try{
      const assetBaseUrl=new URL(meta.asset_base,location.origin).href;
      const base=new URL('./',new URL(meta.entry||'index.html',assetBaseUrl)).href;
      const doc=new DOMParser().parseFromString(meta.content||'','text/html');
      const urls=new Set();
      doc.querySelectorAll('script[src],link[href],img[src]').forEach(el=>{
        const raw=el.getAttribute('src')||el.getAttribute('href')||'';
        if(!raw||raw.startsWith('data:')||raw.startsWith('blob:')||raw.startsWith('#'))return;
        try{
          const resolved=new URL(raw,base);
          if(resolved.origin===location.origin&&resolved.pathname.startsWith('/api/tool-assets/'))urls.add(resolved.href);
        }catch(_){}
      });
      // Also warm declared package assets (e.g. runtime JSON/WASM/module files loaded via fetch/import)
      if(Array.isArray(meta.package_files)){
        for(const rel of meta.package_files){
          if(!rel||typeof rel!=='string')continue;
          try{
            const encoded=rel.split('/').map(encodeURIComponent).join('/');
            const resolved=new URL(encoded,assetBaseUrl);
            if(resolved.origin===location.origin&&resolved.pathname.startsWith('/api/tool-assets/'))urls.add(resolved.href);
          }catch(_){}
        }
      }
      const cache=await caches.open('bookstark-tools-v1');
      async function warm(href){
        const cached=await cache.match(href);
        if(reusableToolAsset(cached))return cached;
        const resp=await fetch(href,{credentials:'same-origin',cache:'no-cache'});
        if(reusableToolAsset(resp))await cache.put(href,resp.clone());
        else if(cached&&([401,403,404,410].includes(resp.status)||resp.redirected||
          /(?:^|,)\s*no-store\b/i.test(resp.headers.get('Cache-Control')||'')))await cache.delete(href);
        return resp;
      }
      const cssUrls=[];
      async function runBatch(list,worker,concurrency=4){
        let idx=0;
        const runners=Array.from({length:Math.min(concurrency,list.length)},async()=>{
          while(idx<list.length){
            const item=list[idx++];
            await worker(item);
          }
        });
        await Promise.all(runners);
      }
      await runBatch(Array.from(urls),async href=>{
        try{
          const resp=await warm(href);
          if(resp&&resp.ok&&href.toLowerCase().includes('.css'))cssUrls.push({href,resp});
        }catch(_){}
      },4);
      // Also warm font/image url(...) references declared inside tool CSS files (e.g. fa-solid-900.woff2)
      const subUrls=new Set();
      for(const item of cssUrls){
        try{
          const text=await item.resp.clone().text();
          const re=/url\(\s*['"]?([^)'"\s]+)['"]?\s*\)/g;
          let m;
          while((m=re.exec(text))!==null){
            const raw=m[1];
            if(!raw||raw.startsWith('data:')||raw.startsWith('blob:'))continue;
            try{
              const resolved=new URL(raw,item.href);
              if(resolved.origin===location.origin&&resolved.pathname.startsWith('/api/tool-assets/'))subUrls.add(resolved.href);
            }catch(_){}
          }
        }catch(_){}
      }
      await runBatch(Array.from(subUrls),async href=>{
        try{
          await warm(href);
        }catch(_){}
      },4);
    }catch(_){}
  }

  function clearOfflineData(){
    closeDB();
    try{
      if(typeof BroadcastChannel==='function'){
        const ch=new BroadcastChannel('bookstark-idb-close');
        ch.postMessage({db:DB_NAME});
        ch.close();
      }
    }catch(_){}
    return new Promise(resolve=>{
      let attempts=0;
      function run(){
        attempts++;
        let settled=false;
        const timer=setTimeout(()=>{if(!settled){settled=true;resolve();}},1500);
        const done=()=>{if(settled)return;settled=true;clearTimeout(timer);resolve();};
        try{
          const req=indexedDB.deleteDatabase(DB_NAME);
          req.onsuccess=done;
          req.onerror=done;
          req.onblocked=()=>{
            if(attempts<2){clearTimeout(timer);settled=true;setTimeout(run,250);}
            else done();
          };
        }catch(_){done();}
      }
      run();
    });
  }

  window.addEventListener('online',()=>{
    if(authenticated)flushOfflineQueue().catch(()=>{});
  });

  window.BookStarkMarketStore={
    authenticated,list,get,install,remove,patch,writeData,storage,clearData,file,fileOperation,
    snapshot,flushOfflineQueue,pendingCount,warmToolAssets,clearOfflineData,
    toolUsage,setPinned,markOpened
  };
})();
