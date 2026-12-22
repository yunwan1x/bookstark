// Only the top-level runtime handles remote credentials and cross-origin requests.
(() => {
  'use strict';
  const { ask, context, hash, references } = BookStarkTransfer;
  const digest = (s) => hash(new TextEncoder().encode(s));
  const clean = (n) => {
    if (n == null) return null;
    if (typeof n.content !== 'string' || n.content.length > 5000000) throw Error('速记格式不正确');
    return {
      content: n.content,
      pinned: !!n.pinned,
      archived: !!n.archived,
      createdAt: Number(n.createdAt) || 0,
      updatedAt: Number(n.updatedAt) || 0,
    };
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function combine(a, b) {
    return {
      ...a,
      pinned: a.pinned || b.pinned,
      archived: a.archived && b.archived,
      createdAt: Math.min(a.createdAt, b.createdAt),
      updatedAt: Math.max(a.updatedAt, b.updatedAt),
    };
  }
  // Only compare final, non-conflicting values. Exact string keys preserve
  // whitespace, Markdown, tags and attachment digests. Both sites pick the same ID.
  function collapse(plan) {
    const seen = new Map();
    const removed = new Set();
    for (const [id, note] of plan) {
      if (!note) continue;
      const prior = seen.get(note.content);
      if (prior === undefined) {
        seen.set(note.content, id);
        continue;
      }
      const keep = prior < id ? prior : id;
      plan.set(keep, combine(plan.get(prior), note));
      const duplicate = keep === id ? prior : id;
      plan.set(duplicate, null);
      seen.set(note.content, keep);
      removed.add(duplicate);
    }
    return removed;
  }
  function merge(old, a, b) {
    if (same(a, b)) return a;
    if (!old && a && b && a.content === b.content) return combine(a, b);
    if (old === undefined) return undefined;
    if (same(a, old)) return b;
    if (same(b, old)) return a;
    if (!a || !b || !old) return undefined;
    const pick = (x, y, z) => (y === z || z === x ? y : y === x ? z : undefined);
    let content = pick(old.content, a.content, b.content);
    if (content === undefined) {
      if ([old, a, b].some((n) => /^\s*(?:```|~~~|.*\|)/m.test(n.content))) return undefined;
      const [x, y, z] = [old, a, b].map((n) => n.content.split('\n'));
      if (x.length !== y.length || x.length !== z.length) return undefined;
      const lines = x.map((line, i) => pick(line, y[i], z[i]));
      if (lines.includes(undefined)) return undefined;
      content = lines.join('\n');
    }
    return {
      ...a,
      content,
      pinned: pick(old.pinned, a.pinned, b.pinned),
      archived: pick(old.archived, a.archived, b.archived),
      updatedAt: Math.max(a.updatedAt, b.updatedAt),
      createdAt: Math.min(a.createdAt, b.createdAt),
    };
  }
  const safeOrigin = (url) =>
    url.protocol === 'https:' ||
    (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname));
  const modes = ['manual', 'open', '15', '60'];
  const settings = async (meta, op, binding) => {
    const response = await fetchWithCurrentCSRF('/api/tool-installs/' + meta.id + '/note-sync', {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'X-BookStark-Offline-Member': String(context(meta).member),
        'X-BookStark-Offline-Policy': 'reject',
      },
      body: JSON.stringify({
        op,
        revision: meta.revision,
        instance: meta.instance,
        binding: JSON.stringify(binding),
      }),
    });
    if (!response.ok) throw Error('无法读取同步配置，请检查登录状态和宿主版本');
    return response.json();
  };
  const RETRY_DELAYS = [600, 1800];
  const RETRY_STATUS = new Set([408, 429, 500, 502, 503, 504]);
  const isRetryableRemote = (query, key) =>
    Boolean(key) || (query && ['info', 'changes', 'missing'].includes(query.op));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function remote(binding, query, key, bytes) {
    const retryable = isRetryableRemote(query, key);
    for (let attempt = 0; ; attempt++) {
      let response;
      try {
        response = await fetch(binding.origin + '/api/note-sync' + (key ? '/images/' + key : ''), {
          method: key ? (bytes ? 'PUT' : 'GET') : 'POST',
          credentials: 'omit',
          redirect: 'error',
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
          signal: AbortSignal.timeout(60000),
          headers: {
            Authorization: 'Bearer ' + binding.token,
            'Content-Type': key ? 'application/octet-stream' : 'application/json',
          },
          body: key ? bytes : JSON.stringify(query),
        });
      } catch (err) {
        if (
          retryable &&
          attempt < RETRY_DELAYS.length &&
          (typeof navigator === 'undefined' || navigator.onLine !== false) &&
          (err instanceof TypeError || err?.name === 'TypeError' || err?.name === 'TimeoutError' || err?.name === 'AbortError')
        ) {
          await wait(RETRY_DELAYS[attempt]);
          continue;
        }
        throw err;
      }
      if (retryable && attempt < RETRY_DELAYS.length && RETRY_STATUS.has(response.status)) {
        await wait(RETRY_DELAYS[attempt]);
        continue;
      }
      if (response.status === 401) throw Error('远端令牌无效或已撤销，请重新绑定');
      if (response.status === 409) throw Error('同步期间有新修改，请重试');
      if (response.status === 413) throw Error('数据超出限制，请检查远端剩余空间');
      if (!response.ok) throw Error('远端请求失败（' + response.status + '），请检查地址、图片和版本');
      return key && !bytes ? response.arrayBuffer() : response.json();
    }
  }
  // Include the issuing origin in the copied token so a mistyped address never receives it.
  const stamp = async (origin) => (await digest(origin)).slice(0, 24);
  async function connect(meta) {
    const entry = await ask(
      '绑定远端随记',
      '在另一站的「数据与备份」生成令牌。绑定后可双向读写已保存的速记和图片。仅连接可信站点。',
      ['验证并绑定'],
      '',
      { token: true },
    );
    if (!entry.choice) return;
    let url;
    try {
      url = new URL(entry.value);
    } catch {
      throw Error('请输入远端 HTTPS 地址');
    }
    if (
      !safeOrigin(url) ||
      url.username ||
      url.password ||
      url.origin === location.origin ||
      !/^\/(tools\/run\/\d+)?$/.test(url.pathname)
    )
      throw Error('请输入另一站的 HTTPS 地址或随记运行地址');
    const [token, mark, ...extra] = entry.token.split('.');
    if (extra.length || !/^bsn1_[a-f0-9]{64}$/.test(token) || mark !== (await stamp(url.origin)))
      throw Error('令牌与站点地址不匹配');
    const binding = { origin: url.origin, token, mode: 'manual' };
    const info = await remote(binding, { op: 'info' });
    if (
      !/^[a-f0-9]{64}$/.test(info.peer) ||
      (url.pathname !== '/' && url.pathname !== '/tools/run/' + info.tool)
    )
      throw Error('远端随记工具不匹配');
    binding.peer = info.peer;
    await settings(meta, 'bind', binding);
  }

  async function localState(ctx, binding) {
    const space = 'host_' + (await digest(binding.origin + '|' + binding.peer)).slice(0, 50);
    const snap = await ctx.request({ op: 'snapshot' });
    const baseline = await ctx.request({ op: 'snapshot' }, space);
    if (
      snap.offline ||
      baseline.offline ||
      !snap.rows.some((r) => r.bucket === 'settings' && r.id === 'workspace')
    )
      throw Error('请先联网并完成本地保存');
    const notes = new Map(snap.rows.filter((r) => r.bucket === 'notes').map((r) => [r.id, r]));
    const base = new Map(baseline.rows.filter((r) => r.bucket === 'base').map((r) => [r.id, r]));
    const cursor = baseline.rows.find((r) => r.bucket === 'sync' && r.id === 'cursor');
    const values = new Map(),
      images = new Set();
    let pending = 0;
    for (const [id, r] of notes) {
      const value = clean(r.value?.item);
      values.set(id, value);
      if (value) for (const k of references(value.content)) images.add(k);
      if (!same(base.get(id)?.value.note ?? null, value)) pending++;
    }
    return { space, snap, notes, base, cursor, values, images, pending };
  }
  async function backup(ctx, snap) {
    const current = snap.rows.filter((r) => r.value);
    const data = JSON.stringify({
      ...current.find((r) => r.bucket === 'settings' && r.id === 'workspace').value,
      ...Object.fromEntries(
        ['links', 'notes', 'trash'].map((bucket) => [
          bucket,
          current
            .filter((r) => r.bucket === bucket)
            .sort((a, b) => a.value.rank - b.value.rank)
            .map((r) => r.value.item),
        ]),
      ),
      snapshotTime: Date.now(),
    });
    const saved = await ctx.file(
      'PUT',
      'backups/before-sync-' + Date.now() + '.json',
      new TextEncoder().encode(data).buffer,
    );
    if (saved?.offlineQueued) throw Error('同步前快照未保存');
  }
  async function synchronize(ctx, binding, local, resolve) {
    const { space, snap, notes, base, cursor, values, images } = local;
    let after = cursor?.value.after || 0;
    const changes = new Map();
    for (;;) {
      const page = await remote(binding, { op: 'changes', after });
      if (!Array.isArray(page.rows) || (page.more && !page.rows.length)) throw Error('无效的远端响应');
      for (const r of page.rows) {
        if (
          typeof r.id !== 'string' ||
          !r.id ||
          r.id.length > 512 ||
          !Number.isSafeInteger(r.seq) ||
          r.seq <= after ||
          !Number.isSafeInteger(r.version) ||
          r.version < 1
        )
          throw Error('无效的远端记录');
        changes.set(r.id, { note: clean(r.note), version: r.version });
        after = r.seq;
      }
      if (!page.more) break;
    }
    const incoming = [],
      outgoing = [],
      history = [],
      downloads = new Set(),
      uploads = new Set();
    let conflicts = 0,
      received = 0;
    function stage(id, next) {
      const old = notes.get(id),
        previous = base.get(id);
      const peer = changes.get(id) || previous?.value;
      let version = peer?.version || 0;
      if (!same(peer?.note ?? null, next)) {
        outgoing.push({ id, version, note: next, dedup: duplicates.has(id) });
        version++;
        if (next) for (const key of references(next.content)) if (images.has(key)) uploads.add(key);
      }
      if (!same(values.get(id) ?? null, next)) {
        received++;
        const item = old?.value?.item;
        if (!next && item) {
          const trashID = crypto.randomUUID();
          incoming.push({
            bucket: 'trash',
            id: trashID,
            version: 0,
            value: {
              rank: -Date.now(),
              item: {
                id: trashID,
                item,
                kind: 'notes',
                index: 0,
                deletedAt: Date.now(),
                reason: duplicates.has(id) ? 'dedup' : undefined,
              },
            },
          });
        }
        incoming.push({
          bucket: 'notes',
          id,
          version: old?.version || 0,
          value: next ? { rank: old?.value?.rank ?? -next.createdAt, item: { ...item, ...next, id } } : null,
        });
        if (next) for (const k of references(next.content)) if (!images.has(k)) downloads.add(k);
      }
      if (!same(previous?.value.note, next) || previous?.value.version !== version)
        history.push({ bucket: 'base', id, version: previous?.version || 0, value: { note: next, version } });
    }
    const plan = new Map();
    for (const id of new Set([...changes.keys(), ...values.keys()])) {
      const a = values.get(id),
        old = base.get(id)?.value.note;
      const b = changes.has(id) ? changes.get(id).note : old;
      if ((a === undefined && !b) || (b === undefined && !a)) continue;
      let next = a === undefined ? b : b === undefined ? a : merge(old, a, b);
      if (next === undefined) {
        if (!resolve) {
          conflicts++;
          continue;
        }
        const both = !!(a && b);
        const decision = await ask(
          '冲突中心 · 两端都修改了速记',
          '本站\n' + (a?.content ?? '已删除') + '\n\n远端\n' + (b?.content ?? '已删除'),
          both ? ['保留两份', '采用本站', '采用远端'] : ['保留修改', '移入回收站'],
        );
        if (!decision.choice) {
          conflicts++;
          continue;
        }
        if (both && decision.choice === 1) {
          const copy = 'copy-' + (await digest(JSON.stringify([id, b])));
          if (!values.has(copy) && !changes.has(copy) && !base.has(copy)) plan.set(copy, b);
        }
        next = both ? (decision.choice === 3 ? b : a) : decision.choice === 1 ? a || b : null;
      }
      plan.set(id, next);
    }
    const duplicates = collapse(plan);
    for (const [id, next] of plan) stage(id, next);
    if (incoming.length) await backup(ctx, snap);
    for (const key of downloads) {
      const bytes = await remote(binding, null, key);
      if (bytes.byteLength > 16 * 1024 * 1024 || (await hash(bytes)) !== key) throw Error('远端图片校验失败');
      if ((await ctx.image('PUT', key, bytes))?.offlineQueued) throw Error('图片未传完');
    }
    const keys = [...uploads];
    for (let i = 0; i < keys.length; i += 500) {
      const missing = await remote(binding, { op: 'missing', images: keys.slice(i, i + 500) });
      for (const key of missing) {
        if (!uploads.delete(key)) throw Error('远端请求了无关图片');
        const bytes = await ctx.image('GET', key);
        if ((await hash(bytes)) !== key) throw Error('本地图片校验失败');
        await remote(binding, null, key, bytes);
      }
    }
    if (outgoing.length) await remote(binding, { op: 'apply', rows: outgoing });
    if (incoming.length) await ctx.request({ op: 'batch', rows: incoming });
    // Do not skip unresolved peer edits. Replaying the same delta is safe
    // because successful rows get a new common baseline in this transaction.
    const state = {
      after: conflicts ? cursor?.value.after || 0 : after,
      last: Date.now(),
      conflicts,
      duplicates: duplicates.size,
      sent: outgoing.length,
      received,
    };
    history.push({ bucket: 'sync', id: 'cursor', version: cursor?.version || 0, value: state });
    await ctx.request({ op: 'batch', rows: history }, space);
    return state;
  }
  const running = new Set();
  async function run(meta, action, mode) {
    const ctx = context(meta);
    if (running.has(meta.instance)) throw Error('同步正在进行中');
    running.add(meta.instance);
    try {
      if (action === 'issue') {
        if (
          (
            await ask(
              '生成本站随记令牌',
              '持有令牌的设备可读写本站全部速记与关联图片。新令牌会立即替换旧令牌。',
              ['生成令牌'],
            )
          ).choice
        ) {
          const result = await settings(meta, 'issue');
          const value = result.token + '.' + (await stamp(location.origin));
          const reply = await ask(
            '本站随记令牌',
            location.origin + '\n请在另一站绑定。令牌只展示一次，点击输入框可全选。',
            ['复制令牌'],
            value,
            { readOnly: true },
          );
          if (reply.choice) {
            try {
              await navigator.clipboard.writeText(value);
            } catch {
              await ask('请手动复制令牌', '点击输入框全选后复制。', ['完成'], value, { readOnly: true });
            }
          }
        }
      } else if (action === 'bind') await connect(meta);
      else if (action === 'revoke' || action === 'unbind') {
        const revoke = action === 'revoke';
        if (
          (
            await ask(
              revoke ? '撤销本站令牌？' : '解除远端绑定？',
              revoke ? '使用该令牌的站点将无法继续同步。' : '将停止自动同步，两端速记都会保留。',
              ['确认'],
            )
          ).choice
        )
          await settings(meta, action);
      }
      const config = await settings(meta, 'read');
      const status = { granted: !!config.granted };
      if (!config.binding) return status;
      const binding = JSON.parse(config.binding);
      if (action === 'mode' && modes.includes(mode)) {
        binding.mode = mode;
        await settings(meta, 'bind', binding);
      }
      const info = { ...status, origin: binding.origin, mode: binding.mode };
      if (action === 'init') return info;
      const local = await localState(ctx, binding);
      if (!['sync', 'resolve', 'auto'].includes(action) || (action === 'auto' && binding.mode === 'manual'))
        return { ...info, ...local.cursor?.value, pending: local.pending };
      const result = await synchronize(ctx, binding, local, action === 'resolve');
      return { ...info, ...result, pending: result.conflicts, completed: true };
    } catch (e) {
      if (e instanceof TypeError || e.name === 'TimeoutError') throw Error('连接失败，请检查网络和远端地址');
      throw e;
    } finally {
      running.delete(meta.instance);
    }
  }
  window.BookStarkSync = { run, merge, collapse, remote };
})();
