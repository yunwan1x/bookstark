import {tr, el, icon, button, link, read} from './world-ui.js';
import {action, group, search, collection, modal, markdown, problem, member, loading, empty, untitled} from './world-desk-ui.js';
import {coverArt} from './world-desk-art.js';

const phone=matchMedia('(max-width: 767px)');
const allFiles=tr('全部文件','All files');
const noMatches=tr('没有匹配结果','No matches');
const chapterCount=n=>tr(n+' 章',n+' chapter'+(n===1?'':'s'));
function stamp(value,full=false) {
    if(!value)return '';
    const date=new Date(value);
    if(!Number.isFinite(date.getTime()))return '';
    const pad=n=>String(n).padStart(2,'0');
    const day=tr((date.getMonth()+1)+' 月 '+date.getDate()+' 日',date.toLocaleDateString('en',{month:'short',day:'numeric'}));
    const time=pad(date.getHours())+':'+pad(date.getMinutes());
    if(full)return date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate())+' '+time;
    const now=new Date();
    if(now.toDateString()===date.toDateString())return tr('今天 ','Today ')+time;
    return now.getFullYear()===date.getFullYear()?day:date.getFullYear()+' / '+day;
}
function metadata(cls,...fields) {
    return group('div',cls,...fields.filter(Boolean).map(text=>el('span','',text)));
}
function bookCover(book,tiny=false) {
    const title=book.book_name||untitled;
    const index=(book.book_id-1)%5;
    const cover=el('span',tiny?'cover tiny':'cover');
    cover.setAttribute('aria-hidden','true');
    cover.style.setProperty('--c',['#115557','#254760','#783933','#674525','#6e3852'][index]);
    // The SVG is one of five fixed illustrations. User text stays in text nodes.
    cover.innerHTML=coverArt('a'+(index+1));
    cover.append(el('strong',Array.from(title).length>6?'long':'',title),el('em','',book.label||'BookStark'));
    return cover;
}
function openOriginal(url) {
    const a=link(tr('打开书籍','Open book'),url,'original');
    a.append(icon('arrow-up-right-from-square'));
    return a;
}

