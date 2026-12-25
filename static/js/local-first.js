// Private, text-only notes. No rendered HTML, cookies or CSRF tokens enter IndexedDB.
// Also used by the service worker: the server validates the owner on every request.
(function (host) {
  'use strict';
  const page = typeof document !== 'undefined';
  const expected = page ? Number(document.currentScript?.dataset.member) || 0 : 0;
  const shell = page && document.body?.hasAttribute('data-local-state');
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('bookstark-local-v1') : null;
  const api = '/api/offline/v1/';
  let db, account, running, timer, attempts = 0, stopped = false;
  const valid = n => Number.isSafeInteger(n) && n > 0;
  const uuid = () => crypto.randomUUID();
  const req = request => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  function open() {
    if (!db) {
      const request = indexedDB.open('bookstark-local-v1', 1);
      request.onupgradeneeded = () => {
        const d = request.result;
        d.createObjectStore('meta');
        const notes = d.createObjectStore('notes', {keyPath:['member_id','key']});
        notes.createIndex('byMember', 'member_id');
        notes.createIndex('byRemote', ['member_id','blog_id'], {unique:true});
        d.createObjectStore('outbox', {keyPath:['member_id','key']}).createIndex('byMember', 'member_id');
      };
      db = req(request).then(d => {
        d.onversionchange = d.onclose = () => { db = null; d.close(); };
        return d;
      }).catch(err => { db = null; throw err; });
    }
    return db;
  }

  // Only IndexedDB requests may be awaited inside work. Resolve after commit, not on request success.
  async function transaction(mode, work, owner) {
    const d = await open();
    const tx = d.transaction(['meta','notes','outbox'], mode);
    const done = new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || Error('local-transaction-aborted'));
    });
    const meta = tx.objectStore('meta');
    try {
      const current = await req(meta.get('active'));
      if (owner && (owner.member_id !== current?.member_id || owner.epoch !== current?.epoch)) {
        throw Error('account-changed');
      }
      const result = await work({meta, notes:tx.objectStore('notes'), outbox:tx.objectStore('outbox'), current});
      await done;
      return result;
    } catch (error) {
      try { tx.abort(); } catch (_) {}
      await done.catch(() => {});
      throw error;
    }
  }
  const active = () => transaction('readonly', ({current}) => current);
  // Worker startup probe. Never materialize note bodies for a navigation.
  function previewOwner(needsNotes) {
    return transaction('readonly', async ({current, meta, notes}) => {
      const member = current?.member_id;
      if (!valid(member) || !current.epoch || await req(meta.get(['auth',member]))) return;
      if (needsNotes && (await req(meta.get(['disabled',member])) ||
          !await req(notes.index('byMember').getKey(member)))) return;
      return current;
    });
  }
  function notify(state, broadcast = true) {
    if (page) host.dispatchEvent(new CustomEvent('bs:local-change', {detail:{state}}));
    if (broadcast) channel?.postMessage({state});
  }
  function stop() {
    stopped = true;
    account = null;
    clearTimeout(timer);
    notify('locked', false);
  }
  async function lock(owner) {
    stop();
    await transaction('readwrite', ({meta}) => meta.put({epoch:uuid()}, 'active'), owner);
    notify('locked');
  }
  if (channel) channel.onmessage = async ({data}) => {
    if (stopped || !account) return;
    const a = account;
    const current = await active();
    if (stopped || account !== a) return;
    if (current?.epoch !== a.epoch) stop();
    else notify(data.state, false);
  };

  async function note(id) {
    const a = account;
    if (!a) return null;
    return transaction('readonly', ({notes}) => req(notes.index('byRemote').get([a.member_id,id])), a);
  }
  async function read(summaryOnly = false) {
    const a = account;
    if (!a) return null;
    return transaction('readonly', async ({notes, outbox, meta}) => {
      const rows = summaryOnly ? [] : await req(notes.index('byMember').getAll(a.member_id));
      const pending = await req(outbox.index('byMember').count(a.member_id));
      const cursor = await req(meta.get(['cursor',a.member_id]));
      const auth = !!await req(meta.get(['auth',a.member_id]));
      const more = await req(meta.get(['partial',a.member_id]));
      const disabled = !!await req(meta.get(['disabled',a.member_id]));
      return {member_id:a.member_id, pending, auth, disabled, prepared:cursor !== undefined && !more, notes:rows.sort((x,y) => y.time-x.time)};
    }, a);
  }
  // Per-account setting on this device, shared with all tabs and the worker.
  // The guard, deletion of confirmed copies and cursor reset must commit together.
  async function setRetention(enabled) {
    const a = account;
    if (!a || !page || typeof enabled !== 'boolean') throw Error('invalid-account');
    const owner = a.member_id;
    await transaction('readwrite', async ({notes,outbox,meta}) => {
      if (enabled) {
        meta.delete(['disabled',owner]);
        return;
      }
      if (await req(outbox.index('byMember').count(owner))) throw Error('pending-changes');
      // Use a cursor to avoid cloning the entire account into memory. Any
      // unresolved item aborts the whole transaction, including earlier deletes.
      await new Promise((resolve,reject) => {
        const request = notes.index('byMember').openCursor(owner);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) return resolve();
          if (cursor.value.pending || cursor.value.issue || cursor.value.decision) return reject(Error('pending-changes'));
          cursor.delete();
          cursor.continue();
        };
      });
      meta.put(true,['disabled',owner]);
      meta.delete(['cursor',owner]);
      meta.delete(['partial',owner]);
    },a);
    clearTimeout(timer);
    notify(enabled ? 'enabled' : 'disabled');
    if (enabled) Promise.resolve(running).catch(() => {}).then(() => schedule(0));
  }

  // User-initiated export only. Never export raw outbox records, request
  // headers, server snapshots or non-selected accounts. No network request.
  async function exportPending() {
    const a = account;
    if (!a || !page) throw Error('invalid-account');
    const result = await transaction('readonly', async ({notes,meta}) => {
      if (await req(meta.get(['auth',a.member_id])) || await req(meta.get(['disabled',a.member_id]))) throw Error('locked');
      const items = [];
      await new Promise((resolve,reject) => {
        const request = notes.index('byMember').openCursor(a.member_id);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) return resolve();
          const row = cursor.value;
          if (row.pending || row.issue) items.push({
            blog_id:row.blog_id, blog_title:row.blog_title, blog_content:row.blog_content,
            saved_at:row.time, status:row.issue || 'pending'
          });
          cursor.continue();
        };
      });
      return {format:'bookstark-private-notes-1',saved_at:Date.now(),notes:items};
    },a);
    if (!account || account.epoch !== a.epoch || (await active())?.epoch !== a.epoch) throw Error('account-changed');
    return result;
  }

  function operation(row, kind) {
    const op = {member_id:row.member_id, op_id:uuid(), kind, blog_content:row.blog_content};
    if (kind !== 'create') Object.assign(op, {blog_id:row.blog_id, base_version:row.version});
    if (kind !== 'update') op.blog_title = Array.from(row.blog_title || row.blog_content).slice(0,42).join('');
    return {member_id:row.member_id, key:row.key, op};
  }
  async function save(content, base) {
    const a = account;
    if (!a || typeof content !== 'string' || !content.trim()) throw Error('invalid-local-note');
    if (new TextEncoder().encode(content).length > 500000) throw Error('too-large');
    const saved = await transaction('readwrite', async ({notes,outbox,meta}) => {
      if (await req(meta.get(['disabled',a.member_id]))) throw Error('retention-disabled');
      let row = base && await req(notes.get([a.member_id,base.key]));
      // The user can be editing a stale tab even without another device.
      if (base && (!row || base.member_id !== a.member_id || row.edit !== base.edit)) {
        throw Error('note-changed');
      }
      if (!row) row = {member_id:a.member_id, key:uuid(), blog_title:Array.from(content.trim()).slice(0,42).join('')};
      if (row.blog_content === content) return row;
      const original = row.blog_content;
      Object.assign(row, {blog_content:content, time:Date.now(), edit:uuid(), pending:true});
      const queued = await req(outbox.get([a.member_id,row.key]));
      // A sent payload is immutable. Later edits become a successor after its receipt.
      if (!queued) outbox.add({...operation(row, row.blog_id ? 'update' : 'create'), base:original});
      notes.put(row);
      return row;
    }, a);
    notify('pending');
    if (page && navigator.serviceWorker && 'SyncManager' in host) {
      navigator.serviceWorker.ready.then(r => r.sync.register('bookstark-notes')).catch(() => {});
    }
    sync().catch(() => {});
    return saved;
  }

  async function json(path, options) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const response = await fetch(path, {credentials:'same-origin', cache:'no-store', redirect:'error', ...options, signal:controller.signal});
      const body = await response.json().catch(() => null);
      if (response.status !== 200 || body?.code !== 0) {
        throw Object.assign(Error('sync-not-acknowledged'), {status:response.status, reason:body?.reason, csrf:body?.csrf_error, current:body?.current});
      }
      return body;
    } finally { clearTimeout(timeout); }
  }
  async function who() {
    const member = (await json(api+'session')).data?.member_id;
    if (!valid(member)) throw Error('invalid-session');
    return member;
  }
  async function push(op) {
    const token = (await json('/api/csrf-token?_='+Date.now())).csrf_token;
    if (!token) throw Error('csrf-unavailable');
    const result = await json(api+'notes/push', {method:'POST', body:JSON.stringify(op), headers:{
      'Content-Type':'application/json', 'X-CSRF-Token':token,
      'X-BookStark-Offline-Member':String(op.member_id), 'X-BookStark-Offline-Policy':'reject'
    }});
    const ack = result.data;
    if (ack?.member_id !== op.member_id || ack.op_id !== op.op_id || !valid(ack.blog_id) || !valid(ack.version) ||
        (op.kind === 'update' && (ack.blog_id !== op.blog_id || ack.version <= op.base_version))) throw Error('invalid-receipt');
    return ack;
  }

  // A conflict decision is explicit, never queued for an automatic replacement.
  // Persist operation IDs before sending so retrying a lost reply cannot duplicate
  // the backup. The source stays intact if either request fails or the tab closes.
  async function resolveConflict(copy, original, choice) {
    const a = account;
    if (!a || !['both','original','copy'].includes(choice)) throw Error('invalid-choice');
    const check = async notes => {
      const c = await req(notes.get([a.member_id,copy.key]));
      const o = await req(notes.get([a.member_id,original.key]));
      if (!c || !o || c.pending || o.pending || c.issue !== 'copied' || c.original_id !== o.blog_id ||
          c.edit !== copy.edit || o.edit !== original.edit || c.version !== copy.version || o.version !== original.version ||
          c.member_id !== copy.member_id || o.member_id !== original.member_id) throw Error('conflict-changed');
      return {c,o};
    };
    const run = async () => {
      let ack;
      if (choice === 'copy') {
        if (await who() !== a.member_id) { await lock(a); throw Error('account-changed'); }
        const ops = await transaction('readwrite', async ({notes}) => {
          const {c,o} = await check(notes);
          if (c.decision?.from !== c.edit || c.decision?.to !== o.edit) {
            c.decision = {from:c.edit,to:o.edit,backup:uuid(),replace:uuid()};
            notes.put(c);
          }
          const backup = operation({...o,blog_title:'原版备份 · '+(o.blog_title || '')},'create').op;
          const replace = operation({...o,blog_content:c.blog_content},'update').op;
          return {backup:{...backup,op_id:c.decision.backup},replace:{...replace,op_id:c.decision.replace}};
        },a);
        const receipt = await push(ops.backup);
        if (receipt.blog_id === original.blog_id || receipt.blog_id === copy.blog_id) throw Error('invalid-backup');
        await transaction('readonly', ({notes}) => check(notes),a);
        ack = await push(ops.replace);
      }
      return transaction('readwrite', async ({notes}) => {
        const {c,o} = await check(notes);
        if (ack) {
          Object.assign(o,{blog_content:c.blog_content,version:ack.version,edit:uuid(),time:Date.now()});
          notes.put(o);
        }
        delete c.issue;
        delete c.original_id;
        delete c.decision;
        notes.put(c);
        return choice === 'both' ? c : o;
      },a);
    };
    try {
      const row = await (navigator.locks ? navigator.locks.request('bookstark-note-sync',run) : run());
      notify('updated');
      return row;
    } finally {
      if (choice === 'copy') schedule(25);
    }
  }

  async function sendOne(a, item) {
    const id = [a.member_id,item.key];
    const op = item.op;
    let ack;
    try {
      ack = await push(op);
    } catch (error) {
      const copy = error.status === 409 && error.reason === 'version_conflict' && op.kind === 'update';
      if (!copy && ![400,403,404,409,413,422].includes(error.status)) throw error;
      if (error.csrf || error.reason === 'member_mismatch') throw error;
      await transaction('readwrite', async ({outbox,notes}) => {
        if ((await req(outbox.get(id)))?.op.op_id !== op.op_id) return;
        const row = await req(notes.get(id));
        const remote = error.current;
        if (copy && !item.merged && typeof item.base === 'string' && remote?.blog_id === row.blog_id &&
            Number.isSafeInteger(remote.version) && remote.version >= 0 && typeof remote.blog_content === 'string') {
          const merged = host.BookStarkMerge?.mergeMarkdown(item.base,row.blog_content,remote.blog_content);
          if (merged?.ok && merged.content.trim() && new TextEncoder().encode(merged.content).length <= 500000) {
            Object.assign(row,{blog_content:merged.content, version:remote.version, edit:uuid(), pending:merged.content !== remote.blog_content});
            notes.put(row);
            if (row.pending) outbox.put({...operation(row,'update'), merged:true, base:remote.blog_content});
            else outbox.delete(id);
            return;
          }
        }
        row.issue = copy ? 'conflict_copy' : 'blocked';
        notes.put(row);
        if (copy) outbox.put(operation(row,'conflict_copy'));
        else outbox.put({...item,blocked:true});
      }, a);
      return;
    }
    await transaction('readwrite', async ({notes,outbox,meta}) => {
      if ((await req(outbox.get(id)))?.op.op_id !== op.op_id) return;
      const row = await req(notes.get(id));
      const duplicate = await req(notes.index('byRemote').get([a.member_id,ack.blog_id]));
      if (duplicate && duplicate.key !== row.key) {
        if (duplicate.pending || duplicate.version > ack.version) throw Error('newer-copy-exists');
        notes.delete([a.member_id,duplicate.key]);
      }
      Object.assign(row, {blog_id:ack.blog_id,version:ack.version,pending:row.blog_content !== op.blog_content});
      if (op.kind === 'conflict_copy') {
        row.issue = 'copied';
        row.original_id = op.blog_id;
        // Revisit skipped remote revisions without trusting conflict response data.
        meta.put(0,['cursor',a.member_id]);
      }
      notes.put(row);
      if (row.pending) outbox.put({...operation(row,'update'),base:op.blog_content});
      else outbox.delete(id);
    }, a);
  }

  async function pull(a) {
    const owner = a.member_id;
    const key = ['cursor',owner];
    for (let i=0; i<16; i++) {
      const after = await transaction('readonly', async ({meta}) => {
        if (await req(meta.get(['disabled',owner]))) throw Error('retention-disabled');
        return req(meta.get(key));
      }, a) || 0;
      const query = new URLSearchParams({member_id:owner, after, limit:30});
      const data = (await json(api+'notes/pull?'+query)).data;
      if (data?.member_id !== owner || !Number.isSafeInteger(data.cursor) || data.cursor < after ||
          typeof data.has_more !== 'boolean' || !Array.isArray(data.notes) || !Array.isArray(data.removed) ||
          !data.removed.every(valid) || (data.has_more && data.cursor === after)) throw Error('invalid-pull');
      await transaction('readwrite', async ({meta,notes}) => {
        if (await req(meta.get(['disabled',owner]))) throw Error('retention-disabled');
        if ((await req(meta.get(key)) || 0) !== after) return;
        for (const id of data.removed) {
          const row = await req(notes.index('byRemote').get([owner,id]));
          if (row && !row.pending) notes.delete([owner,row.key]);
        }
        for (const remote of data.notes) {
          if (!valid(remote.blog_id) || !Number.isSafeInteger(remote.version) || remote.version < 0 || typeof remote.blog_content !== 'string') throw Error('invalid-note');
          const row = await req(notes.index('byRemote').get([owner,remote.blog_id]));
          if (row?.pending || row?.version >= remote.version) continue;
          notes.put({...remote, issue:row?.issue, original_id:row?.original_id, member_id:owner, key:row?.key || uuid(), edit:uuid(), time:Date.parse(remote.modify_time) || 0});
        }
        meta.put(data.cursor,key);
        meta.put(!!data.has_more,['partial',owner]);
      }, a);
      notify('updated');
      if (!data.has_more) return;
    }
    schedule(500);
  }

  function schedule(ms) {
    if (!page || stopped) return;
    clearTimeout(timer);
    timer = setTimeout(() => sync().catch(() => {}), ms);
  }
  async function replicate() {
    const a = account;
    if (!a || stopped) return;
    const run = async () => {
      try {
        if (await transaction('readonly', ({meta}) => req(meta.get(['disabled',a.member_id])),a)) {
          notify('disabled',false);
          return {state:'disabled'};
        }
        if (page && navigator.onLine === false) { notify('retry',false); schedule(12000); return; }
        notify('syncing',false);
        if (await who() !== a.member_id) {
          await lock(a);
          return;
        }
        await transaction('readwrite', ({meta}) => meta.delete(['auth',a.member_id]), a);
        for (let i=0; i<32; i++) {
          const pending = await transaction('readonly', ({outbox}) => req(outbox.index('byMember').getAll(a.member_id)), a);
          const item = pending.find(r => !r.blocked);
          if (!item) break;
          await sendOne(a,item);
        }
        await pull(a);
        attempts = 0;
        const left = await transaction('readonly', ({outbox}) => req(outbox.index('byMember').getAll(a.member_id)), a);
        if (left.some(r => !r.blocked)) schedule(500);
        notify(left.some(r => r.blocked) ? 'conflict' : left.length ? 'pending' : 'synced');
        if (!page && left.some(r => !r.blocked)) throw Error('pending');
      } catch (err) {
        if (err.message === 'retention-disabled') { notify('disabled',false); return {state:'disabled'}; }
        if (err.status === 401) {
          // An expired server session is not an explicit local logout. Nothing
          // leaves this device until the same owner's session is verified again.
          await transaction('readwrite', ({meta}) => meta.put(true,['auth',a.member_id]), a);
          clearTimeout(timer);
          notify('auth');
          return {state:'auth'};
        }
        if (err.reason === 'member_mismatch') {
          await lock(a);
          return;
        }
        if (err.message === 'account-changed') { stop(); return; }
        notify('retry',false);
        schedule(Math.min(60000, 1500 * 2 ** Math.min(6, attempts++)) + Math.random()*500);
        if (!page) throw err;
        return {state:'retry'};
      }
    };
    return navigator.locks ? navigator.locks.request('bookstark-note-sync',run) : run();
  }
  function sync() {
    if (!running) running = replicate().finally(() => { running = null; });
    return running;
  }
  async function init() {
    const old = await active();
    if (!page) stopped = false;
    if (valid(expected)) {
      // Server-rendered private pages are network-only. Never trust a pathname,
      // a last-used name, a cookie value or a caller-provided URL parameter.
      account = await transaction('readwrite', ({current,meta}) => {
        if (old?.epoch !== current?.epoch) return null;
        if (current?.member_id === expected) return current;
        const next = {member_id:expected, epoch:uuid()};
        meta.put(next,'active');
        return next;
      });
      notify('account');
    } else if (shell || !page) account = valid(old?.member_id) ? old : null;
    if (page && account && !stopped) sync().catch(() => {});
    return account?.member_id || 0;
  }
  host.BookStarkLocal = {read, note, save, resolveConflict, setRetention, exportPending, sync, lock, active, ready:page ? init() : Promise.resolve()};
  if (!page) {
    host.BookStarkLocal.previewOwner = previewOwner;
    host.addEventListener('sync', e => {
      if (e.tag === 'bookstark-notes') e.waitUntil(init().then(sync));
    });
  } else {
    host.BookStarkLocal.ready.catch(() => notify('error',false));
    host.addEventListener('online', () => schedule(50));
    host.addEventListener('pageshow', e => { if (e.persisted) schedule(0); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') schedule(0);
    });
  }
})(globalThis);
