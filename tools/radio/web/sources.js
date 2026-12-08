/* Multi-source live radio provider adapter & M3U/PLS parser */
(() => {
  'use strict';

  const RB_MIRRORS = [
    { id: 'de1', label: 'de1.api.radio-browser.info', base: 'https://de1.api.radio-browser.info' },
    { id: 'de2', label: 'de2.api.radio-browser.info', base: 'https://de2.api.radio-browser.info' }
  ];

  // Live-verified evergreen CNR official HLS channels (instant first paint for Chinese FM)
  const CNR_EVERGREEN = [
    {
      id: 'cnr:zgzs',
      source: 'chinese',
      name: 'CNR 中国之声',
      subtitle: '新闻综合 · 央广官方',
      badge: 'CNR-1',
      freq: '106.1',
      country: '中国',
      countryCode: 'CN',
      language: '中文',
      genre: '新闻资讯',
      codec: 'HLS',
      bitrate: 128,
      cors: false,
      streams: ['https://ngcdn001.cnr.cn/live/zgzs/index.m3u8']
    },
    {
      id: 'cnr:jjzs',
      source: 'chinese',
      name: 'CNR 经济之声',
      subtitle: '财经资讯 · 央广官方',
      badge: 'CNR-2',
      freq: '96.6',
      country: '中国',
      countryCode: 'CN',
      language: '中文',
      genre: '财经新闻',
      codec: 'HLS',
      bitrate: 128,
      cors: false,
      streams: ['https://ngcdn001.cnr.cn/live/jjzs/index.m3u8']
    },
    {
      id: 'cnr:yyzs',
      source: 'chinese',
      name: 'CNR 音乐之声',
      subtitle: '华语流行 · 央广官方',
      badge: 'CNR-3',
      freq: '90.0',
      country: '中国',
      countryCode: 'CN',
      language: '中文',
      genre: '流行金曲',
      codec: 'HLS',
      bitrate: 128,
      cors: false,
      streams: ['https://ngcdn001.cnr.cn/live/yyzs/index.m3u8']
    },
    {
      id: 'cnr:wyzs',
      source: 'chinese',
      name: 'CNR 文艺之声',
      subtitle: '戏曲相声 · 央广官方',
      badge: 'CNR-9',
      freq: '106.6',
      country: '中国',
      countryCode: 'CN',
      language: '中文',
      genre: '曲艺文艺',
      codec: 'HLS',
      bitrate: 128,
      cors: false,
      streams: ['https://ngcdn001.cnr.cn/live/wyzs/index.m3u8']
    },
    {
      id: 'cnr:lnzs',
      source: 'chinese',
      name: 'CNR 老年之声',
      subtitle: '戏曲养生 · 央广官方',
      badge: 'CNR-10',
      freq: '104.4',
      country: '中国',
      countryCode: 'CN',
      language: '中文',
      genre: '曲艺文艺',
      codec: 'HLS',
      bitrate: 128,
      cors: false,
      streams: ['https://ngcdn001.cnr.cn/live/lnzs/index.m3u8']
    }
  ];

  // Official Radio France FIP + France Musique permanent Icecast Hi-Fi streams (CORS enabled!)
  const FIP_STATIONS = [
    { slug: 'fip', apiId: 7, name: 'FIP · Radio France', genre: '多元精选', badge: 'FIP', freq: '105.1' },
    { slug: 'fipjazz', apiId: 65, name: 'FIP Jazz', genre: '爵士 Jazz', badge: 'JAZZ', freq: '105.3' },
    { slug: 'fiprock', apiId: 64, name: 'FIP Rock', genre: '摇滚独立', badge: 'ROCK', freq: '105.5' },
    { slug: 'fipgroove', apiId: 66, name: 'FIP Groove', genre: '灵魂律动', badge: 'GROV', freq: '105.7' },
    { slug: 'fipelectro', apiId: 74, name: 'FIP Electro', genre: '电子氛围', badge: 'ELEC', freq: '105.9' },
    { slug: 'fipworld', apiId: 69, name: 'FIP Monde 世界音乐', genre: '世界音乐', badge: 'WRLD', freq: '106.3' },
    { slug: 'fipreggae', apiId: 71, name: 'FIP Reggae', genre: '雷鬼', badge: 'REGG', freq: '106.5' },
    { slug: 'fipnouveautes', apiId: 70, name: 'FIP Nouveautés 新声', genre: '独立新歌', badge: 'NEW', freq: '106.7' },
    { slug: 'fiphiphop', apiId: 95, name: 'FIP Hip-Hop', genre: '嘻哈说唱', badge: 'HIP', freq: '106.9' },
    { slug: 'fipmetal', apiId: 77, name: 'FIP Metal', genre: '金属摇滚', badge: 'METL', freq: '107.1' },
    { slug: 'francemusique', apiId: 4, name: 'France Musique 古典', genre: '古典音乐', badge: 'CLAS', freq: '91.7' }
  ];

  const regionNames = typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['zh-CN'], { type: 'region' })
    : null;

  function countryLabel(code, fallback) {
    const raw = String(code || '').trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(raw)) {
      try { return regionNames ? (regionNames.of(raw) || raw) : raw; } catch { return raw; }
    }
    return String(fallback || '').trim() || '全球';
  }

  function isSafeHttps(raw) {
    if (!raw || /[\r\n\t\\]/.test(raw)) return false;
    try {
      const u = new URL(raw);
      return u.protocol === 'https:' && Boolean(u.hostname) && !u.username && !u.password;
    } catch {
      return false;
    }
  }

  function isSafeStreamUrl(raw) {
    if (!raw || /[\r\n\t\\]/.test(raw)) return false;
    try {
      const u = new URL(raw);
      return (u.protocol === 'https:' || u.protocol === 'http:') && Boolean(u.hostname) && !u.username && !u.password;
    } catch {
      return false;
    }
  }

  function stableFreq(seed) {
    let h = 2166136261;
    const s = String(seed || 'radio');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    const steps = h % 200; // 88.0 - 107.9
    return (88.0 + steps * 0.1).toFixed(1);
  }

  function hashId(prefix, key) {
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < key.length; i++) {
      const c = key.charCodeAt(i);
      h1 ^= c; h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (c + i) & 0xff; h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return `${prefix}:${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
  }

  function inferCorsSafe(url) {
    try {
      const host = new URL(url).hostname.toLowerCase();
      return host.endsWith('somafm.com')
        || host.endsWith('ntslive.net')
        || host.endsWith('radiofrance.fr');
    } catch {
      return false;
    }
  }

  /* ---- RADIO BROWSER API (auto-failover mirrors) ---- */
  async function rbFetch(pathAndQuery, preferredMirror = 'auto', signal) {
    const ordered = preferredMirror && preferredMirror !== 'auto'
      ? [...RB_MIRRORS.filter(m => m.id === preferredMirror), ...RB_MIRRORS.filter(m => m.id !== preferredMirror)]
      : RB_MIRRORS;

    let lastErr = null;
    for (const m of ordered) {
      const t0 = performance.now();
      try {
        const resp = await fetch(`${m.base}${pathAndQuery}`, {
          mode: 'cors',
          credentials: 'omit',
          cache: 'no-store',
          signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000)
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        return { data, mirror: m.id, latencyMs: Math.round(performance.now() - t0) };
      } catch (e) {
        if (signal?.aborted) throw e;
        lastErr = e;
      }
    }
    throw lastErr || new Error('Radio Browser 节点连接失败');
  }

  function mapRbStation(raw, sourceId) {
    const url = String(raw.url_resolved || raw.url || '').trim();
    if (!isSafeHttps(url)) return null;
    const name = String(raw.name || '').replace(/\s+/g, ' ').trim();
    if (!name) return null;
    const cc = String(raw.countrycode || '').toUpperCase();
    const tags = String(raw.tags || '').split(',').map(t => t.trim()).filter(Boolean);
    const favicon = isSafeHttps(raw.favicon) ? raw.favicon : '';
    return {
      id: `rb:${raw.stationuuid || hashId('rb', url)}`,
      source: sourceId,
      name,
      subtitle: [countryLabel(cc, raw.country), tags[0] || raw.language || '在线广播'].filter(Boolean).join(' · '),
      badge: cc || name.slice(0, 3).toUpperCase(),
      freq: stableFreq(raw.stationuuid || name),
      country: countryLabel(cc, raw.country),
      countryCode: cc,
      language: String(raw.language || '').split(',')[0].trim() || '',
      genre: tags[0] || '综合',
      tags,
      codec: String(raw.codec || (url.includes('.m3u8') ? 'HLS' : 'MP3')).toUpperCase(),
      bitrate: Number(raw.bitrate || 0),
      favicon,
      clicks: Number(raw.clickcount || 0),
      cors: inferCorsSafe(url),
      streams: [url]
    };
  }

  async function fetchChineseLive(preferredMirror = 'auto', signal) {
    const out = CNR_EVERGREEN.map(x => ({ ...x, streams: x.streams.slice() }));
    const seenUrls = new Set(out.map(x => x.streams[0]));
    const seenNames = new Set(out.map(x => x.name.toLowerCase()));

    try {
      const [cn, hk, tw] = await Promise.allSettled([
        rbFetch('/json/stations/search?countrycode=CN&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=60', preferredMirror, signal),
        rbFetch('/json/stations/search?countrycode=HK&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=25', preferredMirror, signal),
        rbFetch('/json/stations/search?countrycode=TW&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=25', preferredMirror, signal)
      ]);

      for (const res of [cn, hk, tw]) {
        if (res.status !== 'fulfilled' || !Array.isArray(res.value.data)) continue;
        for (const item of res.value.data) {
          const st = mapRbStation(item, 'chinese');
          if (!st) continue;
          const u = st.streams[0];
          const nm = st.name.toLowerCase();
          if (seenUrls.has(u) || seenNames.has(nm)) continue;
          seenUrls.add(u);
          seenNames.add(nm);
          out.push(st);
        }
      }
    } catch {}

    return out;
  }

  async function searchGlobalRadio({ query = '', countryCode = '', tag = '', language = '', offset = 0, limit = 60, mirror = 'auto' }, signal) {
    const params = new URLSearchParams({
      hidebroken: 'true',
      is_https: 'true',
      order: 'clickcount',
      reverse: 'true',
      limit: String(limit),
      offset: String(offset)
    });
    if (query.trim()) params.set('name', query.trim());
    if (countryCode) params.set('countrycode', countryCode);
    if (tag) params.set('tag', tag);
    if (language) params.set('language', language);

    const res = await rbFetch(`/json/stations/search?${params.toString()}`, mirror, signal);
    const seen = new Set();
    const stations = [];
    for (const raw of (res.data || [])) {
      const st = mapRbStation(raw, 'global');
      if (!st || seen.has(st.streams[0])) continue;
      seen.add(st.streams[0]);
      stations.push(st);
    }
    return { stations, mirror: res.mirror, latencyMs: res.latencyMs };
  }

  /* ---- SOMAFM LIVE API (51+ ad-free channels + real-time Now Playing!) ---- */
  async function fetchSomaFM(signal) {
    const t0 = performance.now();
    const resp = await fetch('https://somafm.com/channels.json', {
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000)
    });
    if (!resp.ok) throw new Error(`SomaFM HTTP ${resp.status}`);
    const data = await resp.json();
    const list = Array.isArray(data?.channels) ? data.channels : [];
    list.sort((a, b) => Number(b.listeners || 0) - Number(a.listeners || 0));

    const stations = list.map(ch => ({
      id: `somafm:${ch.id}`,
      source: 'somafm',
      name: `SomaFM · ${ch.title}`,
      subtitle: ch.description || ch.genre || '独立无广告音乐',
      nowPlaying: String(ch.lastPlaying || '').trim(),
      listeners: Number(ch.listeners || 0),
      badge: 'SOMA',
      freq: stableFreq('somafm:' + ch.id),
      country: '美国',
      countryCode: 'US',
      language: '英语',
      genre: String(ch.genre || '氛围电子').split('|')[0].trim(),
      codec: 'AAC',
      bitrate: 128,
      favicon: isSafeHttps(ch.image) ? ch.image : '',
      cors: true,
      streams: [
        `https://ice1.somafm.com/${ch.id}-128-aac`,
        `https://ice2.somafm.com/${ch.id}-128-mp3`,
        `https://ice4.somafm.com/${ch.id}-128-aac`
      ]
    }));
    return { stations, latencyMs: Math.round(performance.now() - t0) };
  }

  /* ---- CURATED QUALITY: NTS LIVE + MIXTAPES + RADIO FRANCE FIP ---- */
  async function fetchCurated(signal) {
    const t0 = performance.now();
    const stations = [];

    // 1. NTS Live 1 & 2 (fetch real-time show titles)
    let ntsNow1 = '伦敦独立音乐直播';
    let ntsNow2 = '先锋电子与实验电台';
    try {
      const r = await fetch('https://www.nts.live/api/v2/live', {
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000)
      });
      if (r.ok) {
        const d = await r.json();
        const res = Array.isArray(d?.results) ? d.results : [];
        if (res[0]?.now?.broadcast_title) ntsNow1 = res[0].now.broadcast_title;
        if (res[1]?.now?.broadcast_title) ntsNow2 = res[1].now.broadcast_title;
      }
    } catch {}

    stations.push(
      {
        id: 'nts:live1',
        source: 'curated',
        name: 'NTS Radio 1',
        subtitle: '英国伦敦 · 独立先锋直播',
        nowPlaying: ntsNow1,
        badge: 'NTS1',
        freq: '99.1',
        country: '英国',
        countryCode: 'GB',
        language: '英语',
        genre: '独立先锋',
        codec: 'MP3',
        bitrate: 128,
        cors: true,
        streams: ['https://stream-relay-geo.ntslive.net/stream']
      },
      {
        id: 'nts:live2',
        source: 'curated',
        name: 'NTS Radio 2',
        subtitle: '英国伦敦 · 全球地下音乐',
        nowPlaying: ntsNow2,
        badge: 'NTS2',
        freq: '99.3',
        country: '英国',
        countryCode: 'GB',
        language: '英语',
        genre: '电子氛围',
        codec: 'MP3',
        bitrate: 128,
        cors: true,
        streams: ['https://stream-relay-geo.ntslive.net/stream2']
      }
    );

    // 2. Radio France FIP Suite (11 ad-free high-bitrate AAC channels)
    for (const f of FIP_STATIONS) {
      stations.push({
        id: `fip:${f.slug}`,
        source: 'curated',
        fipApiId: f.apiId,
        name: f.name,
        subtitle: `法国国家广播 · ${f.genre}`,
        nowPlaying: '',
        badge: f.badge,
        freq: f.freq,
        country: '法国',
        countryCode: 'FR',
        language: '法语',
        genre: f.genre,
        codec: 'AAC',
        bitrate: 192,
        cors: true,
        streams: [
          `https://icecast.radiofrance.fr/${f.slug}-hifi.aac`,
          `https://icecast.radiofrance.fr/${f.slug}-midfi.mp3`
        ]
      });
    }

    // 3. NTS Infinite Mixtapes (dynamic live fetch!)
    try {
      const r = await fetch('https://www.nts.live/api/v2/mixtapes', {
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000)
      });
      if (r.ok) {
        const d = await r.json();
        const mixes = Array.isArray(d?.results) ? d.results : [];
        for (const m of mixes) {
          const stream = String(m.audio_stream_endpoint || '').trim();
          if (!isSafeHttps(stream)) continue;
          stations.push({
            id: `nts-mix:${m.mixtape_alias || m.slug}`,
            source: 'curated',
            name: `NTS · ${m.name}`,
            subtitle: m.description || 'NTS Infinite Mixtape',
            nowPlaying: '',
            badge: 'MIX',
            freq: stableFreq('nts:' + m.name),
            country: '英国',
            countryCode: 'GB',
            language: '英语',
            genre: 'Lo-Fi 专注',
            codec: 'MP3',
            bitrate: 128,
            cors: true,
            streams: [stream]
          });
        }
      }
    } catch {}

    return { stations, latencyMs: Math.round(performance.now() - t0) };
  }

  async function fetchFipNowPlaying(apiId) {
    if (!apiId) return '';
    try {
      const r = await fetch(`https://api.radiofrance.fr/livemeta/live/${apiId}/webrf_fip_player`, {
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000)
      });
      if (!r.ok) return '';
      const d = await r.json();
      const first = d?.now?.firstLine?.title || '';
      const second = d?.now?.secondLine?.title || '';
      return [second, first].filter(Boolean).join(' - ');
    } catch {
      return '';
    }
  }

  /* ---- CUSTOM M3U / M3U8 / PLS PARSER ---- */
  function parsePlaylist(text, originLabel = '自定义订阅') {
    if (typeof text !== 'string' || !text.trim()) throw new Error('订阅内容为空');
    const trimmed = text.replace(/^\uFEFF/, '').trim();
    const out = [];
    const seen = new Set();

    // Detect PLS format
    if (/^\[playlist\]/i.test(trimmed)) {
      const files = {};
      const titles = {};
      for (const rawLine of trimmed.split(/\r?\n/)) {
        const line = rawLine.trim();
        const mf = /^File(\d+)=(.+)$/i.exec(line);
        if (mf) files[mf[1]] = mf[2].trim();
        const mt = /^Title(\d+)=(.+)$/i.exec(line);
        if (mt) titles[mt[1]] = mt[2].trim();
      }
      for (const key of Object.keys(files).sort((a, b) => Number(a) - Number(b))) {
        const url = files[key];
        if (!isSafeStreamUrl(url) || seen.has(url)) continue;
        seen.add(url);
        const name = titles[key] || `电台 #${key}`;
        out.push({
          id: hashId('sub', url),
          source: 'custom',
          name,
          subtitle: originLabel,
          badge: 'PLS',
          freq: stableFreq(url),
          country: '自定义',
          countryCode: '',
          language: '',
          genre: '自定义',
          codec: url.includes('.m3u8') ? 'HLS' : 'AUDIO',
          bitrate: 0,
          cors: inferCorsSafe(url),
          streams: [url]
        });
      }
      if (!out.length) throw new Error('未在 PLS 文件中解析到有效音频地址');
      return out;
    }

    // M3U / M3U8 format
    const lines = trimmed.split(/\r?\n/);
    let pendingName = '';
    let pendingGroup = '';
    let pendingLogo = '';
    const attrRe = /([\w-]+)="([^"]*)"/g;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith('#EXTINF:')) {
        const attrs = {};
        attrRe.lastIndex = 0;
        let m;
        while ((m = attrRe.exec(line)) !== null) attrs[m[1].toLowerCase()] = m[2];
        const comma = line.lastIndexOf(',');
        const title = comma >= 0 ? line.slice(comma + 1).trim() : '';
        pendingName = (attrs['tvg-name'] || title || '').trim();
        pendingGroup = (attrs['group-title'] || '').trim();
        pendingLogo = isSafeHttps(attrs['tvg-logo']) ? attrs['tvg-logo'] : '';
      } else if (!line.startsWith('#')) {
        if (isSafeStreamUrl(line) && !seen.has(line)) {
          seen.add(line);
          const name = pendingName || new URL(line).pathname.split('/').pop() || '未命名电台';
          out.push({
            id: hashId('sub', line),
            source: 'custom',
            name,
            subtitle: pendingGroup || originLabel,
            badge: 'M3U',
            freq: stableFreq(line),
            country: '自定义',
            countryCode: '',
            language: '',
            genre: pendingGroup || '自定义',
            codec: line.includes('.m3u8') ? 'HLS' : 'AUDIO',
            bitrate: 0,
            favicon: pendingLogo,
            cors: inferCorsSafe(line),
            streams: [line]
          });
        }
        pendingName = '';
        pendingGroup = '';
        pendingLogo = '';
      }
    }

    if (!out.length) throw new Error('未解析到有效电台播放地址');
    return out;
  }

  globalThis.RadioSources = Object.freeze({
    RB_MIRRORS,
    CNR_EVERGREEN,
    countryLabel,
    isSafeHttps,
    isSafeStreamUrl,
    stableFreq,
    hashId,
    inferCorsSafe,
    fetchChineseLive,
    searchGlobalRadio,
    fetchSomaFM,
    fetchCurated,
    fetchFipNowPlaying,
    parsePlaylist
  });
})();
