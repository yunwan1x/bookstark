// Authenticated pages only. Reuse one pair of stores for prewarming, counting
// and manual sync. Merely checking totals never downloads or uploads anything.
(function (host) {
  'use strict';
  const local = host.BookStarkLocal, store = host.BookStarkResourceStore;
  if (!local) return;
  const domains = [['tasks', host.BookStarkTaskDomain], ['bookmarks', host.BookStarkBookmarkDomain]];
  const opened = new Map(), views = new Set(), foreground = new Set();
  let retired = false, owner, opening, manuallyStarted = false;

  function close() {
    retired = true;
    for (const view of views) view.lock();
    views.clear();
    for (const instance of opened.values()) instance.close();
    opened.clear();
  }
  async function verify() {
    const current = !retired && await local.active();
    if (retired || current?.epoch !== owner.epoch || current?.member_id !== owner.member_id) {
      close();
      throw Error('account-changed');
    }
  }
  function changed() {
    if (!retired) host.dispatchEvent(new CustomEvent('bs:offline-items-change'));
  }
  async function init() {
    const member = await local.ready;
    owner = await local.active();
    if (retired || !member || owner?.member_id !== member || !owner.epoch) throw Error('account-changed');
    await Promise.allSettled(domains.map(async ([name, adapter]) => {
      const instance = await store.open(name, adapter, owner);
      try {
        await verify();
        instance.subscribe(changed);
        opened.set(name, instance);
      } catch (e) { instance.close(); throw e; }
    }));
  }
  async function ready() {
    if (!opening) opening = init();
    await opening;
    await verify();
  }
  async function summary() {
    await ready();
    const results = await Promise.allSettled(domains.map(async ([name]) => opened.get(name).summary()));
    await verify();
    return {member_id:owner.member_id, epoch:owner.epoch,
      tasks:results[0].value, bookmarks:results[1].value};
  }
  async function sync() {
    manuallyStarted = true;
    await ready();
    const results = await Promise.allSettled(domains.map(async ([name]) => opened.get(name).sync()));
    await verify();
    return {failed:results.some(r => r.status !== 'fulfilled' || r.value?.state !== 'synced')};
  }
  async function prewarm() {
    if (retired || manuallyStarted) return;
    await ready();
    for (const [name] of domains) {
      if (manuallyStarted) return;
      await verify();
      if (foreground.has(name)) continue;
      // One initial page per resource; remaining progress is reflected by prepared.
      await opened.get(name)?.sync({pages:1}).catch(() => {});
    }
  }
  // Bind the normal list page to the SAME instance as the status center. A
  // pending create has ID zero on disk; only the view may use a temporary ID.
  async function page(name, callbacks) {
    await ready();
    // ready resolves to the member ID; read(true) also checks the epoch
    // captured by this page, including sign-out + sign-in to the same account.
    const identity = await local.read(true);
    await verify();
    const instance = opened.get(name);
    if (!instance || identity?.member_id !== owner.member_id ||
        (callbacks.member && callbacks.member !== owner.member_id))
      throw Error('account-changed');
    const id = name === 'tasks' ? 'task_id' : 'bookmark_id';
    const ids = new Map();
    let snapshot, generation = 0, serial = 0, covered = false, retrying = false;
    function project(row) {
      if (row.member_id !== owner.member_id || row.epoch !== owner.epoch ||
          row.is_public || row.shared || row.is_shared || row.topic_id || row.parent_id)
        throw Error('resource-owner');
      if (!row[id] && !ids.has(row.key)) ids.set(row.key, --serial);
      return {...row, [id]:row[id] || ids.get(row.key), localBase:row};
    }
    async function refresh(force) {
      const turn = ++generation;
      const data = await instance.read();
      await verify();
      if (turn !== generation || covered) return;
      const rows = data.rows.map(project);
      const changed = !snapshot || snapshot.prepared !== data.prepared ||
        rows.length !== snapshot.rows.length || rows.some((r, i) =>
          r.key !== snapshot.rows[i].key || r.revision !== snapshot.rows[i].revision);
      snapshot = {...data, rows};
      if (changed || force) callbacks.change(snapshot);
      if (data.status === 'retry' || data.status === 'offline') {
        if (!retrying && (rows.length || data.prepared)) host.BookStarkOfflineStatus?.cached?.();
        retrying = true;
      } else if (data.status === 'synced' && !data.pending) {
        retrying = false;
        host.BookStarkOfflineStatus?.synced?.(name);
      }
    }
    // Never let an event that started in another login reveal a stale view.
    function veil() {
      covered = true;
      generation++;
      callbacks.veil(true);
    }
    async function reveal() {
      if (!covered || host.document.hidden || retired) return;
      await verify();
      covered = false;
      await refresh(true);
      if (!covered && !retired) callbacks.veil(false);
    }
    function lock() {
      covered = true;
      generation++;
      snapshot = null;
      callbacks.lock();
    }
    function safeRefresh() { if (!covered && !retired) refresh(false).catch(close); }
    await refresh(false);
    if (retired) throw Error('account-changed');
    views.add({lock});
    foreground.add(name);
    instance.subscribe(safeRefresh);
    host.addEventListener('pagehide', veil);
    host.addEventListener('pageshow', event => { if (event.persisted) reveal().catch(close); });
    host.document.addEventListener('visibilitychange', () => {
      if (host.document.hidden) veil();
      else reveal().catch(close);
    });
    if (host.document.hidden) veil();
    // A single-page idle prewarm could already be running. Resume it if it
    // stopped with a partial cursor; sync() itself bounds each foreground burst.
    instance.sync().then(async result => {
      if (!retired && result.state === 'idle' && !(await instance.summary()).prepared) await instance.sync();
    }).catch(() => {});
    async function change(inputs, row) {
      await verify();
      if (covered || (row && !row.localBase)) throw Error('resource-changed');
      const saved = await instance.saveFields(Array.isArray(inputs) ? inputs : [inputs], row?.localBase);
      await verify();
      if (covered) throw Error('resource-changed');
      const result = project(saved);
      host.BookStarkOfflineStatus?.saved?.(name, retrying);
      return result;
    }
    return Object.freeze({member:owner.member_id, change, verify, sync:instance.sync,
      get data() { return retired || covered ? null : snapshot; }});
  }
  // The personal home projection must not turn on extra foreground sync,
  // mutate the replica, or create another pair of live controllers.
  async function overview() {
    await ready();
    const data = await Promise.allSettled(domains.map(([name])=>opened.get(name)?.read()));
    await verify();
    return {member_id:owner.member_id,epoch:owner.epoch,tasks:data[0].value,bookmarks:data[1].value};
  }
  host.BookStarkOfflineItems = Object.freeze({summary, sync, page, overview});
  host.addEventListener('bs:local-change', e => {
    if (e.detail?.state === 'locked') close();
    else if (owner && !retired) verify().catch(close);
  });
  host.addEventListener('pagehide', event => { if (!event.persisted) close(); });
  const start = () => prewarm().catch(() => {});
  if (host.requestIdleCallback) host.requestIdleCallback(start, {timeout:900});
  else setTimeout(start, 0);
})(globalThis);
