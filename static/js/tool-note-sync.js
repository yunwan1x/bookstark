// One consented session, between two logged-in host windows. No third-party
// cookies, server-side URL fetching or cross-origin access from the sandbox.
(() => {
  'use strict';
  const { ask, context, hash, references, attachment } = BookStarkTransfer;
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
  function merge(old, a, b) {
    if (same(a, b)) return a;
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
  const identity = (ctx) => digest(location.origin + '|' + ctx.meta.instance);
  async function session(ctx, peer) {
    if (!/^[a-f0-9]{64}$/.test(peer)) throw Error('站点标识无效');
    const space = 'host_' + peer.slice(0, 50);
    const snap = await ctx.request({ op: 'snapshot' });
    if (snap.offline || !snap.rows.some((r) => r.bucket === 'settings' && r.id === 'workspace'))
      throw Error('请先联网打开速记并完成迁移');
    const notes = new Map(snap.rows.filter((r) => r.bucket === 'notes').map((r) => [r.id, r]));
    const baseline = await ctx.request({ op: 'snapshot' }, space);
    if (baseline.offline) throw Error('有待同步写入，请稍后重试');
    const base = new Map(baseline.rows.map((r) => [r.id, r]));
    const values = new Map(),
      allowed = new Set(),
      manifest = [];
    for (const [id, r] of notes) {
      const value = clean(r.value?.item);
      values.set(id, value);
      if (value) for (const key of references(value.content)) allowed.add(key);
      manifest.push([id, await digest(JSON.stringify(value))]);
    }
    async function image(key) {
      if (!allowed.has(key)) throw Error('未关联的附件');
      const bytes = await ctx.file('GET', attachment(key));
      if ((await hash(bytes)) !== key) throw Error('附件内容损坏');
      return bytes;
    }
    async function prepare(patch, read) {
      const rows = [],
        history = [],
        missing = new Set();
      for (const [id, input] of patch) {
        if (typeof id !== 'string' || !id || id.length > 512) throw Error('记录标识无效');
        const value = clean(input),
          old = notes.get(id),
          previous = base.get(id);
        if (!same(previous?.value?.note, value))
          history.push({ bucket: 'base', id, version: previous?.version || 0, value: { note: value } });
        if (same(values.get(id), value)) continue;
        const item = old?.value?.item;
        if (!value && item) {
          const trashID = crypto.randomUUID();
          rows.push({
            bucket: 'trash',
            id: trashID,
            version: 0,
            value: {
              rank: -Date.now(),
              item: { id: trashID, item, kind: 'notes', index: 0, deletedAt: Date.now() },
            },
          });
        }
        const next = value ? { ...item, ...value, id } : null;
        rows.push({
          bucket: 'notes',
          id,
          version: old?.version || 0,
          value: next ? { rank: old?.value?.rank ?? -value.createdAt, item: next } : null,
        });
        if (value) for (const key of references(value.content)) if (!allowed.has(key)) missing.add(key);
      }
      if (rows.length) {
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
        if (saved?.offlineQueued) throw Error('快照未完成');
      }
      for (const key of missing) {
        const bytes = await read(key);
        if (
          !(bytes instanceof ArrayBuffer) ||
          bytes.byteLength > 16 * 1024 * 1024 ||
          (await hash(bytes)) !== key
        )
          throw Error('附件校验失败');
        const saved = await ctx.file('PUT', attachment(key), bytes);
        if (saved?.offlineQueued) throw Error('附件未传完');
      }
      return {
        commit: async () => {
          if (rows.length) await ctx.request({ op: 'batch', rows });
        },
        finish: async () => {
          if (history.length) await ctx.request({ op: 'batch', rows: history }, space);
        },
      };
    }
    return { values, base, manifest, image, prepare };
  }

  // Only the specifically opened window can receive this single-use port.
  async function receive(meta) {
    if (!window.opener || !location.hash.startsWith('#note-sync=')) return;
    const origin = new URL(decodeURIComponent(location.hash.slice(11)));
    if (!safeOrigin(origin)) return;
    history.replaceState(null, '', location.pathname);
    const ctx = context(meta);
    const { port1, port2 } = new MessageChannel();
    const key = await identity(ctx);
    const parent = window.opener;
    parent.postMessage({ kind: 'bookstark.notes.v1', key }, origin.origin, [port2]);
    window.opener = null;
    let local,
      prepared,
      used = false;
    port1.onmessage = async ({ data }) => {
      try {
        const { method, arg } = data;
        let result;
        if (method === 'start' && !used) {
          used = true;
          const ok = await ask(
            '允许双向同步？',
            origin.origin + ' 将读取此工具的速记和相关图片。请核对站点。写入前会再次确认。',
            ['允许对比'],
          );
          if (!ok.choice) throw Error('对方取消');
          local = await session(ctx, arg);
          result = local.manifest;
        } else if (method === 'get' && local) {
          const ids = new Set(arg);
          result = [...local.values].filter(([id]) => ids.has(id));
        } else if (method === 'file' && local) result = await local.image(arg);
        else if (method === 'prepare' && local && !prepared) {
          const patch = new Map(arg.rows);
          const changes = [...patch].filter(([id, n]) => !same(local.values.get(id), clean(n)));
          const ok = await ask(
            '确认合并速记',
            origin.origin +
              '\n本站将更新 ' +
              changes.length +
              ' 条。删除项进入回收站。\n' +
              changes
                .map(([id, n]) =>
                  n
                    ? '写入 · ' + n.content.slice(0, 65)
                    : '回收 · ' + local.values.get(id)?.content.slice(0, 65),
                )
                .join('\n'),
            ['确认同步'],
          );
          if (!ok.choice) throw Error('对方取消');
          const files = new Map(arg.files);
          prepared = await local.prepare(patch, (k) => files.get(k));
        } else if (method === 'commit' && prepared) {
          await prepared.commit();
          prepared.committed = true;
        } else if (method === 'finish' && prepared?.committed) {
          await prepared.finish();
          setTimeout(() => location.reload(), 500);
        } else throw Error('会话无效');
        port1.postMessage({ result });
      } catch (e) {
        port1.postMessage({ error: e.message });
      }
    };
  }

  function connect(url) {
    return new Promise((resolve, reject) => {
      const child = window.open(url.href, '_blank');
      if (!child) return reject(Error('请允许本站弹出窗口'));
      const stop = () => {
        clearTimeout(timer);
        window.removeEventListener('message', ready);
      };
      const timer = setTimeout(() => {
        stop();
        reject(Error('请先登录对方站点并打开一次速记'));
      }, 60000);
      function ready(e) {
        if (
          e.source !== child ||
          e.origin !== url.origin ||
          e.data?.kind !== 'bookstark.notes.v1' ||
          !e.ports[0]
        )
          return;
        stop();
        const port = e.ports[0];
        const rpc = (method, arg) =>
          new Promise((ok, fail) => {
            const timeout = setTimeout(() => fail(Error('对方未响应，请重新同步')), 120000);
            port.onmessage = ({ data }) => {
              clearTimeout(timeout);
              data.error ? fail(Error(data.error)) : ok(data.result);
            };
            port.postMessage({ method, arg });
          });
        resolve({ rpc, key: e.data.key, port });
      }
      window.addEventListener('message', ready);
    });
  }

  async function start(meta, address) {
    const ctx = context(meta);
    const url = new URL(address);
    if (!safeOrigin(url) || url.username || url.password) throw Error('请填写 HTTPS 站点地址');
    if (url.pathname === '/') url.pathname = '/tools/run/' + meta.id;
    if (!/^\/tools\/run\/\d+$/.test(url.pathname)) throw Error('请输入站点地址或速记工具运行地址');
    const ok = await ask(
      '连接另一个 BookStark',
      url.origin + '\n仅对比已保存的速记和关联图片。请先在对方站点登录。',
      ['打开对方站点'],
    );
    if (!ok.choice) return;
    url.search = '';
    url.hash = 'note-sync=' + encodeURIComponent(location.origin);
    const { rpc, key, port } = await connect(url);
    try {
      const local = await session(ctx, key),
        remote = new Map(await rpc('start', await identity(ctx)));
      const digests = new Map(local.manifest),
        patch = new Map(),
        files = new Map();
      const ids = [...new Set([...remote.keys(), ...digests.keys()])].filter(
        (id) => remote.get(id) !== digests.get(id),
      );
      const other = new Map(await rpc('get', ids));
      let conflicts = 0,
        sent = 0,
        received = 0,
        deleted = 0;
      for (const id of ids) {
        const a = local.values.get(id),
          b = other.has(id) ? clean(other.get(id)) : undefined;
        if ((a === undefined && !b) || (b === undefined && !a)) continue;
        const old = local.base.get(id)?.value?.note;
        let next = a === undefined ? b : b === undefined ? a : merge(old, a, b);
        if (next === undefined) {
          conflicts++;
          const both = !!(a && b);
          const decision = await ask(
            '两端都修改了速记',
            '本站\n' + (a?.content ?? '已删除') + '\n\n对方\n' + (b?.content ?? '已删除'),
            both ? ['保留两份', '采用本站', '采用对方'] : ['保留修改', '移入回收站'],
          );
          if (!decision.choice) return;
          if (both && decision.choice === 1) {
            const copy = 'copy-' + (await digest(JSON.stringify([id, b])));
            if (!local.values.has(copy) && !remote.has(copy)) patch.set(copy, b);
          }
          next = both ? (decision.choice === 3 ? b : a) : decision.choice === 1 ? a || b : null;
        }
        patch.set(id, next);
        if (!next) deleted++;
        if (!same(next, a)) received++;
        if (!same(next, b)) sent++;
      }
      // Establish a baseline for equal legacy IDs once, without moving their bodies.
      for (const [id, value] of local.values)
        if (!local.base.has(id) && digests.get(id) === remote.get(id) && value) patch.set(id, value);
      if (!patch.size) return '已是最新';
      const confirm = await ask(
        '同步预览',
        '发送 ' +
          sent +
          ' 条 · 接收 ' +
          received +
          ' 条\n已处理冲突 ' +
          conflicts +
          ' 条 · 移入回收站 ' +
          deleted +
          ' 条\n写入前保存速记快照。请在对方窗口确认。',
        ['开始同步'],
      );
      if (!confirm.choice) return;
      const prepared = await local.prepare(patch, (k) => rpc('file', k));
      const known = new Set([...other.values()].flatMap((v) => (v ? references(v.content) : [])));
      for (const [id, value] of patch)
        if (value && (digests.get(id) !== remote.get(id) || !remote.has(id)))
          for (const k of references(value.content)) {
            if (!known.has(k) && !files.has(k)) files.set(k, await local.image(k));
          }
      await rpc('prepare', { rows: [...patch], files: [...files] });
      await rpc('commit');
      await prepared.commit();
      await rpc('finish');
      await prepared.finish();
      return '同步完成';
    } finally {
      port.close();
    }
  }
  window.BookStarkSync = { receive, start, merge };
})();
