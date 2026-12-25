// Private bookmark metadata only. No page capture, favicons, URL previews or
// requests on search. The resource store alone owns persistence and transfer.
(function (host) {
  'use strict';
  const doc = host.document, local = host.BookStarkLocal;
  const resources = host.BookStarkResourceStore, domain = host.BookStarkBookmarkDomain;
  const work = doc?.getElementById('bs-work');
  if (!work || !resources || !domain || !local || doc.getElementById('bs-bookmark-panel')) return;

  function node(parent, tag, id, text) {
    const e = doc.createElement(tag);
    if (id) e.id = 'bs-bookmark-' + id;
    if (text !== undefined) e.textContent = text;
    if (tag === 'button') e.type = 'button';
    if (tag === 'form') e.className = 'actions';
    parent.append(e);
    return e;
  }
  function field(parent, id, label, type = 'text') {
    const el = node(parent,'input',id);
    el.type = type;
    el.placeholder = label;
    el.autocomplete = 'off';
    el.setAttribute('aria-label',label);
    el.style.cssText = 'font:inherit;color:inherit;min-width:0;max-width:100%;min-height:42px;padding:6px 10px;' +
      'border:1px solid #d9e1ea;border-radius:10px;background:var(--color-gray-50,#f8fafc);flex:1 1 210px';
    return el;
  }

  const panel = doc.createElement('details');
  panel.id = 'bs-bookmark-panel';
  panel.hidden = true;
  panel.style.cssText = 'background:white;border:1px solid #e2e8f0;border-radius:16px;margin-bottom:16px;padding:0 16px;overflow-wrap:anywhere';
  const summary = node(panel,'summary',null,'书签');
  summary.style.cssText = 'cursor:pointer;padding:12px 0;font-weight:600';
  const status = node(panel,'p','status');
  status.setAttribute('role','status');
  status.setAttribute('aria-live','polite');
  const coverage = node(panel,'small','coverage');
  const form = node(panel,'form','create');
  const url = field(form,'url','网址（http:// 或 https://）');
  url.inputMode = 'url';
  url.spellcheck = false;
  url.autocapitalize = 'none';
  const title = field(form,'title','书签标题');
  title.required = url.required = true;
  const description = field(form,'description','说明（选填）');
  const add = node(form,'button','add','添加书签');
  add.type = 'submit';
  const search = field(panel,'search','搜索本机书签、网址、说明或标签','search');
  search.style.cssText += ';width:100%;margin-top:14px';
  // Keep active edits outside the replaceable list: a delayed ACK, another tab,
  // a search or reconnect must not erase unsaved text or rebind its target.
  const editor = node(panel,'form','editor');
  editor.hidden = true;
  const context = node(editor,'small','context');
  context.style.flexBasis = '100%';
  const draft = field(editor,'draft','编辑书签');
  const save = node(editor,'button','save','保存到本机');
  save.type = 'submit';
  const cancel = node(editor,'button','cancel','取消');
  const list = node(panel,'div','list');
  list.style.cssText = 'max-height:45vh;overflow:auto;margin:10px 0 16px';
  work.before(panel);

  let session;
  const ready = () => doc.body.dataset.localState === 'ready';
  const current = s => s && s === session && ready();
  const visible = s => current(s) && !s.veiled && !panel.hidden;
  const online = () => host.navigator.onLine !== false;
  function report(state,text) {
    status.hidden = state === 'offline';
    status.dataset.state = state;
    status.textContent = text;
  }
  function endEdit() {
    if (session) session.edit = null;
    editor.hidden = true;
    draft.value = context.textContent = '';
  }
  function close() {
    const old = session;
    session = null;
    panel.open = false;
    panel.hidden = true;
    endEdit();
    url.value = title.value = description.value = search.value = status.textContent = coverage.textContent = '';
    list.replaceChildren();
    summary.textContent = '书签';
    old?.unsubscribe?.();
    old?.store?.close();
  }
  async function ownerOK(s) {
    let who;
    try { who = await local.active(); } catch (_) {}
    if (!current(s)) return false;
    if (who?.member_id === s.owner.member_id && who.epoch === s.owner.epoch) return true;
    close();
    return false;
  }

  async function write(s,apply,after) {
    if (!visible(s) || s.busy || !s.store) return;
    s.busy = true;
    add.disabled = save.disabled = cancel.disabled = true;
    report('writing','正在保存到本机…');
    let message;
    try {
      if (!await ownerOK(s)) return;
      const saved = await apply();
      if (!await ownerOK(s)) return;
      if (saved?.pending) host.BookStarkOfflineStatus?.saved?.('bookmarks', s.retrying);
      after?.(saved);
    } catch (e) {
      if (!current(s)) return;
      if (['account-changed','resource-owner','bookmark-owner'].includes(e?.message)) { close(); return; }
      message = new Map([
        ['bookmark-url','请填写有效的 HTTP 或 HTTPS 网址，不含账号密码，最长 2048 字节。'],
        ['bookmark-title','请填写标题，最长 500 字节。'],
        ['bookmark-description','说明请使用单行文字，最长 2000 字节。'],
        ['resource-changed','书签已变化，本次未保存。请复制草稿并核对最新内容。']
      ]).get(e?.message) || '本次操作未确认，请核对本机内容后再试。';
    } finally {
      if (current(s)) {
        s.busy = false;
        await refresh(s,true);
        if (visible(s) && message) report('error',message);
      }
    }
  }
  function showAddress(s,entry,row,active) {
    // Treat even stored data as text. Only approved http(s) URLs become links.
    let allowed = false;
    try {
      domain.prepare(s.owner,{kind:'create',op_id:'validate',title:'URL',url:row.url});
      allowed = true;
    } catch (_) {}
    const line = node(entry,'div');
    node(line,'small',null,row.url);
    if (!allowed || !online()) return;
    const link = node(line,'a',null,' 在线打开 ↗');
    link.href = row.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.referrerPolicy = 'no-referrer';
    link.onclick = e => { if (!active() || !online()) e.preventDefault(); };
  }
  function blocked(s,entry,row,active) {
    const remote = row.current;
    if (row.blocked !== 'version_conflict' || !remote) {
      node(entry,'small',null,row.blocked === 'duplicate_url' ?
        '网址已存在。已保留本机草稿，可复制文字，未覆盖原书签。' :
        '暂时无法同步，已保留本机草稿，可复制文字后核对。');
      return;
    }
    const box = node(entry,'details');
    node(box,'summary',null,'两处修改不同，点此核对');
    node(box,'p',null,'线上：'+remote.title+' · '+remote.url+' · '+(remote.description || '无说明')+
      ' · '+(remote.is_pinned ? '已置顶' : '未置顶'));
    node(box,'small',null,'采用线上版本将放弃这条书签尚未同步的本机修改。');
    const actions = node(box,'div');
    actions.className = 'actions';
    for (const [value,text] of [['local','保留本机修改'],['server','采用线上版本']]) {
      if (value === 'local' && remote.url !== row.url) continue;
      const btn = node(actions,'button',null,text);
      btn.dataset.choice = value;
      btn.onclick = () => active() && write(s,() => s.store.resolve(row,value));
    }
  }
  function draw(s) {
    if (!visible(s)) return;
    const term = search.value.trim().toLowerCase();
    const matches = s.rows.filter(r => !term || [r.title,r.description,r.url,...r.labels].some(v => v.toLowerCase().includes(term)));
    const scroll = list.scrollTop;
    list.replaceChildren();
    for (const row of matches.slice(0,s.limit)) {
      const entry = node(list,'div');
      entry.dataset.key = row.key;
      entry.style.cssText = 'border-top:1px solid #e2e8f0;padding:10px 0';
      const active = () => visible(s) && !s.busy && entry.parentNode === list;
      node(entry,'strong',null,(row.is_pinned ? '置顶 · ' : '')+(row.title || '无标题'));
      showAddress(s,entry,row,active);
      if (row.description) node(entry,'div',null,row.description);
      if (row.labels.length) node(entry,'small',null,row.labels.map(t => '#'+t).join(' '));
      if (row.blocked) { blocked(s,entry,row,active); continue; }
      const actions = node(entry,'div');
      actions.className = 'actions';
      actions.style.cssText = 'justify-content:flex-start;gap:6px';
      for (const [key,name] of [['title','标题'],['description','说明']]) {
        const button = node(actions,'button',null,'编辑'+name);
        button.dataset.edit = key;
        button.onclick = () => {
          if (!active()) return;
          if (s.edit) { report('error','请先保存或取消当前编辑。'); draft.focus(); return; }
          s.edit = {row,key};
          context.textContent = '编辑'+name+' · '+row.url;
          draft.setAttribute('aria-label','编辑书签'+name);
          draft.value = row[key];
          editor.hidden = false;
          draft.focus();
        };
      }
      const pin = node(actions,'button',null,row.is_pinned ? '取消置顶' : '置顶');
      pin.setAttribute('aria-pressed',String(row.is_pinned));
      pin.onclick = () => active() && write(s,() => s.store.save({kind:'set_pinned',is_pinned:!row.is_pinned},row));
      if (row.pending) node(actions,'small',null,'待同步');
    }
    if (!matches.length) list.textContent = term ? '本机没有匹配的书签' : s.prepared ? '暂无私人书签' : '尚未下载私人书签';
    if (matches.length > s.limit) {
      const more = node(list,'button',null,'显示更多');
      more.onclick = () => { s.limit += 50; draw(s); };
    }
    list.scrollTop = scroll;
  }

  async function refresh(s,force) {
    if (!current(s) || s.veiled || !s.store) return;
    const id = ++s.turn;
    try {
      const data = await s.store.read();
      if (!await ownerOK(s) || id !== s.turn || s.busy || s.veiled) return;
      const wrong = row => !row || row.member_id !== s.owner.member_id || row.epoch !== s.owner.epoch ||
        row.is_public || row.shared || row.is_shared;
      if (wrong(data) || data.rows.some(r => wrong(r) || (r.current && wrong(r.current)))) { close(); return; }
      const rows = data.rows.slice().sort((a,b) => Number(!!b.blocked) - Number(!!a.blocked) || Number(b.is_pinned) - Number(a.is_pinned));
      const changed = force || s.prepared !== data.prepared || s.rows.length !== rows.length ||
        rows.some((r,i) => r.key !== s.rows[i].key || r.revision !== s.rows[i].revision);
      s.rows = rows;
      s.prepared = data.prepared;
      panel.hidden = false;
      add.disabled = save.disabled = cancel.disabled = false;
      summary.textContent = '书签 · 本机 '+rows.length+' 条'+(data.blocked ? ' · 需要核对' : data.pending ? ' · 待同步' : '');
      coverage.textContent = (s.prepared ? '仅显示私人书签。' : '首次准备尚未完成，仅显示本机已有的私人书签。')+
        '只保存书签信息，不含网页正文。打开原网页需要网络。';
      if (data.status === 'synced' && !data.pending) host.BookStarkOfflineStatus?.synced?.('bookmarks');
      s.retrying = data.status === 'retry';
      if (data.status === 'auth') report('auth','本机记录已保留，请重新登录原账号后同步。');
      else if (data.blocked) report('conflict',data.blocked+' 条需要核对 · 本机修改已保留');
      else if (data.pending) report('pending','已存本机 · '+data.pending+' 条待同步');
      else if (data.status === 'error') report('error','暂时无法同步，请稍后重试。');
      else if (data.status === 'offline' || s.retrying || !online()) {
        report('offline','');
        if (panel.open) host.BookStarkOfflineStatus?.cached?.();
      }
      else if (data.status === 'syncing') report('syncing','正在同步书签…');
      else report('local',s.prepared ? '本机暂无待上传的更改' : '首次准备中');
      if (changed) draw(s);
    } catch (e) {
      if (!current(s) || s.turn !== id || s.veiled) return;
      if (['account-changed','resource-owner'].includes(e?.message) || !await ownerOK(s)) { if (current(s)) close(); return; }
      if (!current(s) || s.turn !== id || s.veiled) return;
      s.rows = [];
      list.replaceChildren();
      add.disabled = save.disabled = true;
      cancel.disabled = false;
      summary.textContent = '书签';
      coverage.textContent = '';
      panel.hidden = false;
      report('error','暂时无法读取本机书签，请稍后重新打开。');
    }
  }
  form.onsubmit = e => {
    e.preventDefault();
    const s = session;
    if (!visible(s) || add.disabled) return;
    const op = {kind:'create',title:title.value,url:url.value,description:description.value,is_pinned:false};
    if (s.rows.some(row => row.url === op.url)) {
      report('error','本机已有这个网址。草稿仍在输入框，未覆盖原书签。');
      return;
    }
    return write(s,() => s.store.save(op),() => {
      if (title.value === op.title && url.value === op.url && description.value === op.description)
        title.value = url.value = description.value = '';
      search.value = '';
      s.limit = 50;
    });
  };
  editor.onsubmit = e => {
    e.preventDefault();
    const s = session;
    if (!visible(s) || !s.edit || save.disabled) return;
    const {row,key} = s.edit, value = draft.value;
    const latest = s.rows.find(r => r.key === row.key);
    if (!latest || latest.blocked || latest.url !== row.url || latest[key] !== row[key]) {
      report('error','书签已变化，请复制草稿并核对最新内容。');
      return;
    }
    if (value === row[key]) { endEdit(); return; }
    return write(s,() => s.store.save({kind:key,[key]:value},latest),saved => {
      if (draft.value === value) endEdit();
      else if (saved?.key === row.key) s.edit = {row:saved,key};
    });
  };
  cancel.onclick = () => { if (visible(session) && !session.busy) endEdit(); };
  search.oninput = () => { if (visible(session)) { session.limit = 50; draw(session); } };

  async function open() {
    if (!ready() || session) return;
    const s = session = {rows:[],turn:0,limit:50,veiled:!!doc.hidden};
    try {
      const member = await local.ready;
      if (!current(s)) return;
      s.owner = await local.active();
      if (!current(s)) return;
      if (!member || member !== s.owner?.member_id || !s.owner.epoch) { close(); return; }
      const store = await resources.open('bookmarks',domain,s.owner);
      if (!current(s)) { store.close(); return; }
      s.store = store;
      s.unsubscribe = store.subscribe(() => refresh(s));
      await refresh(s,true);
      if (current(s)) store.sync().catch(() => {});
    } catch (_) {
      if (!current(s)) return;
      if (!s.owner || !await ownerOK(s)) { if (current(s)) close(); return; }
      panel.hidden = s.veiled;
      add.disabled = true;
      report('error','暂时无法打开本机书签，请稍后重新打开。');
    }
  }
  function veil() {
    if (!session) return;
    session.veiled = true;
    session.turn++;
    panel.hidden = true;
  }
  function reveal() {
    if (!session || doc.hidden) return;
    session.veiled = false;
    return refresh(session,true);
  }
  host.addEventListener('bs:local-change',e => { if (e.detail?.state === 'locked') close(); });
  host.addEventListener('offline',() => draw(session));
  host.addEventListener('online',() => draw(session));
  host.addEventListener('pagehide',veil);
  host.addEventListener('pageshow',e => { if (e.persisted) { veil(); return reveal(); } });
  doc.addEventListener('visibilitychange',() => doc.hidden ? veil() : reveal());
  new MutationObserver(() => ready() ? open() : close()).observe(doc.body,{attributes:true,attributeFilter:['data-local-state']});
  open();
})(globalThis);