async function bookDetails({book,root,leaf,signal,keyword}) {
    const url='/books/'+encodeURIComponent(book.identify)+'/edit';
    const title=book.book_name||untitled;
    const info=group('div','flex',el('h2','',title));
    const hero=group('div','hero',bookCover(book),info);
    const contents=el('div','contents',loading);
    leaf.replaceChildren(hero,contents);
    const docs=[];
    const collect=(nodes,depth=0)=>{
        for(const doc of nodes||[]) {
            docs.push({...doc,depth});
            collect(doc.children,depth+1);
        }
    };
    try {
        const {data}=await read('/api/books/'+book.book_id+'/docs/tree',signal);
        if(signal.aborted)return;
        collect(data);
    } catch {
        if(!signal.aborted) {
            info.append(openOriginal(url));
            problem(contents,()=>bookDetails({book,root,leaf,signal,keyword}));
        }
        return;
    }
    info.append(metadata('meta',book.label,chapterCount(docs.length),stamp(book.modify_time||book.create_time)));
    const head=group('div','chapterHead',icon('list'),el('h3','',tr('章节目录','Chapters')),openOriginal(url));
    contents.replaceChildren(head);
    if(!docs.length) {
        contents.append(el('p','empty',tr('暂无章节','No chapters yet')));
        return;
    }

    // Only remember an ID on this device. Resolve its position against the current tree.
    const key='bookstark:world:chapter:'+member+':'+book.book_id;
    let last=-1;
    try { last=docs.findIndex(doc=>doc.document_id===Number(localStorage.getItem(key))); } catch {}
    const progress=el('div','progress-info'),fill=el('div'),controls=el('div','actions');
    info.append(progress,group('div','track',fill),controls);
    const names=docs.map(doc=>doc.document_name||untitled);
    function remember(i) {
        last=i;
        try { localStorage.setItem(key,String(docs[i].document_id)); } catch {}
        updateProgress();
    }
    function target(i,label,cls,symbol) {
        const doc=docs[i];
        if(doc.doc_type && doc.doc_type!=='markdown') {
            const a=link(label,url+'?doc='+doc.document_id,cls);
            if(symbol)a.prepend(icon(symbol));
            a.onclick=()=>remember(i);
            return a;
        }
        return button(label,()=>open(i),cls,symbol);
    }
    function open(i) {
        const doc=docs[i];
        const page=el('article','reading-page',loading);
        const footer=group('footer','',openOriginal(url+'?doc='+doc.document_id));
        if(i>0)footer.append(target(i-1,tr('上一章','Previous'),'secondary','chevron-left'));
        if(i+1<docs.length)footer.append(target(i+1,tr('下一章','Next'),'primary','chevron-right'));
        const dialog=modal(root,names[i],[page,footer]);
        dialog.classList.add('station-reader');
        const request=new AbortController();
        dialog.addEventListener('close',()=>request.abort(),{once:true});
        async function load() {
            try {
                const {data}=await read('/api/docs/'+doc.document_id,request.signal);
                if(signal.aborted || !dialog.open)return;
                if(data.book_id!==book.book_id || data.content_url)throw new Error();
                page.replaceChildren(data.markdown?markdown(data.markdown):el('p','empty',tr('本章暂无正文','This chapter is empty')));
                remember(i);
            } catch {
                if(!signal.aborted && dialog.open)problem(page,load);
            }
        }
        load();
    }
    const rows=docs.map((doc,i)=>{
        const row=target(i,'','part');
        row.title=names[i];
        const name=el('span','partTitle',names[i]);
        name.style.paddingInlineStart=Math.min(doc.depth,6)*.85+'em';
        if(keyword && names[i].toLowerCase().includes(keyword.toLowerCase()))name.classList.add('matched');
        row.append(el('span','no',String(i+1).padStart(2,'0')),name,icon('chevron-right'));
        contents.append(row);
        return row;
    });
    function updateProgress() {
        const pct=Math.round(100*(last+1)/docs.length)+'%';
        progress.replaceChildren(el('span','',last<0?tr('尚未开始','Not started'):tr('上次读到第 '+(last+1)+' 章','Last opened · Ch. '+(last+1))),el('b','',pct));
        fill.style.width=pct;
        const primary=target(Math.max(0,last),last<0?tr('开始阅读','Start reading'):tr('继续阅读','Continue'),'primary','book-open');
        primary.dataset.action='read-book';
        controls.replaceChildren(primary);
        if(last>0)controls.append(target(0,tr('从头阅读','Start over'),'secondary restart','rotate-left'));
        const old=contents.querySelector('.active');
        old?.classList.remove('active');
        old?.querySelector('.tag')?.remove();
        if(last>=0) {
            const row=rows[last];
            row.classList.add('active');
            row.lastChild.before(group('span','tag',icon('bookmark'),tr('上次读到','Last opened')));
        }
    }
    updateProgress();
}

function bytes(size=0) {
    let n=Number(size),i=0;
    while(n>=1024 && i<4){n/=1024;i++}
    return Number(n.toFixed(1))+' '+['B','KB','MB','GB','TB'][i];
}
const fileURL=(kind,row)=>'/api/webdav/files/'+kind+'?path='+encodeURIComponent(row.path);
const extension=row=>row.name.match(/\.([\da-z]{1,8})$/i)?.[1].toUpperCase()||'';
function previewKind(row) {
    const mime=(row.mime_type||'').split(';')[0];
    if(mime.startsWith('image/'))return 'img';
    if(mime.startsWith('audio/'))return 'audio';
    if(mime.startsWith('video/'))return 'video';
    if(mime==='application/pdf')return 'iframe';
    if(mime.startsWith('text/')||/^(MD|TXT|CSS|JS|JSON|HTML?|XML|CSV|LOG|YA?ML)$/.test(extension(row)))return 'text';
    return '';
}
function fileIcon(row) {
    if(row.type==='dir')return el('span','folder');
    const kind=previewKind(row);
    const doc=group('span','doc',el('b','',(extension(row)||'FILE').slice(0,5)));
    doc.style.setProperty('--t',({iframe:'#b24936',img:'#266e68',audio:'#9062a3',video:'#976436'})[kind]||'#446b8d');
    const holder=group('span','ficon',doc);
    holder.setAttribute('aria-hidden','true');
    if(kind==='img' && row.size<=256*1024) {
        const img=el('img');
        img.alt='';
        img.loading='lazy';
        img.onerror=()=>holder.replaceChildren(doc);
        img.src=fileURL('preview',row);
        holder.replaceChildren(img);
    }
    return holder;
}

