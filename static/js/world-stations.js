import {byId, tr, el, icon, button, link, webLink, notify, read, save} from './world-ui.js';

const loading = tr('正在读取…','Loading…');
const empty = tr('这里还没有内容。','Nothing here yet.');
const failed = tr('读取失败，请检查登录状态和网络。','Could not load. Check your connection and sign-in.');
const untitled = tr('未命名','Untitled');
function field(tag, hint) {
    const input = el(tag);
    input.placeholder = hint;
    input.setAttribute('aria-label',hint);
    return input;
}
function errorBox(retry) {
    const box = el('div','empty',failed);
    box.append(button(tr('重试','Retry'),retry,'small','rotate-right'));
    return box;
}

// A desk and a task board own their respective drafts for the lifetime of this
// page. Switching rooms never copies them to local storage or a tool frame.
export function createStations(enter, display) {
    const body = byId('stationBody');
    const title = field('input',tr('新笔记标题（可选）','New note title (optional)'));
    const note = field('textarea',tr('写点什么…','Write a note…'));
    const task = field('input',tr('新待办…','New task…'));
    const desk = el('form','desk'), add = el('form','new-task');
    const pinNote = button(tr('保存私密笔记','Save private note'),null,'primary','pen-nib');
    const pinTask = button(tr('添加','Add'),null,'primary','plus');
    const transfer = button(tr('选段转待办','Selection to task'),()=>{
        const selection = note.value.slice(note.selectionStart,note.selectionEnd).trim();
        if (!selection) return notify(tr('先在笔记里选中一句话。','Select some text in the note first.'));
        if (task.value.trim()) return notify(tr('任务板还有未提交的草稿。','Finish your draft on the task board first.'));
        task.value = selection;
        enter('tasks');
        task.focus();
    },'small','list-check');
    title.maxLength = 60;
    task.required = note.required = true;
    pinNote.type = pinTask.type = 'submit';
    const actions = el('div','actions');
    actions.append(transfer,pinNote);
    desk.append(title,note,actions);
    add.append(task,pinTask);
    let active, controller;
    function submit(form, key, path, values) {
        form.onsubmit = async event => {
            event.preventDefault();
            const data = values();
            if (form.getAttribute('aria-busy') === 'true') return;
            if (!(data.content || data.blog_content)) return notify(tr('请输入内容。','Enter some text.'));
            form.setAttribute('aria-busy','true');
            for (const child of form.elements) child.disabled = true;
            try {
                await save(path,data);
                form.reset();
                notify(key === 'notes' ? tr('已保存到笔记桌','Note saved') : tr('已钉在任务板上','Task added'));
                if (active === key) show(key);
            } catch (error) {
                notify(error.message || tr('保存失败，请重试。','Could not save. Retry.'));
            } finally {
                form.removeAttribute('aria-busy');
                for (const child of form.elements) child.disabled = false;
            }
        };
    }
    submit(desk,'notes','/api/blogs',()=>({blog_title:title.value.trim(),blog_content:note.value.trim(),blog_type:'note',visibility:0}));
    submit(add,'tasks','/api/tasks',()=>({content:task.value.trim()}));

    function bookmarks(list,items) {
        let index = 0;
        const card = el('article','postcard');
        const position = el('strong');
        const prev = button(tr('上一张','Prev'),()=>turn(-1),'small','arrow-left');
        const next = button(tr('下一张','Next'),()=>turn(1),'small','arrow-right');
        const nav = el('div','actions');
        nav.append(prev,position,next);
        list.append(card,nav);
        function turn(step) {
            index += step;
            const base = Math.floor(index/3)*3;
            display(items.slice(base,base+3).map((item,i)=>({
                text:item.title || untitled, active:index === base+i, run:()=>turn(base+i-index)
            })));
            const row = items[index], url = webLink(row.url);
            prev.disabled = index === 0;
            next.disabled = index === items.length-1;
            position.textContent = `${index + 1} / ${items.length}`;
            card.replaceChildren(icon('bookmark'),el('p','',url?.hostname || '—'),el('h3','',row.title || untitled));
            if (!url) return;
            const send = button(tr('带到笔记桌','To notebook'),()=>{
                if (note.disabled) return;
                const text = (row.title || url.hostname).replace(/[\r\n]+/g,' ').replace(/[\\[\]<>]/g,'\\$&');
                const reference = `[${text}](<${url.href}>)`;
                if (!note.value.includes(reference)) note.value += (note.value?'\n\n':'') + reference;
                enter('notes');
                note.focus();
                note.setSelectionRange(note.value.length,note.value.length);
            },'small','feather');
            const open = link(tr('打开原站','Visit'),url.href,'primary');
            open.append(icon('arrow-up-right-from-square'));
            const buttons = el('div','actions');
            buttons.append(send,open);
            card.append(buttons);
        }
        turn(0);
    }
    function safeNoteImage(raw) {
        if (typeof raw !== 'string') return '';
        let s = raw.trim();
        if (!s) return '';
        if (s.startsWith('<')) {
            const end = s.indexOf('>');
            s = end > 1 ? s.slice(1, end).trim() : '';
        } else {
            s = s.split(/\s+/)[0] || '';
        }
        if (!s || /[\s"'<>]/.test(s)) return '';
        if (s.startsWith('/upload-files/')) return (s.startsWith('//') || s.includes('..') || s.includes('\\')) ? '' : s;
        try {
            const u = new URL(s);
            if ((u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password) return u.href;
        } catch {}
        return '';
    }
    function noteDisplayTitle(row) {
        const raw = typeof row.title === 'string' ? row.title.trim() : '';
        if (!raw) return row.image_count > 0 ? tr('图片笔记','Image note') : untitled;
        if (raw === '图片笔记') return tr('图片笔记','Image note');
        return raw;
    }
    function renderNotePreview(preview, text) {
        const tokenRe = /!\[([^\]]*)\]\(([^()\r\n]*(?:\([^()\r\n]*\)[^()\r\n]*)*)\)|<img\b[^>]*>/gi;
        const srcRe = /\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i;
        const altRe = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
        let lastIndex = 0, textBudget = 1000, imageCount = 0, extraImages = 0;
        let gallery = null;
        const flushText = (chunk) => {
            if (textBudget <= 0) return;
            const trimmed = chunk.replace(/^\n+|\n+$/g, '');
            if (!trimmed) return;
            gallery = null;
            const slice = trimmed.length > textBudget ? trimmed.slice(0, textBudget) + '…' : trimmed;
            textBudget -= trimmed.length;
            preview.append(el('p','extract',slice));
        };
        for (const match of text.matchAll(tokenRe)) {
            const idx = match.index || 0;
            if (idx > lastIndex) flushText(text.slice(lastIndex, idx));
            lastIndex = idx + match[0].length;
            let rawUrl = '', rawAlt = '';
            if (match[0].startsWith('![')) {
                rawAlt = match[1] || '';
                rawUrl = match[2] || '';
            } else {
                const sm = match[0].match(srcRe);
                rawUrl = (sm && (sm[1] || sm[2] || sm[3])) || '';
                const am = match[0].match(altRe);
                rawAlt = (am && (am[1] || am[2] || am[3])) || '';
            }
            const safeUrl = safeNoteImage(rawUrl);
            if (!safeUrl) continue;
            if (imageCount >= 12) {
                extraImages++;
                continue;
            }
            imageCount++;
            if (!gallery) {
                gallery = el('div','preview-images');
                preview.append(gallery);
            }
            const anchor = link('',safeUrl,'preview-image-link');
            const img = el('img','preview-image');
            img.src = safeUrl;
            img.alt = rawAlt.trim() || tr('笔记图片','Note image');
            img.loading = 'lazy';
            img.decoding = 'async';
            img.onerror = () => {
                anchor.replaceWith(el('span','preview-image-fallback',tr('图片加载失败','Image unavailable')));
            };
            anchor.append(img);
            gallery.append(anchor);
        }
        if (lastIndex < text.length) flushText(text.slice(lastIndex));
        if (extraImages > 0) {
            preview.append(el('p','preview-more',tr(`还有 ${extraImages} 张图片，点“打开笔记”查看全部。`,`+${extraImages} more image(s). Open note to view all.`)));
        }
        if (!preview.childElementCount) {
            preview.append(el('p','extract',tr('暂无内容','Empty note')));
        }
    }
    function pages(list,items,isBook,signal) {
        const covers = [];
        for (const row of items) {
            const item = el('details',isBook?'spine':'page');
            const labelText = isBook ? (row.title || untitled) : noteDisplayTitle(row);
            const cover = el('summary');
            const thumbUrl = !isBook ? safeNoteImage(row.thumb) : '';
            if (thumbUrl) {
                const thumb = el('img','page-thumb');
                thumb.src = thumbUrl;
                thumb.alt = '';
                thumb.loading = 'lazy';
                thumb.decoding = 'async';
                thumb.onerror = () => thumb.replaceWith(icon('note-sticky'));
                cover.append(thumb);
            } else {
                cover.append(icon(isBook?'book':'note-sticky'));
            }
            cover.append(el('span','page-title',labelText));
            if (!isBook && row.image_count > 1) {
                cover.append(el('small','page-img-count',tr(`${row.image_count} 张`,`${row.image_count} img`)));
            }
            const preview = el('div','preview');
            const open = link(isBook?tr('打开书籍','Open book'):tr('打开笔记','Open note'),row.url,'small');
            open.append(icon('arrow-up-right-from-square'));
            const load = async () => {
                if (!item.open || preview.childElementCount) return;
                preview.replaceChildren(el('p','',loading));
                try {
                    const result = await read(isBook?`/api/books/${row.id}/docs/tree`:`/api/blogs/${row.id}`,signal);
                    const data = result.data;
                    preview.replaceChildren();
                    if (isBook) {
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
                    } else if (data.has_password) {
                        preview.append(el('p','',tr('加密笔记，请在原页面解锁。','Unlock this note in the editor.')));
                    } else {
                        renderNotePreview(preview, data.blog_content || '');
                    }
                } catch {
                    if (!signal.aborted) preview.replaceChildren(errorBox(()=>{preview.replaceChildren(); load();}));
                }
            };
            if (isBook && covers.length < 5) covers.push({
                text:row.title || untitled,
                run:()=>{cover.click(); cover.scrollIntoView({block:'nearest'});}
            });
            item.ontoggle = load;
            item.append(cover,preview,open);
            list.append(item);
        }
        if (isBook) display(covers);
    }
    function tasks(list,items) {
        list.classList.add('board');
        const slips = [];
        for (const row of items) {
            const task = el('div','slip');
            const check = el('input');
            check.type = 'checkbox';
            check.checked = row.done;
            check.setAttribute('aria-label',row.content);
            const text = link(row.content,`/notes?tab=tasks&task_id=${row.task_id}`);
            const face = {text:row.content,done:row.done,run:()=>check.click()};
            if (slips.length < 3) slips.push(face);
            check.onchange = async () => {
                const done = check.checked;
                check.disabled = true;
                try {
                    await save(`/api/tasks/${row.task_id}/done`,{done},'PATCH');
                    face.done = done;
                    if (check.isConnected) display(slips);
                    notify(done ? tr('已完成，可再次点击撤销','Done. Click again to undo.') : tr('已恢复待办','Task reopened'));
                } catch (error) {
                    check.checked = !done;
                    notify(error.message || tr('未能保存','Not saved'));
                } finally {
                    check.disabled = false;
                }
            };
            task.append(check,text);
            if (row.due_date) task.append(el('small','',row.due_date));
            list.append(task);
        }
        display(slips);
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
        active = key;
        controller?.abort();
        body.replaceChildren();
        display(key === 'notes' ? [{text:tr('写笔记','Write'),run:()=>note.focus()}] : []);
        if (!key || key === 'tools') return;
        controller = new AbortController();
        const signal = controller.signal;
        const list = el('div','entries',loading);
        list.setAttribute('aria-busy','true');
        if (key === 'notes') body.append(desk);
        if (key === 'tasks') body.append(add);
        if (key !== 'files') body.append(el('h3','section-label',key==='tasks'?tr('近期待办','Recent tasks'):tr('最近更新','Recently updated')));
        body.append(list);
        body.scrollTop = 0;
        try {
            const url = key === 'files'?'/api/webdav/files?path='+encodeURIComponent(path):key === 'tasks'?'/api/tasks?page_size=50':'/api/home?limit=20';
            const data = await read(url,signal);
            if (signal.aborted) return;
            const items = data.sections ? data.sections.find(s=>s.key === key)?.items || [] : data.data || [];
            list.replaceChildren();
            if (key === 'files') files(list,items,path);
            if (!items.length) list.append(el('p','empty',empty));
            else if (key === 'bookmarks') bookmarks(list,items);
            else if (key === 'tasks') tasks(list,items);
            else if (key === 'books' || key === 'notes') pages(list,items,key==='books',signal);
        } catch {
            if (!signal.aborted) list.replaceChildren(errorBox(()=>show(key,path)));
        } finally {
            list.removeAttribute('aria-busy');
        }
    }
    return {show, dirty:()=>!!(title.value || note.value || task.value)};
}
