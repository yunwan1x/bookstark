// Private resource replicas. Loading this file does not touch storage or the network.
// open(name, domain, owner) binds ONE live view to BookStarkLocal's login epoch.
// read() is local only. sync({pages:1}) prewarms; sync() resumes the whole stream.
(function (host) {
  'use strict';
  const database = 'bookstark-resources-v1';
  const uuid = () => host.crypto.randomUUID();
  const positive = x => Number.isSafeInteger(x) && x > 0;
  const check = (ok, why) => { if (!ok) throw Error(why); };
  const req = request => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  function connect() {
    const request = host.indexedDB.open(database, 2);
    request.onupgradeneeded = event => {
      const db = request.result;
      if (event.oldVersion < 1) {
        db.createObjectStore('streams');
        for (const table of ['entities','outbox']) {
          const store = db.createObjectStore(table, {keyPath:['resource','member_id','key']});
          store.createIndex('scope', ['resource','member_id']);
          // Local creations have NO remoteId until an authenticated receipt arrives.
          if (table === 'entities') store.createIndex('remote', ['resource','member_id','remoteId'], {unique:true});
        }
      }
      // v2 is an index-only upgrade: never rebuild or migrate private payloads.
      if (event.oldVersion < 2) request.transaction.objectStore('outbox')
        .createIndex('byBlock', ['resource','member_id','blocked']);
    };
    return req(request);
  }

  async function open(resource, domain, owner, options = {}) {
    check(resource === 'tasks' || resource === 'bookmarks', 'resource-name');
    check(['pull','prepare','receipt','resolve'].every(k => typeof domain?.[k] === 'function'), 'resource-domain');
    check(positive(owner?.member_id) && typeof owner.epoch === 'string' && owner.epoch.trim(), 'account-changed');
    const who = Object.freeze({member_id:owner.member_id, epoch:owner.epoch});
    const local = host.BookStarkLocal;
    const isTask = resource === 'tasks';
    const id = isTask ? 'task_id' : 'bookmark_id';
    const fields = isTask ? {content:'content', due_date:'due_date', set_done:'done'} :
      {title:'title', description:'description', set_pinned:'is_pinned'};
    const scope = [resource, who.member_id];
    const keyFor = key => [...scope, key];
    const path = '/api/offline/v1/' + resource + '/';
    const timeout = positive(options.timeout) ? options.timeout : 10000;
    const listeners = new Set();
    let db, channel, closed = false, running, timer, controller, failures = 0, status = 'idle';
    let changedDuringSync = false;

    async function fence() {
      const current = !closed && await local.active();
      if (closed || current?.member_id !== who.member_id || current?.epoch !== who.epoch) {
        close();
        throw Error('account-changed');
      }
    }
    // Do not await network/other databases in work. A successful request is not
    // a successful commit (e.g. quota failure while applying the second write).
    async function transaction(mode, work) {
      await fence();
      const tx = db.transaction(['entities','outbox','streams'], mode);
      const done = new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error || Error('resource-aborted'));
      });
      try {
        const result = await work(tx.objectStore('entities'), tx.objectStore('outbox'), tx.objectStore('streams'));
        await done;
        await fence();
        return result;
      } catch (e) {
        try { tx.abort(); } catch (_) {}
        await done.catch(() => {});
        throw e;
      }
    }
    function notify(broadcast = false) {
      if (closed) return;
      if (broadcast) channel?.postMessage('changed');
      // Subscribers re-read locally under their own epoch fence. No data or
      // credentials are copied to a channel, a new login or localStorage.
      for (const fn of listeners) {
        try { fn(); } catch (_) {}
      }
    }
    function close() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      controller?.abort();
      listeners.clear();
      channel?.close();
      db?.close();
      host.removeEventListener?.('online', wake);
      host.removeEventListener?.('pageshow', restore);
      host.document?.removeEventListener('visibilitychange', visible);
    }
    function schedule(delay) {
      if (closed) return;
      clearTimeout(timer);
      timer = setTimeout(() => sync().catch(() => {}), delay);
    }
    function onWrite() {
      // A local commit can land while a previous sync is reading its last
      // queue snapshot. Don't lose the wakeup or bypass a network backoff.
      if (running) changedDuringSync = true;
      else schedule(120);
      notify(true);
    }
    function wake() { schedule(100); }
    function restore(event) { if (event.persisted) wake(); }
    function visible() { if (host.document.visibilityState === 'visible') wake(); }

    function view(row) {
      check(row.member_id === who.member_id && row.value.member_id === who.member_id &&
        (!row.current || row.current.member_id === who.member_id), 'resource-owner');
      return {...row.value, ...who, key:row.key, revision:row.revision, pending:!!row.pending,
        blocked:row.blocked || '', current:row.current ? {...row.current, ...who} : null};
    }
    // The status center must not deserialize task/URL bodies or the outbox.
    async function summary() {
      const result = await transaction('readonly', async (_, outbox, streams) => {
        // Unblocked records omit blocked or carry ''. All reasons are nonempty strings.
        const reasons = host.IDBKeyRange.bound(keyFor(''), keyFor([]), true, true);
        const [pending, blocked, stream] = await Promise.all([
          req(outbox.index('scope').count(scope)),
          req(outbox.index('byBlock').count(reasons)),
          req(streams.get(scope))
        ]);
        return {resource, ...who, pending, blocked, prepared:!!stream?.complete};
      });
      return {...result, status};
    }
    async function read() {
      const state = await transaction('readonly', async (entities, _, streams) => {
        const rows = (await req(entities.index('scope').getAll(scope))).map(view);
        const stream = await req(streams.get(scope));
        rows.sort((a,b) => Date.parse(b.modify_time) - Date.parse(a.modify_time));
        return {rows, pending:rows.filter(r => r.pending).length, blocked:rows.filter(r => r.blocked).length,
          prepared:!!stream?.complete, ...who};
      });
      return {...state, status};
    }
    async function editing(entities, base) {
      check(base?.member_id === who.member_id && base.epoch === who.epoch &&
        typeof base.key === 'string', 'resource-changed');
      const row = await req(entities.get(keyFor(base.key)));
      check(row && row.revision === base.revision, 'resource-changed');
      return row;
    }
    function changed(row) {
      row.revision = uuid();
      return row;
    }
    function projected(entry) {
      const {op, base} = entry;
      const now = new Date().toISOString();
      if (base) return {...base, [fields[op.kind]]:op[fields[op.kind]], modify_time:now};
      const item = isTask ? {content:op.content, due_date:op.due_date, done:op.done, complete_time:null} :
        {title:op.title, description:op.description || '', url:op.url, is_pinned:!!op.is_pinned, labels:[]};
      return {...who, ...item, [id]:0, version:0, create_time:now, modify_time:now};
    }
    function overlay(item, tail) {
      const value = {...item};
      for (const change of tail) value[fields[change.kind]] = change.value;
      return value;
    }
    // One immutable operation, plus at most one later assignment per field.
    // Never edit a wire payload in place: a timeout can be a lost success.
    async function save(input, base) {
      return saveFields([input], base);
    }
    // A single form can change two fields. Validate and commit both (and their
    // outbox positions) in ONE transaction, with no network between assignments.
    async function saveFields(inputs, base) {
      check(Array.isArray(inputs) && inputs.length > 0 && inputs.length <= 3 &&
        new Set(inputs.map(i => i.kind)).size === inputs.length &&
        (inputs.length === 1 || !inputs.some(i => i.kind === 'create')), 'resource-input');
      const saved = await transaction('readwrite', async (entities, outbox) => {
        let latest = base;
        for (const input of inputs) latest = await assign(entities, outbox, input, latest);
        return latest;
      });
      onWrite();
      return saved;
    }
    async function assign(entities, outbox, input, base) {
        const create = input?.kind === 'create';
        check(create ? !base : !!base && Object.prototype.hasOwnProperty.call(fields, input?.kind), 'resource-input');
        const row = create ? {resource, ...who, key:uuid()} : await editing(entities, base);
        check(!row.blocked, 'resource-blocked');
        const job = !create && await req(outbox.get(keyFor(row.key)));
        check(!!row.pending === !!job, 'resource-outbox');
        const op = {...input, op_id:uuid()};
        if (job) {
          // Validate the local intent only. A creation awaiting its first ID
          // can be edited too; the placeholder never enters the outbox/wire.
          const field = fields[input.kind];
          const reference = {...row.value, ...who, [id]:row.remoteId || 1, version:row.value.version || 1};
          const value = domain.prepare(who, op, reference).op[field];
          const prior = job.tail.find(c => c.kind === op.kind);
          if (prior) prior.value = value;
          else job.tail.push({kind:op.kind, previous:row.value[field], value});
          row.value = {...row.value, [field]:value, modify_time:new Date().toISOString()};
          outbox.put(job);
        } else {
          const entry = domain.prepare(who, op, create ? null : {...row.value, ...who});
          row.value = projected(entry);
          row.pending = true;
          outbox.add({resource, ...who, key:row.key, entry, tail:[]});
        }
        entities.put(changed(row));
        return view(row);
    }

    // Stale tabs may not act on a newer conflict. Only explicit user choice
    // can replace a competing field; a missing item is never silently recreated.
    async function resolve(base, choice) {
      await transaction('readwrite', async (entities, outbox) => {
        const row = await editing(entities, base);
        const key = keyFor(row.key);
        const job = await req(outbox.get(key));
        check(row.blocked && job?.blocked && (choice === 'local' || choice === 'server'), 'resource-choice');
        if (choice === 'server') {
          outbox.delete(key);
          if (!row.current) entities.delete(key);
          else entities.put(clean(row.current, row.key));
        } else {
          check(row.blocked === 'version_conflict' && row.current, 'resource-choice');
          const kind = job.entry.op.kind, field = fields[kind];
          const input = {op_id:uuid(), kind, [field]:row.value[field]};
          job.entry = domain.prepare(who, input, {...row.current, ...who});
          job.epoch = who.epoch;
          job.tail = job.tail.filter(c => c.kind !== kind);
          job.blocked = row.blocked = '';
          row.value = overlay(projected(job.entry), job.tail);
          row.current = null;
          outbox.put(job);
          entities.put(changed(row));
        }
      });
      onWrite();
    }
    function clean(value, key = uuid()) {
      return changed({resource, ...who, key, value, remoteId:value[id]});
    }

    async function request(route, op, token) {
      await fence();
      const headers = {'X-BookStark-Offline-Member':String(who.member_id), 'X-BookStark-Offline-Policy':'reject'};
      const init = {cache:'no-store', credentials:'same-origin', redirect:'error', mode:'same-origin', headers};
      if (op) {
        check(op.member_id === who.member_id, 'resource-owner');
        headers['Content-Type'] = 'application/json';
        headers['X-CSRF-Token'] = token;
        init.method = 'POST';
        init.body = JSON.stringify(op);
      }
      controller = new AbortController();
      init.signal = controller.signal;
      const stop = setTimeout(() => controller.abort(), timeout);
      try {
        // All routes are private constants; ignore <base href> and disallow redirects.
        const response = await host.fetch(new URL(route, host.location.origin).href, init);
        const body = await response.json().catch(() => null);
        await fence();
        if (response.status === 200 && body?.code === 0) return body;
        if (op && body?.code === response.status && (
            (response.status === 409 && ['version_conflict','duplicate_url','op_id_reused'].includes(body.reason)) ||
            (response.status === 404 && body.reason === 'not_available') ||
            (response.status === 422 && body.reason === (isTask ? 'invalid_task' : 'invalid_bookmark')))) return body;
        if (response.status === 403 && body?.reason === 'member_mismatch') throw Error('wrong-account');
        if (response.status === 401 || response.status === 403) throw Error(body?.csrf_error ? 'csrf' : 'auth');
        if (response.status >= 400 && response.status < 500 && ![408,425,429].includes(response.status)) throw Error('permanent');
        throw Error('temporary');
      } finally { clearTimeout(stop); controller = null; }
    }
    async function push(op) {
      for (let i=0; ; i++) {
        const token = (await request('/api/csrf-token?_=' + Date.now())).csrf_token;
        check(typeof token === 'string' && token, 'csrf');
        try { return await request(path + 'push', op, token); }
        catch (e) { if (i !== 0 || e.message !== 'csrf') throw e; }
      }
    }
    // Only reached after /session verifies THIS account. A new login may replay
    // this owner's already-bound payloads, never unknown/legacy/other-owner rows.
    function verified(job) {
      const {entry} = job;
      check(job.member_id === who.member_id && job.resource === resource && job.epoch && entry.epoch === job.epoch &&
        entry.member_id === who.member_id && entry.op.member_id === who.member_id && typeof entry.rebased === 'boolean' &&
        (entry.base === null || (entry.base.member_id === who.member_id && entry.base.epoch === entry.epoch)), 'resource-owner');
      const canonical = domain.prepare(who, entry.op, entry.base && {...entry.base, ...who});
      check(Object.keys(canonical.op).length === Object.keys(entry.op).length &&
        Object.keys(canonical.op).every(k => canonical.op[k] === entry.op[k]), 'resource-op');
      return {...canonical, rebased:entry.rebased};
    }
    function settle(row, job, result) {
      let value = result;
      if (row.seen?.version >= value.version) {
        check(row.seen.member_id === who.member_id, 'resource-owner');
        value = {...row.seen, ...who};
      }
      delete row.seen;
      row.remoteId = value[id];
      while (job.tail.length) {
        const {kind, previous, value:desired} = job.tail.shift();
        const field = fields[kind];
        if (desired === value[field]) continue;
        job.epoch = who.epoch;
        job.entry = domain.prepare(who, {kind, op_id:uuid(), [field]:desired}, value);
        row.value = overlay(projected(job.entry), job.tail);
        if (value[field] !== previous) {
          row.current = value;
          row.blocked = job.blocked = 'version_conflict';
        }
        return;
      }
      row.pending = false;
      row.value = value;
    }
    async function send(job) {
      const entry = verified(job);
      const body = await push(entry.op);
      let result, blocked = '';
      if (body.code === 0) {
        const ack = domain.receipt(who, entry, body.data);
        result = {...projected(entry), [id]:ack[id], version:ack.version};
      } else if (body.reason === 'version_conflict') {
        result = domain.resolve(who, entry, body, uuid());
      } else {
        blocked = body.reason === 'not_available' ? 'removed' : body.reason === 'duplicate_url' ? 'duplicate_url' : 'invalid';
      }
      await transaction('readwrite', async (entities, outbox) => {
        const key = keyFor(job.key);
        const latest = await req(outbox.get(key));
        // A concurrent tab may already have processed the same idempotent ACK.
        if (!latest || latest.blocked || latest.entry.op.op_id !== entry.op.op_id) return;
        const row = await req(entities.get(key));
        if (blocked || result.action === 'conflict') {
          latest.blocked = row.blocked = blocked || 'version_conflict';
          row.current = result?.current || (blocked === 'invalid' ? entry.base : null);
          if (row.current && row.seen?.version > row.current.version) row.current = row.seen;
          delete row.seen;
        } else if (result.action === 'retry') {
          latest.entry = result.entry;
          latest.epoch = who.epoch;
          row.value = overlay(projected(result.entry), latest.tail);
        } else {
          const value = result.current || result;
          if (!row.remoteId) {
            const duplicate = await req(entities.index('remote').get(keyFor(value[id])));
            if (duplicate) {
              check(!duplicate.pending, 'resource-duplicate');
              row.seen = duplicate.value;
              entities.delete(keyFor(duplicate.key));
            }
          }
          settle(row, latest, value);
        }
        entities.put(changed(row));
        if (row.pending) outbox.put(latest);
        else outbox.delete(key);
      });
    }
    async function pull() {
      const saved = await transaction('readonly', (_, __, streams) => req(streams.get(scope)));
      const after = saved?.cursor || 0;
      const body = await request(path + 'pull?member_id=' + who.member_id + '&after=' + after + '&limit=30');
      const page = domain.pull(who, body.data, after);
      return transaction('readwrite', async (entities, outbox, streams) => {
        const current = await req(streams.get(scope));
        if ((current?.cursor || 0) !== after) return !current.complete;
        const remote = entities.index('remote');
        for (const item of page[resource]) {
          const row = await req(remote.get(keyFor(item[id])));
          if (!row?.pending) {
            if (!row || row.value.version <= item.version) entities.put(clean(item, row?.key));
          } else if (row.blocked) {
            if (item.version >= (row.current?.version || 0)) {
              row.current = item;
              entities.put(changed(row));
            }
          } else {
            row.seen = item;
            entities.put(row);
          }
        }
        for (const removed of page.removed) {
          const row = await req(remote.get(keyFor(removed)));
          if (!row || row.value.version > page.cursor) continue;
          const key = keyFor(row.key);
          if (!row.pending) entities.delete(key);
          else {
            const job = await req(outbox.get(key));
            row.current = null;
            delete row.seen;
            job.blocked = row.blocked = 'removed';
            outbox.put(job);
            entities.put(changed(row));
          }
        }
        streams.put({cursor:page.cursor, complete:!page.has_more}, scope);
        return page.has_more;
      });
    }
    // Do not clone every queued body on every push. A large offline backlog
    // needs only the next sendable item and the presence of blocked entries.
    function queue() {
      return transaction('readonly', (_, outbox) => new Promise((resolve, reject) => {
        const cursor = outbox.index('scope').openCursor(scope);
        let blocked = false;
        cursor.onerror = () => reject(cursor.error);
        cursor.onsuccess = () => {
          const c = cursor.result;
          if (!c || !c.value.blocked) return resolve({blocked, job:c?.value});
          blocked = true;
          c.continue();
        };
      }));
    }
    async function replicate(pages) {
      await fence();
      if (host.navigator?.onLine === false) {
        status = 'offline';
        schedule(15000);
        notify();
        return {state:status};
      }
      let wrote = false;
      status = 'syncing';
      notify();
      try {
        const session = await request('/api/offline/v1/session');
        check(positive(session.data?.member_id), 'auth');
        check(session.data.member_id === who.member_id, 'wrong-account');
        // Bound each burst so huge accounts don't monopolize a tab or lock.
        for (let i=0; i<32; i++) {
          const {job} = await queue();
          if (!job) break;
          await send(job);
          wrote = true;
        }
        let more = true;
        for (let i=0; more && i<(pages || 32); i++) more = await pull();
        changedDuringSync = false;
        const left = await queue();
        failures = 0;
        const pending = !!left.job;
        if (pending || (more && !pages)) schedule(400);
        status = left.blocked ? 'conflict' : pending || more ? 'idle' : 'synced';
        notify(true);
      } catch (e) {
        await fence();
        if (e.message === 'wrong-account') {
          await local.lock(who);
          close();
          return {state:'auth'};
        }
        if (['auth','csrf'].includes(e.message)) status = 'auth';
        else if (e.message === 'permanent' || /^resource-|^task-|^bookmark-/.test(e.message)) status = 'error';
        else {
          status = 'retry';
          schedule(Math.min(60000, 1200 * 2**Math.min(failures++,6)) + Math.random()*500);
        }
        notify(wrote);
      }
      return {state:status};
    }
    function sync(options = {}) {
      if (running) return running;
      clearTimeout(timer);
      const run = () => replicate(positive(options.pages) ? options.pages : 0);
      const locks = host.navigator?.locks;
      // Browsers without Web Locks are protected by idempotent server receipts
      // plus op/cursor compare-and-set inside each commit.
      running = (locks ? locks.request(database + ':' + scope.join(':'), run) : run())
        .finally(() => {
          running = null;
          if (changedDuringSync && ['synced','conflict','idle'].includes(status)) schedule(120);
        });
      return running;
    }

    await fence();
    db = await connect();
    db.onversionchange = db.onclose = close;
    await fence();
    if (typeof host.BroadcastChannel === 'function') {
      channel = new host.BroadcastChannel(database + ':' + scope.join(':'));
      channel.onmessage = () => fence().then(() => notify()).catch(() => {});
    }
    host.addEventListener?.('online', wake);
    host.addEventListener?.('pageshow', restore);
    host.document?.addEventListener('visibilitychange', visible);
    return Object.freeze({read, summary, save, saveFields, resolve, sync, close, subscribe(fn) {
      check(!closed && typeof fn === 'function', 'resource-listener');
      listeners.add(fn);
      return () => listeners.delete(fn);
    }});
  }

  // A warm-navigation probe needs only the first key, never a private row.
  async function hasRows(resource, member) {
    const db = await connect();
    try {
      const tx = db.transaction('entities', 'readonly');
      return !!await req(tx.objectStore('entities').index('scope').getKey([resource, member]));
    } finally { db.close(); }
  }
  const api = Object.freeze({open, hasRows});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else host.BookStarkResourceStore = api;
})(globalThis);
