/* Extend direct/public provincial sources with the official CCTV public API. */
(() => {
  'use strict';
  const previous = globalThis.SuperliveResolvers;
  function h5eUrl(url) {
    try {
      const u = new URL(url);
      return (
        (u.protocol === 'https:' && /\/(?:ld[^/]*cctvwbcd|[^/]*cdrmld)[^/]*\//i.test(u.pathname)) ||
        (u.protocol === 'https:' && /\/cdrmld[^/]*\//i.test(u.pathname))
      );
    } catch {
      return false;
    }
  }
  globalThis.SuperliveResolvers = Object.freeze({
    canResolve: (source) => !!globalThis.SuperliveCctv?.canResolve(source) || previous.canResolve(source),
    async resolve(source, options = {}) {
      if (globalThis.SuperliveCctv?.canResolve(source))
        return globalThis.SuperliveCctv.resolve(source, options);
      const resolved = await previous.resolve(source, options);
      return h5eUrl(resolved.url) ? { ...resolved, transform: 'h5e' } : resolved;
    },
  });
})();

/* Metadata-only same-origin authentication. Media remains a direct CCTV CDN URL. */
(() => {
  'use strict';
  const previous = globalThis.SuperliveResolvers,
    keys = new Set([
      'cctv1',
      'cctv2',
      'cctv3',
      'cctv4',
      'cctv5',
      'cctv5plus',
      'cctv6',
      'cctv7',
      'cctv8',
      'cctv9',
      'cctv10',
      'cctv11',
      'cctv12',
      'cctv13',
      'cctv14',
      'cctv15',
      'cctv16',
      'cctv17',
      'cctv4k',
      'zjws',
      'hnws',
      'jsws',
      'dfws',
      'bjws',
      'hbws',
      'gdws',
      'gxws',
      'hljws',
      'hnws2',
      'cqws',
      'szws',
      'scws',
      'henanws',
      'fjdnhz',
      'gzhws',
      'jxws',
      'lnws',
      'ahws',
      'hbws2',
      'sdws',
      'tjws',
      'jlws',
      'shanxiws',
      'nxws',
      'nmgws',
      'ynws',
      'shanxiws2',
      'qhws',
      'gsws',
      'btws',
      'xzws',
      'xjws',
    ]);
  function key(source) {
    const m = /^cctvlive:\/\/([a-z0-9]+)$/.exec(source?.original || '');
    return m && keys.has(m[1]) ? m[1] : null;
  }
  globalThis.SuperliveResolvers = Object.freeze({
    canResolve: (s) => !!key(s) || previous.canResolve(s),
    async resolve(source, options = {}) {
      const id = key(source);
      if (!id) return previous.resolve(source, options);
      const response = await fetch(
        (() => {
          try {
            const u = new URL('/api/cctv-live/resolve', document.baseURI);
            if (/^https?:$/i.test(u.protocol)) return u.href;
          } catch {}
          return 'https://cloud.vs2010wy.top/api/cctv-live/resolve';
        })() +
          '?channel=' +
          id,
        {
          credentials: 'omit',
          cache: 'no-store',
          signal: options.signal
            ? AbortSignal.any([options.signal, AbortSignal.timeout(17000)])
            : AbortSignal.timeout(17000),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        const e = Error('取流失败');
        e.userMessage =
          typeof data.message === 'string' ? data.message : '频道鉴权服务暂时不可用，请稍后重试。';
        throw e;
      }
      const u = new URL(data.url);
      if (
        u.protocol !== 'https:' ||
        u.username ||
        u.password ||
        !['ysp-tea', 'h5e', null, ''].includes(data.transform)
      )
        throw Error('Invalid metadata');
      return { url: u.href, transform: data.transform || null };
    },
  });
})();

/* Public CCTV schedule; fetch only the selected channel, no backend. */
(() => {
  'use strict';
  const cache = new Map();
  function dayKey(date = new Date()) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }
  function normalize(body, code) {
    const list = body?.[code]?.program;
    if (!Array.isArray(list)) throw Error('暂无节目单');
    return list
      .map((p) => ({ title: String(p.t || '').slice(0, 240), start: Number(p.st), end: Number(p.et) }))
      .filter((p) => p.title && Number.isFinite(p.start) && p.end > p.start)
      .sort((a, b) => a.start - b.start);
  }
  async function load(code, { signal } = {}) {
    if (!/^cctv(?:[0-9]+|jilu|child|5plus|4k|8k)$/.test(code || '')) throw Error('暂无节目单');
    const key = code + ':' + dayKey(),
      hit = cache.get(key);
    if (hit && Date.now() - hit.at < 300000) return hit.items;
    const timeout = AbortSignal.timeout(12000),
      response = await fetch(
        'https://api.cntv.cn/epg/epginfo?c=' + encodeURIComponent(code) + '&serviceId=tvcctv',
        {
          mode: 'cors',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        },
      );
    if (!response.ok) throw Error('节目单暂不可用');
    const items = normalize(await response.json(), code);
    if (!items.length) throw Error('暂无节目单');
    cache.set(key, { at: Date.now(), items });
    if (cache.size > 24) cache.delete(cache.keys().next().value);
    return items;
  }
  globalThis.SuperliveEpg = Object.freeze({ load, dayKey, normalize });
})();
