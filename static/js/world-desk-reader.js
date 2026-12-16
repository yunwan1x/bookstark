import {el, tr, read, link, icon, notify} from './world-ui.js';
import {member, action, tool, group, heading, search, collection, problem, markdown,
    originLink, blogURL, loading, summary} from './world-desk-ui.js';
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
    const filters={keyword:''};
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
    function linkFor(row,lead=false) {
        const percent=pct(position(row));
        const label=!available(row)?tr('用原页打开','Open in editor'):percent>=100?tr('再读一次','Read again'):
            percent?tr('继续阅读 ','Resume ')+percent+'%':tr('开始阅读','Read');
        const style=lead?'lead':'headline';
        const b=available(row)?action('read',row.blog_title,()=>enter('articles',{id:row.blog_id,restart:percent>=100}),style):
            link('',blogURL(row),style);
        b.dataset.article=row.blog_id;
        b.replaceChildren(art(row));
        if(lead) {
            b.append(el('span','byline',byline(row)),el('strong','',row.blog_title),
                el('span','summary',row.has_password?'':summary(row.blog_desc||row.content_preview||'').slice(0,125)),
                group('span','primary',icon(available(row)?'book-open':'arrow-up-right-from-square'),label));
        } else {
            const status=percent===100?tr('已读完','Finished'):percent?tr('已读 ','Read ')+percent+'%':tr('未读','Unread');
            b.append(group('span','t',el('small','',byline(row)),el('b','',row.blog_title),
                el('em','',available(row)?status:label)));
        }
        return b;
    }
    function shelf({surface,signal}) {
        leave=null;
        surface.classList.add('newspaper');
        const name=heading(tr('文章架','Articles'));
        const find=search('articles',tr('搜索标题或标签','Search titles or tags'),filters,()=>{offset=0;load()});
        const list=el('div');list.id='headlines';
        surface.append(group('div','bar',name,find),list);
        const load=collection({node:list,signal,params:()=>({type:'article',keyword:filters.keyword}),path:'/api/blogs',
            rowKey:'blog_id',count:name.querySelector('small'),render(rows) {
                if(!rows.length) {
                    list.replaceChildren(group('div','empty',tr('没有匹配的文章。','No matching articles.'),
                        link(tr('去写文章','Write an article'),'/notes?tab=articles','small')));
                    return;
                }
                const first=rows.find(a=>a.blog_id===progress[0]?.id)||rows.find(available)||rows[0];
                list.replaceChildren(linkFor(first,true),group('div','otherArticles',...rows.filter(r=>r!==first).map(r=>linkFor(r))));
                list.scrollTop=offset;
            }});
        list.onscroll=()=>{if(!list.hasAttribute('aria-busy') && list.querySelector('.lead'))offset=list.scrollTop};
        load();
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
        const article=group('article','',el('div','byline',byline(row)),el('h1','',row.blog_title),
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
