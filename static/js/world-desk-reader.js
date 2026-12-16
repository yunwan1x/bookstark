import {el, tr, button, read, save, link, icon, notify} from './world-ui.js';
import {member, action, tool, group, field, heading, search, collection, problem, markdown,
    originLink, blogURL, loading, summary, renderTagTree, tagEditor} from './world-desk-ui.js';
import {coverArt} from './world-desk-art.js';

const formats={html:'HTML',markdown:'Markdown',richdoc:tr('富文档','Rich text'),drawing:tr('画板','Drawing'),
    spreadsheet:tr('表格','Sheet'),mindmap:tr('脑图','Mind map'),presentation:tr('演示文稿','Presentation')};
function art(row) {
    const image=el('span','art');
    image.innerHTML=coverArt('a'+(1+(row.blog_id-1)%5));
    return image;
}
function byline(row){
    return [row.has_password?tr('加密','Locked'):row.labels?.[0] || formats[row.editor_type] || '',
        row.modify_time.slice(0,10)].filter(Boolean).join(' · ');
}
function available(row) {
    return !row.has_password && (row.editor_type==='markdown'||!row.editor_type);
}
const pct=ratio=>Math.min(100,Math.max(0,Math.round((Number(ratio)||0)*100)));

export function createReader({enter,plan}) {
    // Reading position only. Never persist article text, search terms or titles.
    const key='bookstark.world.reader.'+member;
    const filters={keyword:'',label:'',parent:'',parentLabels:[],pinned:false};
    const collapsed=new Set();
    let tagQuery='', allTags=[], lastTotal=0;
    let progress=[], size=17, offset=0, leave;
    try {
        const data=JSON.parse(localStorage.getItem(key));
        if(Array.isArray(data?.positions))progress=data.positions.filter(p=>Number.isInteger(p?.id)&&Number.isFinite(p?.ratio)).slice(0,80);
        if([15,17,19,21].includes(data?.size))size=data.size;
    } catch {}
    function store() {
        try {localStorage.setItem(key,JSON.stringify({size,positions:progress}))} catch {}
    }
    const position=row=>progress.find(p=>p.id===row.blog_id)?.ratio||0;
    function tagRow(row, onPick) {
        const labels=row.labels||[];
        if(!labels.length)return null;
        const wrap=el('div','tag-row');
        for(const name of labels.slice(0,4)) {
            const active=filters.label===name;
            const pill=el('span','mini-tag'+(active?' on':''),'# '+name);
            pill.dataset.pickTag=name;
            pill.setAttribute('role','button');
            pill.tabIndex=0;
            pill.title=tr('按标签筛选：'+name,'Filter by tag: '+name);
            pill.onclick=e=>{ e.preventDefault(); e.stopPropagation(); onPick(name); };
            pill.onkeydown=e=>{
                if(e.key==='Enter'||e.key===' '){ e.preventDefault(); e.stopPropagation(); onPick(name); }
            };
            wrap.append(pill);
        }
        return wrap;
    }
    function linkFor(row,lead=false,onPick) {
        const percent=pct(position(row));
        const label=!available(row)?tr('用原页打开','Open in editor'):percent>=100?tr('再读一次','Read again'):
            percent?tr('继续阅读 ','Resume ')+percent+'%':tr('开始阅读','Read');
        const style=lead?'lead':'headline';
        const b=available(row)?action('read',row.blog_title,()=>enter('articles',{id:row.blog_id,restart:percent>=100}),style):
            link('',blogURL(row),style);
        b.dataset.article=row.blog_id;
        b.replaceChildren(art(row));
        const tags=onPick?tagRow(row,onPick):null;
        if(lead) {
            b.append(el('span','byline',byline(row)),el('strong','',row.blog_title),
                el('span','summary',row.has_password?'':summary(row.blog_desc||row.content_preview||'').slice(0,125)),
                ...(tags?[tags]:[]),
                group('span','primary',icon(available(row)?'book-open':'arrow-up-right-from-square'),label));
        } else {
            const status=percent===100?tr('已读完','Finished'):percent?tr('已读 ','Read ')+percent+'%':tr('未读','Unread');
            b.append(group('span','t',el('small','',byline(row)),el('b','',row.blog_title),
                tags,
                el('em','',available(row)?status:label)));
        }
        return b;
    }
    function shelf({surface,signal,detail}) {
        if(detail?.label) {
            filters.label=detail.label; filters.parent=''; filters.parentLabels=[]; filters.pinned=false;
        }
        let drawerOpen=false;
        const setDrawer=open=>{
            drawerOpen=!!open;
            surface.classList.toggle('drawer-open',drawerOpen);
            toggleTags.setAttribute('aria-expanded',String(drawerOpen));
        };
        leave=()=>{ if(drawerOpen){ setDrawer(false); return true; } return false; };
        surface.classList.add('newspaper');
        const name=heading(tr('文章架','Articles'));
        const find=search('articles',tr('搜索标题或标签','Search titles or tags'),filters,()=>{offset=0;load()});
        const toggleTags=action('toggle-tags',tr('标签','Tags'),()=>setDrawer(!drawerOpen),'secondary narrow tag-trigger','tags');
        const toggleTagsText=el('span','',tr('标签','Tags'));
        toggleTags.replaceChildren(icon('tags'),toggleTagsText);
        toggleTags.setAttribute('aria-expanded','false');

        const backdrop=el('div','rail-backdrop');
        backdrop.onclick=()=>setDrawer(false);
        const rail=el('aside','bm-rail art-rail');
        rail.setAttribute('aria-label',tr('文章标签目录','Article tag directory'));
        const railHead=group('div','rail-head',el('strong','',tr('文章标签','Tags')),tool('close-tags',tr('关闭标签','Close tags'),'xmark',()=>setDrawer(false)));
        const allBtn=button(tr('全部','All'),()=>{
            filters.label=''; filters.parent=''; filters.parentLabels=[]; filters.pinned=false;
            setDrawer(false); syncUI(); offset=0; load();
        },'on');
        allBtn.dataset.filter='all';
        const pinnedBtn=button(tr('置顶','Pinned'),()=>{
            filters.label=''; filters.parent=''; filters.parentLabels=[]; filters.pinned=!filters.pinned;
            setDrawer(false); syncUI(); offset=0; load();
        },'','thumbtack');
        pinnedBtn.dataset.filter='pinned';
        const railQuick=group('div','rail-quick',allBtn,pinnedBtn);
        const tagInput=field('search',tr('筛选标签…','Filter tags…'),tagQuery,'article-tags');
        tagInput.oninput=()=>{ tagQuery=tagInput.value; drawTags(); };
        const railFind=group('label','rail-find',icon('filter'),tagInput);
        railFind.htmlFor=tagInput.id;
        const railTree=el('div','rail-tree');
        rail.append(railHead,railQuick,railFind,railTree);

        const activeBar=el('div','bm-active-bar');
        activeBar.hidden=true;
        const list=el('div');list.id='headlines';
        const main=group('div','art-main',activeBar,list);
        const body=group('div','art-body',backdrop,rail,main);
        surface.append(group('div','bar',name,find,toggleTags),body);

        const pickLabel=tag=>{
            if(filters.label===tag) filters.label='';
            else { filters.label=tag; filters.parent=''; filters.parentLabels=[]; filters.pinned=false; }
            setDrawer(false); syncUI(); offset=0; load();
        };
        function syncActiveBar() {
            const chips=[];
            const chip=(text,clear,sym='')=>{
                const b=el('button','bm-chip'); b.type='button';
                if(sym)b.append(icon(sym));
                b.append(el('span','',text),icon('xmark'));
                b.onclick=()=>{ clear(); syncUI(); offset=0; load(); };
                return b;
            };
            if(filters.pinned) chips.push(chip(tr('置顶','Pinned'),()=>{ filters.pinned=false; },'thumbtack'));
            if(filters.parent) chips.push(chip(tr('目录：','Group: ')+filters.parent,()=>{ filters.parent=''; filters.parentLabels=[]; },'folder-open'));
            if(filters.label) chips.push(chip(filters.label,()=>{ filters.label=''; },'tag'));
            activeBar.hidden=!chips.length;
            if(!chips.length){ activeBar.replaceChildren(); return; }
            activeBar.replaceChildren(el('span','bm-active-label',tr('当前筛选：','Active:')),...chips,
                el('span','bm-active-count',tr('共 '+lastTotal+' 篇',lastTotal+' articles')));
        }
        function syncUI() {
            const isAll=!filters.pinned && !filters.label && !filters.parent;
            allBtn.classList.toggle('on',isAll); allBtn.setAttribute('aria-pressed',String(isAll));
            pinnedBtn.classList.toggle('on',filters.pinned); pinnedBtn.setAttribute('aria-pressed',String(filters.pinned));
            for(const b of railTree.querySelectorAll('[data-label]')) {
                const on=filters.label===b.dataset.label;
                b.classList.toggle('on',on); b.setAttribute('aria-pressed',String(on));
            }
            for(const b of railTree.querySelectorAll('[data-group]')) {
                const on=filters.parent===b.dataset.group;
                b.classList.toggle('on',on); b.setAttribute('aria-pressed',String(on));
            }
            toggleTagsText.textContent=filters.label||filters.parent||(filters.pinned?tr('置顶','Pinned'):tr('标签','Tags'));
            toggleTags.classList.toggle('filtered',!isAll);
            syncActiveBar();
        }
        function drawTags() {
            renderTagTree(railTree,{
                tags:allTags, query:tagQuery, collapsed,
                activeLabel:filters.label, activeParent:filters.parent,
                onSelectLabel:pickLabel,
                onSelectParent(prefix, kids) {
                    if(filters.parent===prefix){ filters.parent=''; filters.parentLabels=[]; }
                    else { filters.parent=prefix; filters.parentLabels=kids; filters.label=''; filters.pinned=false; }
                    setDrawer(false); syncUI(); offset=0; load();
                },
                onToggleGroup(prefix) {
                    if(collapsed.has(prefix))collapsed.delete(prefix); else collapsed.add(prefix);
                    drawTags();
                }
            });
        }
        async function loadTags() {
            try {
                const {data}=await read('/api/blog-labels-with-count?type=article',signal);
                if(signal.aborted)return;
                allTags=Array.isArray(data)?data:[];
                if(filters.label && !allTags.some(t=>t.name===filters.label)) allTags=[...allTags,{name:filters.label,count:0}];
                tagInput.placeholder=allTags.length
                    ? tr('筛选 '+allTags.length+' 个标签…','Filter '+allTags.length+' tags…')
                    : tr('筛选标签…','Filter tags…');
                drawTags(); syncUI();
            } catch {
                if(!signal.aborted)railTree.replaceChildren(button(tr('重试读取标签','Retry tags'),loadTags,'secondary'));
            }
        }
        const load=collection({node:list,signal,
            params:()=>{
                const p={type:'article',keyword:filters.keyword,pinned:filters.pinned?'1':''};
                if(filters.label) p.label=filters.label;
                else if(filters.parent && filters.parentLabels.length) p.labels_or=filters.parentLabels.join(',');
                return p;
            },
            path:'/api/blogs',rowKey:'blog_id',count:name.querySelector('small'),render(rows,total) {
                lastTotal=Number(total)||0;
                syncActiveBar();
                if(!rows.length) {
                    list.replaceChildren(group('div','empty',tr('没有匹配的文章。','No matching articles.'),
                        link(tr('去写文章','Write an article'),'/notes?tab=articles','small')));
                    return;
                }
                const first=rows.find(a=>a.blog_id===progress[0]?.id)||rows.find(available)||rows[0];
                list.replaceChildren(linkFor(first,true,pickLabel),
                    group('div','otherArticles',...rows.filter(r=>r!==first).map(r=>linkFor(r,false,pickLabel))));
                list.scrollTop=offset;
            }});
        list.onscroll=()=>{if(!list.hasAttribute('aria-busy') && list.querySelector('.lead'))offset=list.scrollTop};
        syncUI();
        loadTags(); load();
    }
    async function open({surface,signal,detail}) {
        surface.classList.add('reader');
        const rack=()=>enter('articles',{list:true});
        leave=()=>{rack();return true};
        surface.replaceChildren(el('p','empty',loading));
        let row;
        try {
            const result=await read('/api/blogs/'+detail.id,signal);
            if(signal.aborted)return;
            row=result.data;
        } catch {
            if(!signal.aborted)problem(surface,()=>open({surface,signal,detail}));
            return;
        }
        if(row.blog_type==='note'){enter('notes',{id:row.blog_id});return}
        const back=action('rack',tr('文章架','Articles'),rack,'secondary','arrow-left');
        const source=link('',blogURL(row),'icon');
        source.append(icon('arrow-up-right-from-square'));source.setAttribute('aria-label',tr('打开原页','Open editor'));
        if(!available(row)){
            surface.replaceChildren(group('div','readbar',back,source),
                group('section','readonly',el('h2','',row.blog_title),
                    el('p','empty',row.has_password?tr('加密文章，请在原页面解锁。','Open the editor to unlock.'):
                        tr('请在原页面查看此文档。','View this document in the editor.')),
                    link(tr('打开原页','Open editor'),blogURL(row),'primary')));
            return;
        }
        const text=markdown(row.blog_content||'');
        const paragraphs=Array.from(text.querySelectorAll('p')).filter(p=>p.textContent.trim());
        const tagsBar=tagEditor({
            labels:row.labels||[],
            suggestions:allTags.map(t=>t.name),
            async onChange(next) {
                await save('/api/labels/resource/blog/'+row.blog_id,{labels:next.join(',')},'PUT');
                row.labels=next;
                notify(tr('标签已更新','Tags updated'));
            },
            onPick:name=>enter('articles',{list:true,label:name})
        });
        const article=group('article','',el('div','byline',byline(row)),el('h1','',row.blog_title),tagsBar.node,
            art(row),text,el('div','end',tr('全文完','End')));
        article.style.fontSize=size+'px';
        const area=group('div','',article);
        area.id='reading';area.tabIndex=0;
        const meter=el('i'), status=el('output');status.id='readPct';
        const ratio=detail.restart?0:position(row);
        const here={id:row.blog_id,ratio};
        progress=[here,...progress.filter(p=>p.id!==row.blog_id)].slice(0,80);
        let timer;
        function remember(){
            const height=area.scrollHeight-area.clientHeight;
            here.ratio=height>1?Math.min(1,Math.max(0,area.scrollTop/height)):1;
            status.textContent=tr('已读 ','Read ')+pct(here.ratio)+'%';
            meter.style.width=pct(here.ratio)+'%';
            clearTimeout(timer);
            timer=setTimeout(store,200);
        }
        function resume(){
            area.scrollTop=(area.scrollHeight-area.clientHeight)*here.ratio;
            remember();
        }
        signal.addEventListener('abort',()=>{clearTimeout(timer);store()},{once:true});
        const resize=action('size',tr('字号','Size'),()=>{
            size=size===21?15:size+2;article.style.fontSize=size+'px';resume();
        },'secondary','font');
        const focus=tool('focus',tr('专注阅读','Focus'),'expand',()=>{
            const on=document.body.classList.toggle('desk-focus');
            focus.replaceChildren(icon(on?'compress':'expand'));
            focus.title=on?tr('退出专注','Exit focus'):tr('专注阅读','Focus');
            focus.setAttribute('aria-label',focus.title);focus.setAttribute('aria-pressed',String(on));
            resume();
        });
        leave=()=>{
            if(document.body.classList.contains('desk-focus'))focus.click();
            else rack();
            return true;
        };
        const hint=el('span');
        hint.id='selectionHint';
        let selection='',index;
        const update=()=>{
            hint.classList.toggle('picked',!!selection);
            hint.textContent=selection?tr('已选 ','Selected ')+selection.length+tr(' 字',' characters'):
                tr('选中文字或点引号摘整段，未选时摘录摘要','Select text, quote a paragraph, or save the summary');
        };
        update();
        function capture(){
            const sel=window.getSelection();
            if(!sel.rangeCount)return;
            const range=sel.getRangeAt(0);
            if(!text.contains(range.startContainer)||!text.contains(range.endContainer))return;
            selection=sel.toString().trim();
            index=selection?paragraphs.findIndex(p=>p.contains(range.startContainer)):undefined;
            if(index===-1)index=undefined;
            update();
        }
        document.addEventListener('selectionchange',capture,{signal});
        paragraphs.forEach((p,i)=>{
            const quote=action('quote',tr('摘录此段','Quote paragraph'),()=>{
                const range=document.createRange();
                range.setStart(p,0);range.setEndBefore(quote);
                const sel=window.getSelection();
                sel.removeAllRanges();sel.addRange(range);capture();
            },'quote','quote-right',true);
            p.append(quote);
        });
        const clip=action('clip',tr('摘到笔记','Save excerpt'),()=>{
            const body=selection||row.blog_desc||text.textContent.trim().slice(0,200);
            if(!body)return notify(tr('暂无可摘录文字。','No text to quote.'));
            enter('notes',{clip:{title:Array.from(row.blog_title).slice(0,40).join('')+tr(' · 摘录',' · Excerpt'),
                text:body,url:originLink('articles',row.blog_id,index)}});
        },'primary','pen-nib');
        const task=action('plan',tr('转为任务','Create task'),()=>{
            plan({title:selection?selection.split('\n')[0].slice(0,120):tr('读完 ','Finish ')+row.blog_title,
                detail:selection.length>120||selection.includes('\n')?selection:'',url:originLink('articles',row.blog_id,index)});
        },'secondary','calendar-plus');
        for(const b of [clip,task])b.onpointerdown=e=>{capture();if(e.pointerType==='mouse')e.preventDefault()};
        surface.replaceChildren(group('div','readbar',back,status,resize,source,focus),group('div','meter',meter),area,
            group('footer','readerActions',hint,clip,task));
        area.onscroll=remember;
        if(Number.isInteger(detail.paragraph)&&paragraphs[detail.paragraph]){
            const target=paragraphs[detail.paragraph];
            target.classList.add('quoted');
            target.scrollIntoView({block:'center'});remember();
        }else resume();
    }
    return {show(context){leave=null; if(context.detail.id)open(context);else shelf(context)},escape:()=>leave?.()};
}
