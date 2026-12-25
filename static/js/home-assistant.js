(function () {
    'use strict';
    var dialog = document.getElementById('homeAssistant');
    if (!dialog) return;
    let paused = false;
    const visible = () => !paused && dialog.isConnected && window.BookStarkNavigation?.active('home') !== false;
    var english = (window.__currentLang || document.documentElement.lang || '').indexOf('en') === 0;
    function lt(zh, en) { return english ? en : zh; }
    function el(id) { return id === 'Open' ? document.getElementById('homeAssistantOpen') : dialog.querySelector('#homeAssistant' + id); }
    var session = null, active = null, poll = null;
    const client = window.BookStarkAssistant;
    const conversation = client.conversation(dialog.dataset.member);
    function saveConversation() {
        if (!conversation.save(session)) status.textContent = lt('浏览器临时存储不可用，对话仅在当前页面内保留。', 'Temporary storage unavailable. Conversation stays on this page only.');
    }
    var launcher = el('Open'), indicator = launcher.querySelector('.assistant-indicator'), unread = false;
    var status = el('Status'), input = el('Input'), messages = el('Messages'), drafts = el('Drafts');
    function node(tag, text, cls) { var n = document.createElement(tag); n.textContent = text; if (cls) n.className = cls; return n; }
    function setBusy() {
        launcher.dataset.busy = active ? 'true' : 'false';
        indicator.hidden = !active && !unread;
        var busy = !!active || !session || session.busy;
        el('Send').disabled = busy; el('Reset').disabled = busy; el('Refresh').disabled = !!active;
        el('Stop').hidden = !active;
        drafts.querySelectorAll('button').forEach(function (b) { b.disabled = busy; });
        el('ResetConfirm').disabled = busy;
    }
    function safeLink(url, title) {
        if (!client.recordURL(url)) return null;
        var a = node('a', title); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a;
    }
    function messageHeader(role, timestamp, label) {
        var head = node('div', '', 'home-assistant-message-head');
        var avatar = node('span', '', 'home-assistant-avatar');
        var icon = node('i', '', role === 'user' ? 'fa-solid fa-user' : 'fa-solid fa-robot');
        avatar.setAttribute('aria-hidden', 'true'); avatar.appendChild(icon);
        head.append(avatar, label || node('strong', role === 'user' ? lt('你', 'You') : lt('AI 助手', 'AI assistant')));
        // Older messages have no stored timestamp. Do not invent historical times.
        var date = typeof timestamp === 'number' && timestamp > 0 ? new Date(timestamp * 1000) : null;
        if (date && Number.isFinite(date.getTime())) {
            var locale = english ? 'en-GB' : 'zh-CN';
            var options = {hour:'2-digit', minute:'2-digit', hour12:false};
            if (date.toDateString() !== new Date().toDateString()) { options.month = '2-digit'; options.day = '2-digit'; }
            if (date.getFullYear() !== new Date().getFullYear()) options.year = 'numeric';
            var time = node('time', date.toLocaleString(locale, options));
            time.dateTime = date.toISOString(); time.title = date.toLocaleString(locale, {hour12:false});
            head.appendChild(time);
        }
        var copy = node('button', '', 'row-action home-assistant-copy');
        copy.type = 'button'; copy.title = lt('复制消息', 'Copy message'); copy.setAttribute('aria-label', copy.title);
        var glyph = node('i', '', 'fa-regular fa-copy'); glyph.setAttribute('aria-hidden', 'true'); copy.appendChild(glyph);
        copy.onclick = async function () {
            var body = copy.closest('.home-assistant-message').querySelector('.home-assistant-text');
            try {
                await navigator.clipboard.writeText(body.dataset.markdown || body.textContent);
                glyph.className = 'fa-solid fa-check'; copy.setAttribute('aria-label', lt('已复制', 'Copied'));
                setTimeout(function () { glyph.className = 'fa-regular fa-copy'; copy.setAttribute('aria-label', copy.title); }, 1500);
            } catch (_) { if (visible()) BSDialog.toast(lt('复制失败，请手动选择文字复制', 'Copy failed. Select the text and copy manually.'), 'error'); }
        };
        head.appendChild(copy);
        return head;
    }
    function markdown(body, text) {
        body.classList.add('note-content');
        client.markdown(body, text);
    }
    function render() {
        if (window.AISpeech) AISpeech.stopWithin(dialog);
        messages.replaceChildren(); drafts.replaceChildren();
        if (!session) { setBusy(); return; }
        if (!session.messages.length) messages.appendChild(node('p', lt('可以问：最近有哪些待办？帮我总结学习相关的笔记。', 'Try: What are my recent tasks? Summarize my notes about learning.')));
        session.messages.forEach(function (m) {
            var box = node('article', '', 'home-assistant-message'); box.dataset.role = m.role;
            box.appendChild(messageHeader(m.role, m.created_at));
            var body = node('div', m.content, 'home-assistant-text');
            if (m.role === 'assistant') markdown(body, m.content);
            box.appendChild(body);
            if (m.sources && m.sources.length) {
                var links = node('div', '', 'home-assistant-sources');
                links.appendChild(node('span', lt('参考记录：', 'Referenced records:')));
                m.sources.forEach(function (s) { var a = safeLink(s.url, s.title); if (a) links.appendChild(a); });
                box.appendChild(links);
            }
            if (m.role === 'assistant' && window.AISpeech) AISpeech.mount(box, m.content);
            messages.appendChild(box);
        });
        if (session.drafts.length) drafts.appendChild(node('h3', lt('草稿与执行结果', 'Drafts and results')));
        session.drafts.forEach(function (d) {
            var box = node('article', '', 'home-assistant-draft'); box.dataset.draftId = d.id;
            box.appendChild(node('h3', d.payload.kind === 'note' ? lt('私有笔记 · ', 'Private note · ') + d.payload.title : lt('待办 · ', 'Task · ') + d.payload.due_date));
            box.appendChild(node('div', d.payload.content, 'home-assistant-text'));
            if (d.status === 'pending') {
                box.appendChild(node('p', lt('尚未创建 · 草稿 24 小时内有效', 'Not created · draft expires after 24 hours')));
                var actions = node('div', '', 'home-assistant-controls');
                [['confirm', lt('确认创建', 'Confirm create')], ['cancel', lt('取消草稿', 'Cancel draft')]].forEach(function (action) {
                    var b = node('button', action[1], 'ai-dlg-btn ' + (action[0] === 'confirm' ? 'ai-dlg-btn-go' : 'ai-dlg-btn-cancel'));
                    b.type = 'button'; b.onclick = function () { resolve(d.id, action[0]); }; actions.appendChild(b);
                });
                box.appendChild(actions);
            } else {
                var label = d.status === 'done' ? lt('已创建', 'Created') : d.status === 'expired' ? lt('已过期', 'Expired') : lt('已取消', 'Cancelled');
                box.appendChild(node('p', label));
                if (d.status === 'done') { var link = safeLink(d.url, lt('打开记录 ↗', 'Open record ↗')); if (link) box.appendChild(link); }
            }
            drafts.appendChild(box);
        });
        setBusy();
    }
    async function request(path, body, onEvent) {
        try {
            return await client.request(path, body, active.signal, session, onEvent);
        } catch (error) {
            if (error.status === 401) { session = null; render(); }
            throw error;
        }
    }
    async function run(work, progress) {
        if (active) return;
        clearTimeout(poll); active = new AbortController(); setBusy(); status.textContent = progress; el('Refresh').hidden = true;
        // Also bound the browser wait if a proxy never returns a response.
        var timeout = setTimeout(function () { if (active) active.abort(); }, 160000);
        try { await work(); }
        catch (err) { el('Refresh').hidden = false; status.textContent = err.name === 'AbortError' ? lt('已停止等待，未完成的回答不会保存。请重新加载核对草稿状态。', 'Stopped waiting; incomplete answers are not saved. Reload to check draft status.') : err.message; }
        finally { clearTimeout(timeout); active = null; if (!dialog.open) unread = true; setBusy(); if (session && session.busy && dialog.open) poll = setTimeout(sync, 3000); }
    }
    async function sync() {
        return run(async function () {
            var data = await request(''); session = conversation.restore(session, data.session); render();
            status.textContent = session.busy ? lt('会话正在处理中，稍后自动刷新…', 'Conversation is busy. Refreshing shortly…') : '';
        }, lt('正在加载会话…', 'Loading conversation…'));
    }
    async function resolve(id, action) {
        if (!session || session.busy) return;
        return run(async function () {
            var data = await request('/drafts/' + encodeURIComponent(id), { session_id: session.id, action: action });
            session.drafts = session.drafts.map(function (d) { return d.id === id ? data.draft : d; }); render();
            status.textContent = data.draft.status === 'done' ? lt('创建成功', 'Created successfully') : lt('草稿已取消', 'Draft cancelled');
            if (data.draft.status === 'done') window.dispatchEvent(new Event('bookstark:assistant-created'));
        }, lt('正在处理…', 'Processing…'));
    }
    el('Open').onclick = function () {
        if (dragged) { dragged = false; return; }
        if (dialog.open) { dialog.close(); return; }
        unread = false; if (innerWidth <= 640) dialog.showModal(); else dialog.show(); launcher.setAttribute('aria-expanded', 'true'); setBusy();
        if (!active) sync();
        input.focus();
    };
    el('Close').onclick = function () { dialog.close(); };
    dialog.addEventListener('close', function () { if (window.AISpeech) AISpeech.stopWithin(dialog); clearTimeout(poll); launcher.setAttribute('aria-expanded', 'false'); el('ResetCheck').hidden = true; if (visible()) launcher.focus({preventScroll:true}); });
    dialog.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dialog.close(); } });
    // Drag the launcher to either edge; persist geometry only, never conversation data.
    var dragged = false, pointer = null, position = null;
    try { position = JSON.parse(localStorage.getItem('bookstark-assistant-position')); } catch (_) {}
    function place() {
        if (!visible() || !position || !Number.isFinite(position.y)) return;
        var y = Math.max(12, Math.min(innerHeight - 72, position.y * innerHeight));
        launcher.style.top = y + 'px'; launcher.style.bottom = 'auto';
        launcher.style.left = position.side === 'left' ? '12px' : 'auto';
        launcher.style.right = position.side === 'left' ? 'auto' : '12px';
    }
    place(); window.addEventListener('resize', place);
    launcher.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        dragged = false; pointer = {id:e.pointerId,x:e.clientX,y:e.clientY}; launcher.setPointerCapture(e.pointerId);
    });
    launcher.addEventListener('pointermove', function (e) {
        if (!pointer || e.pointerId !== pointer.id) return;
        if (Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>8) dragged = true;
        if (dragged) { position = {side:e.clientX<innerWidth/2?'left':'right',y:(e.clientY-launcher.offsetHeight/2)/innerHeight}; place(); }
    });
    function endDrag() { if (pointer && dragged) { try { localStorage.setItem('bookstark-assistant-position',JSON.stringify(position)); } catch (_) {} } pointer = null; }
    launcher.addEventListener('pointerup', endDrag); launcher.addEventListener('pointercancel', endDrag);
    el('Refresh').onclick = sync;
    el('Info').onclick = function () { var info = el('Disclosure'); info.hidden = !info.hidden; el('Info').setAttribute('aria-expanded', String(!info.hidden)); };
    el('Stop').onclick = function () { if (active) active.abort(); };
    el('Reset').onclick = function () { el('ResetCheck').hidden = false; };
    el('ResetCancel').onclick = function () { el('ResetCheck').hidden = true; };
    el('ResetConfirm').onclick = function () {
        if (!session) return;
        run(async function () { var data = await request('/reset', { session_id: session.id }); session = data.session; saveConversation(); render(); el('ResetCheck').hidden = true; status.textContent = ''; }, lt('正在新建会话…', 'Starting a new conversation…'));
    };
    el('Form').onsubmit = function (e) {
        e.preventDefault(); var text = input.value.trim();
        if (!text || !session || session.busy || active) return;
        run(async function () {
            render();
            var question = node('article', '', 'home-assistant-message'); question.dataset.role = 'user';
            question.appendChild(messageHeader('user', Date.now() / 1000)); question.appendChild(node('div', text, 'home-assistant-text')); messages.appendChild(question);
            var partial = node('article', '', 'home-assistant-message'), label = node('strong', lt('AI 助手 · 生成中，尚未完成', 'AI assistant · Generating, not complete'));
            var partialText = '';
            partial.dataset.role = 'assistant'; partial.dataset.streaming = 'true'; var output = node('div', '', 'home-assistant-text'); partial.append(messageHeader('assistant', Date.now() / 1000, label), output); messages.appendChild(partial);
            try {
                var data = await request('/chat', { session_id: session.id, message: text, history:client.history(session) }, function (event, data) {
                    var scroll = el('Scroll'), follow = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 100;
                    if (event === 'round') { partialText = ''; markdown(output, partialText); status.textContent = lt('正在生成回答…', 'Generating a response…'); }
                    if (event === 'delta' && typeof data.text === 'string') {
                        if (partialText.length + data.text.length > 24000) throw new Error(lt('回答超出长度限制，请缩小问题范围', 'Answer too long. Narrow the request.'));
                        partialText += data.text; markdown(output, partialText);
                    }
                    if (event === 'progress') {
                        var steps = {search:lt('正在检索资料…', 'Searching records…'), read:lt('正在读取资料…', 'Reading records…'), draft_note:lt('正在准备笔记草稿…', 'Preparing a note draft…'), draft_task:lt('正在准备待办草稿…', 'Preparing a task draft…')};
                        status.textContent = steps[data.tool] || lt('正在校验工具请求…', 'Validating tool request…');
                    }
                    if (follow) scroll.scrollTop = scroll.scrollHeight;
                });
                session = data.session; saveConversation(); render();
            } catch (err) {
                label.textContent = lt('AI 助手 · 未完成（不作为执行结果）', 'AI assistant · Incomplete (not an execution result)');
                partial.dataset.streaming = 'incomplete'; throw err;
            }
            if (input.value.trim() === text) input.value = '';
            status.textContent = ''; el('Scroll').scrollTop = el('Scroll').scrollHeight; if (dialog.open) input.focus();
        }, lt('正在检索和思考，复杂问题可能需要一两分钟…', 'Searching and thinking. Complex requests may take a minute or two…'));
    };
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); el('Form').requestSubmit(); } });
    window.addEventListener('bs:view-pause', event => {
        if (event.detail?.view !== 'home') return;
        paused = true;
        clearTimeout(poll);
        if (pointer && launcher.hasPointerCapture(pointer.id)) launcher.releasePointerCapture(pointer.id);
        pointer = null; dragged = false;
        if (dialog.open) dialog.close();
        // A submitted request can finish in the background. Keep unsent input in this tab.
        window.AISpeech?.stopWithin(dialog);
    });
    window.addEventListener('bs:view-resume', event => {
        if (event.detail?.view !== 'home') return;
        paused = false;
        place();
    });
    window.addEventListener('pagehide', function () { if (active) active.abort(); clearTimeout(poll); if (dialog.open) dialog.close(); session = null; input.value = ''; render(); });
    setBusy();
})();
