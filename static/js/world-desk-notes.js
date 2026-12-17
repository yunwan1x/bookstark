import {el, tr, button, read, save, notify, icon, link} from './world-ui.js';
import {member, opId, action, tool, group, field, heading, search, collection, problem, markdown,
    sourceButton, sourceSuffix, splitSource, originLink, blogURL, untitled, loading, summary, thumbnails,
    renderTagTree, tagEditor} from './world-desk-ui.js';

const defaultTitle = value => Array.from(value.trim().split('\n')[0]).slice(0,42).join('')||tr('随记','Note');
const statusText = note => note.error?tr('未保存','Not saved'):note.busy?tr('保存中…','Saving…'):
    note.changed?tr('草稿','Draft'):note.id?tr('已保存','Saved'):tr('私密笔记','Private note');
const titleFor = note => note.title.trim()||defaultTitle(note.content);
function fromBlog(row) {
    const {content,url}=splitSource(row.blog_content||'');
    return {id:row.blog_id,key:row.blog_id,title:row.blog_title,version:row.version,
        pinned:!!row.is_pinned,labels:Array.isArray(row.labels)?row.labels.slice():[],
        content,url,suffix:(row.blog_content||'').slice(content.length)};
}

// In memory only. A failed acknowledgement keeps its operation id so a retry
// after a lost response cannot insert the same note twice.
export function createJournal({enter,plan}) {
    const drafts=new Map(), filters={keyword:'',label:'',parent:'',parentLabels:[],pinned:false}, collapsed=new Set();
    let tagQuery='', allTags=[], lastTotal=0, refreshTags=null, closeDrawer=null;
    let selected, current, activeList, refresh, edit, closePage, position=0;
    function update(note) {
        if(current===note)edit?.();
        activeList?.();
    }
    async function persist(note) {
        clearTimeout(note.timer);
        if(note.busy)return note.busy;
        if(!note.changed)return true;
        note.error='';
        note.busy=write(note);
        update(note);
        const ok=await note.busy;
        note.busy=null;
        if(ok&&!note.changed) {
            drafts.delete(note.key);
            note.key=note.id;
            refresh?.();
        }
        update(note);
        return ok;
    }
    async function write(note) {
        try {
            while(note.changed) {
                if(!note.pending) {
                    if(!note.content.trim()&&!note.url)throw new Error(tr('先写下一句话再保存。','Write some text first.'));
                    const title=titleFor(note);
                    const body=note.content+note.suffix;
                    const bytes=new TextEncoder();
                    if(bytes.encode(title).length>200)throw new Error(tr('标题过长，请缩短后再保存。','Shorten the title before saving.'));
                    if(bytes.encode(body).length>500000)throw new Error(tr('正文超过 500 KB，请缩短后再保存。','Note exceeds 500 KB.'));
                    note.pending={member_id:member,op_id:opId(),kind:note.id?'update':'create',blog_id:note.id||0,
                        base_version:note.version||0,blog_title:title,blog_content:body,update_title:true};
                }
                const op=note.pending;
                const data=await save('/api/offline/v1/notes/push',op);
                if(data?.op_id!==op.op_id||!data.blog_id)throw new Error(tr('保存回执异常，请重试。','Invalid save receipt.'));
                note.pending=null;
                note.id=data.blog_id;
                note.version=data.version;
                if(selected===note.key)selected=note.id;
                note.changed=note.content+note.suffix!==op.blog_content || titleFor(note)!==op.blog_title;
            }
            if(note.id && note.labelsDirty) {
                await save('/api/labels/resource/blog/'+note.id,{labels:(note.labels||[]).join(',')},'PUT');
                note.labelsDirty=false;
                refreshTags?.();
            }
            return true;
        } catch(error) {
            if(error.status>=400&&error.status<500)note.pending=null;
            note.error=error.message || tr('保存失败，请重试。','Save failed. Retry.');
            if(note!==current||!edit)notify(note.error);
            return false;
        }
    }
    function show({surface,signal,detail}) {
        surface.classList.add('journal');
        const name=heading(tr('笔记本','Notebook'));
        const list=el('div');
        list.id='noteList';
        const page=el('section','pages');
        let drawerOpen=false;
        const toggleTags=action('toggle-tags',tr('标签','Tags'),()=>setDrawer(!drawerOpen),'secondary note-tag-trigger tag-trigger','tags');
        const toggleTagsText=el('span','',tr('标签','Tags'));
        toggleTags.replaceChildren(icon('tags'),toggleTagsText);
        toggleTags.setAttribute('aria-expanded','false');

        const bar=group('div','bar',name,toggleTags,action('new-note',tr('写一笔','New'),()=>create(),'primary','plus'));
        const find=search('notes',tr('搜索标题或标签','Search titles or tags'),filters,()=>{position=0;load()});

        const backdrop=el('div','rail-backdrop');
        backdrop.onclick=()=>setDrawer(false);
        const rail=el('aside','bm-rail note-rail');
        rail.setAttribute('aria-label',tr('笔记标签目录','Note tag directory'));
        const railHead=group('div','rail-head',el('strong','',tr('笔记标签','Tags')),tool('close-tags',tr('关闭标签','Close tags'),'xmark',()=>setDrawer(false)));
        const allBtn=button(tr('全部','All'),()=>{
            filters.label=''; filters.parent=''; filters.parentLabels=[]; filters.pinned=false;
            setDrawer(false); syncTagUI(); position=0; load();
        },'on');
        allBtn.dataset.filter='all';
        const pinnedBtn=button(tr('置顶','Pinned'),()=>{
            filters.label=''; filters.parent=''; filters.parentLabels=[]; filters.pinned=!filters.pinned;
            setDrawer(false); syncTagUI(); position=0; load();
        },'','thumbtack');
        pinnedBtn.dataset.filter='pinned';
        const railQuick=group('div','rail-quick',allBtn,pinnedBtn);

        const tagInput=field('search',tr('筛选标签…','Filter tags…'),tagQuery,'note-tags');
        tagInput.oninput=()=>{ tagQuery=tagInput.value; drawTags(); };
        const railFind=group('label','rail-find',icon('filter'),tagInput);
        railFind.htmlFor=tagInput.id;
        const railTree=el('div','rail-tree');
        rail.append(railHead,railQuick,railFind,railTree);

        const activeBar=el('div','bm-active-bar');
        activeBar.hidden=true;

        function setDrawer(open) {
            drawerOpen=!!open;
            surface.classList.toggle('drawer-open',drawerOpen);
            toggleTags.setAttribute('aria-expanded',String(drawerOpen));
        }
        closeDrawer=()=>{ if(drawerOpen){ setDrawer(false); return true; } return false; };

        const indexAside=group('aside','index',bar,find,activeBar,list);
        surface.append(backdrop,rail,indexAside,page);

        function pickLabel(name) {
            if(filters.label===name) filters.label='';
            else { filters.label=name; filters.parent=''; filters.parentLabels=[]; filters.pinned=false; }
            setDrawer(false); syncTagUI(); position=0; load();
        }
        function syncActiveBar() {
            const chips=[];
            const chip=(text,clear,sym='')=>{
                const b=el('button','bm-chip'); b.type='button';
                if(sym)b.append(icon(sym));
                b.append(el('span','',text),icon('xmark'));
                b.onclick=()=>{ clear(); syncTagUI(); position=0; load(); };
                return b;
            };
            if(filters.pinned) chips.push(chip(tr('置顶','Pinned'),()=>{ filters.pinned=false; },'thumbtack'));
            if(filters.parent) chips.push(chip(tr('目录：','Group: ')+filters.parent,()=>{ filters.parent=''; filters.parentLabels=[]; },'folder-open'));
            if(filters.label) chips.push(chip(filters.label,()=>{ filters.label=''; },'tag'));
            activeBar.hidden=!chips.length;
            if(!chips.length){ activeBar.replaceChildren(); return; }
            activeBar.replaceChildren(el('span','bm-active-label',tr('筛选：','Filter:')),...chips,
                el('span','bm-active-count',tr(lastTotal+' 则',String(lastTotal))));
        }
        function syncTagUI() {
            const isAll=!filters.pinned && !filters.label && !filters.parent;
            allBtn.classList.toggle('on',isAll); allBtn.setAttribute('aria-pressed',String(isAll));
            pinnedBtn.classList.toggle('on',filters.pinned); pinnedBtn.setAttribute('aria-pressed',String(filters.pinned));
            toggleTagsText.textContent=filters.label||filters.parent||(filters.pinned?tr('置顶','Pinned'):tr('标签','Tags'));
            toggleTags.classList.toggle('filtered',!isAll);
            syncActiveBar();
            drawTags();
        }
        function drawTags() {
            renderTagTree(railTree,{
                tags:allTags, query:tagQuery, collapsed,
                activeLabel:filters.label, activeParent:filters.parent,
                onSelectLabel:pickLabel,
                onSelectParent(prefix,kids) {
                    if(filters.parent===prefix){ filters.parent=''; filters.parentLabels=[]; }
                    else { filters.parent=prefix; filters.parentLabels=kids; filters.label=''; filters.pinned=false; }
                    setDrawer(false); syncTagUI(); position=0; load();
                },
                onToggleGroup(prefix) {
                    if(collapsed.has(prefix))collapsed.delete(prefix); else collapsed.add(prefix);
                    drawTags();
                }
            });
        }
        async function loadTags() {
            try {
                const {data}=await read('/api/blog-labels-with-count?type=note',signal);
                if(signal.aborted)return;
                allTags=Array.isArray(data)?data:[];
                if(filters.label && !allTags.some(t=>t.name===filters.label)) allTags=[...allTags,{name:filters.label,count:0}];
                tagInput.placeholder=allTags.length
                    ? tr('筛选 '+allTags.length+' 个标签…','Filter '+allTags.length+' tags…')
                    : tr('筛选标签…','Filter tags…');
                syncTagUI();
            } catch {
                if(!signal.aborted)railTree.replaceChildren(button(tr('重试读取标签','Retry tags'),loadTags,'secondary'));
            }
        }
        refreshTags=loadTags;
        let rows=[], request, initialized=false, viewing=false;
        function index() {
            if(signal.aborted)return;
            const existing=new Set();
            const buttons=[];
            function add(item,entry,open) {
                const b=action('note',item,open,'entry');
                const tagRow=entry.labels?.length ? el('div','entry-tags') : null;
                if(tagRow) {
                    for(const t of entry.labels.slice(0,3)) {
                        const tag=el('span','entry-tag','# '+t);
                        tag.dataset.pickTag=t;
                        tag.onclick=e=>{ e.preventDefault(); e.stopPropagation(); pickLabel(t); };
                        tagRow.append(tag);
                    }
                }
                b.replaceChildren(group('b','',entry.pinned?icon('thumbtack'):null,item),el('small','',entry.excerpt),...(tagRow?[tagRow]:[]));
                b.classList.toggle('current',entry.id===selected);
                if(entry.images?.length){
                    const thumb=el('img','page-thumb');
                    thumb.alt='';thumb.loading='lazy';thumb.referrerPolicy='no-referrer';
                    thumb.onerror=()=>thumb.remove();
                    thumb.src=entry.images[0];
                    b.querySelector('small').prepend(el('span','page-img-count',entry.images.length+tr(' 张',' images')));
                    b.prepend(thumb);
                }
                buttons.push(b);
            }
            for(const draft of drafts.values()) {
                if(draft.id)existing.add(draft.id);
                add(titleFor(draft),{id:draft.id||draft.key,pinned:draft.pinned,labels:draft.labels,
                    excerpt:statusText(draft)+' · '+draft.content.slice(0,72)},()=>writePage(draft));
            }
            for(const row of rows) {
                if(existing.has(row.blog_id))continue;
                const preview=row.has_password?tr('加密笔记','Locked note'):(row.content_preview||'');
                const images=thumbnails(preview);
                const rawTitle=row.blog_title||'';
                const title=rawTitle.startsWith('![')?(images.length?tr('图片笔记','Picture note'):summary(preview)):rawTitle;
                add(title||untitled,{id:row.blog_id,pinned:row.is_pinned,labels:row.labels,
                    excerpt:summary(preview).slice(0,76)||row.create_time.slice(0,10),images},()=>open(row.blog_id));
            }
            const more=list.querySelector('.more-rows');
            list.replaceChildren(...buttons);
            if(!buttons.length)list.append(el('p','empty',tr('暂无笔记','No notes')));
            if(more)list.append(more);
            list.scrollTop=position;
        }
        list.onscroll=()=>{if(!list.hasAttribute('aria-busy') && list.querySelector('.entry'))position=list.scrollTop};
        function openPanel(writing){
            viewing=!!writing;
            if(viewing)setDrawer(false);
            surface.classList.toggle('writing',viewing);
        }
        const home=action('note-list',tr('笔记','Notes'),()=>openPanel(false),'narrow secondary','arrow-left');
        closePage=()=>{
            if(!viewing||page.ownerDocument.defaultView.getComputedStyle(home).display==='none')return false;
            openPanel(false);return true;
        };
        const load=collection({node:list,signal,path:'/api/blogs',rowKey:'blog_id',pageSize:16,
            count:name.querySelector('small'),params:()=>{
                const p={type:'note',keyword:filters.keyword,pinned:filters.pinned?'1':''};
                if(filters.label) p.label=filters.label;
                else if(filters.parent && filters.parentLabels.length) p.labels_or=filters.parentLabels.join(',');
                return p;
            },
            render(data,total){
                lastTotal=Number(total)||0;
                rows=data;
                syncActiveBar();
                index();
                if(initialized)return;
                initialized=true;
                if(detail.clip)return create(detail.clip);
                const draft=Array.from(drafts.values()).find(d=>d.id===selected||d.key===selected);
                if(draft)return writePage(draft,!!detail.id);
                if(detail.id||selected||rows.length)return open(detail.id||selected||rows[0].blog_id,!!detail.id);
                create(null,false);
            }});
        activeList=index;
        refresh=load;
        signal.addEventListener('abort',()=>{
            request?.abort();drawerOpen=false;edit=refresh=activeList=closePage=refreshTags=closeDrawer=null;
        },{once:true});
        function cancelPending() {
            request?.abort();
            if(current&&!current.id&&!current.changed)drafts.delete(current.key);
            current=null;
            edit=null;
        }
        async function open(id,detail=true) {
            const draft=Array.from(drafts.values()).find(d=>d.id===id||d.key===id);
            if(draft)return writePage(draft,detail);
            cancelPending();
            selected=id;
            openPanel(detail);
            index();
            page.replaceChildren(home,el('p','empty',loading));
            const ctl=request=new AbortController();
            try {
                const {data:row}=await read('/api/blogs/'+id,ctl.signal);
                if(ctl.signal.aborted)return;
                if(row.blog_type!=='note'){enter('articles',{id:row.blog_id});return}
                const info=rows.find(r=>r.blog_id===id);
                row.is_pinned??=info?.is_pinned;
                row.visibility??=info?.visibility;
                const locked=row.has_password||row.editor_type!=='markdown'||!!row.visibility||row.shared;
                if(locked){
                    const desc=row.has_password?tr('加密笔记，请在原页面解锁。','Unlock in the editor.'):
                        tr('请在原编辑器中修改这则笔记。','Edit this note in the original editor.');
                    const view=group('section','readonly',el('h2','',row.blog_title),el('p','empty',desc),link(tr('打开笔记','Open note'),blogURL(row),'primary'));
                    if(row.editor_type==='markdown'&&!row.has_password)view.append(markdown(row.blog_content||''));
                    page.replaceChildren(home,view);
                    return;
                }
                writePage(fromBlog(row),detail);
            }catch{
                if(ctl.signal.aborted)return;
                const error=el('div');
                page.replaceChildren(home,error);
                problem(error,()=>open(id));
            }
        }
        function create(clip,detail=true) {
            const initLabels=filters.label?[filters.label]:[];
            const note={id:0,key:opId(),pinned:false,labels:initLabels,labelsDirty:!!initLabels.length,
                title:Array.from(clip?.title||'').slice(0,50).join(''),content:clip?.text||'',
                url:clip?.url||'',suffix:sourceSuffix(clip?.url),changed:!!clip};
            writePage(note,detail);
            if(detail)page.querySelector('#paperText').focus();
            if(clip)persist(note);
        }
        function writePage(note,detail=true) {
            cancelPending();
            current=note;
            selected=note.id||note.key;
            if(!note.id||note.changed)drafts.set(note.key,note);
            position=list.scrollTop;
            openPanel(detail);index();
            const body=field('textarea',tr('笔记正文','Write a note…'),note.content);
            body.id='paperText';
            const title=field('text',tr('标题（可选）','Optional title'),note.title);
            title.id='paperTitle';
            title.maxLength=Math.max(60,note.title.length);
            const count=el('span');
            const status=el('span','status');
            const pin=tool('pin-note',tr('置顶笔记','Pin note'),'thumbtack',async()=>{
                pin.disabled=true;
                try{
                    const data=await save('/api/blogs/'+note.id+'/pin',{},'PATCH');
                    note.pinned=!!data.is_pinned;
                    update(note);refresh?.();
                }catch(error){notify(error.message)}
                finally{pin.disabled=false}
            });
            const preview=el('div','note-preview');
            preview.hidden=true;
            const toggle=tool('preview',tr('预览','Preview'),'eye',()=>{
                preview.hidden=!preview.hidden;body.hidden=!preview.hidden;
                toggle.setAttribute('aria-pressed',String(!preview.hidden));
                toggle.replaceChildren(icon(preview.hidden?'eye':'pen'));
                const label=preview.hidden?tr('预览','Preview'):tr('编辑','Edit');
                toggle.setAttribute('aria-label',label);toggle.title=label;
                if(!preview.hidden)preview.replaceChildren(markdown(body.value));
            });
            if(note.id&&!note.changed&&thumbnails(note.content.slice(0,8192)).length)toggle.click();
            const error=el('div','note-error');
            error.setAttribute('role','alert');
            const launch=link('',blogURL({blog_id:note.id}),'icon');
            launch.append(icon('arrow-up-right-from-square'));launch.setAttribute('aria-label',tr('打开笔记','Open note'));
            const head=group('div','paperHead',home,status,launch,toggle,pin);
            const transfer=action('plan',tr('转为任务','Create task'),async()=>{
                const selection=preview.hidden?body.value.slice(body.selectionStart,body.selectionEnd).trim():'';
                if(!note.content.trim()&&!note.url)return notify(tr('先写下一句话','Write something first.'));
                if(!await persist(note)||current!==note||signal.aborted)return;
                plan({title:(selection||titleFor(note)).split('\n')[0].slice(0,160),detail:selection.includes('\n')?selection:'',
                    url:originLink('notes',note.id)});
            },'secondary','calendar-plus');
            const done=action('save-note',tr('完成','Done'),async()=>{
                if(!note.changed&&!note.id){openPanel(false);return}
                if(!await persist(note)||current!==note||signal.aborted)return;
                body.blur(); openPanel(false);notify(tr('笔记已保存','Note saved'));
            },'primary','check');
            const foot=group('div','paperFoot',count,transfer,done);
            const tagsBar=tagEditor({
                labels:note.labels||[],
                suggestions:allTags.map(t=>t.name),
                async onChange(next) {
                    note.labels=next;
                    if(note.id) {
                        await save('/api/labels/resource/blog/'+note.id,{labels:next.join(',')},'PUT');
                        note.labelsDirty=false;
                        loadTags();
                        refresh?.();
                    } else {
                        note.labelsDirty=true;
                    }
                    activeList?.();
                },
                onPick:name=>{ openPanel(false); pickLabel(name); }
            });
            page.replaceChildren(group('div','binding'),head,title,tagsBar.node);
            const source=sourceButton(note.url,enter);
            if(source)page.append(source);
            page.append(error,body,preview,foot);
            edit=()=>{
                count.textContent=note.content.length+tr(' 字',' chars');
                status.textContent=statusText(note);
                pin.hidden=launch.hidden=!note.id;
                launch.href=blogURL({blog_id:note.id});
                pin.classList.toggle('gold',!!note.pinned);
                pin.setAttribute('aria-pressed',String(!!note.pinned));
                pin.title=note.pinned?tr('取消置顶','Unpin note'):tr('置顶笔记','Pin note');
                pin.setAttribute('aria-label',pin.title);
                error.hidden=!note.error;
                if(note.error) {
                    error.replaceChildren(el('span','',note.error),action('discard',tr('放弃草稿','Discard'),()=>{
                        if(!window.confirm(tr('放弃这次未保存的修改？','Discard unsaved changes?')))return;
                        drafts.delete(note.key);
                        if(note.id)open(note.id);
                        else create();
                    },'secondary'));
                    if(note.id)error.append(action('save-copy',tr('另存一份','Save copy'),()=>{
                        drafts.delete(note.key);
                        note.id=0;note.version=0;note.key=opId();note.pending=null;note.pinned=false;
                        note.title=title.value=tr('副本 · ','Copy · ')+Array.from(titleFor(note)).slice(0,45).join('');
                        selected=note.key;
                        drafts.set(note.key,note);
                        persist(note);
                    },'secondary'));
                }
            };
            title.oninput=body.oninput=()=>{
                note.title=title.value;note.content=body.value;
                note.changed=true;
                drafts.set(note.key,note);
                clearTimeout(note.timer);
                if(!note.error&&!note.busy&&(note.content.trim()||note.url))note.timer=setTimeout(()=>persist(note),1250);
                edit();
            };
            body.onkeyup=body.onselect=()=>{transfer.title=body.selectionStart!==body.selectionEnd?
                tr('用选中文字创建任务','Use selection'):tr('用笔记标题创建任务','Use title')};
            edit();
        }
        if(detail.id)selected=Number(detail.id);
        if(detail.clip){initialized=true;create(detail.clip)}
        syncTagUI();
        loadTags();
        load();
    }
    return {show,escape:()=>closeDrawer?.()||closePage?.(),dirty:()=>Array.from(drafts.values()).some(d=>d.changed||d.busy)};
}
