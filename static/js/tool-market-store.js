(function () {
  'use strict';
  const workspace=document.body.dataset.marketWorkspace||'guest';
  const member=/^member-([1-9]\d*)$/.exec(workspace)?.[1];
  const authenticated=!!member;
  const ownerHeaders={'X-BookStark-Offline-Member':member,'X-BookStark-Offline-Policy':'reject'};
  // Legacy file_op records can contain plaintext credentials. Keep them in
  // quarantine: never count, restore, export, migrate, or replay those records.
  const dataWrite=item=>item?.kind==='data'||item?.kind==='data_gzip';
  const safeWrite=item=>dataWrite(item)||item?.kind==='file_put'||item?.kind==='image_put'||item?.kind==='records';
  const sameInstall=(item,revision,instance)=>!!revision&&!!instance&&item?.revision===revision&&item.instance===instance;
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

  function announce(detail){
    window.dispatchEvent(new CustomEvent('tool-market-changed',{detail:detail||null}));
    if(channel)channel.postMessage(detail||'changed');
  }
  if(channel)channel.onmessage=event=>window.dispatchEvent(new CustomEvent('tool-market-changed',{detail:event.data&&typeof event.data==='object'?event.data:null}));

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
      idbCloseCh.onmessage=ev=>{
        if(ev.data?.db==='bookstark-vault-copies')window.dispatchEvent(new Event('bs:vault-clear'));
        if(ev.data?.db===DB_NAME||ev.data?.db==='*')closeDB();
      };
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
    return openDB().then(db=>{
      if(!db){if(storeName==='queue')throw Error('offline_storage_unavailable');return;}
      return new Promise((resolve,reject)=>{
        const tx=db.transaction(storeName,'readwrite');
        tx.oncomplete=()=>resolve();
        tx.onabort=()=>reject(tx.error||Error('offline_delete_failed'));
        tx.objectStore(storeName).delete(key);
      });
    });
  }

  function idbGetAll(storeName,range){
    return openDB().then(db=>!db?[]:new Promise(resolve=>{
      try{
        const tx=db.transaction(storeName,'readonly'),req=tx.objectStore(storeName).getAll(range);
        req.onsuccess=()=>resolve(req.result||[]);
        req.onerror=()=>resolve([]);
      }catch(_){resolve([]);}
    }));
  }

  // Queue and its materialized data/file commit together. A failed transaction
  // must not emit a success event or expose a detached speculative value.
  async function commitToolOp(item){
    if(!safeWrite(item)||!authenticated||!item.revision||!item.instance)throw Error('invalid_installation');
    const db=await openDB();
    if(!db)throw Error('offline_storage_unavailable');
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(['runtimes','resources','queue'],'readwrite');
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error||Error('offline_write_failed'));
      const value=Object.assign({workspace,ts:Date.now()},item);
      tx.objectStore('queue').add(value);
      if(dataWrite(item)){
        const store=tx.objectStore('runtimes'),read=store.get(runtimeKey(item.toolId));
        read.onsuccess=()=>{
          const rec=read.result;
          if(!sameInstall(rec?.data,item.revision,item.instance))return;
          rec.data.values=applyValueOp(rec.data.values,item.op,item.key,item.value);
          rec.validatedAt??=rec.updatedAt;
          rec.updatedAt=Date.now();
          store.put(rec);
        };
      }else if(item.kind==='records'){
        cacheRecords(tx.objectStore('resources'),item,item.rows.map(r=>({...r,version:r.version+1})));
      }else if(item.kind==='image_put'){
        tx.objectStore('resources').put({key:resourceKey(item.toolId,item.revision,item.instance,'image',item.name),workspace,revision:item.revision,instance:item.instance,toolId:item.toolId,kind:'image',name:item.name,value:item.content,updatedAt:Date.now()});
      }else if(item.kind==='file_put'){
        tx.objectStore('resources').put({key:resourceKey(item.toolId,item.revision,item.instance,'file',item.name),workspace,revision:item.revision,instance:item.instance,toolId:item.toolId,kind:'file',name:item.name,value:item.content,updatedAt:Date.now()});
      }
    });
  }

  const runtimeKey=id=>workspace+':'+String(id);
  // Older unscoped resources cannot prove their revision and are never reused.
  const resourceKey=(id,revision,instance,kind,name)=>JSON.stringify([workspace,String(id),revision,instance,kind,String(name||'')]);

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

  // Compress outside IndexedDB transactions. The synchronous localStorage
  // facade always receives strings, including whitespace in formatted JSON.
  const minGzipBytes=1024;
  // At most three UTF-8 bytes per UTF-16 code unit for a serialized string.
  const minGzipChars=Math.ceil(minGzipBytes/3);
  async function gzipJSON(json){
    if(json.length<minGzipChars||typeof CompressionStream!=='function')return null;
    try{
      const input=new Blob([json]);
      if(input.size<minGzipBytes)return null;
      const stream=input.stream().pipeThrough(new CompressionStream('gzip'));
      const bytes=await new Response(stream).arrayBuffer();
      return bytes.byteLength<input.size?bytes:null;
    }catch(_){return null;}
  }

  async function packValue(value){
    if(typeof value!=='string'||value.length<minGzipChars||typeof DecompressionStream!=='function')return value;
    return (await gzipJSON(JSON.stringify(value)))??value;
  }

  async function unpackValue(value){
    if(!(value instanceof ArrayBuffer))return value;
    const stream=new Blob([value]).stream().pipeThrough(new DecompressionStream('gzip'));
    const decoded=await new Response(stream).json();
    if(typeof decoded!=='string')throw Error('invalid_tool_cache');
    return decoded;
  }

  async function mapValues(values,convert){
    const result=Object.assign(Object.create(null),values||{});
    for(const key of Object.keys(result)){
      const v=result[key];
      if(v instanceof ArrayBuffer||(typeof v==='string'&&v.length>=minGzipChars))result[key]=await convert(v);
    }
    return result;
  }

  async function request(path,method='GET',body,headers,onProgress){
    if(!authenticated)throw Error('login');
    if(navigator.onLine===false)throw new TypeError('offline');
    // A conditional launch already has the installed entry on this device.
    // Keep long timeouts for first downloads, upgrades and all writes.
    const validating=method==='GET'&&headers?.['X-BookStark-Tool-Content'];
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),validating?5000:150000);
    try{
      const options={method,cache:'no-store',redirect:'error',signal:controller.signal,headers:{...headers,...ownerHeaders}};
      if(body!==undefined){
        options.headers['Content-Type']='application/json';
        options.body=JSON.stringify(body);
        if(method==='POST'&&path.endsWith('/data')){
          const compressed=await gzipJSON(options.body);
          if(compressed){
            options.headers['Content-Encoding']='gzip';
            options.body=compressed;
          }
        }
      }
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
      const data=await response.json();
      if(method!=='GET'&&(response.status!==200||data?.ok!==true))throw Error('write_not_confirmed');
      return data;
    }finally{clearTimeout(timer);}
  }

  function applyValueOp(values,op,key,value){
    const next=Object.assign(Object.create(null),values||{});
    if(op==='set')next[key]=value;
    else if(op==='remove')delete next[key];
    else if(op==='clear')Object.keys(next).forEach(k=>delete next[k]);
    return next;
  }

  async function updateCachedRuntimeValues(id,revision,instance,op,key,value){
    const rec=await idbGet('runtimes',runtimeKey(id));
    if(!sameInstall(rec?.data,revision,instance))return;
    rec.data.values=applyValueOp(rec.data.values,op,key,value);
    rec.validatedAt??=rec.updatedAt;
    rec.updatedAt=Date.now();
    await idbPut('runtimes',rec);
  }

  async function pendingCount(toolId,revision,instance){
    const all=await idbGetAll('queue');
    return all.filter(item=>safeWrite(item)&&item.workspace===workspace&&(toolId==null||String(item.toolId)===String(toolId))&&
      (revision==null||sameInstall(item,revision,instance))).length;
  }

  function notifyOfflineQueue(toolId,count,synced){
    window.dispatchEvent(new CustomEvent('tool-offline-queue-changed',{detail:{toolId:Number(toolId),pending:count,synced:Number(synced||0)}}));
  }

  async function enqueueOp(item){
    await commitToolOp(item);
    const count=await pendingCount(item.toolId);
    notifyOfflineQueue(item.toolId,count,0);
    return count;
  }

  async function sendFileDirect(id,revision,instance,method,name,content,kind='file'){
    if(!authenticated)throw Error('login');
    if(navigator.onLine===false)throw new TypeError('offline');
    if(kind!=='file'&&!/^[a-f0-9]{64}$/.test(name))throw Error('invalid_image');
    const url=kind!=='file'?'/api/tool-installs/'+id+'/images/'+name+(kind==='preview'?'?preview=1':''):'/api/tool-installs/'+id+'/files/'+name.split('/').map(encodeURIComponent).join('/');
    const options={method,cache:'no-store',redirect:'error',headers:{...ownerHeaders,'X-Tool-Revision':revision,'X-Tool-Instance':instance}};
    if(method==='PUT'){options.headers['Content-Type']='application/octet-stream';options.body=content;}
    const response=await fetchWithCurrentCSRF(url,options);
    if(!response.ok){
      const body=await response.json().catch(()=>({}));
      const err=Error(body.error||'storage');
      err.httpStatus=response.status;
      throw err;
    }
    if(method==='GET')return response.arrayBuffer();
    if(response.status!==200||(await response.json())?.ok!==true)throw Error('write_not_confirmed');
  }

  async function sendFileOpDirect(id,revision,instance,operation,signal){
    if(!authenticated)throw Error('login');
    if(navigator.onLine===false)throw new TypeError('offline');
    const response=await fetchWithCurrentCSRF('/api/tool-installs/'+id+'/files',{method:'POST',cache:'no-store',signal,redirect:signal?'manual':'error',headers:{...ownerHeaders,'Content-Type':'application/json','X-Tool-Revision':revision,'X-Tool-Instance':instance},body:JSON.stringify(operation)});
    const data=await response.json().catch(()=>({}));
    if(!response.ok){
      const err=Error(data.error||'storage');
      err.httpStatus=response.status;
      throw err;
    }
    if(response.status!==200||!Object.prototype.hasOwnProperty.call(data,'result'))throw Error('write_not_confirmed');
    return data.result;
  }

  let flushPromise=null;
  async function flushOfflineQueueUnlocked(targetToolId){
    if(!authenticated||navigator.onLine===false)return 0;
    let synced=0;
    const all=await idbGetAll('queue');
    const items=all
      .filter(item=>safeWrite(item)&&item.workspace===workspace&&(targetToolId==null||String(item.toolId)===String(targetToolId)))
      .sort((a,b)=>a.seq-b.seq);
    if(!items.length)return 0;

    const installed=new Map();
    for(const item of items){
      try{
        // Keep unidentifiable and superseded rows quarantined, including when
        // the current install uses the same numeric tool ID.
        if(!item.revision||!item.instance||!Number.isSafeInteger(item.toolId)||!item.toolId)continue;
        if(!installed.has(item.toolId)){
          try{installed.set(item.toolId,await request('/'+item.toolId));}
          catch(err){if(err.httpStatus===404)installed.set(item.toolId,null);else throw err;}
        }
        const current=installed.get(item.toolId);
        if(current?.id!==item.toolId||!sameInstall(current,item.revision,item.instance))continue;
        const target=item;
        if(dataWrite(item)){
          await request('/'+item.toolId+'/data','POST',{revision:target.revision,instance:target.instance,op:item.op,key:item.key,value:await unpackValue(item.value)});
        }else if(item.kind==='records'){
          await request('/'+item.toolId+'/db','POST',{revision:item.revision,instance:item.instance,name:item.name,epoch:item.epoch,op:'batch',rows:item.rows});
        }else if(item.kind==='image_put'){
          await sendFileDirect(item.toolId,target.revision,target.instance,'PUT',item.name,item.content,'image');
        }else if(item.kind==='file_put'){
          await sendFileDirect(item.toolId,target.revision,target.instance,'PUT',item.name,item.content);
        }else continue;
        await idbDelete('queue',item.seq);
        synced++;
      }catch(err){
        // Retain rejected/conflicting writes as well as retryable 408/429/5xx.
        break;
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

  async function applyPendingDataOps(id,values,revision,instance){
    let next=Object.assign(Object.create(null),values||{});
    const allQ=await idbGetAll('queue');
    allQ
      .filter(q=>q.workspace===workspace&&String(q.toolId)===String(id)&&dataWrite(q)&&sameInstall(q,revision,instance))
      .sort((a,b)=>a.seq-b.seq)
      .forEach(q=>{next=applyValueOp(next,q.op,q.key,q.value);});
    return next;
  }

  function normalizeRelPath(name){
    return String(name||'').replace(/^\/+|\/+$/g,'');
  }

  async function syncCachedFileWrite(id,revision,instance,name,size){
    const clean=normalizeRelPath(name);
    if(!clean)return;
    const nowIso=new Date().toISOString();
    const parts=clean.split('/');
    const baseName=parts[parts.length-1];
    const parentDir=parts.slice(0,-1).join('/');
    const fileInfo={name:baseName,path:clean,is_directory:false,size:Number(size||0),mime_type:'application/octet-stream',modified:nowIso};
    await idbPut('resources',{key:resourceKey(id,revision,instance,'exists',clean),workspace,revision,instance,toolId:Number(id),kind:'exists',name:clean,value:true,updatedAt:Date.now()});
    await idbPut('resources',{key:resourceKey(id,revision,instance,'stat',clean),workspace,revision,instance,toolId:Number(id),kind:'stat',name:clean,value:fileInfo,updatedAt:Date.now()});
    // Mark ancestor directories as existing and keep cached directory listings coherent
    let dirPrefix='';
    for(let i=0;i<parts.length-1;i++){
      const prevDir=dirPrefix;
      dirPrefix=dirPrefix?dirPrefix+'/'+parts[i]:parts[i];
      await idbPut('resources',{key:resourceKey(id,revision,instance,'exists',dirPrefix),workspace,revision,instance,toolId:Number(id),kind:'exists',name:dirPrefix,value:true,updatedAt:Date.now()});
      const cachedParentList=await idbGet('resources',resourceKey(id,revision,instance,'list',prevDir));
      if(cachedParentList&&Array.isArray(cachedParentList.value)){
        const filtered=cachedParentList.value.filter(entry=>entry&&entry.path!==dirPrefix);
        filtered.push({name:parts[i],path:dirPrefix,is_directory:true,size:0,modified:nowIso});
        await idbPut('resources',{key:resourceKey(id,revision,instance,'list',prevDir),workspace,revision,instance,toolId:Number(id),kind:'list',name:prevDir,value:filtered,updatedAt:Date.now()});
      }
    }
    const cachedList=await idbGet('resources',resourceKey(id,revision,instance,'list',parentDir));
    if(cachedList&&Array.isArray(cachedList.value)){
      const filtered=cachedList.value.filter(entry=>entry&&entry.path!==clean);
      filtered.push(fileInfo);
      await idbPut('resources',{key:resourceKey(id,revision,instance,'list',parentDir),workspace,revision,instance,toolId:Number(id),kind:'list',name:parentDir,value:filtered,updatedAt:Date.now()});
    }
  }

  async function invalidateToolFileMeta(id,revision,instance){
    const all=await idbGetAll('resources');
    for(const item of all){
      if(item&&item.workspace===workspace&&String(item.toolId)===String(id)&&sameInstall(item,revision,instance)&&!['secret','records','image','preview',vaultKind].includes(item.kind)){
        await idbDelete('resources',item.key);
      }
    }
  }

  async function cachedList(){
    try{
      const local=window.BookStarkLocal;
      if(!authenticated||!local||await local.ready!==Number(member))return null;
      const cached=await idbGet('lists',workspace);
      if(cached?.workspace!==workspace||!Array.isArray(cached.tools))return null;
      // read() checks the active account and session epoch in the same transaction.
      const account=await local.read(true);
      if(account?.member_id!==Number(member)||account.auth||document.body.dataset.marketWorkspace!==workspace)return null;
      return cached.tools.filter(tool=>Number.isSafeInteger(tool?.id)&&tool.id&&tool.revision&&tool.instance);
    }catch(_){return null;}
  }

  let listVersion=0;
  async function list({onFallback}={}){
    if(!authenticated)return [];
    const version=++listVersion;
    try{
      const tools=(await request('')).tools||[];
      if(version===listVersion)await idbPut('lists',{workspace,tools,updatedAt:Date.now()});
      return tools;
    }catch(err){
      if(version===listVersion&&(err.httpStatus===401||err.httpStatus===403)){
        await idbPut('lists',{workspace,tools:[],updatedAt:Date.now()});
      }
      if(!isNetworkFailure(err))throw err;
      const cached=await cachedList();
      if(cached){onFallback?.();return cached;}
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
        if(currentRuntime(cached,await idbGet('lists',workspace)))return {...cached.data,values:await mapValues(cached.data.values,unpackValue)};
      }
      throw error;
    }
  }

  // A newer server list can revoke an installation. Offline edits advance
  // updatedAt, but never validatedAt, so editing cannot revive a stale copy.
  function currentRuntime(record,list){
    const data=record?.data;
    if(!authenticated||record?.workspace!==workspace||!data?.instance||!data.revision||
       !Number.isSafeInteger(data.id)||!data.id||record.key!==runtimeKey(data.id))return false;
    if(!list||!Array.isArray(list.tools)||list.updatedAt<(record.validatedAt??record.updatedAt))return true;
    return list.tools.some(tool=>tool.id===data.id&&sameInstall(tool,data.revision,data.instance));
  }

  async function cachedTools(){
    if(!authenticated||typeof indexedDB==='undefined')return [];
    const list=await idbGet('lists',workspace);
    const records=await idbGetAll('runtimes',IDBKeyRange.bound(workspace+':',workspace+':\uffff'));
    return records.filter(record=>currentRuntime(record,list))
      .map(({data:{id,title,description,version,icon,icon_style,icon_color},updatedAt})=>
        ({id,title,description,version,icon,icon_style,icon_color,updatedAt}))
      .sort((a,b)=>b.updatedAt-a.updatedAt);
  }

  async function snapshot(id,{cachedOnly=false}={}){
    if(!cachedOnly&&navigator.onLine!==false){
      try{await flushOfflineQueue(id);}catch(_){}
    }
    const record=await idbGet('runtimes',runtimeKey(id)),cached=record?.data;
    async function offlineSnapshot(){
      if(!currentRuntime(record,await idbGet('lists',workspace)))throw Error('offline_unavailable');
      const values=await applyPendingDataOps(id,cached.values,cached.revision,cached.instance);
      return {...cached,_offline:true,values:await mapValues(values,unpackValue)};
    }
    if(cachedOnly||navigator.onLine===false)return offlineSnapshot();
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
      const merged=await applyPendingDataOps(id,data.values,data.revision,data.instance);
      data.values=await mapValues(merged,unpackValue);
      const packed=await mapValues(merged,packValue);
      const now=Date.now();
      if(cached?.offline_vault&&(!sameInstall(cached,data.revision,data.instance)||!data.offline_vault)){
        await idbDelete('resources',vaultKey(id,cached.revision,cached.instance));
      }
      await idbPut('runtimes',{key:runtimeKey(id),workspace,toolId:Number(id),data:{...data,values:packed},updatedAt:now,validatedAt:now});
      return data;
    }catch(err){
      // An explicit HTTP refusal must never be hidden by a cached snapshot.
      if(cached?.offline_vault&&[401,403,404,409,410].includes(err.httpStatus)){
        await idbDelete('resources',vaultKey(id,cached.revision,cached.instance));
      }
      if(!isNetworkFailure(err)&&!(cached&&!err.httpStatus&&err.name==='AbortError'))throw err;
      return offlineSnapshot();
    }
  }

  async function install(pkg,expected,instance,onProgress){
    const stream=typeof onProgress==='function'&&typeof ReadableStream!=='undefined'&&typeof ReadableStream.prototype.getReader==='function';
    await request('/'+pkg.id,'PUT',{revision:pkg.revision,hash:pkg.hash||'',expected:expected||'',instance:instance||''},
      stream?{Accept:installProgressType}:undefined,stream?onProgress:undefined);
    const old=(await idbGet('runtimes',runtimeKey(pkg.id)))?.data;
    if(old?.offline_vault&&sameInstall(old,expected,instance)){
      await idbDelete('runtimes',runtimeKey(pkg.id));
      await idbDelete('resources',vaultKey(pkg.id,expected,instance));
    }
    announce({action:'install',id:pkg.id});
  }

  async function remove(id,revision,instance,keep_data=false){
    await request('/'+id,'DELETE',{revision,instance,keep_data});
    const cached=await idbGet('runtimes',runtimeKey(id));
    if(sameInstall(cached?.data,revision,instance))await idbDelete('runtimes',runtimeKey(id));
    const resources=await idbGetAll('resources');
    for(const item of resources){
      if(item&&item.kind!=='secret'&&item.workspace===workspace&&String(item.toolId)===String(id)&&(item.kind===vaultKind||sameInstall(item,revision,instance))){
        await idbDelete('resources',item.key);
      }
    }
    const queue=await idbGetAll('queue');
    for(const item of queue){
      if(safeWrite(item)&&item.workspace===workspace&&String(item.toolId)===String(id)&&sameInstall(item,revision,instance)){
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
    notifyOfflineQueue(id,await pendingCount(id),0);
    announce({action:'remove',id});
  }

  async function patch(id,values){
    try{
      return await request('/'+id,'PATCH',values);
    }catch(err){
      if(isNetworkFailure(err))return;
      throw err;
    }
  }

  // Store each row separately. Advance the remote cursor only after a complete
  // page of changes is durable, never on a local write (other tabs may race).
  function recordKey(id,revision,instance,name){
    return resourceKey(id,revision,instance,'records',name)+':';
  }
  function cacheRecords(store,item,rows,cursor){
    const {toolId,revision,instance,name}=item;
    const prefix=recordKey(toolId,revision,instance,name);
    const put=(suffix,value)=>store.put({key:prefix+suffix,kind:'records',workspace,toolId,revision,instance,name,value});
    for(const row of rows)put(JSON.stringify([row.bucket,row.id]),row);
    if(cursor!=null)put('cursor'+(item.bucket||''),cursor);
    if(item.epoch!=null)put('epoch',item.epoch);
  }
  async function saveRecords(item,rows,cursor){
    const db=await openDB();
    if(!db)return;
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('resources','readwrite');
      tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('cache_failed'));
      cacheRecords(tx.objectStore('resources'),item,rows,cursor);
    });
  }
  async function database(id,revision,instance,name,options){
    const item={toolId:Number(id),revision,instance,name,kind:'records'};
    const prefix=recordKey(id,revision,instance,name);
    const previousEpoch=(await idbGet('resources',prefix+'epoch'))?.value;
    item.epoch=previousEpoch;
    const send=q=>request('/'+id+'/db','POST',{...q,revision,instance,name});
    if(!authenticated)throw Error('login');
    if(options.op==='batch'){
      const rows=options.rows.map(r=>({...r,version:r.version+1}));
      try{
        const result=await send({...options,epoch:previousEpoch});
        await saveRecords(item,rows);
        return result;
      }catch(err){
        if(!isNetworkFailure(err)||options.onlineOnly)throw err;
        await enqueueOp({...item,rows:options.rows});
        return {rows,offlineQueued:true};
      }
    }
    if(options.op!=='snapshot')return send(options);
    const db=await openDB();
    const bucket=options.bucket||'';
    if(bucket&&!/^[a-zA-Z0-9_-]{1,64}$/.test(bucket))throw Error('invalid_bucket');
    item.bucket=bucket;
    const cached=await idbGet('resources',prefix+'cursor'+bucket)||await idbGet('resources',prefix+'cursor');
    let after=cached?.value||0,offline=false;
    const pending=(await idbGetAll('queue')).filter(x=>x.workspace===workspace&&x.toolId===Number(id)&&sameInstall(x,revision,instance)&&x.kind==='records'&&x.name===name);
    const updates=[];
    try{
      if(pending.length)throw new TypeError('offline');
      for(;;){
        const page=await send({op:'changes',bucket,after,limit:500});
        if(db && item.epoch!=null && item.epoch!==page.epoch){
          // A clear in another browser invalidates all bucket cursors and mirrors.
          await idbDelete('resources',IDBKeyRange.bound(prefix,prefix+'\uffff'));
          return database(id,revision,instance,name,options);
        }
        item.epoch=page.epoch;
        updates.push(...page.rows);
        if(page.rows.length)after=page.rows.at(-1).seq;
        if(!page.more)break;
      }
      if(!cached||updates.length)await saveRecords(item,updates,after);
    }catch(err){
      if(!cached||!isNetworkFailure(err))throw err;
      offline=true;
    }
    if(!db)return {rows:updates,offline};
    const range=prefix+(bucket?'['+JSON.stringify(bucket)+',':'[');
    const entries=await new Promise((resolve,reject)=>{
      const req=db.transaction('resources').objectStore('resources').getAll(IDBKeyRange.bound(range,range+'\uffff'));
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    return {rows:entries.map(x=>x.value),offline};
  }

  async function writeData(id,revision,instance,op,key,value){
    try{
      const res=await request('/'+id+'/data','POST',{revision,instance,op,key,value});
      await updateCachedRuntimeValues(id,revision,instance,op,key,await packValue(value));
      return res;
    }catch(err){
      if(!isNetworkFailure(err))throw err;
      // A separate kind prevents older clients replaying binary as a string.
      const packed=await packValue(value);
      await enqueueOp({toolId:Number(id),kind:packed instanceof ArrayBuffer?'data_gzip':'data',revision,instance,op,key,value:packed});
      return {offlineQueued:true};
    }
  }

  function storage(id){
    return request('/'+id+'/storage','GET');
  }

  async function clearData(id,revision,instance){
    const res=await request('/'+id+'/data','DELETE',{revision,instance});
    const installed=await idbGet('runtimes',runtimeKey(id));
    if(installed?.data?.offline_vault&&sameInstall(installed.data,revision,instance)){
      await idbDelete('runtimes',runtimeKey(id));
      announce({action:'clear',id});
    }else await updateCachedRuntimeValues(id,revision,instance,'clear');
    const resources=await idbGetAll('resources');
    for(const item of resources){
      if(item&&item.kind!=='secret'&&item.workspace===workspace&&String(item.toolId)===String(id)&&(item.kind===vaultKind||sameInstall(item,revision,instance))){
        await idbDelete('resources',item.key);
      }
    }
    const queue=await idbGetAll('queue');
    for(const item of queue){
      if(safeWrite(item)&&item.workspace===workspace&&String(item.toolId)===String(id)&&sameInstall(item,revision,instance)){
        await idbDelete('queue',item.seq);
      }
    }
    notifyOfflineQueue(id,await pendingCount(id),0);
    return res;
  }

  async function file(id,revision,instance,method,name,content,kind='file',onlineOnly=false){
    if(!['file','image','preview'].includes(kind))throw Error('invalid_request');
    // Vault backups must never enter the general file cache or write queue.
    if(onlineOnly)return sendFileDirect(id,revision,instance,method,name,content,kind);
    try{
      const result=await sendFileDirect(id,revision,instance,method,name,content,kind);
      if(method==='GET'&&result instanceof ArrayBuffer){
        await idbPut('resources',{key:resourceKey(id,revision,instance,kind,name),workspace,revision,instance,toolId:Number(id),kind,name,value:result.slice(0),updatedAt:Date.now()});
      }else if(method==='PUT'&&content instanceof ArrayBuffer){
        await idbPut('resources',{key:resourceKey(id,revision,instance,kind,name),workspace,revision,instance,toolId:Number(id),kind,name,value:content.slice(0),updatedAt:Date.now()});
        if(kind==='file')await syncCachedFileWrite(id,revision,instance,name,content.byteLength);
      }
      return result;
    }catch(err){
      if(!isNetworkFailure(err))throw err;
      if(method==='GET'){
        const cached=await idbGet('resources',resourceKey(id,revision,instance,kind,name));
        if(cached&&cached.value instanceof ArrayBuffer)return cached.value.slice(0);
        if(kind==='preview'){
          const original=await idbGet('resources',resourceKey(id,revision,instance,'image',name));
          if(original?.value instanceof ArrayBuffer)return original.value.slice(0);
        }
        throw Object.assign(Error('offline_unavailable'),{code:'offline_unavailable'});
      }
      if(method==='PUT'){
        const copy=content instanceof ArrayBuffer?content.slice(0):new ArrayBuffer(0);
        await enqueueOp({toolId:Number(id),kind:kind==='image'?'image_put':'file_put',revision,instance,name,content:copy});
        if(kind==='file')await syncCachedFileWrite(id,revision,instance,name,copy.byteLength);
        return {offlineQueued:true};
      }
      throw err;
    }
  }

  // Only the trusted password manager has this explicit bridge. Never cache a
  // generic secret_get result, arbitrary JSON, a key or a pending secret write.
  const vaultKind='vault-envelope', vaultName='vault-v1';
  const vaultKey=(id,revision,instance)=>resourceKey(id,revision,instance,vaultKind,vaultName);
  const unavailable=()=>Object.assign(Error('secret_online_required'),{code:'secret_online_required'});
  function vaultEnvelope(raw){
    if(typeof raw!=='string'||raw.length>1024*1024)throw Error('invalid_envelope');
    let data;
    try{data=JSON.parse(raw);}catch(_){throw Error('invalid_envelope');}
    const {v,kdf,iterations,salt,iv,cipher,ct}=data||{};
    function bytes(text){
      if(typeof text!=='string'||!text||text.length%4)return 0;
      try{
        const binary=atob(text);
        return btoa(binary)===text?binary.length:0;
      }catch(_){return 0;}
    }
    if(v!==1||kdf!=='PBKDF2-SHA256'||cipher!=='AES-256-GCM'||!Number.isSafeInteger(iterations)||
       iterations<100000||iterations>5000000||bytes(salt)!==16||bytes(iv)!==12||bytes(ct)<=16||
       Object.keys(data).length!==7)throw Error('invalid_envelope');
    return JSON.stringify({v,kdf,iterations,salt,iv,cipher,ct});
  }

  async function vaultOwner(){
    const local=window.BookStarkLocal;
    if(!authenticated||document.body.dataset.marketWorkspace!==workspace)throw Error('vault_revoked');
    if(!local||window.isSecureContext!==true)return null;
    // If device storage is disabled only the authenticated live path is usable.
    const ready=await local.ready.catch(()=>null);
    if(ready===null)return null;
    const account=await local.read(true),active=await local.active();
    if(ready!==Number(member)||account?.member_id!==ready||account.auth||
       active?.member_id!==ready||!active.epoch)throw Error('vault_revoked');
    return active.epoch;
  }

  // Check the install and list in the same transaction as the envelope. A
  // response arriving after logout, removal or cache clearing cannot recreate it.
  async function vaultRecord(id,revision,instance,epoch,value){
    const db=epoch&&await openDB();
    if(!db)return null;
    const writing=value!==undefined;
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['runtimes','lists','resources'],writing?'readwrite':'readonly');
      const resources=tx.objectStore('resources'),key=vaultKey(id,revision,instance);
      const runtime=tx.objectStore('runtimes').get(runtimeKey(id));
      const list=tx.objectStore('lists').get(workspace);
      let result=null;
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(Error('offline_storage_unavailable'));
      list.onsuccess=()=>{
        const record=runtime.result,meta=record?.data;
        if(!currentRuntime(record,list.result)||!sameInstall(meta,revision,instance)||
            meta.id!==Number(id)||!meta.offline_vault||!meta.permissions?.read_files)return;
        if(writing){
          resources.put({key,kind:vaultKind,name:vaultName,toolId:Number(id),workspace,epoch,
            revision,instance,value,updatedAt:Date.now()});
          result=true;
          return;
        }
        const lookup=resources.get(key);
        lookup.onsuccess=()=>{
          const row=lookup.result;
          if(row?.workspace===workspace&&row.toolId===Number(id)&&row.epoch===epoch&&
             row.kind===vaultKind&&row.name===vaultName&&sameInstall(row,revision,instance))result=row.value;
        };
      };
    });
  }

  async function vaultSnapshot(id,revision,instance,operation){
    const write=operation.op==='vault_write';
    if((!write&&operation.op!=='vault_read')||operation.path!==vaultName)throw Error('invalid_request');
    const key=vaultKey(id,revision,instance);
    const discard=()=>idbDelete('resources',key).catch(()=>{});
    const run=async()=>{
      const epoch=await vaultOwner();
      const op={op:write?'secret_set':'secret_get',path:vaultName};
      if(write)op.value=vaultEnvelope(operation.value);
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),write?20000:5000);
      let raw;
      try{
        const result=await sendFileOpDirect(id,revision,instance,op,controller.signal);
        raw=write?op.value:result;
      }catch(err){
        if(err.httpStatus!==undefined||!['TypeError','AbortError'].includes(err.name)){
          if([0,401,403,404,409,410].includes(err.httpStatus)){
            await discard();
            throw Error('vault_revoked');
          }
          throw err;
        }
        if(write||!epoch)throw unavailable();
        const cached=await vaultRecord(id,revision,instance,epoch);
        if(!cached||await vaultOwner()!==epoch)throw unavailable();
        return {value:vaultEnvelope(cached),offline:true};
      }finally{clearTimeout(timer);}
      if(await vaultOwner()!==epoch)throw Error('vault_revoked');
      if(raw===null){
        await discard();
        return {value:null,offline:false};
      }
      let value;
      try{value=vaultEnvelope(raw);}
      catch(error){await discard();throw error;}
      // Never turn a confirmed remote save into a failed or queued write if
      // the browser is out of storage. Invalidate the previous local version.
      const saved=await vaultRecord(id,revision,instance,epoch,value).catch(()=>false);
      if(!saved)await discard();
      if(await vaultOwner()!==epoch)throw Error('vault_revoked');
      return {value,offline:false};
    };
    if(navigator.locks?.request)return navigator.locks.request('bookstark-vault:'+key,run);
    return run();
  }

  async function fileOperation(id,revision,instance,operation){
    const op=operation&&operation.op,name=normalizeRelPath(operation&&operation.path||'');
    if(op==='secret_get'||op==='secret_set'||op==='secret_remove'){
      // Secrets are handled by the authenticated server only. Never turn a
      // disconnected or uncertain request into a plaintext browser write.
      try{
        const result=await sendFileOpDirect(id,revision,instance,operation);
        if(name===vaultName&&(op!=='secret_get'||result===null))
          await idbDelete('resources',vaultKey(id,revision,instance)).catch(()=>{});
        return result;
      }
      catch(error){
        if(isNetworkFailure(error)||error.name==='AbortError'){
          throw Object.assign(Error('secret_online_required'),{code:'secret_online_required'});
        }
        throw error;
      }
    }
    try{
      const result=await sendFileOpDirect(id,revision,instance,operation);
      if(op==='list'||op==='exists'||op==='stat'){
        await idbPut('resources',{key:resourceKey(id,revision,instance,op,name),workspace,revision,instance,toolId:Number(id),kind:op,name,value:result,updatedAt:Date.now()});
      }else if(op==='remove'||op==='rename'||op==='move'||op==='copy'||op==='mkdir'){
        await invalidateToolFileMeta(id,revision,instance);
      }
      return result;
    }catch(err){
      if(!isNetworkFailure(err))throw err;
      if(op==='list'){
        const cached=await idbGet('resources',resourceKey(id,revision,instance,'list',name));
        if(cached&&Array.isArray(cached.value))return cached.value;
        // Synthesize directory entries from locally cached/written files if list wasn't primed online
        const allRes=await idbGetAll('resources');
        const seen=new Map();
        const prefix=name?name+'/':'';
        for(const item of allRes){
          if(!item||item.workspace!==workspace||String(item.toolId)!==String(id)||item.kind!=='file'||!sameInstall(item,revision,instance))continue;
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
        const cached=await idbGet('resources',resourceKey(id,revision,instance,op,name));
        if(cached)return cached.value;
        return op==='exists'?false:null;
      }
      throw Object.assign(Error('offline_unavailable'),{code:'offline_unavailable'});
    }
  }

  // The offline package is separate from HTTP caching. A private asset needs
  // explicit owner approval for this exact installation and asset epoch.
  function offlineAssetAllowed(r,assetBase){
    const policy=r.headers.get('Cache-Control')||'';
    if(r.redirected||/(?:^|,)\s*(?:no-store|must-revalidate)\b/i.test(policy)||
       /(?:^|,)\s*(?:cookie|authorization|\*)\s*(?:,|$)/i.test(r.headers.get('Vary')||''))return false;
    return r.headers.get('X-BookStark-Offline-Asset')===assetBase||
      !/(?:^|,)\s*(?:private|no-cache)\b/i.test(policy);
  }
  async function warmToolAssets(meta){
    if(!authenticated||!meta||meta._offline||meta.distribution!=='files'||!meta.asset_base||typeof caches==='undefined')return;
    try{
      const match=/^\/api\/tool-assets\/([a-zA-Z0-9_-]+)\/[a-zA-Z0-9_-]+\/$/.exec(meta.asset_base);
      if(!match||match[1]!==meta.instance)return;
      const inPackage=url=>url.origin===location.origin&&url.pathname.startsWith(meta.asset_base);
      const assetBaseUrl=new URL(meta.asset_base,location.origin).href;
      const base=new URL('./',new URL(meta.entry||'index.html',assetBaseUrl)).href;
      const doc=new DOMParser().parseFromString(meta.content||'','text/html');
      const urls=new Set();
      doc.querySelectorAll('script[src],link[href],img[src]').forEach(el=>{
        const raw=el.getAttribute('src')||el.getAttribute('href')||'';
        if(!raw||raw.startsWith('data:')||raw.startsWith('blob:')||raw.startsWith('#'))return;
        try{
          const resolved=new URL(raw,base);
          if(inPackage(resolved))urls.add(resolved.href);
        }catch(_){}
      });
      // Also warm declared package assets (e.g. runtime JSON/WASM/module files loaded via fetch/import)
      if(Array.isArray(meta.package_files)){
        for(const rel of meta.package_files){
          if(!rel||typeof rel!=='string')continue;
          try{
            const encoded=rel.split('/').map(encodeURIComponent).join('/');
            const resolved=new URL(encoded,assetBaseUrl);
            if(inPackage(resolved))urls.add(resolved.href);
          }catch(_){}
        }
      }
      const cache=await caches.open('bookstark-tools-v1');
      async function warm(href){
        const cached=await cache.match(href);
        const headers={...ownerHeaders};
        const etag=cached?.headers.get('ETag');
        if(etag&&offlineAssetAllowed(cached,meta.asset_base))headers['If-None-Match']=etag;
        const resp=await fetch(href,{headers,credentials:'same-origin',mode:'same-origin',cache:'no-store',redirect:'manual'});
        if(offlineAssetAllowed(resp,meta.asset_base)){
          if(resp.status===304&&etag&&headers['If-None-Match']&&resp.headers.get('ETag')===etag)return cached;
          if(resp.status===200){await cache.put(href,resp.clone());return resp;}
        }
        if(cached&&(resp.type==='opaqueredirect'||[200,304,401,403,404,410].includes(resp.status)||
          /(?:^|,)\s*no-store\b/i.test(resp.headers.get('Cache-Control')||'')))await cache.delete(href);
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
              if(inPackage(resolved)&&!urls.has(resolved.href))subUrls.add(resolved.href);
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

  async function clearOfflineData(){
    // Explicit cache maintenance, not deletion of pending or quarantined work.
    if(!authenticated)return;
    await idbDelete('lists',workspace);
    for(const store of ['runtimes','resources']){
      for(const item of await idbGetAll(store)){
        if(item.workspace===workspace&&item.kind!=='secret')await idbDelete(store,item.key);
      }
    }
  }

  window.addEventListener('online',()=>{
    if(authenticated)flushOfflineQueue().catch(()=>{});
  });

  window.BookStarkMarketStore={
    authenticated,list,cachedList,get,install,remove,patch,writeData,database,storage,clearData,file,fileOperation,vaultSnapshot,
    snapshot,cachedTools,flushOfflineQueue,pendingCount,warmToolAssets,clearOfflineData,
    toolUsage,setPinned,markOpened
  };
})();