function fileDetails({row,root,leaf,signal,automatic}) {
    const kind=previewKind(row);
    const stats=metadata('stats',extension(row)||row.mime_type,bytes(row.size));
    const title=group('div','flex',el('h2','',row.name),stats);
    const download=el('a','secondary',tr('下载','Download'));
    download.href=fileURL('download',row);
    download.download=row.name;
    download.prepend(icon('download'));
    download.onclick=event=>{
        if(!window.BookStarkHost?.available)return;
        event.preventDefault();
        window.BookStarkHost.downloadURL(download.getAttribute('href'),row.name);
    };
    const preview=el('div','file-preview');
    const area=group('div','preview-area',preview);
    const expand=action('expand-file',tr('放大预览','Expand'),()=>{
        const dialog=modal(root,row.name,[preview]);
        dialog.classList.add('station-preview');
        dialog.addEventListener('close',()=>{if(!signal.aborted)area.append(preview)},{once:true});
    },'primary','expand');
    const actions=group('div','actions',expand,download);
    const line=(symbol,label,value)=>group('div','row',group('span','',icon(symbol),label),el('span','rowb',value));
    const path=[allFiles,...row.path.split('/').filter(Boolean).slice(0,-1)].join(' / ');
    leaf.replaceChildren(group('div','filehead',title,actions),area,
        line('folder-open',tr('所在位置','Location'),path),line('clock',tr('修改时间','Modified'),stamp(row.mod_time,true)||'—'));
    function failed() {
        if(signal.aborted)return;
        expand.hidden=true;
        problem(preview,load,tr('预览失败，可重试或下载文件。','Preview failed. Retry or download the file.'));
    }
    async function load() {
        if(signal.aborted)return;
        expand.hidden=false;
        preview.replaceChildren(el('div','empty',loading));
        if(kind==='text') {
            try {
                const {data}=await read(fileURL('content',row),signal);
                if(!signal.aborted)preview.replaceChildren(el('pre','previewText',data.content));
            } catch {failed()}
            return;
        }
        const media=el(kind);
        media.title=row.name;
        if(kind==='img') {
            media.alt=row.name;
            media.onload=()=>stats.append(el('span','',media.naturalWidth+' × '+media.naturalHeight));
        } else if(kind==='audio'||kind==='video') {
            media.controls=true;
            media.preload='none';
            media.playsInline=true;
            signal.addEventListener('abort',()=>media.pause(),{once:true});
        }
        media.onerror=failed;
        media.src=fileURL('preview',row);
        preview.replaceChildren(media);
    }
    expand.hidden=true;
    if(!kind || (kind==='text' && row.size>2*1024*1024)) {
        preview.append(el('p','empty',tr('此文件暂不支持在线预览，可下载后查看。','Download this file to view it.')));
    } else if(kind==='iframe' || (automatic && row.size>2*1024*1024)) {
        preview.append(action('preview-file',tr('加载预览','Load preview'),load,'secondary','eye'));
    } else load();
}

function sortMenu(state,update) {
    const select=el('select'),label=el('span');
    select.setAttribute('aria-label',tr('排序方式','Sort order'));
    for(const [key,text] of [['recent',tr('最近更新','Recent')],['name',tr('名称排序','Name')]]) {
        const option=el('option','',text);
        option.value=key;
        select.append(option);
    }
    select.value=state.sort;
    label.textContent=select.selectedOptions[0].textContent;
    select.onchange=()=>{
        state.sort=select.value;
        label.textContent=select.selectedOptions[0].textContent;
        update();
    };
    return group('label','sort',icon('arrow-down-wide-short'),label,icon('chevron-down'),select);
}

