// Display only. The caller owns account/epoch checks, backups, conditional writes
// and receipts. Call render(host) on lock, navigation away or account switch.
(function (global) {
  'use strict';
  const views = new WeakMap();
  const fields = ['member_id', 'key', 'blog_id', 'version', 'edit', 'blog_content', 'blog_title'];
  const same = (a, b) => fields.every(key => a[key] === b[key]);

  function render(host, options) {
    const {copy, original, choose} = options || {};
    const old = views.get(host);
    const valid = typeof choose === 'function' && copy && original &&
      typeof copy.blog_content === 'string' && typeof original.blog_content === 'string' &&
      copy.member_id === original.member_id && copy !== original &&
      (!copy.blog_id || copy.blog_id !== original.blog_id) &&
      (!copy.key || copy.key !== original.key);

    // A periodic refresh must not steal keyboard focus or enable a second write.
    if (valid && old && old.node.parentNode === host &&
        same(old.copy, copy) && same(old.original, original)) {
      old.choose = choose;
      return;
    }
    views.delete(host);
    host.replaceChildren();
    host.hidden = !valid;
    if (!valid) return;

    const doc = host.ownerDocument;
    function add(parent, name, text) {
      const element = doc.createElement(name);
      if (text !== undefined) element.textContent = text;
      parent.append(element);
      return element;
    }
    const node = add(host, 'div');
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', '选择笔记版本');
    node.style.overflowWrap = 'anywhere';
    add(node, 'strong', '两处修改无法自动合并');
    add(node, 'p', '两份笔记都已保留。选择当前正文会打开原笔记，冲突稿仍保留。替换正文需要联网。');
    const state = {node, copy:{...copy}, original:{...original}, choose, busy:false, done:false};
    views.set(host, state);
    const current = () => views.get(host) === state && node.parentNode === host && node.isConnected !== false;
    for (const [label, note] of [['当前正文', original], ['冲突稿', copy]]) {
      const details = add(node, 'details');
      details.open = true;
      add(details, 'summary', label);
      const body = add(details, 'div', note.blog_content);
      body.style.whiteSpace = 'pre-wrap';
      body.style.maxHeight = '12rem';
      body.style.overflowY = 'auto';
      body.style.padding = '6px 10px';
      body.tabIndex = 0;
      body.setAttribute('role', 'region');
      body.setAttribute('aria-label', label);
    }
    const buttons = add(node, 'div');
    buttons.className = 'actions';
    const message = add(node, 'p');
    message.setAttribute('role', 'status');
    message.setAttribute('aria-live', 'polite');
    message.setAttribute('aria-atomic', 'true');
    function status(kind, text) {
      message.dataset.state = kind;
      message.textContent = text;
    }
    function busy(value) {
      state.busy = value;
      buttons.setAttribute('aria-busy', String(value));
      for (const button of buttons.children) button.disabled = value || state.done;
    }
    for (const [choice, label] of [
      ['both', '保留两份'],
      ['original', '保留当前正文'],
      ['copy', '用冲突稿替换正文（先备份原文）']
    ]) {
      const button = add(buttons, 'button', label);
      button.type = 'button';
      button.dataset.choice = choice;
      button.onclick = async () => {
        if (!current() || state.busy || state.done) return;
        if (choice === 'copy' && global.navigator?.onLine === false) {
          status('error', '请联网后重试。两份内容都已保留。');
          return;
        }
        busy(true);
        status('busy', choice === 'copy' ? '正在备份并核对原文版本…' : '正在保存选择…');
        try {
          const result = await state.choose(choice);
          if (!current()) return;
          if (result === false || result?.ok === false) throw new Error('not-confirmed');
          state.done = true;
          status('done', choice === 'copy' ? '已用冲突稿替换正文，原文备份已保留。' : '已保留两份笔记。');
        } catch (_) {
          if (!current()) return;
          status('error', '未能确认更改。两份内容都已保留，请检查网络并重新核对版本。');
        } finally {
          if (current()) busy(false);
        }
      };
    }
  }
  global.BookStarkConflict = Object.freeze({render});
})(globalThis);
