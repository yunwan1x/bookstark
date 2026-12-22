// Privileged actions live in the top-level host. The sandbox can request a
// confirmation, but never supplies a blog ID, account ID or a network token.
(() => {
  'use strict';
  const store = window.BookStarkMarketStore;
  const member = Number(document.body.dataset.marketWorkspace?.match(/^member-(\d+)$/)?.[1]);
  const headers = { 'X-BookStark-Offline-Member': String(member), 'X-BookStark-Offline-Policy': 'reject' };
  const references = (content) => [
    ...new Set([...content.matchAll(/!\[[^\]\n]*\]\(attachment:\/\/([a-f0-9]{64})\)/g)].map((m) => m[1])),
  ];
  const hash = async (bytes) =>
    Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('');
  function context(meta) {
    const args = [meta.id, meta.revision, meta.instance];
    if (!member || !meta.permissions?.read_files || !meta.permissions?.save_files)
      throw Error('permission_denied');
    return {
      meta,
      member,
      request: (options, name = 'nav-notes') =>
        store.database(...args, name, { ...options, onlineOnly: true }),
      image: (method, key, data) => store.file(...args, method, key, data, 'image'),
      file: (method, path, data) => store.file(...args, method, path, data),
    };
  }
  function ask(title, text, actions, initial, options = {}) {
    return new Promise((resolve) => {
      const dialog = document.createElement('dialog');
      dialog.className = 'tool-transfer';
      dialog.style.cssText =
        'width:min(480px,94vw);max-height:90dvh;border:1px solid #8799b44d;background:Canvas;color:CanvasText;border-radius:18px;padding:22px;box-shadow:0 18px 90px #101c4050';
      const h = document.createElement('h2');
      h.textContent = title;
      h.style.fontSize = '19px';
      const p = document.createElement('p');
      p.textContent = text;
      p.style.cssText =
        'white-space:pre-wrap;overflow-wrap:anywhere;max-height:48vh;overflow:auto;font-size:15px;line-height:1.7;margin:16px 0';
      dialog.append(h, p);
      const field = document.createElement('input');
      if (initial != null) {
        field.value = initial;
        field.style.cssText =
          'width:100%;padding:10px;border-radius:8px;border:1px solid #8597ac80;margin-bottom:12px';
        dialog.append(field);
      }
      if (options.readOnly) {
        field.readOnly = true;
        field.onclick = () => field.select();
      }
      const secret = document.createElement('input');
      if (options.token) {
        field.placeholder = 'https://notes.example.com';
        field.setAttribute('aria-label', '远端地址');
        secret.style.cssText = field.style.cssText;
        secret.type = 'password';
        secret.autocomplete = 'new-password';
        secret.placeholder = '粘贴远端生成的随记令牌';
        secret.setAttribute('aria-label', '随记令牌');
        dialog.append(secret);
      }
      const bar = document.createElement('div');
      bar.style.cssText = 'display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px';
      for (const [index, label] of ['取消', ...actions].entries()) {
        const b = document.createElement('button');
        b.textContent = label;
        b.className = 'bs-btn ' + (index === 1 ? 'bs-btn-primary' : 'bs-btn-cancel');
        b.onclick = () => dialog.close(String(index));
        bar.append(b);
      }
      dialog.append(bar);
      dialog.onclose = () => {
        dialog.remove();
        resolve({
          choice: Number(dialog.returnValue),
          value: field.value.trim(),
          token: secret.value.trim(),
        });
      };
      document.body.append(dialog);
      dialog.showModal();
    });
  }
  async function post(path, body, extra = {}) {
    const r = await fetchWithCurrentCSRF(path, {
      method: 'POST',
      headers: { ...headers, ...extra },
      body,
      redirect: 'error',
    });
    const result = await r.json();
    if (!r.ok || result.code !== 0) throw Error(result.message || '提交失败');
    return result.data;
  }
  async function publish(ctx, id) {
    const get = async (bucket, name) => (await ctx.request({ op: 'get', bucket, id }, name)).rows[0];
    const note = (await get('notes'))?.value?.item;
    if (!note) throw Error('请先联网保存速记');
    const binding = await get('bindings', 'host_notes'),
      target = binding?.value;
    const ids = references(note.content);
    const result = await ask(
      target ? '更新已关联的笔记' : '创建私有笔记',
      ctx.meta.title +
        ' 请求写入「我的笔记」。原速记会保留。' +
        (ids.length
          ? '\n含 ' + ids.length + ' 张图片，将上传到笔记附件目录。持有图片链接的人可访问图片。'
          : '') +
        '\n\n' +
        note.content,
      [target ? '更新笔记' : '创建并关联', ...(target ? ['解除关联'] : [])],
      target?.title || note.content.split('\n')[0].slice(0, 48),
    );
    if (!result.choice) return '已取消';
    const bind = (value) =>
      ctx.request(
        { op: 'batch', rows: [{ bucket: 'bindings', id, version: binding?.version || 0, value }] },
        'host_notes',
      );
    if (result.choice === 2) {
      await bind(null);
      return '已解除关联，两份内容均已保留';
    }
    let content = note.content;
    for (const key of ids) {
      const bytes = await ctx.image('GET', key);
      if ((await hash(bytes)) !== key) throw Error('附件校验失败');
      const form = new FormData();
      const first = new Uint8Array(bytes)[0];
      form.append(
        'file',
        new Blob([bytes]),
        key + '.' + ({ 137: 'png', 255: 'jpg', 71: 'gif', 82: 'webp' }[first] || 'png'),
      );
      form.append('category', 'note');
      const { url } = await post('/api/uploads', form);
      if (!url?.startsWith('/upload-files/')) throw Error('图片上传失败');
      content = content.replaceAll('(attachment://' + key + ')', '(' + url + ')');
    }
    const title = result.value || '速记';
    const op = await hash(
      new TextEncoder().encode(JSON.stringify([ctx.meta.id, ctx.meta.instance, id, binding?.version || 0])),
    );
    const ack = await post(
      '/api/offline/v1/notes/push',
      JSON.stringify({
        member_id: member,
        kind: target ? 'update' : 'create',
        op_id: 'tool-' + op,
        blog_title: title,
        blog_content: content,
        blog_id: target?.blogID || 0,
        base_version: target?.version || 0,
        update_title: true,
      }),
      { 'Content-Type': 'application/json' },
    );
    await bind({ blogID: ack.blog_id, version: ack.version, title });
    return target ? '笔记已更新' : '已转为私有笔记';
  }
  window.BookStarkTransfer = { context, ask, hash, references, publish };
})();
