import {byId, el, icon, link, tr} from './world-ui.js';

// Only the renderer is different from the homepage. Both views share the
// tab-local transcript, session lease, streaming protocol and draft receipts.
export function createCourier({back, pause, mail}) {
    const root = byId('courier'), letter = byId('letter'), reply = byId('reply');
    const input = byId('text'), send = byId('send'), dialog = byId('dialog');
    const status = byId('status'), toast = byId('toast'), bird = byId('bird');
    const client = window.BookStarkAssistant;
    const conversation = client.conversation(document.body.dataset.member);
    const control = key => root.querySelector(`[data-do="${key}"]`);
    const prompts = [
        tr('最近有哪些待办？','What are my upcoming tasks?'),
        tr('帮我总结最近的笔记。','Summarize my recent notes.'),
        tr('从书签里找找我的阅读清单。','Find my reading list in my bookmarks.')
    ];
    const labels = {
        article:tr('文章','Article'), note:tr('笔记','Note'), task:tr('待办','Task'),
        book:tr('书籍','Book'), document:tr('章节','Chapter'), bookmark:tr('书签','Bookmark'), topic:tr('专题','Topic')
    };
    const progress = {
        search:tr('正在查找资料…','Searching…'), read:tr('正在阅读…','Reading…'),
        draft_note:tr('正在拟笔记…','Drafting a note…'), draft_task:tr('正在拟待办…','Drafting a task…')
    };
    const outcomes = {
        done:tr('已创建','Created'), pending:tr('待确认','Review'),
        cancelled:tr('已取消','Cancelled'), expired:tr('已过期','Expired')
    };
    let session, active, poll, toastTimer, messenger, birdReady;
    let page = 0, draftID = '', failure = '', question = '', phase = 'idle';
    const count = () => (session?.messages.length || 0) / 2;
    const message = () => session?.messages[page * 2 + 1];
    const currentDraft = () => session?.drafts.find(d => d.id === draftID);
    const busy = () => !!active || !session || session.busy;

    function group(tag, cls, ...nodes) {
        const n = el(tag, cls);
        n.append(...nodes);
        return n;
    }
    function action(key, title, symbol, cls='action') {
        const b = el('button',cls);
        b.type = 'button';
        b.dataset.do = key;
        if (symbol) b.append(icon(symbol));
        if (cls === 'icon') {
            b.title = title;
            b.setAttribute('aria-label',title);
        } else b.append(title);
        return b;
    }
    const small = (key,title,symbol) => action(key,title,symbol,'icon');
    const scroller = (...items) => group('div','scroller',...items);
    const actions = (...items) => group('div','ops',...items);
    function notify(text) {
        clearTimeout(toastTimer);
        toast.textContent = text;
        toast.hidden = false;
        toastTimer = setTimeout(()=>toast.hidden=true,2600);
    }
    function pose(key, description='') {
        phase = key;
        messenger?.state(key);
        status.hidden = !description;
        status.textContent = description;
    }
    async function loadBird() {
        try {
            const {makeBird} = await import('./world-bird.js');
            messenger = makeBird(bird);
            messenger.state(phase);
            root.classList.add('three');
        } catch {
            // The envelope remains a usable button even without WebGL.
            root.classList.remove('three');
        }
    }
    function popup(title,...items) {
        const h = el('h2','',title);
        h.id = 'courierDialogTitle';
        dialog.replaceChildren(group('div','head',h,small('close',tr('关闭','Close'),'xmark')), ...items);
        if (!dialog.open) dialog.showModal();
        dialog.scrollTop = 0;
    }
    function ideas() {
        return group('div','ask',...prompts.map((s,i)=>{
            const b = action('ask',s,null,'prompt');
            b.dataset.index = i;
            b.append(icon('chevron-right'));
            return b;
        }));
    }
    function navigate(mobile=false) {
        const prev = small('prev',tr('上一封','Previous letter'),'chevron-left');
        const next = small('next',tr('下一封','Next letter'),'chevron-right');
        prev.disabled = !!active || page < 1;
        next.disabled = !!active || page+1 >= count();
        return group('div',mobile?'mobileOnly mobileNav':'line',prev,
            el('span','',(page+1)+' / '+count()),next);
    }
    function heading(label,symbol,...tools) {
        const line = group('div','line',group('span','tab',icon(symbol),label));
        if (count()>1 && !question && !failure) line.append(navigate(true));
        line.append(group('div','line',...tools));
        return line;
    }
    function sources() {
        return (message()?.sources || []).filter(s => s && client.recordURL(s.url));
    }
    function cards() {
        return sources().map((s,i)=>{
            const title = s.title || labels[s.kind] || tr('打开原文','Open record');
            const card = action('source','',null,'post');
            card.dataset.index = i;
            card.setAttribute('aria-haspopup','dialog');
            const image = el('img');
            image.alt = '';
            image.src = i%2 ? root.dataset.cycle : root.dataset.harbor;
            card.title = title;
            card.append(image,group('span','',el('strong','',title),
                el('small','',(labels[s.kind] || tr('资料','Source'))+tr(' · 原文与追问 ›',' · Open or ask ›'))));
            return card;
        });
    }
    function sourceActions(index) {
        const s = sources()[index];
        if (!s) return;
        const picture = el('img','picture');
        picture.src = index%2 ? root.dataset.cycle : root.dataset.harbor;
        picture.alt = '';
        const follow = action('follow',tr('就此追问','Ask more'),'feather');
        follow.dataset.index = index;
        popup(s.title || labels[s.kind] || tr('资料','Source'),picture,
            actions(link(tr('查看原文 ↗','Open ↗'),s.url,'action plain'),follow));
    }
    function renderLeft() {
        const title = el('h3','',question || session?.messages[page*2]?.content || tr('想问点什么？','What’s on your mind?'));
        title.id = 'question';
        letter.replaceChildren(group('div','',el('p','eyebrow',tr('我的提问','My question')),title));
        if (question) {
            letter.append(scroller(el('h3','',tr('信已寄出','Letter sent')),
                el('p','',tr('可以先回村庄，回信到了小鸟会提醒你。','Return to the village. The bird will signal when your reply arrives.'))));
        } else if (sources().length) {
            letter.append(el('p','eyebrow',tr('参考资料','Sources')),scroller(...cards()));
        } else {
            letter.append(el('p','eyebrow',tr('试着问小鸟','Try asking')),scroller(ideas()));
        }
        const footer = group('div','foot',el('span','',tr('本次对话','Conversation')));
        if (count() && !question) footer.append(navigate());
        letter.append(footer);
    }
    function renderAnswer(m) {
        pose('reply');
        const body = el('div','story');
        client.markdown(body,m.content);
        const total = sources().length;
        const source = action('sources','',null,'mobileOnly mobileQ');
        source.append(el('span','',session.messages[page*2].content));
        if (total) source.append(tr(total+' 份出处',total===1?'1 source':total+' sources'));
        source.append(icon('chevron-right'));
        reply.replaceChildren(heading(tr('小鸟回信','Reply'),'envelope',small('copy',tr('复制回信','Copy reply'),'copy')),
            source,scroller(body),actions(action('note',tr('存为笔记','Save note'),'book-open'),
                action('task',tr('转为待办','Make task'),'square-check','action amber')));
    }
    const draftName = d => d.payload.kind==='note' ? tr('私有笔记','Private note') : tr('待办','Task');
    function renderDraft(d) {
        const task = d.payload.kind==='task', pending = d.status==='pending';
        pose(d.status==='done'?'done':'draft');
        reply.dataset.draftId = d.id;
        const card = el('div',pending?'draft':'finish');
        const buttons = actions();
        if (pending) {
            const pic = el('img','picture');
            pic.src = task ? root.dataset.cycle : root.dataset.harbor;
            pic.alt = '';
            card.append(pic);
        } else card.append(el('b','seal',outcomes[d.status]));
        if (task) {
            card.append(el('h2','',d.payload.due_date),el('p','',d.payload.content));
        } else card.append(el('h2','',d.payload.title),el('p','',d.payload.content));
        if (pending) {
            card.append(el('small','',tr('尚未创建 · 24 小时内有效','Not created · valid for 24 hours')));
            buttons.append(action('cancel',tr('取消草稿','Cancel draft'),null,'action plain'),
                action('confirm',tr('确认创建','Confirm'),'stamp'));
        } else {
            buttons.append(action('original',tr('回到回信','Back'),null,'action plain'));
            if (d.status==='done' && client.recordURL(d.url)) {
                const record = link(tr('打开记录 ↗','Open record ↗'),d.url,'action');
                record.dataset.do = 'record';
                buttons.append(record);
            }
        }
        reply.replaceChildren(heading(draftName(d)+(pending?tr('草稿',' draft'):''),
            task?'square-check':'book-open',small('original',tr('回到回信','Back'),'arrow-left')),scroller(card),buttons);
    }
    function tools() {
        send.disabled = busy() && !question;
        send.dataset.do = question ? 'stop' : 'send';
        const label = question ? tr('停止','Stop') : tr('发送','Send');
        send.setAttribute('aria-label',label);
        send.replaceChildren(icon(question?'stop':'paper-plane'),el('span','',label));
        control('new').disabled = busy();
        const drafts = session?.drafts || [];
        const drawer = control('drafts');
        drawer.hidden = !drafts.length;
        drawer.disabled = !!active;
        drawer.textContent = tr('草稿与结果 · ','Drafts · ')+drafts.length;
        for (const node of root.querySelectorAll('[data-do="ask"],[data-do="note"],[data-do="task"],[data-do="confirm"],[data-do="cancel"]')) {
            node.disabled = busy();
        }
        input.placeholder = count() ? tr('继续问小鸟…','Ask a follow-up…') : tr('写下你的问题…','Ask the bird…');
    }
    function render(flip=false) {
        renderLeft();
        delete reply.dataset.draftId;
        reply.classList.remove('change');
        if (failure) {
            pose('idle');
            reply.replaceChildren(heading(tr('请核对会话','Check conversation'),'circle-info'),
                scroller(el('p','',failure)),actions(action('refresh',tr('重新加载','Reload'),'rotate-right')));
        } else if (question) {
            pose('search',tr('正在思考…','Thinking…'));
            reply.replaceChildren(heading(tr('正在回信','Writing…'),'feather'),
                scroller(group('div','waiting',icon('feather'),el('p','',tr('小鸟正在读信…','Reading your letter…')))));
        } else if (!session || session.busy) {
            pose('idle');
            reply.replaceChildren(heading(tr('小鸟信箱','Mailbox'),'envelope'),
                scroller(el('p','',session?tr('会话正在处理中，稍后自动刷新…','Busy. Checking again shortly…'):tr('正在打开信箱…','Opening mailbox…'))));
        } else if (currentDraft()) {
            renderDraft(currentDraft());
        } else if (message()) {
            renderAnswer(message());
        } else {
            pose('idle');
            reply.replaceChildren(heading(tr('小鸟回信','Reply'),'envelope'),
                scroller(group('div','story',el('h2','',tr('写给小鸟','Write to the bird')),
                    el('p','',tr('我可以帮你翻找资料、整理笔记，也能拟一条待办。','I can look through your records, summarize notes and draft tasks.'))),
                    group('div','mobileOnly',ideas())),
                actions(action('focus',tr('开始写信','Write a letter'),'feather')));
        }
        tools();
        if (flip && !root.hidden) {
            void reply.offsetWidth;
            reply.classList.add('change');
        }
    }
    function save() {
        if (!conversation.save(session)) notify(tr('临时存储不可用，刷新后对话会消失。','Tab storage unavailable. Reloading will clear this conversation.'));
    }
    // Closing the room keeps the active turn alive. Leaving the page aborts
    // it. Never persist a partial answer or retry an uncertain confirmation.
    async function run(kind, operation) {
        if (active) return;
        clearTimeout(poll);
        failure = '';
        const controller = active = new AbortController();
        const timeout = setTimeout(()=>controller.abort(),160000);
        tools();
        if (kind==='chat' || !session) render();
        if (kind==='resolve') pose('draft',tr('正在处理…','Processing…'));
        let flip = false;
        try {
            flip = await operation(controller.signal);
        } catch (error) {
            if (controller !== active) return;
            if (error.status===401) session = null;
            failure = controller.signal.aborted ?
                tr('已停止等待。请重新加载，核对是否有待确认的草稿。','Stopped waiting. Reload to check drafts and results.') :
                error.message || tr('连接中断，请重新加载。','Connection lost. Reload to continue.');
        } finally {
            clearTimeout(timeout);
            if (controller === active) {
                active = null;
                question = '';
                render(flip);
                if (root.hidden) mail(kind==='sync'?'':'unread');
                if (session?.busy && !root.hidden && !failure) poll = setTimeout(sync,3000);
            }
        }
    }
    function sync() {
        return run('sync',async signal=>{
            const {session:next} = await client.request('',null,signal,session);
            const changed = next.id !== session?.id;
            session = conversation.restore(session,next);
            if (changed) {
                page = Math.max(0,count()-1);
                draftID = '';
            }
            if (!currentDraft()) draftID = '';
        });
    }
    function resolve(action) {
        const d = currentDraft();
        if (busy() || d?.status!=='pending') return;
        run('resolve',async signal=>{
            const body = {session_id:session.id,action};
            const result = await client.request('/drafts/'+encodeURIComponent(d.id),body,signal,session);
            session.drafts = session.drafts.map(item=>item.id===d.id?result.draft:item);
            if (result.draft.status==='done') window.dispatchEvent(new Event('bookstark:assistant-created'));
            return true;
        });
    }
    function reset() {
        if (busy()) return;
        dialog.close();
        run('reset',async signal=>{
            const body = {session_id:session.id};
            const data = await client.request('/reset',body,signal,session);
            session = data.session;
            page = 0;
            input.value = draftID = '';
            save();
            return true;
        });
    }
    function stream() {
        const area = reply.querySelector('.scroller');
        let text = '', frame = 0;
        const partial = el('div','story');
        function paint() {
            frame = 0;
            const follow = area.scrollHeight-area.scrollTop-area.clientHeight < 80;
            if (!partial.parentElement) area.replaceChildren(partial);
            client.markdown(partial,text);
            if (follow) area.scrollTop = area.scrollHeight;
        }
        function event(name,data) {
            if (name==='round' || name==='progress') {
                text = '';
                cancelAnimationFrame(frame);
                frame = 0;
                const label = name==='round' ? tr('正在写回信…','Writing…') :
                    progress[data.tool] || tr('正在核对…','Checking…');
                pose('search',label);
                area.replaceChildren(group('div','waiting',icon('feather'),el('p','',label)));
            }
            if (name==='delta' && typeof data.text==='string') {
                text += data.text;
                if (text.length>24000) throw new Error(tr('回答过长，请缩小问题范围。','Answer too long. Narrow your question.'));
                if (!frame) frame = requestAnimationFrame(paint);
            }
        }
        return {event,dispose:()=>cancelAnimationFrame(frame)};
    }
    function ask(value, typed=false, fromPage=null) {
        const text = value.trim();
        if (!text || busy()) return;
        if (new TextEncoder().encode(text).length>8000) {
            notify(tr('问题最多 8000 字节，请缩短。','Shorten your question to 8,000 bytes.'));
            return;
        }
        if (dialog.open) dialog.close();
        if (typed && matchMedia('(pointer:coarse)').matches) input.blur();
        question = text;
        draftID = '';
        run('chat',async signal=>{
            const ids = new Set(session.drafts.map(d=>d.id));
            const body = {session_id:session.id,message:text,history:client.history(session)};
            const writing = stream();
            try {
                const result = await client.request('/chat',body,signal,session,writing.event);
                if (signal.aborted) throw new DOMException('Aborted','AbortError');
                session = result.session;
                page = count()-1;
                const created = session.drafts.filter(d=>!ids.has(d.id) && d.status==='pending').map(d=>d.id);
                draftID = created[0] || '';
                if (draftID) {
                    // Keep the relevant sources in view when reviewing a draft.
                    // These links stay in this tab and are omitted from model history.
                    page = fromPage ?? page;
                    const origin = message();
                    origin.draftIds = (origin.draftIds || []).concat(created);
                }
                if (typed && input.value.trim()===text) input.value='';
                save();
                return true;
            } finally { writing.dispose(); }
        });
    }
    function prepare(kind) {
        // Use the actual turn number, even after paging back. Only the server
        // may issue draft IDs; model prose is never an executable action.
        const turn = page+1;
        const item = kind==='task' ? tr('一条待办草稿','a task draft') : tr('一篇私有笔记草稿','a private note draft');
        ask(tr('请把第 '+turn+' 封回信整理成'+item+'，使用草稿工具交给我确认。这里的第 '+turn+' 封指本次对话中你第 '+turn+' 次回答。',
            'Turn your reply number '+turn+' in this conversation into '+item+'. Use the draft tool so I can review it.'),false,page);
    }
    function draftDrawer() {
        const list = el('div','ask');
        for (const d of session.drafts.slice().reverse()) {
            const summary = Array.from(d.payload.title||d.payload.content).slice(0,62).join('');
            const b = action('review',draftName(d)+' · '+outcomes[d.status]+' — '+summary,null,'prompt');
            b.dataset.draftId = d.id;
            list.append(b);
        }
        popup(tr('草稿与执行结果','Drafts and results'),list);
    }
    function go(key,node) {
        toast.hidden = true;
        if (key==='village') return back();
        if (key==='pause') return pause();
        if (key==='close') return dialog.close();
        if (key==='stop') return active?.abort();
        if (key==='info') return popup(tr('关于小鸟回信','About your letters'),
            el('p','',root.dataset.disclosure),
            el('p','',tr('点小鸟查看提问示例。按 Ctrl / ⌘ + Enter 发送，左右键翻信，Esc 返回。','Tap the bird for ideas. Ctrl / ⌘ + Enter sends, arrow keys turn pages, Esc goes back.')));
        if (active) return;
        if (key==='refresh') return sync();
        if (!session) return;
        switch (key) {
        case 'bird':
            messenger?.wave();
            popup(tr('试着问小鸟','Ask the bird'),ideas());
            tools();
            break;
        case 'ask': ask(prompts[Number(node.dataset.index)]); break;
        case 'focus': input.focus(); break;
        case 'sources':
            popup(tr('提问与出处','Question and sources'),el('p','',session.messages[page*2].content),group('div','ask',...cards()));
            break;
        case 'source': sourceActions(Number(node.dataset.index)); break;
        case 'follow': {
            const s = sources()[Number(node.dataset.index)];
            if (!s) break;
            const label = labels[s.kind] || tr('资料','Source');
            const name = s.title || label;
            const prefix = tr('关于'+label+'《'+name+'》（#'+s.id+'），','Regarding “'+name+'” ('+label+' #'+s.id+'), ');
            dialog.close();
            if (!input.value.startsWith(prefix)) input.value = prefix + input.value;
            input.focus();
            input.setSelectionRange(input.value.length,input.value.length);
            break;
        }
        case 'copy':
            navigator.clipboard?.writeText(message().content).then(()=>notify(tr('回信已复制','Copied')))
                .catch(()=>notify(tr('请选中文字手动复制','Select the text to copy it.')));
            if (!navigator.clipboard) notify(tr('请选中文字手动复制','Select the text to copy it.'));
            break;
        case 'prev':
        case 'next':
            page = Math.max(0,Math.min(count()-1,page+(key==='next'?1:-1)));
            draftID = '';
            render(true);
            break;
        case 'note':
        case 'task': prepare(key); break;
        case 'confirm':
        case 'cancel': resolve(key); break;
        case 'drafts': draftDrawer(); break;
        case 'review': {
            dialog.close();
            failure = '';
            draftID = node.dataset.draftId;
            const origin = session.messages.findIndex(m=>m.role==='assistant' && Array.isArray(m.draftIds) && m.draftIds.includes(draftID));
            if (origin>=0) page = (origin-1)/2;
            render(true);
            break;
        }
        case 'original':
            draftID = '';
            render(true);
            break;
        case 'new':
            popup(tr('开启新会话？','Start a new conversation?'),el('p','',root.dataset.reset),
                actions(action('close',tr('取消','Cancel'),null,'action plain'),action('clear',tr('确认','Confirm'),'plus')));
            break;
        case 'clear': reset(); break;
        }
    }
    root.addEventListener('click',event=>{
        const node = event.target.closest('button[data-do]');
        if (node && node!==send) go(node.dataset.do,node);
    });
    byId('form').onsubmit = event=>{
        event.preventDefault();
        if (question) active?.abort();
        else ask(input.value,true);
    };
    window.addEventListener('world:radio',event=>control('pause').hidden=!event.detail.playing);
    document.addEventListener('keydown',event=>{
        if (root.hidden || event.isComposing || dialog.open) return;
        if (event.key==='Escape') {
            event.preventDefault();
            if (document.activeElement===input) input.blur();
            else if (draftID && !active) go('original');
            else back();
        } else if (event.key==='Enter' && (event.ctrlKey||event.metaKey)) {
            event.preventDefault();
            ask(input.value,true);
        } else if (event.target!==input && !event.ctrlKey && !event.altKey && !event.metaKey && count()>1) {
            if (event.key==='ArrowLeft') go('prev');
            if (event.key==='ArrowRight') go('next');
        }
    });
    window.addEventListener('pagehide',()=>{
        active?.abort();
        active = session = null;
        clearTimeout(poll);
        dialog.close();
        input.value = question = draftID = failure = '';
        letter.replaceChildren();
        reply.replaceChildren();
        dialog.replaceChildren();
    });
    window.addEventListener('pageshow',e=>{if(e.persisted && !root.hidden) sync();});
    return {
        show(open,arrival) {
            if (open===!root.hidden) return;
            root.hidden = !open;
            root.classList.toggle('arriving',open && arrival);
            if (!open) {
                clearTimeout(poll);
                if (active) mail('busy');
                return;
            }
            mail('');
            birdReady ||= loadBird();
            control('village').focus({preventScroll:true});
            if (!active) sync();
        }
    };
}
