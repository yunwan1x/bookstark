import {createStation} from './world-stations.js';
import {tr, el, button, link, read, save, icon, notify, byId} from './world-ui.js';
import {member, opId, action, tool, group, heading, field, labeled, search, collection, modal, safeUrl} from './world-desk-ui.js';
import {createJournal} from './world-desk-notes.js';
import {createReader} from './world-desk-reader.js';
import {createBoard} from './world-desk-tasks.js';
import {createTopics} from './world-desk-topics.js';
import {createLabels} from './world-desk-labels.js';
import {createHome, createSearch} from './world-desk-home.js';
import {createImages, createTrash, createProfile} from './world-desk-personal.js';
import {createAdminSystem, createAdminDashboard, createAdminMarket} from './world-desk-hall.js';

const FAVICON_TIMEOUT = 5000;

function compareTags(a, b) {
    return (b.count - a.count) || a.name.localeCompare(b.name, 'zh-CN');
}

function buildTagTree(items, query) {
    const q = (query || '').trim().toLowerCase();
    const byPrefix = new Map();
    const flat = [];
    for (const raw of items) {
        const name = typeof raw === 'string' ? raw : raw?.name;
        if (!name) continue;
        const count = typeof raw === 'object' && Number.isFinite(raw.count) ? raw.count : 0;
        const idx = name.indexOf('/');
        if (idx > 0 && idx < name.length - 1) {
            const prefix = name.slice(0, idx);
            let group = byPrefix.get(prefix);
            if (!group) {
                group = { prefix, count: 0, children: [] };
                byPrefix.set(prefix, group);
            }
            group.count += count;
            group.children.push({ name, short: name.slice(idx + 1), count });
        } else {
            flat.push({ name, count });
        }
    }
    const parents = [];
    for (const g of byPrefix.values()) {
        g.children.sort(compareTags);
        if (!q || g.prefix.toLowerCase().includes(q)) {
            parents.push(g);
        } else {
            const kids = g.children.filter(c => c.name.toLowerCase().includes(q));
            if (kids.length) parents.push({ prefix: g.prefix, count: g.count, children: kids });
        }
    }
    parents.sort((a, b) => (b.count - a.count) || a.prefix.localeCompare(b.prefix, 'zh-CN'));
    const filteredFlat = q ? flat.filter(t => t.name.toLowerCase().includes(q)) : flat;
    filteredFlat.sort(compareTags);
    return { parents, flat: filteredFlat };
}

