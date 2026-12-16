import {tr, el, button, link, read, save, icon, notify, byId} from './world-ui.js';
import {member, opId, action, tool, group, heading, field, labeled, search, collection, modal, safeUrl} from './world-desk-ui.js';
import {createJournal} from './world-desk-notes.js';
import {createReader} from './world-desk-reader.js';
import {createBoard} from './world-desk-tasks.js';

function createIndex({root,enter,plan}) {
    const filters={keyword:'',label:'',pinned:false};
    let scroll=0;
    return {
        show({surface,signal}) {
            surface.classList.add('box');
            const name=heading(tr('书签路牌','Bookmarks'));
            const tabs=el('div','folders'), list=el('div');
            list.id='marks';
            const find=search('bookmarks',tr('搜索名称或网址','Search title or URL'),filters,reset);
            surface.append(group('div','bar',name,find,action('add-bookmark',tr('添加书签','Add'),add,'primary','plus')),tabs,list);
            const load=collection({node:list, signal, path:'/api/bookmarks', rowKey:'bookmark_id',
                count:name.querySelector('small'),params:()=>({scope:'mine',keyword:filters.keyword,label:filters.label,
                    is_pinned:filters.pinned?'1':''}),
                render(rows) {
                    list.replaceChildren(...rows.map(row));
                    if(!rows.length)list.append(el('p','empty',tr('没有匹配的书签','No bookmarks matched')));
                    list.scrollTop=scroll;
                }});
            list.onscroll=()=>{
                if(list.hasAttribute('aria-busy')||!list.firstElementChild?.classList.contains('mark'))return;
                scroll=list.scrollTop;
            };
            function reset(){ scroll=0; load() }
            function stamp(item) {
                return el('span','stamp tone-'+(item.bookmark_id%7),Array.from(item.title.trim())[0]?.toUpperCase()||'★');
            }
            function row(item) {
                const path=safeUrl(item.url);
                const site=path?link('',path.href):el('span','site');
                const title=el('b','',item.title);
                if(path)title.append(' ',icon('arrow-up-right-from-square'));
                site.append(stamp(item),group('span','t',title,el('small','',path?.hostname||tr('无效网址','Invalid URL'))));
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
                const more=tool('more',tr('书签操作','Actions')+' · '+item.title,'ellipsis',()=>actions(item,path));
                more.classList.add('more');
                return group('div','mark',site,star,more);
            }
            function actions(item,url) {
                const menu=el('div','menu');
                if(url) {
                    menu.append(action('clip',tr('带到笔记桌','Write a related note'),()=>{
                        enter('notes',{clip:{title:item.title,text:'',url:url.href}});
                    },'','pen-nib'),action('plan',tr('安排阅读','Schedule reading'),()=>{
                        plan({title:tr('阅读 ','Read ')+item.title,url:url.href});
                    },'','calendar-plus'),action('copy',tr('复制网址','Copy URL'),async()=>{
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
                const popup=modal(root,tr('书签操作','Bookmark'),[group('div','site',stamp(item),
                    group('span','t',el('b','',item.title),el('small','',(item.labels||[]).join(' · ')))),el('p','',item.description), menu]);
            }
            function add() {
                const url=field('url',tr('网址','URL'),'','url');
                url.required=true;
                url.placeholder='https://';
                url.maxLength=2048;
                const title=field('text',tr('名称（可留空）','Title (optional)'),'','title');
                title.maxLength=120;
                const labels=field('text',tr('标签，用逗号分隔','Tags separated by commas'),filters.label,'labels');
                modal(root,tr('添加私密书签','New private bookmark'),[url,title,labels].map(labeled),tr('添加书签','Save'),async o=>{
                    const path=safeUrl(o.url);
                    if(!path)throw new Error(tr('请填写不含账号密码的 HTTP 或 HTTPS 网址。','Enter an HTTP(S) URL without credentials.'));
                    const tags=o.labels.split(/[,，]/).map(x=>x.trim()).filter(Boolean);
                    if(tags.length>50)throw new Error(tr('最多添加 50 个标签。','Up to 50 tags.'));
                    // The normal POST upserts and could erase an existing public bookmark's metadata.
                    const ack=await save('/api/offline/v1/bookmarks/push',{kind:'create',member_id:member,op_id:opId(),
                        url:path.href,title:o.title.trim()||path.hostname,is_pinned:filters.pinned});
                    let message=tr('书签已收好','Bookmark added');
                    if(tags.length) {
                        try {await save('/api/bookmarks/batch-add-labels',{ids:[ack.bookmark_id],tags})}
                        catch {message=tr('书签已添加，标签未保存。','Bookmark added, tags not saved.')}
                    }
                    filters.label='';filters.keyword='';
                    find.querySelector('input').value='';
                    notify(message);
                    if(!signal.aborted){reset();folders()}
                });
                url.focus();
            }
            async function folders() {
                const label=(text,tag,pinned)=>{
                    const active=filters.label===tag && filters.pinned===pinned;
                    const b=button(text,()=>{
                        filters.label=tag;
                        filters.pinned=pinned;
                        for(const t of tabs.children) {
                            t.classList.toggle('on',t===b);
                            t.setAttribute('aria-pressed',String(t===b));
                        }
                        b.scrollIntoView({block:'nearest',inline:'nearest'});
                        reset();
                    },active?'on':'',pinned?'star':'');
                    b.setAttribute('aria-pressed',String(active));
                    return b;
                };
                tabs.replaceChildren(label(tr('全部','All'),'',false),label(tr('常用','Starred'),'',true));
                try {
                    const {data}=await read('/api/bookmark-labels?scope=mine',signal);
                    if(signal.aborted)return;
                    const labels=new Set(data||[]);
                    if(filters.label)labels.add(filters.label);
                    tabs.append(...Array.from(labels,t=>label(t,t,false)));
                    tabs.querySelector('.on')?.scrollIntoView({block:'nearest',inline:'nearest'});
                } catch {
                    if(!signal.aborted)tabs.append(button(tr('重试读取标签','Retry tags'),folders));
                }
            }
            folders();load();
        }
    };
}

export function createDesk({root,enter}) {
    let current, controller;
    const context={root,enter};
    const tasks=createBoard(context);
    context.plan=tasks.plan;
    const sections={tasks,bookmarks:createIndex(context),articles:createReader(context),notes:createJournal(context)};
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
