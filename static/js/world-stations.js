import {byId, tr, el, icon, button, link, read} from './world-ui.js';

const loading = tr('正在读取…','Loading…');
const empty = tr('这里还没有内容。','Nothing here yet.');
const failed = tr('读取失败，请检查登录状态和网络。','Could not load. Check your connection and sign-in.');
const untitled = tr('未命名','Untitled');
function errorBox(retry) {
    const box = el('div','empty',failed);
    box.append(button(tr('重试','Retry'),retry,'small','rotate-right'));
    return box;
}

export function createStations(display) {
    const body=byId('stationBody');
    let controller;
    function books(list,items,signal) {
        const covers=[];
        for(const row of items) {
            const item=el('details','spine');
            const cover=el('summary');
            cover.append(icon('book'),el('span','page-title',row.title||untitled));
            const preview=el('div','preview');
            const open=link(tr('打开书籍','Open book'),row.url,'small');
            open.append(icon('arrow-up-right-from-square'));
            const load=async()=>{
                if(!item.open || preview.childElementCount)return;
                preview.replaceChildren(el('p','',loading));
                try {
                    const {data}=await read(`/api/books/${row.id}/docs/tree`,signal);
                    preview.replaceChildren();
                    const chapters = (nodes,depth) => {
                        for (const doc of nodes || []) {
                            const chapter = link(doc.document_name || untitled,`${row.url}?doc=${doc.document_id}`,'chapter');
                            chapter.style.paddingInlineStart = `${Math.min(depth,6)+1}em`;
                            preview.append(chapter);
                            chapters(doc.children,depth+1);
                        }
                    };
                    chapters(data,0);
                    if (!preview.childElementCount) preview.append(el('p','',tr('暂无章节','No chapters yet')));
                } catch {
                    if (!signal.aborted) preview.replaceChildren(errorBox(()=>{preview.replaceChildren(); load();}));
                }
            };
            if (covers.length < 5) covers.push({
                text:row.title || untitled,
                run:()=>{cover.click(); cover.scrollIntoView({block:'nearest'});}
            });
            item.ontoggle = load;
            item.append(cover,preview,open);
            list.append(item);
        }
        display(covers);
    }
    function files(list,items,path) {
        const labels = [];
        const parts = String(path || '').split('/').filter(Boolean);
        if (parts.length) {
            const up = parts.slice(0,-1).join('/') || '/';
            list.append(button('/'+parts.join('/'),()=>show('files',up),'file','level-up-alt'));
        }
        for (const row of items) {
            if (row.type === 'dir') {
                list.append(button(row.name,()=>show('files',row.path),'file','folder'));
            } else {
                const a = el('a','file',row.name);
                a.href = '/api/webdav/files/download?path=' + encodeURIComponent(row.path);
                a.download = row.name;
                a.prepend(icon('file'));
                a.append(icon('download'));
                list.append(a);
            }
            const target = list.lastChild;
            if (labels.length < 4) labels.push({text:row.name,run:()=>target.click()});
        }
        display(labels);
    }
    async function show(key, path = '/') {
        controller?.abort();
        body.replaceChildren();
        display([]);
        if (!key) return;
        controller = new AbortController();
        const signal = controller.signal;
        const list = el('div','entries',loading);
        list.setAttribute('aria-busy','true');
        if (key === 'books') body.append(el('h3','section-label',tr('最近更新','Recently updated')));
        body.append(list);
        body.scrollTop = 0;
        try {
            const url = key === 'files'?'/api/webdav/files?path='+encodeURIComponent(path):'/api/home?limit=20';
            const data = await read(url,signal);
            if (signal.aborted) return;
            const items = data.sections ? data.sections.find(s=>s.key === key)?.items || [] : data.data || [];
            list.replaceChildren();
            if (key === 'files') files(list,items,path);
            if (!items.length) list.append(el('p','empty',empty));
            else if (key === 'books') books(list,items,signal);
        } catch {
            if (!signal.aborted) list.replaceChildren(errorBox(()=>show(key,path)));
        } finally {
            list.removeAttribute('aria-busy');
        }
    }
    return {show};
}
