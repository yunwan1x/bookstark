/* Fragment preprocessing only; network requests remain normal browser requests. */
(() => {
'use strict';
const modes=Object.freeze({'ysp-tea':1,h5e:2});
function supported(name){return Object.hasOwn(modes,name)&&typeof globalThis.SuperliveTsTransform?.transform==='function';}
function createFragmentLoader(name,Hls){if(!supported(name))throw Error('Unsupported live stream preprocessing');const Base=Hls.DefaultConfig.loader;
 return class LiveFragmentLoader extends Base {
  constructor(config){super(config);this.transformStopped=false;}
  load(context,config,callbacks){this.transformStopped=false;const original=callbacks.onSuccess;const wrapped={...callbacks,onSuccess:(response,stats,ctx,details)=>{
   if(this.transformStopped)return;
   try{const data=response.data;if(!(data instanceof ArrayBuffer))throw Error('Expected complete TS fragment');
    // Bound allocation and processing to a normal live fragment size.
    if(data.byteLength>32*1024*1024)throw Error('Live fragment exceeds processing limit');
    const start=performance.now(),out=globalThis.SuperliveTsTransform.transform(data,modes[name],{normalizeAvc:true});
    const duration=performance.now()-start;globalThis.SuperliveTransforms.last={mode:name,bytes:data.byteLength,ms:duration};
    if(!this.transformStopped)original({...response,data:out.buffer.slice(out.byteOffset,out.byteOffset+out.byteLength)},stats,ctx,details);
   }catch(error){if(!this.transformStopped)callbacks.onError({code:0,text:'直播码流预处理失败：'+error.message},ctx,details,stats);}
  }};super.load(context,config,wrapped);}
  abort(){this.transformStopped=true;super.abort();}
  destroy(){this.transformStopped=true;super.destroy();}
 };
}
function createRefreshingPlaylistLoader(Hls,{initialUrl,resolveFresh,refreshMs=75000,onRefresh,matchAnyPath=false}={}){
 const Base=Hls?.DefaultConfig?.loader;
 if(typeof Base!=='function')return null;
 let currentUrl=initialUrl,refreshedAt=performance.now(),refreshInFlight=null;
 const matchedUrls=new Set([initialUrl]);
 const targetPath=(()=>{try{return new URL(initialUrl).pathname;}catch{return '';}})();
 const targetFile=targetPath?targetPath.split('/').pop():'';
 function isPlaylistMatch(url){
  if(!url)return false;
  if(matchedUrls.has(url))return true;
  try{
   const u=new URL(url);
   if(matchAnyPath)return Boolean(targetFile)&&u.pathname.endsWith('/'+targetFile);
   return Boolean(targetPath)&&u.pathname===targetPath;
  }catch{return false;}
 }
 function refreshUrl(){
  if(refreshInFlight)return refreshInFlight;
  refreshInFlight=Promise.resolve().then(()=>resolveFresh()).then(res=>{
   const list=[res?.url,...(Array.isArray(res?.fallbacks)?res.fallbacks:[])].filter(Boolean);
   let picked=null;
   for(const candidate of list){
    try{
     const u=new URL(candidate);
     if(u.protocol!=='https:'||u.username||u.password)continue;
     if(matchAnyPath){
      if(!targetFile||u.pathname.endsWith('/'+targetFile)||/\.m3u8$/i.test(u.pathname)){picked=u.href;break;}
     } else if(u.pathname===targetPath){
      picked=u.href;break;
     }
    }catch{}
   }
   refreshedAt=performance.now();
   if(picked&&picked!==currentUrl){currentUrl=picked;matchedUrls.add(picked);try{onRefresh?.(picked);}catch{}return true;}
   return false;
  }).catch(()=>false).finally(()=>{refreshInFlight=null;});
  return refreshInFlight;
 }
 return class RefreshingPlaylistLoader {
  constructor(config){this.hlsConfig=config;this.inner=new Base(config);this.refreshStopped=false;}
  get context(){return this.inner?.context||null;}
  get stats(){return this.inner?.stats;}
  load(context,config,callbacks){
   this.refreshStopped=false;
   const isPlaylist=context&&(context.type==='manifest'||context.type==='level');
   if(!isPlaylist||!isPlaylistMatch(context.url)){this.inner.load(context,config,callbacks);return;}
   if(performance.now()-refreshedAt>=refreshMs)refreshUrl();
   context.url=currentUrl;
   let retried=false;
   const wrapped={...callbacks,onError:(response,ctx,networkDetails,stats)=>{
    if(this.refreshStopped)return;
    const code=Number(response?.code||0);
    if(!retried&&(code===401||code===403||code===410)){
     retried=true;
     refreshUrl().then(updated=>{
      if(this.refreshStopped)return;
      if(updated){
       try{this.inner?.destroy();}catch{}
       this.inner=new Base(this.hlsConfig);
       context.url=currentUrl;
       this.inner.load(context,config,wrapped);
      } else callbacks.onError(response,ctx,networkDetails,stats);
     });
     return;
    }
    callbacks.onError(response,ctx,networkDetails,stats);
   }};
   this.inner.load(context,config,wrapped);
  }
  abort(){this.refreshStopped=true;this.inner?.abort();}
  destroy(){this.refreshStopped=true;this.inner?.destroy();this.inner=null;}
 };
}
globalThis.SuperliveTransforms={supported,createFragmentLoader,createRefreshingPlaylistLoader,last:null};
})();
