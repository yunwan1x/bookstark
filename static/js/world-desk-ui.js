import {tr, el, button, icon, link, notify, byId, webLink, read, isStandalone, isSameOrigin} from './world-ui.js';

export const member = Number(document.body.dataset.member);
export const narrow = matchMedia('(max-width: 720px)');
export const untitled = tr('未命名','Untitled');
export const loading = tr('正在读取…','Loading…');
export const empty = tr('这里还没有内容','Nothing here yet');
export const opId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), n=>n.toString(16).padStart(8,'0')).join('');
export function action(name, title, run, className='secondary', symbol, iconOnly=false) {
    const b = button(iconOnly?'':title, run, className, symbol);
    b.dataset.action = name;
    b.title = title;
    b.setAttribute('aria-label',title);
    return b;
}
export function tool(name,title,symbol,run) {
    return action(name,title,run,'icon',symbol,true);
}
export function group(tag,cls,...nodes) {
    const node = el(tag,cls);
    node.append(...nodes.filter(Boolean));
    return node;
}
export function heading(text) {
    return group('h1','',text,' ',el('small'));
}
export function field(type, hint, value='', name='') {
    const x = el(type==='textarea' ? type : 'input');
    if (type!=='textarea') x.type=type;
    x.placeholder=hint;
    x.setAttribute('aria-label',hint);
    x.value=value;
    if (name) {x.name=name; x.id='desk-'+name}
    return x;
}
export function labeled(input) {
    const label=group('label','',input.getAttribute('aria-label'),input);
    label.htmlFor=input.id;
    return label;
}
export function feedback(text, ...args) {
    notify(text,args.length?7000:3200);
    if (args.length) {
        const [id,label,run]=args;
        byId('notice').append(action(id,label,event=>{
            byId('notice').hidden=true;
            run(event);
        }));
    }
}
export function problem(node, retry, reason='') {
    node.replaceChildren(group('div','empty',reason || tr('读取失败，请检查登录状态和网络。','Check your connection and sign-in.'),
        action('retry',tr('重试','Retry'),retry,'small','rotate-right')));
}
export function search(name,placeholder,state,update) {
    const input=field('search',placeholder,state.keyword || '',name);
    let delay;
    input.oninput=()=>{
        clearTimeout(delay);
        state.keyword=input.value;
        delay=setTimeout(()=>{ if(input.isConnected) update() },180);
    };
    const label=group('label','search',icon('magnifying-glass'),input);
    label.htmlFor=input.id;
    return label;
}

// A paged list owns its in-flight request, including when a filter changes.
// An earlier search must never overwrite the results of a later one.
export function collection({node, signal, render, path, params, count, rowKey, pageSize=30}) {
    let rows=[], page=0, request;
    async function load(n=1) {
        if(signal.aborted)return;
        request?.abort();
        if(n===1) {
            rows=[]; page=0;
            node.replaceChildren(el('div','empty',loading));
        }
        const ctl=request=new AbortController();
        const cancel=()=>ctl.abort();
        signal.addEventListener('abort',cancel,{once:true});
        const query=new URLSearchParams({...params(),page:n,page_size:pageSize});
        node.setAttribute('aria-busy','true');
        node.querySelector('[data-action="more-rows"]')?.remove();
        try {
            const data=await read(path+'?'+query,ctl.signal);
            if(ctl.signal.aborted)return;
            const ids=new Set(rows.map(r=>r[rowKey]));
            rows=rows.concat((data.data||[]).filter(r=>!ids.has(r[rowKey])));
            page=n;
            if(count)count.textContent=data.total;
            render(rows,data.total,n);
            if(n<data.total_pages) node.append(action('more-rows',tr('加载更多','Load more'),()=>load(page+1),'secondary more-rows','angle-down'));
        } catch {
            if(!ctl.signal.aborted) {
                if(n===1)problem(node,()=>load());
                else node.append(action('more-rows',tr('重试加载','Retry loading'),()=>load(n),'secondary more-rows','rotate-right'));
            }
        } finally {
            signal.removeEventListener('abort',cancel);
            if(!ctl.signal.aborted)node.removeAttribute('aria-busy');
        }
    }
    return load;
}