function createIndex({root,enter,plan}) {
    const filters={keyword:'',label:'',parent:'',parentLabels:[],pinned:false,site:''};
    const collapsed=new Set();
    let tagQuery='';
    let allTags=[];
    let lastTotal=0;
    let scroll=0;
    let drawerOpen=false;
    let closeDrawer=null;
    return {
        escape() {
            if (drawerOpen && closeDrawer) { closeDrawer(); return true; }
            return false;
        },
        show({surface,signal}) {
            surface.classList.add('box');
            const compact=matchMedia('(max-width: 1199px)');
            const expanded=new Set();
            const name=heading(tr('书签路牌','Bookmarks'));
            const find=search('bookmarks',tr('搜索名称、介绍或网址','Search title, note or URL'),filters,reset);
            const searchInput=find.querySelector('input');
            const toggleTags=action('toggle-tags',tr('标签','Tags'),()=>setDrawer(!drawerOpen),'secondary tag-trigger','tags');
            const toggleTagsText=el('span','',tr('标签','Tags'));
            toggleTags.replaceChildren(icon('tags'),toggleTagsText);
            toggleTags.setAttribute('aria-controls','bookmark-tags');

            const backdrop=el('div','rail-backdrop');
            backdrop.onclick=()=>setDrawer(false);
            const rail=el('aside','bm-rail');
            rail.id='bookmark-tags';
            rail.setAttribute('aria-label',tr('标签目录','Tag directory'));
            const railHead=group('div','rail-head',el('strong','',tr('标签目录','Tags')),tool('close-tags',tr('关闭标签','Close tags'),'xmark',()=>setDrawer(false)));
            const allBtn=button(tr('全部','All'),()=>{
                filters.label=''; filters.parent=''; filters.parentLabels=[]; filters.pinned=false;
                setDrawer(false); syncFilterUI(); reset();
            },'on');
            allBtn.dataset.filter='all';
            const pinnedBtn=button(tr('常用','Starred'),()=>{
                filters.label=''; filters.parent=''; filters.parentLabels=[]; filters.pinned=!filters.pinned;
                setDrawer(false); syncFilterUI(); reset();
            },'','star');
            pinnedBtn.dataset.filter='pinned';
            const railQuick=group('div','rail-quick',allBtn,pinnedBtn);

            const tagInput=field('search',tr('筛选标签…','Filter tags…'),tagQuery,'bookmark-tags');
            tagInput.oninput=()=>{ tagQuery=tagInput.value; renderTags(); };
            const railFind=group('label','rail-find',icon('filter'),tagInput);
            railFind.htmlFor=tagInput.id;
            const railTree=el('div','rail-tree');
            rail.append(railHead,railQuick,railFind,railTree);

            const activeBar=el('div','bm-active-bar');
            activeBar.hidden=true;
            const list=el('div');
            list.id='marks';
            const main=group('div','bm-main',activeBar,list);
            const body=group('div','bm-body',backdrop,rail,main);

            surface.append(group('div','bar',name,find,toggleTags,action('add-bookmark',tr('添加书签','Add'),add,'primary','plus')),body);

            function setDrawer(open) {
                const restoreFocus=drawerOpen && !open && compact.matches;
                drawerOpen=!!open && compact.matches;
                surface.classList.toggle('drawer-open',drawerOpen);
                toggleTags.setAttribute('aria-expanded',String(drawerOpen));
                rail.inert=compact.matches && !drawerOpen;
                main.inert=drawerOpen;
                if(drawerOpen)railHead.querySelector('button').focus({preventScroll:true});
                else if(restoreFocus)toggleTags.focus({preventScroll:true});
            }
            function fitBookmarks() {
                surface.classList.toggle('compact-marks',compact.matches);
                setDrawer(false);
            }
            fitBookmarks();
            compact.addEventListener('change',fitBookmarks,{signal});
            closeDrawer=()=>setDrawer(false);

            // A short description needs no control. Measure the actual wrapped text
            // again after rotation, font loading, or a change to the available width.
            const descriptions=new ResizeObserver(entries=>{
                for(const {target} of entries) {
                    const toggle=target.closest('.mark')?.querySelector('[data-action="expand-description"]');
                    if(toggle)toggle.hidden=!target.classList.contains('expanded') && target.scrollHeight<=target.clientHeight+1;
                }
            });
            signal.addEventListener('abort',()=>{
                descriptions.disconnect();
                drawerOpen=false;
                closeDrawer=null;
            },{once:true});

            const load=collection({node:list, signal, path:'/api/bookmarks', rowKey:'bookmark_id',
                count:name.querySelector('small'),
                params:()=>{
                    const p={scope:'mine',keyword:filters.keyword,is_pinned:filters.pinned?'1':'',site:filters.site};
                    if(filters.label) p.label=filters.label;
                    else if(filters.parent && filters.parentLabels.length) p.labels_or=filters.parentLabels.join(',');
                    return p;
                },
                render(rows,total) {
                    lastTotal=Number(total)||0;
                    descriptions.disconnect();
                    list.replaceChildren(...rows.map(row));
                    if(!rows.length)list.append(el('p','empty',tr('没有匹配的书签','No bookmarks matched')));
                    list.scrollTop=scroll;
                    syncActiveBar();
                }});
            list.onscroll=()=>{
                if(list.hasAttribute('aria-busy')||!list.firstElementChild?.classList.contains('mark'))return;
                scroll=list.scrollTop;
            };
            function reset(){ scroll=0; load() }
            function toggleSite(host) {
                if(!host)return;
                filters.site = filters.site === host ? '' : host;
                syncFilterUI();
                reset();
            }
            function syncActiveBar() {
                const chips=[];
                const chip=(labelText,clear,symbol='')=>{
                    const b=el('button','bm-chip');
                    b.type='button';
                    if(symbol)b.append(icon(symbol));
                    b.append(el('span','',labelText),icon('xmark'));
                    b.onclick=()=>{ clear(); syncFilterUI(); reset(); };
                    return b;
                };
                if(filters.pinned) chips.push(chip(tr('常用','Starred'),()=>{ filters.pinned=false; },'star'));
                if(filters.parent) chips.push(chip(tr('目录：','Group: ')+filters.parent,()=>{ filters.parent=''; filters.parentLabels=[]; },'folder-open'));
                if(filters.label) chips.push(chip(filters.label,()=>{ filters.label=''; },'tag'));
                if(filters.site) chips.push(chip(tr('站点：','Site: ')+filters.site,()=>{ filters.site=''; },'globe'));
                activeBar.hidden=!chips.length;
                if(!chips.length) { activeBar.replaceChildren(); return; }
                const countText=el('span','bm-active-count',tr('共 '+lastTotal+' 条',lastTotal+' results'));
                activeBar.replaceChildren(el('span','bm-active-label',tr('当前筛选：','Active:')),...chips,countText);
            }
            function syncFilterUI() {
                const isAll=!filters.pinned && !filters.label && !filters.parent;
                allBtn.classList.toggle('on',isAll);
                allBtn.setAttribute('aria-pressed',String(isAll));
                pinnedBtn.classList.toggle('on',filters.pinned);
                pinnedBtn.setAttribute('aria-pressed',String(filters.pinned));
                for(const btn of railTree.querySelectorAll('[data-label]')) {
                    const active=filters.label===btn.dataset.label;
                    btn.classList.toggle('on',active);
                    btn.setAttribute('aria-pressed',String(active));
                }
                for(const btn of railTree.querySelectorAll('[data-group]')) {
                    const active=filters.parent===btn.dataset.group;
                    btn.classList.toggle('on',active);
                    btn.setAttribute('aria-pressed',String(active));
                }
                const triggerLabel = filters.label || filters.parent || (filters.pinned ? tr('常用','Starred') : tr('标签','Tags'));
                toggleTagsText.textContent = triggerLabel;
                toggleTags.classList.toggle('filtered', !isAll);
                searchInput.placeholder = filters.site
                    ? tr('在 '+filters.site+' 内搜索…','Search within '+filters.site+'…')
                    : tr('搜索名称、介绍或网址','Search title, note or URL');
                syncActiveBar();
            }
            function stamp(item,path,interactive=false) {
                const ch=Array.from((item.title||'').trim())[0]?.toUpperCase()||'★';
                const tone='tone-'+(Math.abs(Number(item.bookmark_id)||0)%7);
                const host=path?.host||'';
                const node=interactive && host ? el('button','stamp '+tone) : el('span','stamp '+tone);
                if(interactive && host) {
                    node.type='button';
                    node.dataset.action='site-filter';
                    node.dataset.site=host;
                    const active=filters.site===host;
                    node.classList.toggle('site-on',active);
                    node.setAttribute('aria-pressed',String(active));
                    const tip=active
                        ? tr('取消筛选 '+host,'Clear filter for '+host)
                        : tr('点击只看 '+host+' 的书签','Filter bookmarks from '+host);
                    node.title=tip;
                    node.setAttribute('aria-label',tip);
                    node.onclick=()=>toggleSite(host);
                }
                node.append(el('span','stamp-ch',ch));
                if(item.favicon) {
                    const img=el('img','stamp-img');
                    img.alt='';
                    img.loading='lazy';
                    img.decoding='async';
                    let settled=false;
                    const cleanup=()=>{ settled=true; clearTimeout(timer); };
                    const fail=()=>{ if(settled)return; cleanup(); img.remove(); };
                    const succeed=()=>{
                        if(settled)return;
                        if(img.naturalWidth>0) { cleanup(); node.classList.add('has-icon'); }
                        else fail();
                    };
                    const timer=setTimeout(fail,FAVICON_TIMEOUT);
                    signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
                    img.onload=succeed;
                    img.onerror=fail;
                    img.src='/api/favicon?url='+encodeURIComponent(item.favicon);
                    node.append(img);
                    if(img.complete && img.naturalWidth>0) succeed();
                }
                return node;
            }
            function row(item) {
                const path=safeUrl(item.url);
                const host=path?.host||tr('无效网址','Invalid URL');
                const desc=(item.description||'').trim();
                const site=path?link('',path.href):el('span','site');
                const title=el('b','',item.title||host);
                if(path)title.append('\u00a0',icon('arrow-up-right-from-square'));
                const titleLine=group('span','title-line',title,desc && path ? el('span','host-tag',host) : null);
                const sub=desc ? el('span','desc-2',desc) : el('span','host-fallback',host);
                if(desc) sub.title=desc;
                site.append(group('span','t',titleLine,sub));
                const starred=item.is_pinned;
                const star=tool('star',starred?tr('移出常用','Unstar'):tr('设为常用','Star'),'star',async()=>{
                    star.disabled=true;
                    try {
                        await save('/api/bookmarks/batch-'+(starred?'unpin':'pin'),{ids:[item.bookmark_id]});
                        if(!signal.aborted)load();
                    } catch(error){star.disabled=false;notify(error.message)}
                });
                star.setAttribute('aria-pressed',String(starred));
                star.classList.add(starred?'gold':'muted');
                star.append(el('span','mark-star-label',tr('常用','Starred')));
                const more=tool('more',tr('书签操作','Actions')+' · '+item.title,'ellipsis',()=>actions(item,path));
                more.classList.add('more');
                const domain=el('span','mark-domain',host);
                domain.title=host;
                const mark=group('div','mark',stamp(item,path,true),site,more,domain);
                if(desc) {
                    sub.id='bookmark-description-'+item.bookmark_id;
                    const toggle=button('',()=> {
                        if(expanded.has(item.bookmark_id))expanded.delete(item.bookmark_id);
                        else expanded.add(item.bookmark_id);
                        syncDescription();
                    },'mark-expand');
                    toggle.dataset.action='expand-description';
                    toggle.setAttribute('aria-controls',sub.id);
                    toggle.hidden=true;
                    function syncDescription() {
                        const open=expanded.has(item.bookmark_id);
                        sub.classList.toggle('expanded',open);
                        toggle.setAttribute('aria-expanded',String(open));
                        toggle.replaceChildren(open?tr('收起','Show less'):tr('展开全文','Show more'),icon(open?'chevron-up':'chevron-down'));
                    }
                    syncDescription();
                    mark.append(toggle);
                    descriptions.observe(sub);
                }
                mark.append(star);
                return mark;
            }
            function actions(item,url) {
                const menu=el('div','menu');
                if(url) {
                    menu.append(action('clip',tr('带到笔记桌','Write a related note'),()=>{
                        enter('notes',{clip:{title:item.title,text:item.description||'',url:url.href}});
                    },'','pen-nib'),action('plan',tr('安排阅读','Schedule reading'),()=>{
                        plan({title:tr('阅读 ','Read ')+item.title,url:url.href});
                    },'','calendar-plus'),action('filter-site',tr('只看 '+url.host+' 的书签','Filter site '+url.host),()=>{
                        popup.close();
                        toggleSite(url.host);
                    },'','globe'),action('copy',tr('复制网址','Copy URL'),async()=>{
                        try {
                            await navigator.clipboard.writeText(url.href); popup.close(); notify(tr('已复制网址','URL copied'));
                        } catch {
                            const text=field('text',tr('复制网址','Copy URL'),url.href);
                            text.readOnly=true;
                            menu.append(text);text.select();
                        }
                    },'','link'));
                    const a=link(tr('打开原站','Open site'),url.href);
                    a.prepend(icon('arrow-up-right-from-square'));
                    menu.append(a);
                }
                const popup=modal(root,tr('书签操作','Bookmark'),[group('div','site',stamp(item,url,false),
                    group('span','t',el('b','',item.title),el('small','',(item.labels||[]).join(' · ')||(url?.host||'')))),
                    item.description?el('p','',item.description):null, menu].filter(Boolean));
            }
            function add() {
                const url=field('url',tr('网址','URL'),'','url');
                url.required=true;
                url.placeholder='https://';
                url.maxLength=2048;
                const title=field('text',tr('名称（可留空）','Title (optional)'),'','title');
                title.maxLength=120;
                const description=field('textarea',tr('介绍（可留空）','Description (optional)'),'','description');
                description.rows=3;
                description.maxLength=2000;
                const labels=field('text',tr('标签，用逗号分隔','Tags separated by commas'),filters.label,'labels');
                modal(root,tr('添加私密书签','New private bookmark'),[url,title,description,labels].map(labeled),tr('添加书签','Save'),async o=>{
                    const path=safeUrl(o.url);
                    if(!path)throw new Error(tr('请填写不含账号密码的 HTTP 或 HTTPS 网址。','Enter an HTTP(S) URL without credentials.'));
                    const tags=o.labels.split(/[,，]/).map(x=>x.trim()).filter(Boolean);
                    if(tags.length>50)throw new Error(tr('最多添加 50 个标签。','Up to 50 tags.'));
                    // The normal POST upserts and could erase an existing public bookmark's metadata.
                    const ack=await save('/api/offline/v1/bookmarks/push',{kind:'create',member_id:member,op_id:opId(),
                        url:path.href,title:o.title.trim()||path.hostname,description:(o.description||'').trim(),is_pinned:filters.pinned});
                    let message=tr('书签已收好','Bookmark added');
                    if(tags.length) {
                        try {await save('/api/bookmarks/batch-add-labels',{ids:[ack.bookmark_id],tags})}
                        catch {message=tr('书签已添加，标签未保存。','Bookmark added, tags not saved.')}
                    }
                    filters.label='';filters.parent='';filters.parentLabels=[];filters.site='';filters.keyword='';
                    searchInput.value='';
                    notify(message);
                    if(!signal.aborted){syncFilterUI();reset();folders()}
                    if(ack?.bookmark_id && window.csrfFetch) {
                        window.csrfFetch('/api/bookmarks/'+ack.bookmark_id+'/favicon',{method:'PATCH',headers:{'Content-Type':'application/json'}}).catch(()=>{});
                    }
                });
                url.focus();
            }
            function renderTags() {
                const {parents,flat}=buildTagTree(allTags,tagQuery);
                const nodes=[];
                if(parents.length) {
                    nodes.push(el('div','rail-sec',tr('分层目录','Groups')));
                    for(const g of parents) {
                        const open=!!tagQuery.trim() || !collapsed.has(g.prefix);
                        const chev=button('',()=>{
                            if(collapsed.has(g.prefix))collapsed.delete(g.prefix);
                            else collapsed.add(g.prefix);
                            renderTags();
                        },'rail-chev',open?'chevron-down':'chevron-right');
                        chev.dataset.action='toggle-group';
                        chev.setAttribute('aria-expanded',String(open));
                        chev.setAttribute('aria-label',tr('展开或收起 '+g.prefix,'Toggle '+g.prefix));
                        const pbtn=el('button','rail-parent'+(filters.parent===g.prefix?' on':''));
                        pbtn.type='button';
                        pbtn.dataset.group=g.prefix;
                        pbtn.setAttribute('aria-pressed',String(filters.parent===g.prefix));
                        pbtn.append(el('span','rail-name',g.prefix),el('span','rail-cnt',String(g.count)));
                        pbtn.onclick=()=>{
                            if(filters.parent===g.prefix) {
                                filters.parent=''; filters.parentLabels=[];
                            } else {
                                filters.parent=g.prefix;
                                filters.parentLabels=g.children.map(c=>c.name);
                                filters.label=''; filters.pinned=false;
                            }
                            setDrawer(false); syncFilterUI(); reset();
                        };
                        nodes.push(group('div','rail-parent-row',chev,pbtn));
                        if(open) {
                            for(const c of g.children) {
                                const cbtn=el('button','rail-item child'+(filters.label===c.name?' on':''));
                                cbtn.type='button';
                                cbtn.dataset.label=c.name;
                                cbtn.setAttribute('aria-pressed',String(filters.label===c.name));
                                cbtn.append(icon('tag'),el('span','rail-name',c.short),el('span','rail-cnt',String(c.count)));
                                cbtn.onclick=()=>{
                                    if(filters.label===c.name) filters.label='';
                                    else { filters.label=c.name; filters.parent=''; filters.parentLabels=[]; filters.pinned=false; }
                                    setDrawer(false); syncFilterUI(); reset();
                                };
                                nodes.push(cbtn);
                            }
                        }
                    }
                }
                if(flat.length) {
                    nodes.push(el('div','rail-sec',parents.length?tr('独立标签','Tags'):tr('全部标签','All tags')));
                    for(const t of flat) {
                        const btn=el('button','rail-item'+(filters.label===t.name?' on':''));
                        btn.type='button';
                        btn.dataset.label=t.name;
                        btn.setAttribute('aria-pressed',String(filters.label===t.name));
                        btn.append(icon('tag'),el('span','rail-name',t.name),el('span','rail-cnt',String(t.count)));
                        btn.onclick=()=>{
                            if(filters.label===t.name) filters.label='';
                            else { filters.label=t.name; filters.parent=''; filters.parentLabels=[]; filters.pinned=false; }
                            setDrawer(false); syncFilterUI(); reset();
                        };
                        nodes.push(btn);
                    }
                }
                if(!nodes.length) {
                    nodes.push(el('p','rail-empty',tagQuery.trim()?tr('没有匹配的标签','No matching tags'):tr('暂无标签','No tags yet')));
                }
                railTree.replaceChildren(...nodes);
            }
            async function folders() {
                try {
                    const {data}=await read('/api/bookmark-labels-with-count?scope=mine',signal);
                    if(signal.aborted)return;
                    allTags=Array.isArray(data)?data:[];
                    if(filters.label && !allTags.some(t=>t.name===filters.label)) {
                        allTags=[...allTags,{name:filters.label,count:0}];
                    }
                    tagInput.placeholder=allTags.length
                        ? tr('筛选 '+allTags.length+' 个标签…','Filter '+allTags.length+' tags…')
                        : tr('筛选标签…','Filter tags…');
                    renderTags();
                    syncFilterUI();
                } catch {
                    if(!signal.aborted)railTree.replaceChildren(button(tr('重试读取标签','Retry tags'),folders,'secondary'));
                }
            }
            syncFilterUI();
            folders();load();
        }
    };
}