// A station keeps its own position when switching tabs. Each mounted view owns
// its requests and only the current selection can populate the right page.
export function createStation(key,root) {
    const books=key==='books';
    const state={path:'/',keyword:'',sort:'recent',selected:null,scroll:0};
    let escape;
    function show({surface,signal}) {
        surface.classList.add('folio');
        surface.dataset.shelf=key;
        const title=books?tr('图书馆','Library'):tr('文件仓库','File vault');
        const placeholder=books?tr('搜索书名或章节','Search titles or chapters'):tr('搜索当前文件夹','Search this folder');
        const filter=search('filter-'+key,placeholder,state,refresh);
        const heading=group('header','heading',group('div','navTitle',el('span','study-object'),el('h1','',title)),
            el('span','space'),filter,sortMenu(state,refresh));
        const list=el('div','station-list'),cap=el('div',books?'cap':'crumb');
        const rail=group('div','station-index',cap,list);
        const rings=el('div','rings');
        for(const top of [12,16,48,52,84,88]) {
            const ring=el('span');
            ring.style.top=top+'%';
            rings.append(ring);
        }
        const leaf=el('div','leaf'+(books?'':' fileLeaf'));
        const back=action('back-to-list',books?tr('返回书架','Bookshelf'):tr('返回文件列表','File list'),backToList,'miniTab','chevron-left');
        const detail=group('div','detail',back,leaf);
        detail.setAttribute('aria-label',title);
        surface.append(group('div','paper',heading,group('div','spread',rail,rings,detail)));
        let preview,folder,files,selected,active;
        const id=row=>books?row.book_id:row.path;
        const name=row=>books?row.book_name||untitled:row.name;
        const subtitle=row=>[
            books?chapterCount(row.doc_count):row.type==='dir'?tr('文件夹','Folder'):bytes(row.size),
            stamp(books?row.modify_time||row.create_time:row.mod_time)
        ].filter(Boolean).join('  ·  ');
        signal.addEventListener('abort',()=>{
            preview?.abort();
            folder?.abort();
        },{once:true});
        function backToList() {
            if(!phone.matches || !surface.classList.contains('inside'))return false;
            surface.classList.remove('inside');
            detail.querySelectorAll('audio,video').forEach(node=>node.pause());
            list.scrollTop=state.scroll;
            active?.focus({preventScroll:true});
            return true;
        }
        escape=backToList;
        function clearDetail() {
            preview?.abort();
            preview=null;
            selected=active=null;
            leaf.replaceChildren();
            surface.classList.remove('inside');
        }
        function renderDetail(automatic) {
            preview?.abort();
            preview=new AbortController();
            detail.scrollTop=0;
            const options={root,leaf,signal:preview.signal};
            if(books)bookDetails({...options,book:selected,keyword:state.keyword.trim()});
            else fileDetails({...options,row:selected,automatic});
        }
        phone.addEventListener('change',()=>{
            if(!phone.matches && !preview && selected)renderDetail(true);
            if(!phone.matches || !surface.classList.contains('inside'))list.scrollTop=state.scroll;
        },{signal});
        function mark(item,on) {
            item.classList.toggle('on',on);
            item.setAttribute('aria-pressed',String(on));
            const symbol=icon(on?(books?'bookmark':'check'):'chevron-right');
            symbol.classList.add('tail');
            item.querySelector('.tail')?.remove();
            item.append(symbol);
        }
        function select(row,item,automatic=false) {
            if(active && active!==item)mark(active,false);
            selected=row;
            active=item;
            state.selected=id(row);
            mark(item,true);
            if(automatic && phone.matches)return;
            if(phone.matches) {
                state.scroll=list.scrollTop;
                surface.classList.add('inside');
                back.focus({preventScroll:true});
            }
            renderDetail(automatic);
        }
        list.onscroll=()=>{if(list.clientHeight)state.scroll=list.scrollTop};
        function render(rows,total,page=1) {
            if(books)state.loaded=Math.max(30,rows.length);
            if(books)cap.replaceChildren(icon('book-open'),el('span','',tr('我的书架','Bookshelf')),el('span','space'),
                el('span','',tr('共 '+total+' 本',total+' books')));
            const more=page>1;
            if(!more) {
                clearDetail();
                list.replaceChildren();
            }
            if(!rows.length) {
                const message=state.keyword.trim()?noMatches:empty;
                list.append(el('p','empty',message));
                leaf.append(el('p','empty',message));
                return;
            }
            const items=rows.slice(list.childElementCount).map(row=>{
                const dir=row.type==='dir';
                const item=button('',()=>dir?navigate(row.path):select(row,item),'listItem');
                item.title=name(row);
                item.append(books?bookCover(row,true):fileIcon(row),
                    group('span','flex',el('b','',name(row)),el('small','',subtitle(row))));
                if(dir)item.append(icon('chevron-right'));
                else mark(item,false);
                return item;
            });
            list.append(...items);
            if(more)return;
            let index=rows.findIndex(row=>row.type!=='dir' && id(row)===state.selected);
            if(index<0)index=rows.findIndex(row=>row.type!=='dir');
            if(index>=0)select(rows[index],items[index],true);
            else leaf.append(el('p','empty',tr('打开文件夹查看内容','Open a folder to view its files')));
            list.scrollTop=state.scroll;
        }
        function refresh() {
            state.scroll=0;
            clearDetail();
            if(books)loadBooks();
            else if(files)filterFiles();
        }
        function filterFiles() {
            const needle=state.keyword.trim().toLowerCase();
            const rows=files.filter(row=>row.name.toLowerCase().includes(needle));
            rows.sort((a,b)=>{
                if(a.type!==b.type)return a.type==='dir'?-1:1;
                if(state.sort==='recent') {
                    const delta=Date.parse(b.mod_time)-Date.parse(a.mod_time);
                    if(delta)return delta;
                }
                return a.name.localeCompare(b.name,document.documentElement.lang||undefined,{numeric:true});
            });
            render(rows,rows.length);
        }
        function crumbs() {
            const parts=state.path.split('/').filter(Boolean);
            const pathTo=n=>parts.slice(0,n).join('/')||'/';
            cap.replaceChildren();
            if(parts.length)cap.append(action('up-folder',tr('上一级','Up one folder'),()=>navigate(pathTo(parts.length-1)),'up','arrow-up',true));
            else cap.append(icon('folder-open'));
            const add=(label,n)=>{
                const item=button(label,()=>navigate(pathTo(n)));
                item.title=label;
                if(n===parts.length)item.setAttribute('aria-current','location');
                cap.append(item);
            };
            add(allFiles,0);
            if(parts.length>2)cap.append(el('span','','…'));
            for(let i=Math.max(parts.length-2,0);i<parts.length;i++) {
                cap.append(icon('chevron-right'));
                add(parts[i],i+1);
            }
        }
        async function navigate(path) {
            folder?.abort();
            folder=new AbortController();
            const request=folder.signal;
            if(path!==state.path) {
                state.path=path;
                filter.querySelector('input').value=state.keyword='';
                state.scroll=0;
                state.selected=null;
            }
            files=null;
            clearDetail();
            crumbs();
            list.replaceChildren(el('div','empty',loading));
            try {
                const {data}=await read('/api/webdav/files?path='+encodeURIComponent(path),request);
                if(request.aborted)return;
                files=data||[];
                filterFiles();
            } catch {
                if(!request.aborted)problem(list,()=>navigate(path));
            }
        }
        const loadBooks=collection({node:list,signal,render,pageSize:Math.min(200,state.loaded||30),path:'/api/books',rowKey:'book_id',
            params:()=>({keyword:state.keyword.trim(),sort:state.sort,scope:'chapters'})});
        return books?loadBooks():navigate(state.path);
    }
    return {show,escape:()=>escape?.()||false};
}
