// Optional enhancement of the local workspace. Do not cache authenticated HTML,
// use an old account as a fallback, or send task drafts from this UI.
(function (host) {
  'use strict';
  const doc = host.document, local = host.BookStarkLocal;
  const resources = host.BookStarkResourceStore, domain = host.BookStarkTaskDomain;
  const work = doc?.getElementById('bs-work');
  if (!work || !resources || !domain || !local || doc.getElementById('bs-task-panel')) return;

  function node(parent, tag, id, text) {
    const e = doc.createElement(tag);
    if (id) e.id = 'bs-task-' + id;
    if (text !== undefined) e.textContent = text;
    parent.append(e);
    return e;
  }
  function field(parent, type, id, label) {
    const el = node(parent, 'input', id);
    el.type = type;
    el.autocomplete = 'off';
    el.setAttribute('aria-label', label);
    el.style.cssText = 'font:inherit;color:inherit;min-width:0;max-width:100%;min-height:42px;padding:6px 10px;' +
      'border:1px solid #d9e1ea;border-radius:10px;background:var(--color-gray-50,#f8fafc)';
    return el;
  }
  function defaultDate() {
    const d = new Date();
    return domain.defaultDue([d.getFullYear(), d.getMonth()+1, d.getDate()].map(n => String(n).padStart(2,'0')).join('-'));
  }

  const panel = doc.createElement('details');
  panel.id = 'bs-task-panel';
  panel.hidden = true;
  panel.style.cssText = 'background:white;border:1px solid #e2e8f0;border-radius:16px;margin-bottom:16px;padding:0 16px';
  const summary = node(panel, 'summary', null, '待办');
  summary.style.cssText = 'cursor:pointer;padding:12px 0;font-weight:600';
  const status = node(panel, 'p', 'status');
  status.setAttribute('role','status');
  status.setAttribute('aria-live','polite');
  const coverage = node(panel, 'small','coverage');
  const form = node(panel,'form');
  form.className = 'actions';
  const content = field(form,'text','content','新增待办内容');
  content.style.flex = '1 1 220px';
  content.required = true;
  content.placeholder = '添加一条待办';
  const due = field(form,'date','date','新待办截止日');
  due.required = true;
  const add = node(form,'button','add','添加待办');
  add.type = 'submit';
  const search = field(panel,'search','search','搜索本机待办');
  search.placeholder = '搜索本机待办';
  search.style.width = '100%';
  search.style.marginTop = '14px';
  const list = node(panel,'div','list');
  list.style.cssText = 'max-height:45vh;overflow:auto;margin:10px 0 16px';
  work.before(panel);

  let session;
  const ready = () => doc.body.dataset.localState === 'ready';
  const current = s => s && s === session && ready();
  function close() {
    const old = session;
    session = null;
    panel.hidden = true;
    panel.open = false;
    content.value = due.value = search.value = status.textContent = coverage.textContent = '';
    list.replaceChildren();
    summary.textContent = '待办';
    old?.unsubscribe?.();
    old?.store?.close();
  }
  function report(kind, message) {
    status.hidden = kind === 'offline';
    status.dataset.state = kind;
    status.textContent = message;
  }
  async function ownerOK(s) {
    const who = await local.active();
    if (!current(s)) return false;
    if (who?.member_id === s.owner.member_id && who.epoch === s.owner.epoch) return true;
    close();
    return false;
  }

  async function write(s, apply, after) {
    if (!current(s) || s.busy) return;
    s.busy = true;
    add.disabled = true;
    report('writing','正在保存到本机…');
    let error = false;
    try {
      if (!await ownerOK(s)) return;
      const saved = await apply();
      if (!await ownerOK(s)) return;
      if (saved?.pending) host.BookStarkOfflineStatus?.saved?.('tasks', s.retrying);
      after?.();
    } catch (_) {
      error = true;
    } finally {
      if (current(s)) {
        s.busy = false;
        add.disabled = false;
        await refresh(s, true);
        if (current(s) && error) report('error','本次操作未确认。请核对当前内容后再试。');
      }
    }
  }

  function draw(s) {
    if (!current(s)) return;
    const term = search.value.trim().toLowerCase();
    const matches = s.rows.filter(row => row.content.toLowerCase().includes(term));
    const scroll = list.scrollTop;
    list.replaceChildren();
    for (const row of matches.slice(0,s.limit)) {
      const entry = node(list,'div');
      entry.dataset.key = row.key;
      entry.className = 'actions';
      entry.style.cssText = 'border-top:1px solid #e2e8f0;padding:10px 0;margin:0';
      const label = node(entry,'label');
      label.style.cssText = 'flex:1 1 200px;overflow-wrap:anywhere;cursor:pointer;min-height:42px;align-content:center';
      const done = node(label,'input');
      done.type = 'checkbox';
      done.checked = row.done;
      done.style.cssText = 'width:18px;height:18px;margin-right:10px;vertical-align:middle;accent-color:var(--color-primary,#2563eb)';
      node(label, row.done ? 's' : 'span', null, row.content);
      const date = field(entry,'date',null,'截止日：'+row.content.slice(0,60));
      date.value = row.due_date;
      done.disabled = date.disabled = !!row.blocked;
      const active = () => current(s) && entry.parentNode === list && !s.busy;
      done.onchange = () => {
        const value = done.checked;
        done.checked = row.done;
        if (active() && value !== row.done) return write(s, () => s.store.save({kind:'set_done', done:value}, row));
      };
      date.onchange = () => {
        const value = date.value;
        date.value = row.due_date;
        if (!active()) return;
        if (!value) { report('error','请选择有效截止日，原日期未改。'); return; }
        if (value !== row.due_date) return write(s, () => s.store.save({kind:'due_date', due_date:value}, row));
      };
      if (row.blocked) {
        const box = node(entry, 'details');
        box.style.flexBasis = '100%';
        const conflict = row.blocked === 'version_conflict' && row.current;
        node(box,'summary',null,conflict ? '两处修改不同，点此核对' : '需要核对，本机更改已保留');
        if (conflict) {
          const remote = row.current;
          node(box, 'p', null, '线上版本：'+remote.content+' · '+(remote.due_date || '未设日期')+' · '+(remote.done ? '已完成' : '未完成'));
          node(box, 'small', null, '采用线上版本将放弃这条待办尚未同步的本机修改。');
          const actions = node(box, 'div');
          actions.className = 'actions';
          for (const [value, text] of [['local','保留本机修改'],['server','采用线上版本']]) {
            const btn = node(actions,'button',null,text);
            btn.type = 'button';
            btn.dataset.choice = value;
            btn.onclick = () => active() && write(s, () => s.store.resolve(row,value));
          }
        }
      } else if (row.pending) node(entry,'small',null,'待同步');
    }
    if (!matches.length) list.textContent = term ? '本机没有匹配的待办' : s.prepared ? '暂无待办' : '尚未下载待办';
    if (matches.length > s.limit) {
      const more = node(list,'button',null,'显示更多');
      more.type = 'button';
      more.onclick = () => { s.limit += 50; draw(s); };
    }
    list.scrollTop = scroll;
  }

  async function refresh(s, force) {
    if (!current(s)) return;
    const id = ++s.turn;
    try {
      const data = await s.store.read();
      if (!await ownerOK(s) || id !== s.turn || s.busy) return;
      if (!data || !Array.isArray(data.rows)) throw new Error('task-read');
      const ownerMismatch = x => x && (x.member_id !== s.owner.member_id || x.epoch !== s.owner.epoch);
      if (ownerMismatch(data) || data.rows.some(r => ownerMismatch(r) || ownerMismatch(r.current))) {
        close();
        return;
      }
      const changed = force || s.prepared !== data.prepared || s.rows.length !== data.rows.length ||
        data.rows.some((r,i) => ['key','revision','blocked','pending','content','due_date','done'].some(k => r[k] !== s.rows[i][k]) ||
          r.current?.version !== s.rows[i].current?.version);
      s.rows = data.rows;
      s.prepared = data.prepared;
      if (data.status === 'synced' && !data.pending) host.BookStarkOfflineStatus?.synced?.('tasks');
      s.retrying = data.status === 'retry';
      panel.hidden = false;
      add.disabled = false;
      summary.textContent = '待办 · '+s.rows.filter(r => !r.done).length+' 项未完成'+(data.blocked ? ' · 需要核对' : data.pending ? ' · 待同步' : '');
      coverage.textContent = s.prepared ? '仅显示自己的顶层待办，不含子任务和专题。' : '首次准备尚未完成，仅显示本机已有的顶层待办。';
      if (data.status === 'auth') report('auth','本机记录已保留，请重新登录原账号后同步。');
      else if (data.blocked) report('conflict',data.blocked+' 项需要核对 · 本机修改已保留');
      else if (data.pending) report('pending','已存本机 · '+data.pending+' 项待同步');
      else if (data.status === 'error') report('error','暂时无法同步，请稍后重试。');
      else if (data.status === 'offline' || s.retrying || host.navigator.onLine === false) {
        report('offline','');
        if (panel.open) host.BookStarkOfflineStatus?.cached?.();
      }
      else if (data.status === 'syncing') report('syncing','正在同步待办…');
      else report('local',s.prepared ? '本机暂无待上传的更改' : '首次准备中');
      if (changed) draw(s);
    } catch (error) {
      if (current(s) && ['account-changed','resource-owner'].includes(error?.message)) { close(); return; }
      if (current(s) && id === s.turn) {
        s.rows = [];
        list.replaceChildren();
        add.disabled = true;
        summary.textContent = '待办';
        coverage.textContent = '';
        panel.hidden = false;
        report('error','暂时无法读取本机待办，请稍后重新打开。');
      }
    }
  }
  form.onsubmit = event => {
    event.preventDefault();
    const s = session;
    if (!current(s) || !s.store || s.busy || add.disabled) return;
    const draft = content.value, date = due.value;
    if (!date || !draft.trim() || Array.from(draft.trim()).length > 1000) {
      report('error','请输入 1 至 1000 个字符，并选择截止日。'); return;
    }
    return write(s, () => s.store.save({kind:'create',content:draft,due_date:date,done:false}), () => {
      if (content.value === draft && date === due.value) { content.value = ''; due.value = defaultDate(); }
      search.value = '';
      s.limit = 50;
    });
  };
  search.oninput = () => { if (current(session)) { session.limit = 50; draw(session); } };
  async function open() {
    if (!ready() || session) return;
    const s = session = {rows:[],turn:0,limit:50};
    try {
      const member = await local.ready;
      if (!current(s)) return;
      s.owner = await local.active();
      if (!current(s)) return;
      if (!member || member !== s.owner?.member_id || !s.owner.epoch) { close(); return; }
      const store = await resources.open('tasks',domain,s.owner);
      if (!current(s)) { store.close(); return; }
      s.store = store;
      s.unsubscribe = store.subscribe(() => refresh(s));
      due.value = defaultDate();
      await refresh(s,true);
      if (current(s)) store.sync().catch(() => {});
    } catch (_) {
      if (!current(s)) return;
      panel.hidden = false;
      add.disabled = true;
      report('error','暂时无法打开本机待办，请稍后重新打开。');
    }
  }
  host.addEventListener('bs:local-change', e => {
    if (e.detail?.state === 'locked') close();
  });
  new MutationObserver(() => ready() ? open() : close()).observe(doc.body, {attributes:true,attributeFilter:['data-local-state']});
  open();
})(globalThis);