export function createDesk({root,enter}) {
    let current, controller;
    const context={root,enter};
    const tasks=createBoard(context);
    context.plan=tasks.plan;
    const sections={
        tasks,bookmarks:createIndex(context),articles:createReader(context),notes:createJournal(context),
        books:createStation('books',root),files:createStation('files',root),
        topics:createTopics(context),labels:createLabels(context),
        home:createHome(context),search:createSearch(context),
        images:createImages(context),trash:createTrash(context),profile:createProfile(context),
        'admin-system':createAdminSystem(context),'admin-dashboard':createAdminDashboard(context),'admin-market':createAdminMarket(context)
    };
    return {
        show(key,detail={}) {
            controller?.abort();
            document.body.classList.remove('desk-focus');
            if(current)byId('notice').hidden=true;
            root.querySelector('dialog[open]')?.close();
            root.replaceChildren();
            current=sections[key];
            if(!current)return;
            controller=new AbortController();
            const surface=el('section','surface');
            root.append(surface);
            current.show({surface,signal:controller.signal,detail:detail||{}});
        },
        escape() {
            const modal=root.querySelector('dialog[open]');
            if(modal){modal.close();return true}
            return current?.escape?.()||false;
        },
        dirty:()=>sections.notes.dirty()||tasks.dirty()||!!root.querySelector('dialog form[aria-busy]')
    };
}
