(function(){'use strict';
window.BookStarkToolMarket={mount(main){
 if(!main)return()=>{};
 let alive=true;const lifecycle=new AbortController(),dialogs=new Set(),$=id=>main.querySelector('#'+id);
 const U=ToolMarketUI,{text:t,esc:e,api,modal:openModal,button,size,errorText}=U,store=BookStarkMarketStore,params=new URLSearchParams(location.search);
 function modal(...args){if(!alive)throw Error('inactive');const d=openModal(...args);dialogs.add(d);d.addEventListener('close',()=>dialogs.delete(d),{once:true});return d;}
 const categories=[['all','全部','All'],['document','文档处理','Documents'],['image','图片处理','Images'],['media','音视频','Media'],['development','开发','Development'],['productivity','效率','Productivity'],['other','其他','Other']];
 const sortOptions=[['recent','最近使用','Recently used'],['updated','最近更新','Recently updated'],['name','名称','Name'],['size','下载大小','Download size']];
 const defaultSort=sortOptions[0][0];
 let catalog=[],installed=[],rows=[],selected=Number(params.get('selected'))||0,category=params.get('category')||'all',state=params.get('status')||'all',sort=params.get('sort')||defaultSort,query=params.get('q')||'',layout=params.get('layout')==='list'?'list':'grid',page=Math.trunc(Number(params.get('page')))||1,take=[12,24,48].includes(Number(params.get('take')))?Number(params.get('take')):12,source='',externalOrigin='',busy=false,loadVersion=0;
 if(!categories.some(c=>c[0]===category))category='all';if(!['all','installed','updates','uninstalled'].includes(state))state='all';if(!sortOptions.some(([key])=>key===sort))sort=defaultSort;
 const skeletons=$('marketItems').innerHTML,pagePosition=$('marketPagePosition'),cardCache=new WeakMap();let loading=true,suppressMarketChange=0;
 let preview=null,revoked=false;
 const denied=err=>[401,403].includes(err?.httpStatus||err?.status);
 const lang=document.documentElement.lang;
 const collator=new Intl.Collator(lang,{numeric:true});
 const timeFormat=new Intl.DateTimeFormat(lang,{hour:'2-digit',minute:'2-digit'});
 const dateFormat=new Intl.DateTimeFormat(lang,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
 const shortYearDateFormat=new Intl.DateTimeFormat(lang,{year:'numeric',month:'2-digit',day:'2-digit'});
 const fullDateFormat=new Intl.DateTimeFormat(lang,{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
 const version=row=>'v'+row.version;
 function normalizeTimestamp(raw){
  const n=Number(raw);
  if(!Number.isFinite(n)||n<=0)return 0;
  if(n>=1e9&&n<1e12)return n*1000;
  return n>=946684800000?n:0;
 }
 function formatTimestamp(raw){
  const ms=normalizeTimestamp(raw);
  if(!ms)return null;
  const date=new Date(ms);
  if(Number.isNaN(date.getTime()))return null;
  const now=new Date(),yesterday=new Date(now);
  yesterday.setDate(yesterday.getDate()-1);
  const day=date.toDateString();
  const fullLabel=fullDateFormat.format(date);
  let shortLabel=date.getFullYear()===now.getFullYear()?dateFormat.format(date):shortYearDateFormat.format(date);
  if(day===now.toDateString())shortLabel=t('今天 ','Today ')+timeFormat.format(date);
  else if(day===yesterday.toDateString())shortLabel=t('昨天 ','Yesterday ')+timeFormat.format(date);
  return {date,iso:date.toISOString(),shortLabel,fullLabel};
 }
 function rowServer(row){const raw=row.id<0?(row.source||source||''):'';if(raw){try{const u=new URL(raw);return {host:u.host,origin:u.origin,remote:u.origin!==location.origin};}catch(_){}}return {host:location.host,origin:location.origin,remote:false};}
 function serverBadge(row){const s=rowServer(row),title=(s.remote?t('来源服务端：','Source server: '):t('本站服务端：','Current server: '))+s.origin;return '<span class="tag-badge market-source-badge '+(s.remote?'is-remote':'is-local')+'" data-tool-server="'+e(s.host)+'" title="'+e(title)+'"><i class="fa-solid '+(s.remote?'fa-server':'fa-house')+'" aria-hidden="true"></i><span>'+e(s.host)+'</span></span>';}
 function status(value){if(!alive)return;const el=$('marketStatus');el.hidden=!value;el.textContent=value;}
 const action=(name,id,label,primary=false)=>'<button type="button" class="bs-btn '+(primary?'bs-btn-primary':'bs-btn-cancel')+'" data-market-action="'+name+'" data-id="'+id+'">'+e(label)+'</button>';
 function updateURL(){
  const u=new URL(location.href);u.searchParams.set('type','tool');u.searchParams.delete('tab');
  for(const [key,value,defaultValue]of [['category',category,'all'],['status',state,'all'],['sort',sort,defaultSort],['q',query,''],['layout',layout,'grid'],['page',String(page),'1'],['take',String(take),'12'],['selected',String(selected),'0']]){
   value===defaultValue?u.searchParams.delete(key):u.searchParams.set(key,value);
  }
  window.BookStarkPublicFeed.updateURL(u);
  for(const link of main.querySelectorAll('a[data-tool-open]'))link.href=U.toolURL(link.dataset.toolOpen);
  for(const link of main.querySelectorAll('#marketCategories a')){
   if(link.dataset.category===category)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
   const target=new URL(u);target.searchParams.delete('page');target.searchParams.delete('selected');
   link.dataset.category==='all'?target.searchParams.delete('category'):target.searchParams.set('category',link.dataset.category);
   link.href=target.pathname+target.search;
  }
  revealActiveTab(main.querySelector('#marketCategories>div'));
 }
 function rowActions(row){const local=row.local,publishItem=row.publish_url?'<a class="bs-action-menu-item" role="menuitem" href="'+e(row.publish_url)+'">'+t('发布设置','Publish settings')+'</a>':'',dropdown=items=>'<div class="bs-action-dropdown market-card-menu"><button type="button" class="bs-action-dd-btn row-action" data-bs-action-dropdown-toggle aria-haspopup="menu" aria-expanded="false" aria-label="'+t('更多操作','More actions')+'"><i class="fa-solid fa-ellipsis" aria-hidden="true"></i></button><div class="bs-action-dd-menu" role="menu">'+items+'</div></div>';if(!local)return action('install',row.id,t('安装','Install'),true)+(publishItem?dropdown(publishItem):'');const menu=(name,label)=>'<button type="button" class="bs-action-menu-item" role="menuitem" data-market-action="'+name+'" data-id="'+row.id+'">'+e(label)+'</button>';return '<a class="bs-btn '+(row.update?'bs-btn-cancel':'bs-btn-primary')+'" data-tool-open="'+row.id+'" href="'+e(U.toolURL(row.id))+'">'+t('打开','Open')+'</a>'+(row.update?action('update',row.id,t('更新','Update'),true):'')+dropdown(menu('update',t('检查更新','Check for update'))+menu('uninstall',t('卸载','Uninstall'))+publishItem);}
 function pinButton(row,usage){
  if(!row.local)return '';
  const hint=usage.pinned?t('取消置顶','Unpin'):t('置顶','Pin');
  return '<button type="button" class="row-action market-card-pin" data-tool-pin="'+row.id+'" aria-pressed="'+usage.pinned+'" aria-label="'+e(t('置顶','Pin')+' '+row.title)+'" title="'+e(hint)+'"><i class="fa-solid fa-thumbtack" aria-hidden="true"></i></button>';
 }
 function lastOpened(usage){
  if(sort!=='recent'||!usage?.opened)return '';
  const ts=formatTimestamp(usage.opened);
  if(!ts)return '';
  return '<time class="market-tool-opened" datetime="'+ts.iso+'" title="'+e(t('上次打开：','Last opened: ')+ts.fullLabel)+'" aria-label="'+e(t('上次打开：','Last opened: ')+ts.fullLabel)+'">'+e(t('上次打开 ','Opened ')+ts.shortLabel)+'</time>';
 }
 function updatedTime(row){
  const ts=formatTimestamp(row.updated);
  if(!ts)return '';
  return '<time class="market-tool-updated" datetime="'+ts.iso+'" title="'+e(t('更新时间：','Updated: ')+ts.fullLabel)+'" aria-label="'+e(t('更新时间：','Updated: ')+ts.fullLabel)+'">'+e(t('更新于 ','Updated ')+ts.shortLabel)+'</time>';
 }
 const updatedAt=row=>row.updated||row.local?.installed||0;
 function compareRows(a,b,usage){
  const first=usage.get(a.id),second=usage.get(b.id);
  const pinOrder=Number(second?.pinned||false)-Number(first?.pinned||false);
  if(pinOrder)return pinOrder;
  const nameOrder=collator.compare(a.title||'',b.title||'');
  if(sort==='name')return nameOrder;
  if(sort==='size')return (a.size||0)-(b.size||0)||nameOrder;
  const updateOrder=updatedAt(b)-updatedAt(a);
  if(sort==='updated')return updateOrder||nameOrder;
  return (second?.opened||0)-(first?.opened||0)||updateOrder||nameOrder;
 }
 function card(row,usage){
  const category=(categories.find(c=>c[0]===row.category)||categories[6])[lang.startsWith('zh')?1:2];
  const heading=preview?e(row.title):`<button data-market-action="details" data-id="${row.id}" type="button" aria-controls="marketDetail" aria-expanded="${row.id===selected}">${e(row.title)}</button>`;
  // The runner checks the installation again. A preview cannot grant permissions or mutate it.
  const actions=preview?`<a class="bs-btn bs-btn-primary" data-tool-open="${row.id}" href="${e(U.toolURL(row.id))}">${t('打开','Open')}</a>`:rowActions(row);
  return `<article class="market-card${row.id===selected?' is-selected':''}" data-tool-id="${row.id}">
   <div class="market-card-top">${BookStarkToolAppearance.html(row)}
    <div class="market-card-body">
     <div class="market-card-heading"><h2>${heading}</h2>${preview?'':pinButton(row,usage)}</div>
     <p>${e(row.description)}</p>
     <div class="market-meta"><span class="tag-badge">${e(category)}</span><span>${e(version(row))}</span><span>${t('约 ','About ')+size(row.size)}</span>${serverBadge(row)}${updatedTime(row)}${lastOpened(usage)}</div>
    </div>
   </div>
   <div class="market-card-footer">
    <div class="market-meta"><span class="tag-badge market-install-state ${row.update?'has-update':row.local?'is-installed':''}">${row.update?t('有更新','Update'):row.otherSource?t('其他来源已安装','Installed from another source'):row.local?t('已安装','Installed'):t('未安装','Not installed')}</span></div>
    <div class="market-actions">${actions}</div>
   </div>
  </article>`;
 }
 function computeView(){
  const localRows=preview||installed,localMap=new Map(localRows.map(x=>[x.id,x])),merged=new Map();
  if(!preview)for(const row of catalog){
   const local=localMap.get(row.id);
   merged.set(row.id,{...row,local,update:!!local&&local.revision!==row.revision});
  }
  for(const row of localRows){
   if(!merged.has(row.id)){
    const otherSource=!!externalOrigin&&rowServer(row).origin!==externalOrigin;
    merged.set(row.id,{...row,local:row,update:false,otherSource});
   }
  }
  rows=[...merged.values()];
  const filtered=rows.filter(row=>(category==='all'||row.category===category)&&[row.title,row.description,row.author,rowServer(row).host].some(v=>(v||'').toLocaleLowerCase().includes(query.toLocaleLowerCase()))&&(state==='all'||state==='installed'&&row.local||state==='updates'&&row.update||state==='uninstalled'&&!row.local));
  const usage=new Map(filtered.filter(row=>row.local).map(row=>[row.id,store.toolUsage(row.id)]));
  filtered.sort((a,b)=>compareRows(a,b,usage));
  const totalPages=Math.ceil(filtered.length/take);
  if(!loading)page=Math.min(Math.max(1,page),Math.max(1,totalPages));
  return {filtered,usage,totalPages,slice:filtered.slice((page-1)*take,page*take)};
 }
 function syncChrome(filtered,totalPages){
  $('marketResultCount').textContent=filtered.length+t(' 个结果',filtered.length===1?' result':' results');
  if(pagePosition){
   pagePosition.hidden=totalPages<=1;
   const number='<strong>'+page+'</strong>';
   const label=totalPages>1?t('第 '+number+' 页<span> / 共 '+totalPages+' 页</span>','Page '+number+'<span> of '+totalPages+'</span>'):'';
   if(pagePosition.innerHTML!==label)pagePosition.innerHTML=label;
  }
  const items=$('marketItems');
  renderPagination('marketPagination',page,totalPages,value=>{
   page=value;selected=0;
   render();
   items.scrollIntoView({block:'start',behavior:'instant'});
   items.querySelector('[data-market-action="details"]')?.focus({preventScroll:true});
  });
  updateURL();
  if(preview){$('marketDetail').hidden=true;$('marketDetail').replaceChildren();}else detail();
  const publish=$('marketPublish');if(publish)publish.href=U.publicationChoiceURL();
 }
 function parseCard(html){
  const tpl=document.createElement('template');tpl.innerHTML=html.trim();const node=tpl.content.firstElementChild;if(node)cardCache.set(node,html);return node;
 }
 function render({patchIds=null}={}){
  if(!alive)return;
  const items=$('marketItems');items.classList.toggle('is-list',layout==='list');
  $('marketGridView').setAttribute('aria-pressed',String(layout==='grid'));$('marketListView').setAttribute('aria-pressed',String(layout==='list'));
  const focused=items.contains(document.activeElement)?document.activeElement.dataset.toolOpen:null;
  if(loading&&(!preview?.length||state!=='installed')){
   if(items.querySelector('[data-tool-id]'))items.innerHTML=skeletons;
   updateURL();return;
  }
  items.setAttribute('aria-busy',String(loading));
  const {filtered,usage,totalPages,slice}=computeView();
  const domCards=[...items.querySelectorAll(':scope > article.market-card[data-tool-id]')];
  const sameOrder=domCards.length===slice.length&&slice.length>0&&domCards.every((el,i)=>Number(el.dataset.toolId)===slice[i].id);
  if(sameOrder&&patchIds){
   const targets=patchIds==='all'?null:new Set(patchIds);
   for(let i=0;i<slice.length;i++){
    const row=slice[i];
    if(targets&&!targets.has(row.id))continue;
    const html=card(row,usage.get(row.id));
    if(cardCache.get(domCards[i])!==html)domCards[i].replaceWith(parseCard(html));
   }
  }else if(slice.length){
   const frag=document.createDocumentFragment();
   for(const row of slice)frag.append(parseCard(card(row,usage.get(row.id))));
   items.replaceChildren(frag);
  }else if(loading){
   items.innerHTML=skeletons;
  }else{
   items.innerHTML='<div class="market-empty">'+(rows.length?t('没有符合筛选条件的工具。','No tools match these filters.'):t('暂无工具。','No tools yet.'))+'</div>';
  }
  if(loading)updateURL();else syncChrome(filtered,totalPages);
  if(focused&&document.activeElement?.dataset.toolOpen!==focused)items.querySelector('[data-tool-open="'+focused+'"]')?.focus({preventScroll:true});
 }
 function mergeCatalogMeta(pkg){
  if(!pkg||pkg.id==null)return;
  const idx=catalog.findIndex(x=>x.id===pkg.id);
  if(idx<0)return;
  const keep=catalog[idx];
  catalog[idx]={...keep,title:pkg.title??keep.title,description:pkg.description??keep.description,author:pkg.author??keep.author,category:pkg.category??keep.category,version:pkg.version??keep.version,revision:pkg.revision??keep.revision,size:pkg.size??keep.size,asset_count:pkg.asset_count??keep.asset_count,updated:pkg.updated??keep.updated,notes:pkg.notes??keep.notes,permissions:pkg.permissions??keep.permissions,icon:pkg.icon??keep.icon,icon_style:pkg.icon_style??keep.icon_style,icon_color:pkg.icon_color??keep.icon_color};
 }
 function revoke(){
  ++loadVersion;
  revoked=true;
  installed=[];catalog=[];rows=[];preview=null;loading=false;
  for(const d of dialogs)d.close();
  $('marketItems').replaceChildren();$('marketItems').setAttribute('aria-busy','false');
  $('marketDetail').hidden=true;$('marketDetail').replaceChildren();
  $('marketPagination').replaceChildren();$('marketResultCount').textContent='';
  if(pagePosition)pagePosition.hidden=true;
  $('marketCheck')?.removeAttribute('aria-busy');
  $('marketCheck')?.querySelector('i')?.classList.remove('fa-spin');
  status(t('请重新登录后刷新。','Sign in again and refresh.'));
 }
 async function refreshOneTool(id,{action:kind='',pkg=null}={}){
  if(!alive)return;
  if(loading||preview)return load();
  const token=loadVersion;
  const targetId=Number(id);
  if(!Number.isFinite(targetId))return load({silent:true});
  try{
   if(kind==='remove'){
    installed=installed.filter(x=>x.id!==targetId);
    render({patchIds:[targetId]});
    return;
   }
   if(pkg)mergeCatalogMeta(pkg);
   else if(catalog.some(x=>x.id===targetId)){
    try{mergeCatalogMeta(await getPackage(targetId));}catch(_){}
    if(!alive||token!==loadVersion)return;
   }
   if(store.authenticated){
    let fallback=false;
    const nextInstalled=await store.list({onFallback(){fallback=true;}});
    if(!alive||token!==loadVersion)return;
    if(fallback)return load();
    installed=nextInstalled;
   }
   render({patchIds:[targetId]});
  }catch(err){
   if(!alive||token!==loadVersion)return;
   if(denied(err))return revoke();
   await load({silent:true});
  }
 }
 async function load({silent=false}={}){
  if(!alive)return;
  const token=++loadVersion,host=$('marketItems'),checkBtn=$('marketCheck');
  const keepCards=silent&&!loading&&!preview;
  if(!keepCards){
   loading=true;preview=null;installed=[];catalog=[];
   host.setAttribute('aria-busy','true');host.innerHTML=skeletons;host.classList.toggle('is-list',layout==='list');
   $('marketDetail').hidden=true;$('marketPagination').replaceChildren();$('marketResultCount').textContent=t('正在加载…','Loading…');status('');
   if(pagePosition)pagePosition.hidden=true;
  }else{
   host.setAttribute('aria-busy','true');
   checkBtn?.setAttribute('aria-busy','true');
   checkBtn?.querySelector('i')?.classList.add('fa-spin');
  }
  let requestedSource=location.origin+'/market',publicMarketOrigin='',waiting=true;
  externalOrigin='';
  try{
   if(store.authenticated){
    // Never wait for IndexedDB to start the owner-checked server request.
    if(!keepCards&&!revoked&&state==='installed'&&store.cachedList){
     store.cachedList().then(tools=>{
      if(!alive||token!==loadVersion||!waiting||!tools?.length)return;
      preview=tools;render({patchIds:'all'});
     });
    }
    let fallback=false;
    const nextInstalled=await store.list({onFallback(){fallback=true;}});
    waiting=false;
    if(!alive||token!==loadVersion)return;
    if(fallback){
     if(revoked)return revoke();
     installed=[];catalog=[];preview=nextInstalled;loading=false;
     render({patchIds:'all'});if(!keepCards)U.restoreMarketPosition();
     return;
    }
    // Drop removed or replaced installations before a slow catalog request finishes.
    const changed=keepCards&&installed.some(old=>!nextInstalled.some(row=>row.id===old.id&&row.instance===old.instance&&row.revision===old.revision));
    installed=nextInstalled;
    if(preview||changed){
     if(preview)preview=nextInstalled;
     render({patchIds:'all'});
    }
    let config;
    try{config=await U.config();}catch(err){if(denied(err))throw err;config={url:requestedSource};}
    if(!alive||token!==loadVersion)return;
    requestedSource=params.get('server')||config.url;
    publicMarketOrigin=config.public_market_origin;
   }
   source=requestedSource;
   const origin=new URL(source).origin;
   externalOrigin=origin===location.origin||origin===publicMarketOrigin?'':origin;
   const result=externalOrigin?await api('/api/tool-sources','POST',{server:source}):await api('/api/tool-market');
   if(!alive||token!==loadVersion)return;
   revoked=false;preview=null;catalog=result.tools;loading=false;status('');render({patchIds:'all'});if(!keepCards)U.restoreMarketPosition();
  }catch(err){
   waiting=false;
   if(!alive||token!==loadVersion)return;
   if(denied(err))return revoke();
   preview=null;
   if(!keepCards)catalog=[];
   loading=false;status(errorText(err)+(installed.length?t(' 已安装的工具仍可使用。',' Installed tools remain available.'):''));render(keepCards?{patchIds:'all'}:{});if(!keepCards)U.restoreMarketPosition();
  }finally{
   if(token===loadVersion){
    checkBtn?.removeAttribute('aria-busy');
    checkBtn?.querySelector('i')?.classList.remove('fa-spin');
   }
  }
 }

 // The inline detail sits before the entire grid. Bring it into view only on an
 // explicit open, never when restoring history, refreshing or typing in the search box.
 function openDetail(id){
  selected=id;
  render();
  const panel=$('marketDetail');
  if(panel.hidden)return;
  panel.scrollIntoView({block:'start',behavior:'instant'});
  panel.focus({preventScroll:true});
 }
 function closeDetail(){
  const id=selected;
  selected=0;
  render();
  const opener=main.querySelector('[data-market-action="details"][data-id="'+id+'"]')||$('marketQuery');
  opener.scrollIntoView({block:'center',behavior:'instant'});
  opener.focus({preventScroll:true});
 }
 $('marketDetail').addEventListener('keydown',event=>{
  if(event.key!=='Escape'||event.defaultPrevented)return;
  event.preventDefault();closeDetail();
 },{signal:lifecycle.signal});
 function detail(){const host=$('marketDetail'),row=rows.find(x=>x.id===selected);host.hidden=!row;if(!row){host.replaceChildren();return;}const p=row.permissions||{},srv=rowServer(row),updated=formatTimestamp(row.updated);
 host.innerHTML='<div class="market-detail-title">'+BookStarkToolAppearance.html(row)+'<div><h2>'+e(row.title)+'</h2><p class="market-muted">'+e(row.author)+' · '+e(version(row))+'</p></div><button type="button" data-close aria-label="'+t('关闭详情','Close details')+'">✕</button></div><p class="market-muted">'+e(row.description)+'</p><dl><dt>'+t('来源服务端','Source server')+'</dt><dd>'+e(srv.origin)+(srv.remote?'':t('（本站）',' (this server)'))+'</dd>'+(updated?'<dt>'+t('更新时间','Updated')+'</dt><dd><time datetime="'+updated.iso+'">'+e(updated.fullLabel)+'</time></dd>':'')+'<dt>'+t('预计下载大小','Estimated download size')+'</dt><dd>'+size(row.size)+'</dd><dt>'+t('资源数量','Resources')+'</dt><dd>'+String(row.asset_count||0)+'</dd><dt>'+t('安装权限','Installation access')+'</dt><dd>'+e(({public:t('公开工具','Public tool'),members:t('指定成员','Selected members'),login:t('需登录此市场','Marketplace sign-in required')})[row.access]||t('跟随市场设置','Marketplace policy'))+'</dd></dl><h3>'+t('使用权限','Required capabilities')+'</h3>'+BookStarkToolPermissions.list(p)+'<button type="button" class="bs-btn bs-btn-primary market-install" data-market-action="'+(installed.some(x=>x.id===row.id)?'update':'install')+'" data-id="'+row.id+'">'+(installed.some(x=>x.id===row.id)?t('检查更新','Check for update'):(window.BookStarkHost?.available?t('安装到此设备','Install on this device'):t('安装到当前工作区','Install to this workspace')))+' · '+size(row.size)+'</button>'+(row.notes?'<h3>'+t('更新说明','Release notes')+'</h3><p class="market-muted">'+e(row.notes)+'</p>':'');
 const history=document.createElement('button');history.type='button';history.className='bs-btn bs-btn-cancel';history.textContent=t('更新记录','Release history');history.onclick=async()=>{const d=modal(t('更新记录','Release history'),'<p role="status">'+t('正在读取…','Loading…')+'</p>');try{const result=await api((row.id<0?'/api/tool-sources/':'/api/tool-market/')+row.id+'/history');d.querySelector('p').outerHTML='<div class="market-form">'+(result.versions.length?result.versions.map(v=>{const created=formatTimestamp(v.created);return '<div class="market-review"><div class="market-review-head"><strong>v'+e(v.version)+'</strong>'+(created?'<time class="market-review-time" datetime="'+created.iso+'">'+e(created.fullLabel)+'</time>':'')+'</div><p>'+e(v.notes||t('未填写更新说明','No release notes'))+'</p><p class="market-muted">'+size(v.size)+'</p></div>';}).join(''):'<p>'+t('暂无更新记录','No release history')+'</p>')+'</div>';}catch(_){d.querySelector('p').textContent=t('此市场暂未提供更新记录。','Release history is unavailable from this marketplace.');}};host.append(history);
 host.querySelector('[data-close]').onclick=closeDetail;
 }
 async function getPackage(id){return api(id<0?'/api/tool-sources/'+id+'?metadata=1':'/api/tool-market/'+id+'?metadata=1');}
 function toolMarketSource(id){if(id>=0)return location.origin+'/market';const row=installed.find(x=>x.id===id)||catalog.find(x=>x.id===id);return row?.source?new URL(row.source).origin+'/market':source;}
 async function install(id){if(!store.authenticated){location.href='/login?next='+encodeURIComponent('/shares?type=tool&selected='+id);return;}let pkg;const marketSource=toolMarketSource(id);
  try{pkg=await getPackage(id);}catch(err){if(err.message==='market_login_required'||err.status===401){if(!alive)return;if(!await U.marketLogin(marketSource,undefined,{signal:lifecycle.signal}))return;pkg=await getPackage(id);}else throw err;}
  if(!alive)return;
  const old=installed.find(x=>x.id===id);if(old?.revision===pkg.revision){status(t('已经是最新版本','Already up to date'));return;}
  const progressMarkup='<div class="market-install-progress" hidden><p data-progress-label role="status"></p><progress aria-label="'+e(t('安装进度','Installation progress'))+'"></progress></div>';
  const p=pkg.permissions||{},d=modal(old?t('确认更新工具','Confirm tool update'):t('确认安装工具','Confirm tool installation'),'<div class="market-form"><h3>'+e(pkg.title)+' · '+e(version(pkg))+'</h3><p>'+t('来源：','Source: ')+e(marketSource)+'</p><div class="market-info">'+t('预计下载大小：','Estimated download size: ')+size(pkg.size)+'</div><h3>'+t('需要使用的能力','Required capabilities')+'</h3>'+BookStarkToolPermissions.list(p)+(old?'<p>'+t('更新保留已有使用数据。','Updates retain your existing data.')+'</p>':'')+progressMarkup+'<p data-status role="status" hidden></p><div class="market-actions">'+button(t('取消','Cancel'))+button((old?t('确认更新','Confirm update'):t('确认安装','Confirm installation'))+' · '+size(pkg.size),true)+'</div></div>');
  const [cancel,confirm]=d.querySelectorAll('.market-actions button'),close=d.querySelector('.bs-form-dialog-head button');
  const progress=d.querySelector('.market-install-progress'),bar=progress.querySelector('progress'),label=progress.querySelector('[data-progress-label]'),error=d.querySelector('[data-status]');
  let lastAnnouncement=0;
  function showProgress({stage,completed=0,total=0}){
   progress.hidden=false;
   if(stage==='resources'&&total>0){
    bar.max=total;bar.value=completed;
    const now=Date.now();
    if(completed===0||completed===total||now-lastAnnouncement>=250){
     label.textContent=t('正在获取资源（'+completed+' / '+total+' 个）','Fetching resources ('+completed+' / '+total+')');
     lastAnnouncement=now;
    }
    return;
   }
   bar.removeAttribute('value');
   label.textContent=stage==='saving'?t('正在写入工具…','Saving tool…'):stage==='resources'?t('正在获取资源…','Fetching resources…'):t('正在准备安装…','Preparing installation…');
  }
  cancel.onclick=()=>d.close();
  d.addEventListener('cancel',event=>{if(confirm.disabled)event.preventDefault();});
  confirm.onclick=async()=>{
   confirm.disabled=cancel.disabled=close.disabled=true;
   error.hidden=true;
   showProgress({stage:'preparing'});
   try{
    suppressMarketChange++;
    try{await store.install(pkg,old?.revision,old?.instance,showProgress);}finally{suppressMarketChange--;}
    d.close();await refreshOneTool(id,{action:'install',pkg});status(old?t('已更新到 '+version(pkg),'Updated to '+version(pkg)):t('安装完成，可通过「已安装」筛选查看。','Installed. Use the Installed filter to find it.'));
   }catch(err){
    progress.hidden=true;error.hidden=false;
    error.textContent=err.message==='install_interrupted'?t('未收到安装结果，请刷新工具列表确认安装状态。','Installation result was interrupted. Refresh the tool list to check its status.'):errorText(err);
    confirm.disabled=cancel.disabled=close.disabled=false;
   }
  };
 }
 main.addEventListener('click',event=>{
  if(event.target.closest('a[data-tool-open]'))U.rememberMarketPosition();
  const pin=event.target.closest('[data-tool-pin]');
  if(!pin)return;
  const id=Number(pin.dataset.toolPin);
  const pinned=pin.getAttribute('aria-pressed')!=='true';
  store.setPinned(id,pinned);
  if(pinned)page=1;
  render();
  (main.querySelector('[data-tool-pin="'+id+'"]')||$('marketQuery')).focus();
 },{signal:lifecycle.signal});
 main.addEventListener('click',async event=>{const b=event.target.closest('[data-market-action]');if(!b||busy)return;const id=Number(b.dataset.id);BSActionDropdown.close(b.closest('.bs-action-dropdown'));if(b.dataset.marketAction==='details'){openDetail(id);return;}busy=true;try{if(['install','update'].includes(b.dataset.marketAction))await install(id);else if(b.dataset.marketAction==='uninstall'){const row=installed.find(x=>x.id===id);const d=modal(t('卸载工具','Uninstall tool'),'<div class="market-form"><p>'+e(row.title)+'</p><p class="market-muted">'+t('来源服务端：','Source server: ')+e(rowServer(row).origin)+'</p>'+U.check('keep',t('保留使用数据，重新安装时恢复','Keep data and restore it on reinstall'),true)+'<p role="status" data-status></p><div class="market-actions">'+button(t('取消','Cancel'))+button(t('确认卸载','Uninstall'),true)+'</div></div>');const buttons=d.querySelectorAll('.market-actions button');buttons[0].onclick=()=>d.close();buttons[1].onclick=async()=>{buttons[1].disabled=true;try{suppressMarketChange++;try{await store.remove(id,row.revision,row.instance,d.querySelector('[name=keep]').checked);}finally{suppressMarketChange--;}d.close();await refreshOneTool(id,{action:'remove'});}catch(err){d.querySelector('[data-status]').textContent=errorText(err);buttons[1].disabled=false;}};}}catch(err){status(errorText(err));}finally{busy=false;}},{signal:lifecycle.signal});

 const stateOptions=[['all','全部状态','All statuses','全部','All'],['installed','已安装','Installed','已安装','Installed'],['updates','有更新','Updates available','有更新','Updates'],['uninstalled','未安装','Not installed','未安装','Not installed']];
 const options=(id,values,value)=>{const select=$(id);const matches=select.options.length===values.length&&values.every(([key],i)=>select.options[i]?.value===key);if(!matches)select.innerHTML=values.map(([key,zh,en])=>'<option value="'+key+'">'+e(t(zh,en))+'</option>').join('');select.value=value;};
 const categoryHost=main.querySelector('#marketCategories>div');
 const existingCategories=categoryHost.querySelectorAll('a[data-category]');
 if(existingCategories.length!==categories.length||!categories.every(([key],i)=>existingCategories[i]?.dataset.category===key)){
  categoryHost.innerHTML=categories.map(([key,zh,en])=>'<a href="/market" data-category="'+key+'">'+e(t(zh,en))+'</a>').join('');
 }
 categoryHost.addEventListener('click',event=>{
  const link=event.target.closest('a[data-category]');
  if(!link||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();category=link.dataset.category;page=1;selected=0;render();
 },{signal:lifecycle.signal});
 updateURL();
 options('marketState',stateOptions,state);options('marketSort',sortOptions,sort);
 const filterPanel=$('marketFilterPanel'),filterToggle=$('marketFilterToggle'),filterDot=filterToggle?.querySelector('.market-filter-dot');
 if(filterPanel){
  filterPanel.innerHTML='<div class="market-filter-head"><span class="market-filter-title">'+e(t('筛选与排序','Filter & sort'))+'</span><button type="button" class="market-filter-reset" data-market-filter-reset hidden>'+e(t('重置','Reset'))+'</button></div><div class="market-filter-section"><div class="market-filter-label">'+e(t('安装状态','Installation status'))+'</div><div class="market-filter-pills">'+stateOptions.map(([key,,,zhShort,enShort])=>'<button type="button" class="market-filter-pill" data-market-state="'+key+'" aria-pressed="false">'+e(t(zhShort,enShort))+'</button>').join('')+'</div></div><div class="market-filter-section"><div class="market-filter-label">'+e(t('排序方式','Sort'))+'</div><div class="market-filter-pills">'+sortOptions.map(([key,zh,en])=>'<button type="button" class="market-filter-pill" data-market-sort="'+key+'" aria-pressed="false">'+e(t(zh,en))+'</button>').join('')+'</div></div>';
  filterPanel.addEventListener('click',event=>{
   const stateBtn=event.target.closest('[data-market-state]'),sortBtn=event.target.closest('[data-market-sort]'),resetBtn=event.target.closest('[data-market-filter-reset]');
   if(stateBtn){state=stateBtn.dataset.marketState;}else if(sortBtn){sort=sortBtn.dataset.marketSort;}else if(resetBtn){state='all';sort=defaultSort;}else return;
   page=1;selected=0;syncFilters();render();
  },{signal:lifecycle.signal});
 }
 function syncFilters(){
  $('marketState').value=state;$('marketSort').value=sort;
  const active=state!=='all'||sort!==defaultSort;
  filterToggle?.classList.toggle('has-active-filter',active);
  if(filterDot)filterDot.hidden=!active;
  const resetBtn=filterPanel?.querySelector('[data-market-filter-reset]');if(resetBtn)resetBtn.hidden=!active;
  for(const btn of main.querySelectorAll('[data-market-state]')){const on=btn.dataset.marketState===state;btn.classList.toggle('is-active',on);btn.setAttribute('aria-pressed',String(on));}
  for(const btn of main.querySelectorAll('[data-market-sort]')){const on=btn.dataset.marketSort===sort;btn.classList.toggle('is-active',on);btn.setAttribute('aria-pressed',String(on));}
 }
 syncFilters();
 const filter=()=>{state=$('marketState').value;sort=$('marketSort').value;page=1;selected=0;syncFilters();render();};for(const id of ['marketState','marketSort'])$(id).onchange=filter;
 const search=$('marketQuery');search.value=query;search.placeholder=t('搜索工具','Search tools');search.oninput=event=>{query=event.target.value;page=1;selected=0;render();};$('marketSearch').onsubmit=event=>event.preventDefault();
 for(const [id,value]of [['marketGridView','grid'],['marketListView','list']])$(id).onclick=()=>{layout=value;render();};$('marketCheck').onclick=()=>load({silent:true});
 // Keep the active tool tab visible in the horizontally scrolling plaza navigation.
 const plazaNav=main.querySelector('.public-nav');
 function revealActiveTab(container){const active=container?.querySelector('[aria-current]');if(!active)return;const nav=container.getBoundingClientRect(),tab=active.getBoundingClientRect();if(tab.right>nav.right)container.scrollLeft+=tab.right-nav.right;else if(tab.left<nav.left)container.scrollLeft-=nav.left-tab.left;}
 const revealFilters=()=>{revealActiveTab(plazaNav);revealActiveTab(categoryHost);if(window.BSActionDropdown){BSActionDropdown.close($('marketFilterControl'));BSActionDropdown.close($('marketActions'));}};revealFilters();window.addEventListener('resize',revealFilters,{signal:lifecycle.signal});
 $('marketSettings')?.addEventListener('click',()=>{window.BSActionDropdown?.close($('marketActions'));U.settings({signal:lifecycle.signal}).catch(err=>status(errorText(err)));},{signal:lifecycle.signal});const publish=$('marketPublish');if(publish){publish.href=U.publicationChoiceURL();publish.addEventListener('click',()=>{window.BSActionDropdown?.close($('marketActions'));publish.href=U.publicationChoiceURL();U.rememberMarketPosition();},{signal:lifecycle.signal});}
 window.addEventListener('tool-market-source-changed',()=>load(),{signal:lifecycle.signal});window.addEventListener('tool-market-changed',event=>{
  if(suppressMarketChange>0)return;
  const info=event?.detail;
  if(info&&Number.isFinite(Number(info.id)))refreshOneTool(Number(info.id),{action:info.action});
  else load({silent:true});
 },{signal:lifecycle.signal});
 window.addEventListener('tool-usage-changed',render,{signal:lifecycle.signal});
 window.addEventListener('bs:local-change',({detail})=>{
  if(store.authenticated&&['locked','auth'].includes(detail?.state))revoke();
 },{signal:lifecycle.signal});
 window.addEventListener('online',()=>{if(preview&&!loading)load();},{signal:lifecycle.signal});
 window.addEventListener('pageshow',event=>{if(event.persisted)render();},{signal:lifecycle.signal});
 load();
 return()=>{alive=false;loadVersion++;lifecycle.abort();for(const d of dialogs)d.close();};
}};
})();
