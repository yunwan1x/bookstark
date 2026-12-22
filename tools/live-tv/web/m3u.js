/* Browser-side M3U / M3U8 World TV parser — ported cleanly from services/worldtv/catalog.go */
(() => {
  'use strict';

  const DEFAULT_SOURCE = 'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8';
  const PRESET_SOURCES = [
    {
      label: 'Free-TV 全球精选',
      url: 'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8',
      note: '主流免费公共电视台，按国家/地区归类'
    },
    {
      label: 'IPTV-org 华语精选',
      url: 'https://iptv-org.github.io/iptv/languages/zho.m3u',
      note: '中文语种公开频道集合'
    },
    {
      label: 'IPTV-org 全球新闻',
      url: 'https://iptv-org.github.io/iptv/categories/news.m3u',
      note: '全球国际新闻直播台'
    }
  ];

  const MAX_BYTES = 8 * 1024 * 1024;
  const MAX_CHANNELS = 20000;
  const EXTERNAL_DOMAINS = ['youtube.com', 'youtu.be', 'twitch.tv', 'dailymotion.com'];
  const SERVER_PROXY_EXACT_HOSTS = new Set([
    'github.com',
    'raw.githubusercontent.com',
    'gist.githubusercontent.com',
    'api.github.com',
    'codeload.github.com',
    'objects.githubusercontent.com',
    'release-assets.githubusercontent.com'
  ]);

  function isServerProxiedURL(raw) {
    if (!isHttpsURL(raw)) return false;
    try {
      const h = new URL(raw).hostname.toLowerCase().replace(/\.$/, '');
      if (SERVER_PROXY_EXACT_HOSTS.has(h)) return true;
      return h.endsWith('.github.io') && h.length > '.github.io'.length;
    } catch {
      return false;
    }
  }

  const regionNames = typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['zh-CN'], { type: 'region' })
    : null;

  function countryLabel(codeOrName, fallbackGroup) {
    const raw = String(codeOrName || '').trim();
    if (/^[A-Za-z]{2}$/.test(raw)) {
      const upper = raw.toUpperCase();
      try {
        return regionNames ? (regionNames.of(upper) || upper) : upper;
      } catch {
        return upper;
      }
    }
    return raw || String(fallbackGroup || '').trim() || '未标注';
  }

  function countryCode(channel) {
    const raw = String(channel?.country || '').trim();
    if (/^[A-Za-z]{2}$/.test(raw)) return raw.toUpperCase();
    const label = countryLabel(raw, channel?.group);
    return label.slice(0, 2).toUpperCase();
  }

  function isSafeWebURL(raw) {
    if (!raw || /[\r\n\t\\]/.test(raw)) return false;
    try {
      const u = new URL(raw);
      return (u.protocol === 'https:' || u.protocol === 'http:') && Boolean(u.hostname) && !u.username && !u.password;
    } catch {
      return false;
    }
  }

  function isHttpsURL(raw) {
    if (!isSafeWebURL(raw)) return false;
    try {
      return new URL(raw).protocol === 'https:';
    } catch {
      return false;
    }
  }

  function hashId(input) {
    // Fast deterministic FNV-1a 64-bit-like hex (two 32-bit lanes) for synchronous browser parsing
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < input.length; i++) {
      const c = input.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (c + i) & 0xff;
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return 'wtv_' + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }

  function parseM3U(text) {
    if (typeof text !== 'string') throw new Error('订阅内容不是有效文本');
    if (text.length > MAX_BYTES) throw new Error('订阅列表超过 8 MiB 上限');
    const trimmed = text.replace(/^\uFEFF/, '').trimStart();
    if (!trimmed.startsWith('#EXTM3U')) {
      throw new Error('订阅内容不是标准 M3U / M3U8 频道列表（缺少 #EXTM3U 头）');
    }

    const lines = trimmed.split(/\r?\n/);
    const rows = [];
    const seen = new Set();
    let attrs = null;
    let title = '';
    const attrRe = /([\w-]+)="([^"]*)"/g;

    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx].trim();
      if (!line) continue;

      if (line.startsWith('#EXTINF:')) {
        attrs = Object.create(null);
        attrRe.lastIndex = 0;
        let m;
        while ((m = attrRe.exec(line)) !== null) {
          attrs[m[1].toLowerCase()] = m[2];
        }
        let quoted = false;
        title = '';
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"') quoted = !quoted;
          else if (ch === ',' && !quoted) {
            title = line.slice(i + 1).trim();
            break;
          }
        }
      } else if (!line.startsWith('#') && attrs !== null) {
        const cleanTitle = title.replace(/[ⓈⒼⓎⓉ]/g, '').trim();
        const name = (attrs['tvg-name'] || '').trim() || cleanTitle;
        if (name && isSafeWebURL(line)) {
          const country = (attrs['tvg-country'] || '').trim();
          const group = (attrs['group-title'] || '').trim() || '其他';
          const key = (attrs['tvg-id'] || '').trim() || `${country}|${group}|${name.toLowerCase()}`;
          const id = hashId(key);

          let host = '';
          try { host = new URL(line).hostname.toLowerCase(); } catch {}
          const external = EXTERNAL_DOMAINS.some(d => host === d || host.endsWith('.' + d));
          const rawLogo = (attrs['tvg-logo'] || '').trim();
          const logo = isHttpsURL(rawLogo) ? rawLogo : '';
          const language = (attrs['tvg-language'] || '').trim();
          const geo = title.includes('Ⓖ') || /\[geo-blocked\]/i.test(title);

          if (!seen.has(id)) {
            seen.add(id);
            rows.push({
              id,
              name,
              country,
              group,
              logo,
              url: line,
              external,
              geo,
              language
            });
            if (rows.length > MAX_CHANNELS) {
              throw new Error(`频道列表超过 ${MAX_CHANNELS} 个频道上限`);
            }
          }
        }
        attrs = null;
        title = '';
      }
    }

    if (rows.length === 0) {
      throw new Error('未在订阅列表中解析到有效频道');
    }
    return rows;
  }

  globalThis.LiveTVM3U = Object.freeze({
    DEFAULT_SOURCE,
    PRESET_SOURCES,
    MAX_BYTES,
    MAX_CHANNELS,
    countryLabel,
    countryCode,
    isSafeWebURL,
    isHttpsURL,
    isServerProxiedURL,
    parseM3U
  });
})();
