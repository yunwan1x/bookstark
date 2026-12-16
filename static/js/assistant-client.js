// Shared by the homepage assistant and the 3D courier. One conversation
// per account and browser tab. Only server receipts can authorize a draft.
(function () {
    'use strict';
    const english = (window.__currentLang || document.documentElement.lang || '').startsWith('en');
    const lt = (zh, en) => english ? en : zh;
    function conversation(member) {
        const key = 'bookstark-assistant-tab:' + member;
        function restore(current, next) {
            let saved = current;
            if (!saved) {
                try { saved = JSON.parse(sessionStorage.getItem(key)); } catch (_) {}
            }
            const messages = saved?.messages;
            next.messages = saved?.id === next.id && Array.isArray(messages) &&
                messages.length <= 40 && messages.length % 2 === 0 && messages.every((m, index) =>
                    m && m.role === (index % 2 ? 'assistant' : 'user') && typeof m.content === 'string' &&
                    (!m.sources || Array.isArray(m.sources))) ? messages : [];
            return next;
        }
        function save(session) {
            try {
                sessionStorage.setItem(key, JSON.stringify({id:session.id, messages:session.messages}));
                return true;
            } catch (_) { return false; }
        }
        return {restore,save};
    }
    function recordURL(url) {
        return typeof url === 'string' && /^\/(notes\?|books\/|bookmarks\?|topics\?)/.test(url) &&
            !/[\\\r\n]/.test(url) ? url : '';
    }
    function markdown(body, text) {
        body.dataset.markdown = text;
        if (!window.marked || !window.sanitizeRenderedHTML) {
            body.textContent = text;
            return;
        }
        // Strip images while the markup is inert, before a browser can fetch
        // them. Do not let model HTML imitate controls in the surrounding UI.
        const parsed = document.createElement('template');
        parsed.innerHTML = sanitizeRenderedHTML(marked.parse(text, {breaks:true, gfm:true}));
        parsed.content.querySelectorAll('img,button').forEach(n => n.remove());
        parsed.content.querySelectorAll('[class]').forEach(n => n.removeAttribute('class'));
        parsed.content.querySelectorAll('a').forEach(a => {
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
        });
        body.replaceChildren(parsed.content);
    }
    function history(session) {
        return session.messages.map(({role,content,created_at}) => ({role,content,created_at}));
    }
    async function request(path, body, signal, session, onEvent) {
        var options = { method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'same-origin', offlinePolicy: 'reject', signal: signal };
        if (body) { options.headers = { 'Content-Type': 'application/json' }; options.body = JSON.stringify(body); }
        if (onEvent) options.headers.Accept = 'text/event-stream';
        var r = await csrfFetch('/api/ai/assistant' + path, options);
        if (r.status === 401) { throw Object.assign(new Error(lt('登录已失效，请重新登录', 'Session expired. Please sign in again.')), {status:401}); }
        if (onEvent && r.ok && (r.headers.get('Content-Type') || '').indexOf('text/event-stream') === 0) {
            var receipt = await readStream(r, onEvent, session);
            return {code:0, session:{id:receipt.session_id, messages:session.messages.concat(receipt.messages), drafts:session.drafts.concat(receipt.drafts), busy:false}};
        }
        var data; try { data = await r.json(); } catch (error) { if (signal.aborted) throw error; throw new Error(lt('服务器未返回有效响应，请稍后刷新助手', 'Invalid server response. Refresh the assistant shortly.')); }
        if (!r.ok || data.code !== 0 || data.offlineQueued) throw new Error(data.message || lt('请求失败，请刷新后重试', 'Request failed. Refresh and retry.'));
        if (path === '/chat' && session && data.session) {
            // A non-streaming provider echoes only the text of previous turns.
            // Preserve their trusted references held by this tab.
            const next = data.session;
            if (next.id !== session.id || !Array.isArray(next.messages) || next.messages.length < 2) {
                throw new Error(lt('会话已变更，请刷新重试。', 'Conversation changed. Reload and retry.'));
            }
            next.messages = session.messages.concat(next.messages.slice(-2));
        }
        return data;
    }
    async function readStream(response, onEvent, session) {
        if (!response.body) throw new Error(lt('浏览器不支持流式读取', 'Streaming is not supported by this browser.'));
        var reader = response.body.getReader(), decoder = new TextDecoder('utf-8', {fatal:true});
        var buffer = '', event = '', lines = [], eventSize = 0, total = 0, result = null;
        function invalidStream() { return new Error(lt('流式响应异常或超出限制，请刷新后重试。', 'Invalid or oversized streamed response. Refresh and retry.')); }
        function line(value) {
            if (value.endsWith('\r')) value = value.slice(0, -1);
            if (!value) {
                if (lines.length) {
                    var data = JSON.parse(lines.join('\n'));
                    if (event === 'error') throw new Error(data.message || lt('生成失败，请刷新查看结果', 'Generation failed. Refresh to check the result.'));
                    if (event === 'done') {
                        if (data.code !== 0 || typeof data.session_id !== 'string' || !session || data.session_id !== session.id ||
                            !Array.isArray(data.messages) || data.messages.length !== 2 || data.messages[0].role !== 'user' || data.messages[1].role !== 'assistant' ||
                            data.messages.some(function(m){return typeof m.content !== 'string';}) || !Array.isArray(data.drafts)) throw invalidStream();
                        result = data;
                    } else onEvent(event, data);
                }
                event = ''; lines = []; eventSize = 0;
            } else if (value.indexOf('event:') === 0) event = value.slice(6).trim();
            else if (value.indexOf('data:') === 0) {
                var part = value.slice(5); if (part[0] === ' ') part = part.slice(1);
                eventSize += part.length; if (eventSize > 512 * 1024) throw invalidStream();
                lines.push(part);
            }
        }
        try {
            while (!result) {
                var chunk = await reader.read(); total += chunk.value ? chunk.value.length : 0;
                if (total > 2 * 1024 * 1024) throw invalidStream();
                buffer += chunk.done ? decoder.decode() : decoder.decode(chunk.value, {stream:true});
                var pos;
                while (!result && (pos = buffer.indexOf('\n')) >= 0) { line(buffer.slice(0, pos)); buffer = buffer.slice(pos + 1); }
                if (buffer.length > 512 * 1024) throw invalidStream();
                if (chunk.done) break;
            }
            if (!result) throw new Error(lt('连接中断，未完成的回答不会保存。请重新加载核对草稿状态后重试。', 'Connection interrupted; incomplete answers are not saved. Reload to check draft status before retrying.'));
            return result;
        } catch (err) {
            if (err.name === 'SyntaxError' || err.name === 'TypeError') throw invalidStream();
            throw err;
        } finally { await reader.cancel().catch(function () {}); reader.releaseLock(); }
    }
    window.BookStarkAssistant = {conversation, recordURL, markdown, history, request};
})();