// Keep native modal focus trapping and Esc behavior consistent with the world guide.
export function modal(root,title,nodes,submit='',commit) {
    root.querySelector('dialog')?.close();
    const dialog=el('dialog');
    dialog.setAttribute('aria-label',title);
    const close=()=>dialog.close();
    const header=group('header','',el('h2','',title),tool('close',tr('关闭','Close'),'xmark',close));
    const warn=el('p','warn');
    warn.setAttribute('role','alert');
    const form=group('form','',header,...nodes,warn);
    if(submit) {
        const ok=button(submit,null,'primary');
        ok.type='submit';
        form.append(group('footer','',button(tr('取消','Cancel'),close,'secondary'),ok));
    }
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.oncancel=e=>{if(form.hasAttribute('aria-busy'))e.preventDefault()};
    form.onsubmit=async e=>{
        e.preventDefault();
        if(!commit || form.hasAttribute('aria-busy'))return;
        const data=Object.fromEntries(new FormData(form));
        const enabled=Array.from(form.elements).filter(n=>!n.disabled);
        enabled.forEach(x=>x.disabled=true);
        form.setAttribute('aria-busy','true');
        try {
            await commit(data);
            close();
        } catch(error) {
            warn.textContent=error.message || tr('保存失败，请重试。','Save failed. Retry.');
        } finally {
            form.removeAttribute('aria-busy');
            enabled.forEach(x=>x.disabled=false);
        }
    };
    dialog.append(form);
    root.append(dialog);
    dialog.showModal();
    return dialog;
}
export function safeUrl(value) {
    const url=webLink(value);
    return url && !url.username && !url.password ? url : null;
}
export function blogURL(row) {
    const url='/notes?id='+row.blog_id;
    if(row.blog_type!=='article')return url;
    return '/blogs/'+encodeURIComponent(row.blog_identify)+'/edit?mode=preview&from='+encodeURIComponent(url+'&tab=articles');
}
// Only plain, human-readable links in the user's note/task. No shadow copy of
// private notes or URLs in local storage. Recognise only the supported routes.
export function originLink(kind,id,paragraph) {
    let url='/notes?id='+id;
    if(kind==='articles')url+='&tab=articles';
    if(Number.isInteger(paragraph))url+='#paragraph-'+paragraph;
    return url;
}
export function sourceButton(raw,enter) {
    if(!raw)return null;
    const internal=/^\/notes\?id=(\d+)(&tab=articles)?(?:#paragraph-(\d+))?$/.exec(raw);
    if(internal) {
        const [,id,article,p]=internal;
        return action('source',article?tr('回到原文','Source article'):tr('回到笔记','Source note'),
            ()=>enter(article?'articles':'notes',{id:Number(id),paragraph:p?Number(p):undefined}),'source','link');
    }
    const url=safeUrl(raw);
    if(!url)return null;
    const a=link(url.hostname,url.href,'source');
    a.prepend(icon('arrow-up-right-from-square'));
    return a;
}
export function markdown(text) {
    const node=el('div','prose');
    try {
        const template=document.createElement('template');
        template.innerHTML=window.sanitizeRenderedHTML(window.marked.parse(text,{breaks:true,gfm:true}));
        const content=template.content;
        for(const item of content.querySelectorAll('[class]'))item.removeAttribute('class');
        for(const item of content.querySelectorAll('a')) {
            if (!(isStandalone() && isSameOrigin(item.getAttribute('href') || ''))) {
                item.target='_blank';
                item.rel='noopener noreferrer';
            }
        }
        for(const item of content.querySelectorAll('img')){
            item.referrerPolicy='no-referrer';
            if(!imageURL(item.getAttribute('src')))item.remove();
        }
        node.append(content);
    } catch {node.append(el('p','extract',text))}
    return node;
}
function imageURL(raw) {
    if(!raw||/[\s"'<>\\]/.test(raw))return '';
    if(raw.startsWith('/upload-files/') && new URL(raw,location.origin).pathname.startsWith('/upload-files/'))return raw;
    return safeUrl(raw)?.href||'';
}
export function summary(text) {
    const {content,url}=splitSource(text);
    const excerpt=content.replace(/!\[[^\]]*\]\([^)]*\)\)?|<img\b[^>]*>/gi,' ').replace(/[ \t]+/g,' ')
        .replace(/^#{1,6}\s+/gm,'').trim().split('\n\n')[0];
    return excerpt||safeUrl(url)?.hostname||'';
}
export function thumbnails(text) {
    return Array.from(text.matchAll(/!\[[^\]]*\]\(<?([^\s<>")]+)>?(?:\s+"[^"]*")?\)|<img\s[^>]*?\bsrc=["']([^"']+)["']/gi),
        m=>imageURL(m[1]||m[2])).filter(Boolean);
}
export function addThumbnail(row,images) {
    if(!images?.length)return;
    const thumb=el('img','page-thumb');
    thumb.alt='';thumb.loading='lazy';thumb.referrerPolicy='no-referrer';
    thumb.onerror=()=>thumb.remove();
    thumb.src=images[0];
    row.querySelector('small').prepend(el('span','page-img-count',images.length+tr(' 张',' images')));
    row.prepend(thumb);
}
export function sourceSuffix(url) {
    return url?'\n\n['+tr('来源','Source')+'](<'+url+'>)':'';
}
export function splitSource(text) {
    const m=/\n\n\[(?:来源|Source)\]\(<([^<>\n]+)>\)$/.exec(text);
    return m ? {content:text.slice(0,m.index),url:m[1]} : {content:text,url:''};
}

function compareTags(a, b) {
    return (b.count - a.count) || a.name.localeCompare(b.name, 'zh-CN');
}

export function buildTagTree(items, query = '') {
    const q = (query || '').trim().toLowerCase();
    const byPrefix = new Map();
    const flat = [];
    for (const raw of items || []) {
        const name = typeof raw === 'string' ? raw : raw?.name;
        if (!name) continue;
        const count = typeof raw === 'object' && Number.isFinite(raw.count) ? raw.count : 0;
        const idx = name.indexOf('/');
        if (idx > 0 && idx < name.length - 1) {
            const prefix = name.slice(0, idx);
            let node = byPrefix.get(prefix);
            if (!node) {
                node = { prefix, count: 0, children: [] };
                byPrefix.set(prefix, node);
            }
            node.count += count;
            node.children.push({ name, short: name.slice(idx + 1), count });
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

export function renderTagTree(container, { tags, query = '', collapsed, activeLabel = '', activeParent = '', onSelectLabel, onSelectParent, onToggleGroup }) {
    const { parents, flat } = buildTagTree(tags, query);
    const nodes = [];
    if (parents.length) {
        nodes.push(el('div', 'rail-sec', tr('分层目录', 'Groups')));
        for (const g of parents) {
            const open = !!query.trim() || !collapsed.has(g.prefix);
            const chev = button('', () => onToggleGroup(g.prefix), 'rail-chev', open ? 'chevron-down' : 'chevron-right');
            chev.dataset.action = 'toggle-group';
            chev.setAttribute('aria-expanded', String(open));
            chev.setAttribute('aria-label', tr('展开或收起 ' + g.prefix, 'Toggle ' + g.prefix));
            const pbtn = el('button', 'rail-parent' + (activeParent === g.prefix ? ' on' : ''));
            pbtn.type = 'button';
            pbtn.dataset.group = g.prefix;
            pbtn.setAttribute('aria-pressed', String(activeParent === g.prefix));
            pbtn.append(el('span', 'rail-name', g.prefix), el('span', 'rail-cnt', String(g.count)));
            pbtn.onclick = () => onSelectParent(g.prefix, g.children.map(c => c.name));
            nodes.push(group('div', 'rail-parent-row', chev, pbtn));
            if (open) {
                for (const c of g.children) {
                    const cbtn = el('button', 'rail-item child' + (activeLabel === c.name ? ' on' : ''));
                    cbtn.type = 'button';
                    cbtn.dataset.label = c.name;
                    cbtn.setAttribute('aria-pressed', String(activeLabel === c.name));
                    cbtn.append(icon('tag'), el('span', 'rail-name', c.short), el('span', 'rail-cnt', String(c.count)));
                    cbtn.onclick = () => onSelectLabel(c.name);
                    nodes.push(cbtn);
                }
            }
        }
    }
    if (flat.length) {
        nodes.push(el('div', 'rail-sec', parents.length ? tr('独立标签', 'Tags') : tr('全部标签', 'All tags')));
        for (const t of flat) {
            const btn = el('button', 'rail-item' + (activeLabel === t.name ? ' on' : ''));
            btn.type = 'button';
            btn.dataset.label = t.name;
            btn.setAttribute('aria-pressed', String(activeLabel === t.name));
            btn.append(icon('tag'), el('span', 'rail-name', t.name), el('span', 'rail-cnt', String(t.count)));
            btn.onclick = () => onSelectLabel(t.name);
            nodes.push(btn);
        }
    }
    if (!nodes.length) {
        nodes.push(el('p', 'rail-empty', query.trim() ? tr('没有匹配的标签', 'No matching tags') : tr('暂无标签', 'No tags yet')));
    }
    container.replaceChildren(...nodes);
}

export function tagEditor({ labels = [], suggestions = [], onChange, onPick }) {
    const wrap = el('div', 'page-tags');
    let current = [...new Set(labels.filter(Boolean))];
    let busy = false;
    let adding = false;
    const listId = 'tag-suggest-' + Math.random().toString(36).slice(2, 8);
    const datalist = el('datalist');
    datalist.id = listId;
    function fillSuggestions() {
        datalist.replaceChildren(...suggestions.filter(s => !current.includes(s)).map(s => {
            const opt = el('option');
            opt.value = s;
            return opt;
        }));
    }
    async function commit(next) {
        const cleaned = [...new Set(next.map(s => s.trim()).filter(Boolean))];
        if (cleaned.length > 50) {
            notify(tr('最多添加 50 个标签。', 'Up to 50 tags.'));
            return false;
        }
        const prev = current;
        current = cleaned;
        busy = true;
        draw();
        try {
            await onChange(current);
            return true;
        } catch (err) {
            current = prev;
            notify(err?.message || tr('标签保存失败，请重试。', 'Failed to save tags.'));
            return false;
        } finally {
            busy = false;
            draw();
        }
    }
    function draw() {
        fillSuggestions();
        const nodes = [icon('tags')];
        for (const name of current) {
            const pill = el('span', 'page-tag-pill');
            if (onPick) {
                const pick = el('button', 'page-tag-text', name);
                pick.type = 'button';
                pick.onclick = () => onPick(name);
                pill.append(pick);
            } else {
                pill.append(el('span', '', name));
            }
            const rm = el('button', 'page-tag-rm');
            rm.type = 'button';
            rm.disabled = busy;
            rm.setAttribute('aria-label', tr('移除标签 ' + name, 'Remove tag ' + name));
            rm.append(icon('xmark'));
            rm.onclick = () => commit(current.filter(x => x !== name));
            pill.append(rm);
            nodes.push(pill);
        }
        if (adding) {
            const input = el('input', 'page-tag-input');
            input.type = 'text';
            input.setAttribute('list', listId);
            input.maxLength = 80;
            input.placeholder = tr('输入标签回车…', 'Type tag & Enter…');
            input.setAttribute('aria-label', tr('新增标签', 'Add tag'));
            input.disabled = busy;
            const confirmAdd = async () => {
                const parts = input.value.split(/[,，]/).map(x => x.trim()).filter(Boolean);
                adding = false;
                if (parts.length) await commit([...current, ...parts]);
                else draw();
            };
            input.onkeydown = e => {
                if (e.key === 'Enter') { e.preventDefault(); confirmAdd(); }
                else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); adding = false; draw(); }
            };
            input.onblur = () => {
                if (!adding) return;
                if (input.value.trim()) confirmAdd();
                else { adding = false; draw(); }
            };
            nodes.push(input, datalist);
            wrap.replaceChildren(...nodes);
            input.focus();
            return;
        }
        const addBtn = el('button', 'page-tag-add');
        addBtn.type = 'button';
        addBtn.dataset.action = 'add-tag';
        addBtn.disabled = busy;
        addBtn.append(icon('plus'), el('span', '', tr('添加标签', 'Add tag')));
        addBtn.onclick = () => { adding = true; draw(); };
        nodes.push(addBtn);
        wrap.replaceChildren(...nodes);
    }
    draw();
    return {
        node: wrap,
        get: () => current.slice(),
        setSuggestions(list) { suggestions = list || []; fillSuggestions(); }
    };
}
