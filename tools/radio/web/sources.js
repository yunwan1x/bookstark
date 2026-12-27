/* Multi-source live radio provider adapter & M3U/PLS parser */
(() => {
  'use strict';

  const RB_MIRRORS = [
    { id: 'de1', label: 'de1.api.radio-browser.info', base: 'https://de1.api.radio-browser.info' },
    { id: 'de2', label: 'de2.api.radio-browser.info', base: 'https://de2.api.radio-browser.info' }
  ];
  let rbMirrorCursor = 0;

  // Map legacy ngcdn001.cnr.cn slugs (which send Access-Control-Allow-Origin: http://app.cctv.com
  // and fail CORS in browsers) to official CORS-enabled (ACAO: *) satellitepull.cnr.cn HLS endpoints.
  const CNR_SATPULL_SLUGS = new Set([
    'zgzs', 'jjzs', 'yyzs', 'szzs', 'hxzs', 'wyzs', 'lnzs', 'xgzs', 'xczs'
  ]);

  function normalizeStreamUrl(raw) {
    const url = String(raw || '').trim();
    if (!url) return url;
    const m = /^https?:\/\/ngcdn\d*\.cnr\.cn\/live\/([a-z0-9_-]+)\/index\.m3u8(?:\?.*)?$/i.exec(url);
    if (m) {
      const slug = m[1].toLowerCase();
      if (CNR_SATPULL_SLUGS.has(slug)) {
        return `https://satellitepull.cnr.cn/live/wx${slug}/playlist.m3u8`;
      }
    }
    return url;
  }

  function isKnownBlockedHlsUrl(raw) {
    try {
      const u = new URL(raw);
      const host = u.hostname.toLowerCase();
      // ngcdn*.cnr.cn hardcodes ACAO: http://app.cctv.com (any unmapped slug fails CORS in hls.js)
      if (/^ngcdn\d*\.cnr\.cn$/.test(host)) return true;
      // Ximalaya live HLS endpoints enforce hotlink 403 in browsers
      if (host === 'live.xmcdn.com' || host === 'live.ximalaya.com') return true;
      return false;
    } catch {
      return false;
    }
  }

  function migrateStation(st) {
    if (!st || typeof st !== 'object') return st;
    if (!Array.isArray(st.streams)) return st;
    const migratedStreams = st.streams.map(normalizeStreamUrl);
    const changed = migratedStreams.some((u, i) => u !== st.streams[i]);
    if (!changed) return st;
    return { ...st, streams: migratedStreams };
  }

  // Live-verified evergreen CNR & CRI official HLS channels (all HTTP 200 + CORS in sandbox iframe)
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
      hls: true,
      bitrate: 128,
      cors: false,
      streams: ['https://satellitepull.cnr.cn/live/wxzgzs/playlist.m3u8']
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
      hls: true,
      bitrate: 128,
      cors: false,
      streams: ['https://satellitepull.cnr.cn/live/wxjjzs/playlist.m3u8']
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
      hls: true,
      bitrate: 128,
      cors: false,
      streams: ['https://satellitepull.cnr.cn/live/wxyyzs/playlist.m3u8']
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
      hls: true,
      bitrate: 128,
      cors: false,
      streams: ['https://satellitepull.cnr.cn/live/wxwyzs/playlist.m3u8']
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
      hls: true,
      bitrate: 128,
      cors: false,
      streams: ['https://satellitepull.cnr.cn/live/wxlnzs/playlist.m3u8']
    },
    {
      id: 'cnr:hxzs',
      source: 'chinese',
      name: 'CNR 大湾区之声',
      subtitle: '粤港澳资讯 · 央广官方',
      badge: 'CNR-7',
      freq: '101.2',
      country: '中国',
      countryCode: 'CN',
      language: '中文',
      genre: '新闻资讯',
      codec: 'HLS',
      hls: true,
      bitrate: 128,
      cors: false,
      streams: ['https://satellitepull.cnr.cn/live/wxhxzs/playlist.m3u8']
    },
    {
      id: 'cnr:szzs',
      source: 'chinese',
      name: 'CNR 神州之声',
      subtitle: '文化交流 · 央广官方',
      badge: 'CNR-6',
      freq: '102.3',
      country: '中国',
      countryCode: 'CN',
      language: '中文',
      genre: '曲艺文艺',
      codec: 'HLS',
      hls: true,
      bitrate: 128,
      cors: false,
      streams: ['https://satellitepull.cnr.cn/live/wxszzs/playlist.m3u8']
    },
    {
      id: 'cnr:xgzs',
      source: 'chinese',
      name: 'CNR 香港之声',
      subtitle: '粤语普通话 · 央广官方',
      badge: 'CNR-14',
      freq: '87.8',
      country: '中国香港',
      countryCode: 'HK',
      language: '中文',
      genre: '新闻资讯',
      codec: 'HLS',
      hls: true,
      bitrate: 128,
      cors: false,
      streams: ['https://satellitepull.cnr.cn/live/wxxgzs/playlist.m3u8']
    },
    {
      id: 'cnr:xczs',
      source: 'chinese',
      name: 'CNR 乡村之声',
      subtitle: '三农服务 · 央广官方',
      badge: 'CNR-16',
      freq: '99.4',
      country: '中国',
      countryCode: 'CN',
      language: '中文',
      genre: '综合广播',
      codec: 'HLS',
      hls: true,
      bitrate: 128,
      cors: false,
      streams: ['https://satellitepull.cnr.cn/live/wxxczs/playlist.m3u8']
    },
    {
      id: 'cri:905',
      source: 'chinese',
      name: 'CRI 环球资讯广播',
      subtitle: '国际新闻 · 总台国广官方',
      badge: 'CRI',
      freq: '90.5',
      country: '中国',
      countryCode: 'CN',
      language: '中文',
      genre: '新闻资讯',
      codec: 'HLS',
      hls: true,
      bitrate: 128,
      cors: false,
      streams: ['https://sk.cri.cn/905.m3u8']
    },
    {
      id: 'cri:hyhq',
      source: 'chinese',
      name: 'CRI 劲曲调频 · 华语音乐',
      subtitle: '流行金曲 · 总台国广官方',
      badge: 'CRI',
      freq: '91.5',
      country: '中国',
      countryCode: 'CN',
      language: '中文',
      genre: '流行金曲',
      codec: 'HLS',
      hls: true,
      bitrate: 128,
      cors: false,
      streams: ['https://sk.cri.cn/hyhq.m3u8']
    }
  ];

  // Live-verified evergreen public broadcasters for language learning (all HTTP 200 + CORS!)
  const LANGUAGE_EVERGREEN = [
    {
      id: 'lang:bbc-ws',
      source: 'language',
      langKey: 'en',
      name: 'BBC World Service',
      subtitle: '标准英音 · 全球新闻与访谈',
      badge: 'EN·UK',
      freq: '90.4',
      country: '英国',
      countryCode: 'GB',
      language: '英语',
      genre: '英语精听',
      codec: 'MP3',
      bitrate: 56,
      cors: true,
      streams: ['https://stream.live.vc.bbcmedia.co.uk/bbc_world_service']
    },
    {
      id: 'lang:npr',
      source: 'language',
      langKey: 'en',
      name: 'NPR Program Stream',
      subtitle: '标准美音 · 美国国家公共广播',
      badge: 'EN·US',
      freq: '91.2',
      country: '美国',
      countryCode: 'US',
      language: '英语',
      genre: '英语精听',
      codec: 'MP3',
      bitrate: 128,
      cors: true,
      streams: ['https://npr-ice.streamguys1.com/live.mp3']
    },
    {
      id: 'lang:replay-en',
      source: 'language',
      langKey: 'en',
      name: 'REPLAY NEWS English（5 分钟循环）',
      subtitle: '每 5 分钟清晰循环播报英语新闻',
      badge: 'EN·5M',
      freq: '92.0',
      country: '国际',
      countryCode: 'GB',
      language: '英语',
      genre: '循环新闻',
      codec: 'MP3',
      bitrate: 128,
      cors: true,
      streams: ['https://replaynewsen.ice.infomaniak.ch/replaynewsen-128.mp3']
    },
    {
      id: 'lang:rfi-en',
      source: 'language',
      langKey: 'en',
      name: 'RFI English',
      subtitle: '法广英语国际新闻广播',
      badge: 'EN·RFI',
      freq: '92.8',
      country: '法国',
      countryCode: 'FR',
      language: '英语',
      genre: '英语精听',
      codec: 'MP3',
      bitrate: 64,
      cors: true,
      streams: ['https://rfienanglais64k.ice.infomaniak.ch/rfienanglais-64.mp3']
    },
    {
      id: 'lang:replay-ja',
      source: 'language',
      langKey: 'ja',
      name: 'REPLAY NEWS 日本語（5 分钟循环）',
      subtitle: '标准东京播音 · 每 5 分钟循环日语新闻',
      badge: 'JP·5M',
      freq: '94.2',
      country: '日本',
      countryCode: 'JP',
      language: '日语',
      genre: '日语精听',
      codec: 'MP3',
      bitrate: 128,
      cors: true,
      streams: ['https://replaynewsja.ice.infomaniak.ch/replaynewsja-128.mp3']
    },
    {
      id: 'lang:replay-ko',
      source: 'language',
      langKey: 'ko',
      name: 'REPLAY NEWS 한국어（5 分钟循环）',
      subtitle: '标准首尔播音 · 每 5 分钟循环韩语新闻',
      badge: 'KR·5M',
      freq: '95.6',
      country: '韩国',
      countryCode: 'KR',
      language: '韩语',
      genre: '韩语精听',
      codec: 'MP3',
      bitrate: 128,
      cors: true,
      streams: ['https://replaynewskr.ice.infomaniak.ch/replaynewskr-128.mp3']
    },
    {
      id: 'lang:franceinfo',
      source: 'language',
      langKey: 'fr',
      name: 'France Info · 24h 法语新闻',
      subtitle: '法国国家广播 · 短平快标准法语新闻',
      badge: 'FR·INF',
      freq: '97.2',
      country: '法国',
      countryCode: 'FR',
      language: '法语',
      genre: '法语精听',
      codec: 'MP3',
      bitrate: 128,
      cors: true,
      streams: ['https://icecast.radiofrance.fr/franceinfo-midfi.mp3']
    },
    {
      id: 'lang:franceculture',
      source: 'language',
      langKey: 'fr',
      name: 'France Culture · 法语深度文化',
      subtitle: '法国国家广播 · 人文历史与深度访谈',
      badge: 'FR·CUL',
      freq: '97.8',
      country: '法国',
      countryCode: 'FR',
      language: '法语',
      genre: '法语精听',
      codec: 'MP3',
      bitrate: 128,
      cors: true,
      streams: ['https://icecast.radiofrance.fr/franceculture-midfi.mp3']
    },
    {
      id: 'lang:franceinter',
      source: 'language',
      langKey: 'fr',
      name: 'France Inter · 法语综合谈话',
      subtitle: '法国国家广播 · 时事访谈与日常表达',
      badge: 'FR·INT',
      freq: '98.4',
      country: '法国',
      countryCode: 'FR',
      language: '法语',
      genre: '法语精听',
      codec: 'MP3',
      bitrate: 128,
      cors: true,
      streams: ['https://icecast.radiofrance.fr/franceinter-midfi.mp3']
    },
    {
      id: 'lang:rfi-fr',
      source: 'language',
      langKey: 'fr',
      name: 'RFI Monde · 法国国际广播',
      subtitle: '法语学习者经典精听电台',
      badge: 'FR·RFI',
      freq: '99.0',
      country: '法国',
      countryCode: 'FR',
      language: '法语',
      genre: '法语精听',
      codec: 'MP3',
      bitrate: 64,
      cors: true,
      streams: ['https://rfimonde64k.ice.infomaniak.ch/rfimonde-64.mp3']
    },
    {
      id: 'lang:dlf',
      source: 'language',
      langKey: 'de',
      name: 'Deutschlandfunk (DLF)',
      subtitle: '德国国家公共广播 · 清晰标准德语新闻',
      badge: 'DE·DLF',
      freq: '100.6',
      country: '德国',
      countryCode: 'DE',
      language: '德语',
      genre: '德语精听',
      codec: 'MP3',
      bitrate: 128,
      cors: true,
      streams: ['https://st01.sslstream.dlf.de/dlf/01/128/mp3/stream.mp3']
    },
    {
      id: 'lang:dlf-nova',
      source: 'language',
      langKey: 'de',
      name: 'Deutschlandfunk Nova',
      subtitle: '德国年轻生活口语 · 科技与职场访谈',
      badge: 'DE·NOV',
      freq: '101.2',
      country: '德国',
      countryCode: 'DE',
      language: '德语',
      genre: '德语精听',
      codec: 'MP3',
      bitrate: 128,
      cors: true,
      streams: ['https://st03.sslstream.dlf.de/dlf/03/128/mp3/stream.mp3']
    },
    {
      id: 'lang:dlf-kultur',
      source: 'language',
      langKey: 'de',
      name: 'Deutschlandfunk Kultur',
      subtitle: '德国文化艺术与深度纪实广播',
      badge: 'DE·KUL',
      freq: '101.8',
      country: '德国',
      countryCode: 'DE',
      language: '德语',
      genre: '德语精听',
      codec: 'MP3',
      bitrate: 128,
      cors: true,
      streams: ['https://st02.sslstream.dlf.de/dlf/02/128/mp3/stream.mp3']
    },
    {
      id: 'lang:rne5',
      source: 'language',
      langKey: 'es',
      name: 'RNE Radio 5 Todo Noticias',
      subtitle: '西班牙国家广播 · 24 小时西语新闻',
      badge: 'ES·R5',
      freq: '103.0',
      country: '西班牙',
      countryCode: 'ES',
      language: '西班牙语',
      genre: '西语精听',
      codec: 'MP3',
      bitrate: 128,
      cors: true,
      streams: ['https://dispatcher.rndfnk.com/crtve/rne5/main/mp3/high']
    },
    {
      id: 'lang:rne1',
      source: 'language',
      langKey: 'es',
      name: 'RNE Radio Nacional',
      subtitle: '西班牙国家综合广播 · 新闻与谈话',
      badge: 'ES·R1',
      freq: '103.6',
      country: '西班牙',
      countryCode: 'ES',
      language: '西班牙语',
      genre: '西语精听',
      codec: 'MP3',
      bitrate: 128,
      cors: true,
      streams: ['https://dispatcher.rndfnk.com/crtve/rne1/main/mp3/high']
    },
    {
      id: 'lang:rthk1',
      source: 'language',
      langKey: 'yue',
      name: '香港电台第一台 · RTHK 1',
      subtitle: '标准港式粤语 · 新闻时事与谈话节目',
      badge: '粤·R1',
      freq: '104.8',
      country: '中国香港',
      countryCode: 'HK',
      language: '粤语',
      genre: '粤语精听',
      codec: 'HLS',
      bitrate: 128,
      cors: false,
      streams: ['https://rthkradio1-live.akamaized.net/hls/live/2035313/radio1/master.m3u8']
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
        || host.endsWith('radiofrance.fr')
        || host.endsWith('bbcmedia.co.uk')
        || host.endsWith('streamguys1.com')
        || host.endsWith('infomaniak.ch')
        || host.endsWith('dlf.de')
        || host.endsWith('rndfnk.com');
    } catch {
      return false;
    }
  }

  /* ---- RADIO BROWSER API (auto-failover mirrors) ---- */
  async function rbFetch(pathAndQuery, preferredMirror = 'auto', signal) {
    let ordered;
    if (preferredMirror && preferredMirror !== 'auto') {
      ordered = [...RB_MIRRORS.filter(m => m.id === preferredMirror), ...RB_MIRRORS.filter(m => m.id !== preferredMirror)];
    } else {
      const start = (rbMirrorCursor++) % RB_MIRRORS.length;
      ordered = [...RB_MIRRORS.slice(start), ...RB_MIRRORS.slice(0, start)];
    }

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
    const rawUrl = String(raw.url_resolved || raw.url || '').trim();
    const url = normalizeStreamUrl(rawUrl);
    if (!isSafeHttps(url) || isKnownBlockedHlsUrl(url)) return null;
    const name = String(raw.name || '').replace(/\s+/g, ' ').trim();
    if (!name) return null;
    const cc = String(raw.countrycode || '').toUpperCase();
    const tags = String(raw.tags || '').split(',').map(t => t.trim()).filter(Boolean);
    const favicon = isSafeHttps(raw.favicon) ? raw.favicon : '';
    const isHls = Boolean(raw.hls === 1 || raw.hls === true || /\.m3u8(\?|$)/i.test(url));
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
      codec: String(raw.codec || (isHls ? 'HLS' : 'MP3')).toUpperCase(),
      hls: isHls,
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

    let fetched = false;
    try {
      const [cn, hk, tw] = await Promise.allSettled([
        rbFetch('/json/stations/search?countrycode=CN&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=60', preferredMirror, signal),
        rbFetch('/json/stations/search?countrycode=HK&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=25', preferredMirror, signal),
        rbFetch('/json/stations/search?countrycode=TW&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=25', preferredMirror, signal)
      ]);

      fetched = [cn, hk, tw].some(result => result.status === 'fulfilled' && Array.isArray(result.value.data));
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
    if (!fetched) throw new Error('电台目录暂时不可用');

    return out;
  }

  const COUNTRY_ZH_OVERRIDES = {
    CN: '中国大陆',
    HK: '中国香港',
    TW: '中国台湾',
    MO: '中国澳门',
    XK: '科索沃'
  };
  const COUNTRY_EN_OVERRIDES = {
    XK: 'Kosovo'
  };

  let regionZhNames = null;
  let regionEnNames = null;
  function getRegionName(code, lang) {
    const upper = String(code || '').trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(upper)) return upper;
    if (lang === 'zh' && COUNTRY_ZH_OVERRIDES[upper]) return COUNTRY_ZH_OVERRIDES[upper];
    if (lang === 'en' && COUNTRY_EN_OVERRIDES[upper]) return COUNTRY_EN_OVERRIDES[upper];
    try {
      if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
        if (lang === 'zh') {
          if (!regionZhNames) regionZhNames = new Intl.DisplayNames(['zh-CN'], { type: 'region' });
          return regionZhNames.of(upper) || upper;
        }
        if (!regionEnNames) regionEnNames = new Intl.DisplayNames(['en'], { type: 'region' });
        return regionEnNames.of(upper) || upper;
      }
    } catch {}
    return upper;
  }

  function makeCountryEntry(code, count = 0) {
    const upper = String(code || '').trim().toUpperCase();
    const nameZh = getRegionName(upper, 'zh');
    const nameEn = getRegionName(upper, 'en');
    return {
      code: upper,
      nameZh,
      nameEn,
      count: Math.max(0, Number(count) || 0),
      search: `${upper} ${nameZh} ${nameEn}`.toLowerCase()
    };
  }

  const POPULAR_COUNTRY_CODES = ['CN', 'HK', 'TW', 'US', 'GB', 'JP', 'FR', 'DE', 'KR', 'CA', 'AU', 'SG'];
  const FALLBACK_COUNTRIES = POPULAR_COUNTRY_CODES.map(code => makeCountryEntry(code, 0));

  async function fetchGlobalCountries(preferredMirror = 'auto', signal) {
    const res = await rbFetch('/json/countrycodes?hidebroken=true&order=stationcount&reverse=true', preferredMirror, signal);
    const byCode = new Map();
    for (const item of (res.data || [])) {
      const code = String(item?.name || '').trim().toUpperCase();
      if (!/^[A-Z]{2}$/.test(code)) continue;
      const count = Number(item?.stationcount || 0);
      if (count <= 0) continue;
      const prev = byCode.get(code);
      if (!prev || count > prev.count) {
        byCode.set(code, makeCountryEntry(code, count));
      }
    }
    const countries = [...byCode.values()].sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
    return { countries, mirror: res.mirror, latencyMs: res.latencyMs };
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
  function curatedDefaults(ntsNow1 = '伦敦独立音乐直播', ntsNow2 = '先锋电子与实验电台') {
    const stations = [];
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
    return stations;
  }

  async function fetchCurated(signal) {
    const t0 = performance.now();
    let fallback = true;

    // 1. NTS Live 1 & 2 (fetch real-time show titles)
    let ntsNow1, ntsNow2;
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

    const stations = curatedDefaults(ntsNow1, ntsNow2);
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
        fallback = !Array.isArray(d?.results);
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

    return { stations, fallback, latencyMs: Math.round(performance.now() - t0) };
  }

  async function fetchLanguageLearning(preferredMirror = 'auto', signal) {
    const t0 = performance.now();
    const out = LANGUAGE_EVERGREEN.map(x => ({ ...x, streams: x.streams.slice() }));
    const seenUrls = new Set(out.map(x => x.streams[0]));
    const seenNames = new Set(out.map(x => x.name.toLowerCase()));

    const queries = [
      ['en', '/json/stations/search?language=english&tag=news&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=10'],
      ['ja', '/json/stations/search?countrycode=JP&tag=news&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=10'],
      ['ko', '/json/stations/search?countrycode=KR&tag=news&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=8'],
      ['fr', '/json/stations/search?language=french&tag=news&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=8'],
      ['de', '/json/stations/search?language=german&tag=news&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=8'],
      ['es', '/json/stations/search?language=spanish&tag=news&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=8'],
      ['yue', '/json/stations/search?language=cantonese&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=8']
    ];

    const langNames = { en: '英语', ja: '日语', ko: '韩语', fr: '法语', de: '德语', es: '西班牙语', yue: '粤语' };
    let fetched = false;
    try {
      const results = await Promise.allSettled(queries.map(([, q]) => rbFetch(q, preferredMirror, signal)));
      fetched = results.some(result => result.status === 'fulfilled' && Array.isArray(result.value.data));
      results.forEach((res, idx) => {
        if (res.status !== 'fulfilled' || !Array.isArray(res.value.data)) return;
        const langKey = queries[idx][0];
        for (const item of res.value.data) {
          const st = mapRbStation(item, 'language');
          if (!st) continue;
          const u = st.streams[0];
          const nm = st.name.toLowerCase();
          if (seenUrls.has(u) || seenNames.has(nm)) continue;
          seenUrls.add(u);
          seenNames.add(nm);
          st.langKey = langKey;
          st.language = langNames[langKey] || st.language;
          st.genre = `${langNames[langKey]}实时新闻`;
          out.push(st);
        }
      });
    } catch {}
    if (!fetched) throw new Error('电台目录暂时不可用');

    return { stations: out, latencyMs: Math.round(performance.now() - t0) };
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
        const url = normalizeStreamUrl(files[key]);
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
          codec: /\.m3u8(\?|$)/i.test(url) ? 'HLS' : 'AUDIO',
          hls: /\.m3u8(\?|$)/i.test(url),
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
        const normUrl = normalizeStreamUrl(line);
        if (isSafeStreamUrl(normUrl) && !seen.has(normUrl)) {
          seen.add(normUrl);
          const name = pendingName || new URL(normUrl).pathname.split('/').pop() || '未命名电台';
          out.push({
            id: hashId('sub', normUrl),
            source: 'custom',
            name,
            subtitle: pendingGroup || originLabel,
            badge: 'M3U',
            freq: stableFreq(normUrl),
            country: '自定义',
            countryCode: '',
            language: '',
            genre: pendingGroup || '自定义',
            codec: /\.m3u8(\?|$)/i.test(normUrl) ? 'HLS' : 'AUDIO',
            hls: /\.m3u8(\?|$)/i.test(normUrl),
            bitrate: 0,
            favicon: pendingLogo,
            cors: inferCorsSafe(normUrl),
            streams: [normUrl]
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
    LANGUAGE_EVERGREEN,
    CURATED_EVERGREEN: curatedDefaults(),
    countryLabel,
    isSafeHttps,
    isSafeStreamUrl,
    normalizeStreamUrl,
    isKnownBlockedHlsUrl,
    migrateStation,
    stableFreq,
    hashId,
    inferCorsSafe,
    fetchChineseLive,
    POPULAR_COUNTRY_CODES,
    FALLBACK_COUNTRIES,
    makeCountryEntry,
    fetchGlobalCountries,
    searchGlobalRadio,
    fetchSomaFM,
    fetchCurated,
    fetchLanguageLearning,
    fetchFipNowPlaying,
    parsePlaylist
  });
})();
