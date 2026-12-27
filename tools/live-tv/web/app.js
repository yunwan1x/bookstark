(() => {
  'use strict';

  const STORAGE_KEY = 'bs_live_tv_state_v1';
  const WORLD_CACHE_KEY = 'bs_live_tv_world_cache_v1';
  const $ = id => document.getElementById(id);
  const clone = v => JSON.parse(JSON.stringify(v));
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  const M3U = window.LiveTVM3U;
  const YspDir = window.LiveTVYspDirectory;

  const DEFAULT_PREFS = {
    autoFailover: true,
    lowLatency: true,
    autoHideHud: true,
    defaultTheater: false,
    apiBase: '',
    volume: 1,
    muted: false,
    lastChannelId: ''
  };

  const DEFAULT_WORLD_CONFIG = {
    source: M3U.DEFAULT_SOURCE,
    autoRefresh: true,
    intervalHours: 6
  };

  const state = {
    defaultCatalog: null,
    officialIds: {},
    domesticOverrides: {}, // { [chId]: { lines: [{id,protocol,label,url,original}], ids?: {pid,streamId} } }
    worldConfig: { ...DEFAULT_WORLD_CONFIG },
    worldCache: {
      source: '',
      checkedAt: '',
      updatedAt: '',
      durationMs: 0,
      error: '',
      channels: []
    },
    favorites: new Set(),
    prefs: { ...DEFAULT_PREFS },

    // Runtime watch state
    scope: 'cctv', // all | cctv | satellite | world | fav
    mobileTab: 'cctv', // cctv | satellite | world | fav | epg
    searchQuery: '',
    worldCountry: '',
    theater: false,
    epgOpen: true,
    epgDayOffset: 0,
    epgCache: new Map(), // `${epgCode}:${ymd}` -> { items, fetchedAt }
    epgRequestId: 0,
    epgLive: null,
    epgSidebar: null,

    // Active multi-view playback
    layout: 1, // 1 | 2 | 4
    activeSlot: 0,
    multiSound: false,
    slots: [], // TileSlot[]
    activeChannelId: '',
    activeLineIndex: 0,
    hudTimer: null,
    telemetryTimer: null,
    worldPulling: false,
    worldLocalImportSequence: 0,
    worldLocalImportRevision: 0,
    pipWindow: null,
    pipPlaceholder: null,

    // Built-in Management Studio
    manageOpen: false,
    manageTab: 'domestic', // domestic | world | prefs
    mgrDomFilter: 'all',
    mgrDomSearch: '',
    mgrDomSelectedId: '',
    mgrDomOpenLine: 0,
    mgrDomDrafts: new Map(), // chId -> { lines, ids }
    mgrWorldSearch: '',
    mgrWorldCountry: '',
    mgrWorldSelectedId: '',

    // Inline preview controllers
    domPreviewRun: 0,
    domPreviewAbort: null,
    domPreviewHls: null,
    wdPreviewRun: 0,
    wdPreviewAbort: null,
    wdPreviewHls: null,

    // Official directory dialog
    dirEntries: [],
    dirOnSelect: null
  };

  /* ==================== HELPERS ==================== */
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text !== undefined && text !== null) node.textContent = String(text);
    if (cls) node.className = cls;
    return node;
  }

  function toast(msg, type = '') {
    const root = $('toast-root');
    const item = el('div', msg, 'toast' + (type ? ' ' + type : ''));
    root.appendChild(item);
    setTimeout(() => item.remove(), 3200);
  }

  function formatTimeCN(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('zh-CN', { hour12: false, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  function dateYMD(offsetDays = 0) {
    const d = new Date(Date.now() + offsetDays * 86400000);
    // Use Beijing time (UTC+8) for CNTV EPG
    const bj = new Date(d.getTime() + (d.getTimezoneOffset() + 480) * 60000);
    const y = bj.getFullYear();
    const m = String(bj.getMonth() + 1).padStart(2, '0');
    const day = String(bj.getDate()).padStart(2, '0');
    return `${y}${m}${day}`;
  }

  function dayLabel(offset) {
    if (offset === -1) return '昨天';
    if (offset === 1) return '明天';
    return '今天';
  }

  function detectApiBase() {
    const custom = (state.prefs.apiBase || '').trim().replace(/\/+$/, '');
    if (custom && /^https?:\/\//i.test(custom)) return custom;
    if (location.origin && location.origin !== 'null' && /^https?:\/\//i.test(location.origin) && !/^tool-[a-f0-9]{32}\./i.test(location.hostname)) {
      return location.origin.replace(/\/+$/, '');
    }
    try {
      if (document.referrer && /^https?:\/\//i.test(document.referrer)) {
        return new URL(document.referrer).origin;
      }
    } catch {}
    return 'https://cloud.vs2010wy.top';
  }

  function officialKeyOfChannel(ch) {
    if (!ch || !Array.isArray(ch.sources)) return '';
    for (const s of ch.sources) {
      const raw = String(s.original || s.url || '');
      if (raw.startsWith('cctvlive://')) return raw.slice('cctvlive://'.length);
    }
    return '';
  }

  function defaultLinesOf(ch) {
    if (ch.externalOnly) {
      return [{ id: 'official', protocol: 'web', label: '央视频官网入口', url: ch.officialUrl || '', original: ch.officialUrl || '' }];
    }
    const sources = Array.isArray(ch.sources) ? ch.sources.slice() : [];
    sources.sort((a, b) => Number(b.id === ch.preferredSourceId) - Number(a.id === ch.preferredSourceId));
    return sources.map(s => ({
      id: s.id || '',
      protocol: s.protocol || 'https',
      label: s.label || '内置线路',
      url: s.url || s.original || '',
      original: s.original || s.url || ''
    }));
  }

  function defaultIdsOf(ch) {
    const key = officialKeyOfChannel(ch);
    if (!key || !state.officialIds[key]) return null;
    return clone(state.officialIds[key]);
  }

  function effectiveDomesticConfig(ch) {
    const def = { lines: defaultLinesOf(ch), ids: defaultIdsOf(ch) };
    const ov = state.domesticOverrides[ch.id];
    if (!ov) return def;
    return {
      lines: Array.isArray(ov.lines) && ov.lines.length ? clone(ov.lines) : def.lines,
      ids: ov.ids ? clone(ov.ids) : def.ids
    };
  }

  function isDomesticCustomized(chId) {
    return Boolean(state.domesticOverrides[chId]);
  }

  function domesticGroup(ch) {
    return Array.isArray(ch.groupIds) && ch.groupIds.includes('satellite') ? 'satellite' : 'cctv';
  }

  function allChannels() {
    const list = [];
    if (state.defaultCatalog && Array.isArray(state.defaultCatalog.channels)) {
      for (const ch of state.defaultCatalog.channels) {
        const cfg = effectiveDomesticConfig(ch);
        const grp = domesticGroup(ch);
        const isUhd = Array.isArray(ch.groupIds) && ch.groupIds.includes('uhd');
        list.push({
          id: ch.id,
          kind: grp, // 'cctv' | 'satellite'
          uhd: isUhd,
          name: ch.name,
          shortCode: ch.shortCode || ch.name.slice(0, 4),
          displayName: ch.displayName || ch.name,
          pinyin: ch.pinyin || '',
          epgCode: ch.epgCode || '',
          externalOnly: Boolean(ch.externalOnly && cfg.lines.every(l => l.protocol === 'web')),
          officialKey: officialKeyOfChannel(ch),
          ids: cfg.ids,
          lines: cfg.lines,
          raw: ch
        });
      }
    }
    if (Array.isArray(state.worldCache.channels)) {
      for (const w of state.worldCache.channels) {
        const cLabel = M3U.countryLabel(w.country, w.group);
        list.push({
          id: w.id,
          kind: 'world',
          uhd: false,
          name: w.name,
          shortCode: M3U.countryCode(w),
          displayName: w.name,
          pinyin: (w.name + ' ' + cLabel + ' ' + (w.group || '')).toLowerCase(),
          country: w.country || '',
          countryLabel: cLabel,
          group: w.group || '其他',
          language: w.language || '',
          geo: Boolean(w.geo),
          logo: w.logo || '',
          externalOnly: Boolean(w.external),
          lines: [{
            id: 'world-main',
            protocol: w.external ? 'web' : (String(w.url).startsWith('https:') ? 'https' : 'http'),
            label: w.external ? '官网来源页' : '订阅直链',
            url: w.url,
            original: w.url
          }],
          raw: w
        });
      }
    }
    return list;
  }

  function findChannelById(id) {
    return allChannels().find(c => c.id === id) || null;
  }

  /* ==================== PERSISTENCE ==================== */
  function loadStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.domesticOverrides && typeof parsed.domesticOverrides === 'object') {
          state.domesticOverrides = parsed.domesticOverrides;
        }
        if (parsed.worldConfig && typeof parsed.worldConfig === 'object') {
          state.worldConfig = { ...DEFAULT_WORLD_CONFIG, ...parsed.worldConfig };
        }
        if (Array.isArray(parsed.favorites)) {
          state.favorites = new Set(parsed.favorites);
        }
        if (parsed.prefs && typeof parsed.prefs === 'object') {
          state.prefs = { ...DEFAULT_PREFS, ...parsed.prefs };
        }
      }
    } catch {}

    try {
      const wraw = localStorage.getItem(WORLD_CACHE_KEY);
      if (wraw) {
        const parsed = JSON.parse(wraw);
        if (parsed && Array.isArray(parsed.channels)) {
          state.worldCache = { ...state.worldCache, ...parsed };
        }
      }
    } catch {}
  }

  function saveStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        domesticOverrides: state.domesticOverrides,
        worldConfig: state.worldConfig,
        favorites: [...state.favorites],
        prefs: state.prefs
      }));
    } catch (e) {
      toast('本地配置保存失败：' + (e?.message || '存储空间不足'), 'error');
    }
  }

  function saveWorldCache() {
    try {
      localStorage.setItem(WORLD_CACHE_KEY, JSON.stringify(state.worldCache));
    } catch (e) {
      toast('全球频道缓存较大，保存受限：' + (e?.message || ''), 'error');
    }
  }

  /* ==================== STREAM RESOLVER ENGINE ==================== */
  async function resolveStreamLine(channel, line, customIds, signal) {
    const proto = line.protocol || 'https';
    const rawUrl = String(line.url || line.original || '').trim();

    if (proto === 'web') {
      return { external: true, url: rawUrl, transform: null };
    }

    if (proto === 'cctv' || rawUrl.startsWith('cctv://')) {
      if (!window.SuperliveCctv?.canResolve(rawUrl)) {
        throw new Error('不支持的央视网取流协议');
      }
      return await window.SuperliveCctv.resolve(rawUrl, { signal });
    }

    if (proto === 'cctv-live' || rawUrl.startsWith('cctvlive://')) {
      const key = rawUrl.startsWith('cctvlive://')
        ? rawUrl.slice('cctvlive://'.length)
        : (channel?.officialKey || '');
      const ids = customIds || channel?.ids || null;
      const defIds = key ? state.officialIds[key] : null;
      const isCustomIds = ids && defIds && (ids.pid !== defIds.pid || ids.streamId !== defIds.streamId);
      const base = detectApiBase();

      const buildUrl = (includeIds) => {
        const qs = new URLSearchParams();
        if (key) qs.set('channel', key);
        if (includeIds && ids?.pid && ids?.streamId) {
          qs.set('pid', ids.pid);
          qs.set('streamId', ids.streamId);
        }
        return `${base}/api/cctv-live/resolve?${qs.toString()}`;
      };

      let resp = await fetch(buildUrl(isCustomIds), {
        credentials: 'omit',
        cache: 'no-store',
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000)
      });

      // Fallback cleanly if an older BookStark server rejects extra pid/streamId query params
      if (isCustomIds && resp.status === 400 && key) {
        resp = await fetch(buildUrl(false), {
          credentials: 'omit',
          cache: 'no-store',
          signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000)
        });
      }

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.url) {
        throw new Error(data.message || data.error || `央视频取址失败 (HTTP ${resp.status})`);
      }
      return { url: data.url, transform: data.transform || null };
    }

    if (window.SuperliveResolvers?.canResolve(rawUrl)) {
      const res = await window.SuperliveResolvers.resolve(rawUrl, { signal });
      return { url: res.url, transform: null };
    }

    if (M3U.isSafeWebURL(rawUrl)) {
      if (location.protocol === 'https:' && rawUrl.startsWith('http:')) {
        return { external: true, httpBlocked: true, url: rawUrl, transform: null };
      }
      return { url: rawUrl, transform: null };
    }

    throw new Error('无效的播放地址或协议');
  }

  function createHlsInstance(transformName, lowLatency, multiView = false, playlistRefresh = null) {
    const config = {
      enableWorker: true,
      lowLatencyMode: Boolean(lowLatency),
      backBufferLength: multiView ? 8 : 30,
      maxBufferLength: multiView ? 12 : (lowLatency ? 15 : 30),
      maxMaxBufferLength: multiView ? 20 : 60,
      playlistLoadPolicy: {
        default: {
          maxTimeToFirstByteMs: 10000,
          maxLoadTimeMs: 20000,
          timeoutRetry: { maxNumRetry: 3, retryDelayMs: 500, maxRetryDelayMs: 4000 },
          errorRetry: { maxNumRetry: 4, retryDelayMs: 1000, maxRetryDelayMs: 6000 }
        }
      }
    };
    if (transformName && window.SuperliveTransforms?.supported(transformName)) {
      config.fLoader = window.SuperliveTransforms.createFragmentLoader(transformName, window.Hls);
    }
    if (playlistRefresh && typeof window.SuperliveTransforms?.createRefreshingPlaylistLoader === 'function') {
      const pLoader = window.SuperliveTransforms.createRefreshingPlaylistLoader(window.Hls, playlistRefresh);
      if (pLoader) config.pLoader = pLoader;
    }
    return new window.Hls(config);
  }

  /* ==================== MULTI-VIEW SLOT ENGINE ==================== */
  let playerGridEl = null;

  function getPlayerGrid() {
    if (!playerGridEl) playerGridEl = $('player-grid');
    return playerGridEl;
  }

  function activeSlotObj() {
    return state.slots[state.activeSlot] || state.slots[0] || null;
  }

  function syncActiveMirror() {
    const slot = activeSlotObj();
    state.activeChannelId = slot?.channelId || '';
    state.activeLineIndex = slot?.lineIndex || 0;
  }

  function speakerSvgMarkup(muted) {
    if (muted) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6m0-6 6 6"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
  }

  function createTileSlot(index) {
    const tile = el('div', '', 'player-tile');
    tile.dataset.slot = String(index);

    const video = document.createElement('video');
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.autoplay = true;

    const badge = el('div', '', 'tile-badge');
    const indexEl = el('span', String(index + 1), 'tile-index');
    const badgeNameEl = el('span', '未选择频道', 'tile-name');
    const audioBtn = el('button', '', 'tile-audio-btn');
    audioBtn.type = 'button';
    audioBtn.setAttribute('aria-label', '切换该画面声音');
    audioBtn.title = '切换该画面声音';
    audioBtn.innerHTML = speakerSvgMarkup(true);
    badge.append(indexEl, badgeNameEl, audioBtn);

    const overlayEl = el('div', '', 'tile-overlay');
    overlayEl.hidden = true;
    const card = el('div', '', 'tile-overlay-card');
    const spinnerEl = el('div', '', 'spinner');
    spinnerEl.hidden = true;
    const overlayTitleEl = el('h4', '');
    const overlayDescEl = el('p', '');
    const overlayActionsEl = el('div', '', 'tile-overlay-actions');
    card.append(spinnerEl, overlayTitleEl, overlayDescEl, overlayActionsEl);
    overlayEl.appendChild(card);

    tile.append(video, badge, overlayEl);

    const slot = {
      index,
      el: tile,
      video,
      indexEl,
      badgeNameEl,
      audioBtn,
      overlayEl,
      spinnerEl,
      overlayTitleEl,
      overlayDescEl,
      overlayActionsEl,
      channelId: '',
      lineIndex: 0,
      playRunId: 0,
      playAbort: null,
      hls: null,
      levels: [],
      currentLevel: -1,
      health: 'loading',
      telemetry: 'LIVE',
      userMuted: false,
      retryTimer: null,
      everStarted: false,
      retryCount: 0
    };

    tile.addEventListener('click', () => {
      if (state.activeSlot !== slot.index) {
        selectSlot(slot.index);
      }
      resetHudHideTimer();
    });

    audioBtn.addEventListener('click', e => {
      e.stopPropagation();
      toggleSlotAudio(slot.index);
    });

    video.addEventListener('play', () => {
      if (slot.index === state.activeSlot) updatePlayPauseIcon();
    });
    video.addEventListener('pause', () => {
      if (slot.index === state.activeSlot) updatePlayPauseIcon();
    });
    video.addEventListener('enterpictureinpicture', syncPipUI);
    video.addEventListener('leavepictureinpicture', syncPipUI);
    video.addEventListener('webkitpresentationmodechanged', syncPipUI);

    return slot;
  }

  function destroySlotHls(slot) {
    if (!slot) return;
    clearTimeout(slot.retryTimer);
    slot.retryTimer = null;
    slot.playAbort?.abort();
    slot.playAbort = null;
    if (slot.hls) {
      try { slot.hls.destroy(); } catch {}
      slot.hls = null;
    }
    slot.levels = [];
    slot.currentLevel = -1;
    try {
      slot.video.pause();
      slot.video.removeAttribute('src');
      slot.video.load();
    } catch {}
  }

  function destroySlot(slot) {
    if (!slot) return;
    slot.playRunId++;
    if (document.pictureInPictureElement === slot.video) {
      document.exitPictureInPicture().catch(() => {});
    }
    destroySlotHls(slot);
    slot.el.remove();
  }

  function showGlobalOverlay(title, desc, opts = {}) {
    $('video-overlay').hidden = false;
    $('overlay-spinner').hidden = !opts.loading;
    $('overlay-title').textContent = title;
    $('overlay-desc').textContent = desc;
    const actions = $('overlay-actions');
    actions.replaceChildren();
    if (Array.isArray(opts.actions)) {
      for (const act of opts.actions) {
        if (act.href) {
          const a = el('a', act.label, act.primary ? 'primary-btn' : 'outline-btn');
          a.href = act.href;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          actions.appendChild(a);
        } else {
          const b = el('button', act.label, act.primary ? 'primary-btn' : 'outline-btn');
          b.type = 'button';
          b.onclick = act.onClick;
          actions.appendChild(b);
        }
      }
    }
  }

  function showSlotOverlay(slot, title, desc, opts = {}) {
    if (!slot) return;
    slot.overlayEl.hidden = false;
    slot.spinnerEl.hidden = !opts.loading;
    slot.overlayTitleEl.textContent = title;
    slot.overlayDescEl.textContent = desc;
    slot.overlayActionsEl.replaceChildren();
    if (Array.isArray(opts.actions)) {
      for (const act of opts.actions) {
        if (act.href) {
          const a = el('a', act.label, act.primary ? 'primary-btn' : 'outline-btn');
          a.href = act.href;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.addEventListener('click', e => e.stopPropagation());
          slot.overlayActionsEl.appendChild(a);
        } else {
          const b = el('button', act.label, act.primary ? 'primary-btn' : 'outline-btn');
          b.type = 'button';
          b.onclick = e => {
            e.stopPropagation();
            act.onClick?.();
          };
          slot.overlayActionsEl.appendChild(b);
        }
      }
    }
  }

  function hideSlotOverlay(slot) {
    if (!slot) return;
    slot.overlayEl.hidden = true;
  }

  function setLineHealth(healthState) {
    $('line-health-dot').dataset.state = healthState;
  }

  function syncLayoutUI() {
    const stage = $('video-stage');
    const grid = getPlayerGrid();
    stage.dataset.layout = String(state.layout);
    grid.dataset.layout = String(state.layout);

    document.querySelectorAll('#layout-controls .layout-btn').forEach(btn => {
      const on = Number(btn.dataset.layout) === state.layout;
      btn.setAttribute('aria-pressed', String(on));
    });

    const multiBtn = $('btn-multi-audio');
    multiBtn.hidden = state.layout <= 1;
    multiBtn.classList.toggle('active', state.multiSound);
    multiBtn.setAttribute('aria-pressed', String(state.multiSound));
    $('multi-audio-count').textContent = state.multiSound ? '+' : '1';

    const slotTag = $('hud-slot-tag');
    slotTag.hidden = state.layout <= 1;
    slotTag.textContent = `画面 ${state.activeSlot + 1}`;

    if (state.pipPlaceholder) {
      const h3 = state.pipPlaceholder.querySelector('h3');
      if (h3) h3.textContent = `画中画浮动窗口播放中（${state.layout} 画面）`;
    }

    state.slots.forEach((s, idx) => {
      s.index = idx;
      s.el.dataset.slot = String(idx);
      s.indexEl.textContent = String(idx + 1);
      s.el.classList.toggle('is-active', idx === state.activeSlot);
    });
  }

  function applyAudioRouting() {
    const vol = Math.max(0, Math.min(1, Number(state.prefs.volume ?? 1)));
    state.slots.forEach((slot, idx) => {
      let muted = false;
      if (state.layout === 1) {
        muted = Boolean(state.prefs.muted) || vol === 0;
      } else if (state.multiSound) {
        muted = Boolean(slot.userMuted) || vol === 0;
      } else {
        muted = idx !== state.activeSlot || Boolean(state.prefs.muted) || vol === 0;
      }
      slot.video.volume = vol;
      slot.video.muted = muted;
      slot.audioBtn.classList.toggle('unmuted', !muted);
      slot.audioBtn.innerHTML = speakerSvgMarkup(muted);
      slot.audioBtn.title = muted ? '开启该画面声音' : '静音该画面';
    });

    const multiBtn = $('btn-multi-audio');
    multiBtn.classList.toggle('active', state.multiSound);
    multiBtn.setAttribute('aria-pressed', String(state.multiSound));
    $('multi-audio-count').textContent = state.multiSound ? '+' : '1';
    syncVolumeUI();
  }

  function toggleMultiSound() {
    if (state.layout <= 1) return;
    state.multiSound = !state.multiSound;
    if (state.multiSound) {
      state.slots.forEach(s => { s.userMuted = false; });
      if (state.prefs.volume === 0) state.prefs.volume = 0.8;
      toast('已开启多画面同时有声', 'ok');
    } else {
      toast(`已切换为仅聚焦画面（画面 ${state.activeSlot + 1}）有声`, '');
    }
    applyAudioRouting();
  }

  function toggleSlotAudio(slotIndex) {
    const slot = state.slots[slotIndex];
    if (!slot) return;
    // Older settings could persist a zero volume that no mute button could undo.
    if (state.prefs.volume === 0) {
      state.prefs.volume = 0.5;
      state.prefs.muted = true;
      state.slots.forEach(s => { s.userMuted = true; });
    }
    if (state.layout > 1 && state.multiSound) {
      slot.userMuted = !slot.userMuted;
      applyAudioRouting();
      return;
    }
    if (slotIndex !== state.activeSlot) {
      state.prefs.muted = false;
      selectSlot(slotIndex);
      saveStorage();
      return;
    }
    state.prefs.muted = !state.prefs.muted;
    applyAudioRouting();
    saveStorage();
  }

  function pickDefaultChannelForNewSlot() {
    const used = new Set(state.slots.map(s => s.channelId).filter(Boolean));
    const all = allChannels();
    const visible = visibleChannels();

    const preferredIds = ['10001', '10002', '10005', '10013', '10006', '10008', '10004', '10003'];
    if (state.scope === 'world' || state.scope === 'fav') {
      const fromVisible = visible.find(c => !c.externalOnly && !used.has(c.id));
      if (fromVisible) return fromVisible;
    }
    for (const id of preferredIds) {
      if (used.has(id)) continue;
      const hit = all.find(c => c.id === id && !c.externalOnly);
      if (hit) return hit;
    }
    const nextVisible = visible.find(c => !c.externalOnly && !used.has(c.id));
    if (nextVisible) return nextVisible;
    const nextAny = all.find(c => !c.externalOnly && !used.has(c.id));
    if (nextAny) return nextAny;
    return all[0] || null;
  }

  function syncFocusedSlotUI() {
    syncActiveMirror();
    syncLayoutUI();
    applyAudioRouting();

    const slot = activeSlotObj();
    const ch = slot ? findChannelById(slot.channelId) : null;
    if (ch) {
      updateStageIdentity(ch, slot);
      renderLineMenu(ch, slot);
      renderQualityMenu(slot.levels, slot.currentLevel, slot);
      setLineHealth(slot.health || 'ok');
      $('telemetry-text').textContent = slot.telemetry || 'LIVE';
      renderEpgPanel(ch);
    } else {
      $('quality-wrap').hidden = true;
    }
    updatePlayPauseIcon();
    renderChannelList();
  }

  function selectSlot(slotIndex) {
    if (slotIndex < 0 || slotIndex >= state.slots.length) return;
    state.activeSlot = slotIndex;
    const slot = activeSlotObj();
    if (slot?.channelId) {
      state.prefs.lastChannelId = slot.channelId;
      saveStorage();
    }
    syncFocusedSlotUI();
    resetHudHideTimer();
  }

  async function setLayout(nextLayout) {
    const target = [1, 2, 4].includes(Number(nextLayout)) ? Number(nextLayout) : 1;
    const grid = getPlayerGrid();

    if (state.slots.length === 0) {
      state.layout = target;
      for (let i = 0; i < target; i++) {
        const slot = createTileSlot(i);
        state.slots.push(slot);
        grid.appendChild(slot.el);
      }
      state.activeSlot = 0;
      syncLayoutUI();
      applyAudioRouting();
      return;
    }

    if (target === state.layout && state.slots.length === target) return;

    const prev = state.slots.length;
    state.layout = target;

    if (target < prev) {
      // Preserve currently focused slot without rebuffering when shrinking
      let keepIndices = [];
      if (state.activeSlot < target) {
        for (let i = 0; i < target; i++) keepIndices.push(i);
      } else {
        keepIndices.push(state.activeSlot);
        for (let i = 0; i < prev && keepIndices.length < target; i++) {
          if (i !== state.activeSlot) keepIndices.push(i);
        }
      }
      const keepSet = new Set(keepIndices);
      const nextSlots = [];
      for (const idx of keepIndices) nextSlots.push(state.slots[idx]);
      state.slots.forEach((s, idx) => {
        if (!keepSet.has(idx)) destroySlot(s);
      });
      state.slots = nextSlots;
      state.slots.forEach((s, i) => {
        s.index = i;
        grid.appendChild(s.el);
      });
      state.activeSlot = state.activeSlot < target ? state.activeSlot : 0;
      if (target === 1) state.multiSound = false;
      syncFocusedSlotUI();
      return;
    }

    // Expanding from prev -> target
    const newSlots = [];
    for (let i = prev; i < target; i++) {
      const slot = createTileSlot(i);
      const ch = pickDefaultChannelForNewSlot();
      if (ch) {
        slot.channelId = ch.id;
        slot.lineIndex = 0;
        slot.badgeNameEl.textContent = ch.name;
      }
      state.slots.push(slot);
      grid.appendChild(slot.el);
      newSlots.push(slot);
    }

    syncLayoutUI();
    applyAudioRouting();
    const focused = activeSlotObj();
    const focusedCh = focused ? findChannelById(focused.channelId) : null;
    if (focused && focusedCh) updateStageIdentity(focusedCh, focused);
    renderChannelList();

    for (const slot of newSlots) {
      if (slot.channelId) {
        playSlotLine(slot, 0);
      }
    }
  }

  async function selectChannel(channelId, lineIndex = 0, targetSlotIndex = state.activeSlot) {
    const ch = findChannelById(channelId);
    if (!ch) return;

    if (!state.slots.length) {
      await setLayout(1);
    }

    const idx = Math.max(0, Math.min(targetSlotIndex, state.slots.length - 1));
    const slot = state.slots[idx];
    slot.channelId = ch.id;
    slot.lineIndex = Math.max(0, Math.min(lineIndex, Math.max(0, ch.lines.length - 1)));
    slot.everStarted = false;
    slot.retryCount = 0;
    slot.badgeNameEl.textContent = ch.name;

    if (idx === state.activeSlot) {
      state.prefs.lastChannelId = ch.id;
      saveStorage();
      syncActiveMirror();
      renderChannelList();
      updateStageIdentity(ch, slot);
      renderLineMenu(ch, slot);
      renderEpgPanel(ch);
    } else {
      renderChannelList();
    }

    await playSlotLine(slot, 0);
  }

  function updateStageIdentity(ch, slot = activeSlotObj()) {
    const lineIdx = slot ? slot.lineIndex : 0;
    $('osd-channel-name').textContent = ch.name;
    $('stage-channel-name').textContent = state.layout > 1 ? `[画面 ${state.activeSlot + 1}] ${ch.name}` : ch.name;
    const badge = ch.kind === 'world'
      ? (ch.countryLabel || '全球')
      : (ch.uhd ? '超高清' : ch.kind === 'satellite' ? '卫视' : '央视');
    $('stage-channel-badge').textContent = badge;

    const line = ch.lines[lineIdx];
    $('current-line-label').textContent = line
      ? `线路 ${lineIdx + 1} · ${line.label}`
      : '无可用线路';

    const fav = state.favorites.has(ch.id);
    const favBtn = $('btn-fav');
    favBtn.classList.toggle('active', fav);
    favBtn.setAttribute('aria-pressed', String(fav));
    $('room-star').setAttribute('aria-pressed', String(fav));
    favBtn.querySelector('polygon').setAttribute('fill', fav ? 'currentColor' : 'none');

    if (ch.kind === 'world') {
      $('stage-now-program').textContent = `${ch.countryLabel} · ${ch.group}${ch.language ? ' · ' + ch.language : ''}`;
      $('stage-next-program').textContent = ch.geo ? '提示：该频道可能受源站地区限制' : '视频由浏览器直连源站播放';
    }
  }

  function renderLineMenu(ch, slot = activeSlotObj()) {
    const menu = $('line-menu');
    menu.replaceChildren();
    const curLineIdx = slot ? slot.lineIndex : 0;
    ch.lines.forEach((line, idx) => {
      const btn = el('button', '', 'hud-menu-item' + (idx === curLineIdx ? ' active' : ''));
      btn.type = 'button';
      btn.setAttribute('role', 'menuitem');
      const left = el('span', `线路 ${idx + 1} · ${line.label}`);
      const tag = el('small', idx === 0 ? '首选' : '备用');
      btn.append(left, tag);
      btn.onclick = () => {
        menu.hidden = true;
        $('btn-line-picker').setAttribute('aria-expanded', 'false');
        const active = activeSlotObj();
        if (!active) return;
        active.lineIndex = idx;
        syncActiveMirror();
        updateStageIdentity(ch, active);
        renderLineMenu(ch, active);
        playSlotLine(active, 0);
      };
      menu.appendChild(btn);
    });
  }

  function renderQualityMenu(levels, currentLevel, slot = activeSlotObj()) {
    const wrap = $('quality-wrap');
    const menu = $('quality-menu');
    if (!levels || levels.length <= 1) {
      wrap.hidden = true;
      return;
    }
    wrap.hidden = false;
    menu.replaceChildren();

    const makeItem = (label, idx) => {
      const btn = el('button', label, 'hud-menu-item' + (idx === currentLevel ? ' active' : ''));
      btn.type = 'button';
      btn.onclick = () => {
        if (slot) {
          slot.currentLevel = idx;
          if (slot.hls) slot.hls.currentLevel = idx;
        }
        $('current-quality-label').textContent = label;
        menu.hidden = true;
        $('btn-quality-picker').setAttribute('aria-expanded', 'false');
        renderQualityMenu(levels, idx, slot);
      };
      return btn;
    };

    menu.appendChild(makeItem('自动', -1));
    levels.forEach((lv, idx) => {
      const label = lv.height ? `${lv.height}P` : `${Math.round((lv.bitrate || 0) / 1000)}k`;
      menu.appendChild(makeItem(label, idx));
    });
    if (currentLevel === -1) {
      $('current-quality-label').textContent = '自动';
    } else if (levels[currentLevel]) {
      const lv = levels[currentLevel];
      $('current-quality-label').textContent = lv.height ? `${lv.height}P` : `${Math.round((lv.bitrate || 0) / 1000)}k`;
    }
  }

  async function playSlotLine(slot, failoverDepth = 0, reconnecting = false, fallbackUrls = null, fallbackIndex = 0) {
    if (!slot) return;
    const ch = findChannelById(slot.channelId);
    const isFocused = () => slot.index === state.activeSlot;

    if (!ch || !ch.lines.length) {
      destroySlotHls(slot);
      slot.health = 'error';
      slot.telemetry = '无可用线路';
      if (isFocused()) {
        setLineHealth('error');
        $('telemetry-text').textContent = slot.telemetry;
      }
      showSlotOverlay(slot, '暂无可用线路', '请前往「频道与源管理」为该频道添加播放线路。', {
        actions: [{ label: '打开频道与源管理', primary: true, onClick: () => openManage('domestic', ch?.id) }]
      });
      return;
    }

    slot.badgeNameEl.textContent = ch.name;
    const line = ch.lines[slot.lineIndex] || ch.lines[0];
    const runId = ++slot.playRunId;
    destroySlotHls(slot);
    const ac = new AbortController();
    slot.playAbort = ac;
    slot.health = 'loading';
    slot.telemetry = '连接中…';
    if (isFocused()) {
      $('quality-wrap').hidden = true;
      setLineHealth('loading');
      $('telemetry-text').textContent = '连接中…';
    }
    showSlotOverlay(slot, `正在连接 ${ch.name}`, `线路 ${slot.lineIndex + 1}：${line.label}`, { loading: true });

    try {
      const resolved = Array.isArray(fallbackUrls) && fallbackUrls[fallbackIndex]
        ? { url: fallbackUrls[fallbackIndex], fallbacks: fallbackUrls.slice(fallbackIndex + 1), transform: fallbackUrls.transform || null }
        : await resolveStreamLine(ch, line, ch.ids, ac.signal);
      if (ac.signal.aborted || runId !== slot.playRunId) return;

      if (resolved.external) {
        slot.health = 'ok';
        slot.telemetry = '外部入口';
        if (isFocused()) {
          setLineHealth('ok');
          $('telemetry-text').textContent = '外部入口';
        }
        const reason = resolved.httpBlocked
          ? '该源仅提供 HTTP 地址，受浏览器 HTTPS 安全策略限制，请在新标签页打开观看。'
          : '该频道提供官方网页或外部平台入口，请在新标签页中观看。';
        showSlotOverlay(slot, ch.name, reason, {
          actions: [
            { label: '在新窗口打开来源 ↗', href: resolved.url, primary: true },
            { label: '管理此频道线路', onClick: () => openManage(ch.kind === 'world' ? 'world' : 'domestic', ch.id) }
          ]
        });
        return;
      }

      const resolvedAt = Date.now();
      const activeUrls = Array.isArray(fallbackUrls) && fallbackUrls[fallbackIndex]
        ? fallbackUrls
        : Object.assign([resolved.url, ...(Array.isArray(resolved.fallbacks) ? resolved.fallbacks : [])].filter(Boolean), { transform: resolved.transform || null, resolvedAt });

      const video = slot.video;
      applyAudioRouting();

      let markedPlaying = false;
      const isCurrent = () => !ac.signal.aborted && runId === slot.playRunId;
      const playback = LiveTVPlaybackWatch.watch(video, ac.signal, () => {
        onFailure('直播画面停止更新');
      });
      const startupTimer = setTimeout(() => onFailure('直播连接超时'), 25000);
      let recoveryTimer = null;
      const clearRecoveryTimer = () => {
        if (recoveryTimer) {
          clearTimeout(recoveryTimer);
          recoveryTimer = null;
        }
      };
      ac.signal.addEventListener('abort', () => {
        clearTimeout(startupTimer);
        clearRecoveryTimer();
      }, { once: true });

      const onPlaying = () => {
        if (markedPlaying || !isCurrent()) return;
        markedPlaying = true;
        slot.everStarted = true;
        clearTimeout(startupTimer);
        hideSlotOverlay(slot);
        slot.health = 'ok';
        slot.telemetry = 'LIVE';
        if (isFocused()) {
          setLineHealth('ok');
          $('telemetry-text').textContent = 'LIVE';
          updatePlayPauseIcon();
        }
      };
      const onFailure = (reason) => {
        if (!isCurrent()) return;
        clearRecoveryTimer();
        if (playback.stable) slot.retryCount = 0;
        const depth = playback.stable ? 0 : failoverDepth;
        const urlsFresh = (Date.now() - (activeUrls?.resolvedAt || resolvedAt)) < 90000;
        if (!playback.stable && urlsFresh && activeUrls && fallbackIndex + 1 < activeUrls.length) {
          playSlotLine(slot, depth, true, activeUrls, fallbackIndex + 1);
          return;
        }
        if (playback.started && (!reconnecting || playback.stable)) {
          const delay = Math.min(2000 * (2 ** Math.min(slot.retryCount, 3)), 15000);
          slot.retryCount++;
          destroySlotHls(slot);
          showSlotOverlay(slot, `正在重连 ${ch.name}`, '网络或源站波动，正在自动恢复…', { loading: true });
          slot.retryTimer = setTimeout(() => {
            if (runId === slot.playRunId) playSlotLine(slot, depth, true);
          }, delay);
          return;
        }
        handleSlotFailure(slot, ch, reason, depth, runId);
      };
      const attemptPlay = () => {
        video.play().then(() => {
          if (!video.paused && video.readyState >= 2) onPlaying();
        }).catch(error => {
          if (!isCurrent() || error?.name !== 'NotAllowedError') return;
          clearTimeout(startupTimer);
          // Autoplay blocked -> mute gracefully and retry
          if (!state.multiSound && slot.index === state.activeSlot) {
            state.prefs.muted = true;
          } else {
            slot.userMuted = true;
          }
          applyAudioRouting();
          video.play().then(() => {
            if (!video.paused && video.readyState >= 2) onPlaying();
          }).catch(retryError => {
            if (!isCurrent() || retryError?.name !== 'NotAllowedError') return;
            showSlotOverlay(slot, '点击继续播放', '浏览器需要手动开启直播。', {
              actions: [{ label: '播放', primary: true, onClick: attemptPlay }]
            });
          });
        });
      };

      video.addEventListener('playing', onPlaying, { once: true, signal: ac.signal });
      video.addEventListener('loadeddata', () => {
        if (!video.paused && video.readyState >= 2) onPlaying();
      }, { once: true, signal: ac.signal });

      const directVideo = /\.(?:mp4|m4v|webm|ogv)(?:[?#]|$)/i.test(resolved.url);
      const nativeHls = video.canPlayType('application/vnd.apple.mpegurl');
      const useHls = window.Hls?.isSupported() && !directVideo &&
        (/\.m3u8(?:[?#]|$)/i.test(resolved.url) || Boolean(resolved.transform) || !nativeHls);
      let liveStream = false;
      video.addEventListener('playing', () => {
        if (!isCurrent()) return;
        clearRecoveryTimer();
        if (isFocused()) updatePlayPauseIcon();
      }, { signal: ac.signal });

      if (!useHls) {
        video.addEventListener('error', () => {
          if (video.error?.code !== MediaError.MEDIA_ERR_ABORTED) onFailure('视频源无法解码或已断流');
        }, { signal: ac.signal });
      }
      if (!useHls && !directVideo) {
        video.addEventListener('durationchange', () => {
          liveStream ||= video.duration === Infinity;
        }, { signal: ac.signal });
      }
      video.addEventListener('ended', () => {
        if (liveStream) onFailure('直播流已结束');
      }, { signal: ac.signal });

      if (useHls) {
        const rawLineUrl = String(line.url || line.original || '').trim();
        const isCctvEmas = line.protocol === 'cctv' || /^cctv:\/\//i.test(rawLineUrl);
        const isCctvLive = line.protocol === 'cctv-live' || /^cctvlive:\/\//i.test(rawLineUrl);
        const playlistRefresh = isCctvEmas
          ? { initialUrl: resolved.url, refreshMs: 75000, resolveFresh: () => resolveStreamLine(ch, line, ch.ids, ac.signal) }
          : (isCctvLive
            ? { initialUrl: resolved.url, refreshMs: 600000, matchAnyPath: true, resolveFresh: () => resolveStreamLine(ch, line, ch.ids, ac.signal) }
            : null);
        const hls = createHlsInstance(resolved.transform, state.prefs.lowLatency, state.layout > 1, playlistRefresh);
        slot.hls = hls;

        hls.on(window.Hls.Events.MANIFEST_PARSED, (_e, data) => {
          if (!isCurrent()) return;
          slot.levels = data.levels || [];
          slot.currentLevel = -1;
          if (isFocused()) renderQualityMenu(slot.levels, -1, slot);
          attemptPlay();
        });

        hls.on(window.Hls.Events.LEVEL_SWITCHED, (_e, data) => {
          if (!isCurrent() || !hls.levels) return;
          const lv = hls.levels[data.level];
          if (lv?.height && hls.autoLevelEnabled && isFocused()) {
            $('current-quality-label').textContent = `自动 (${lv.height}P)`;
          }
        });

        hls.on(window.Hls.Events.LEVEL_LOADED, (_e, data) => {
          liveStream ||= Boolean(data.details?.live);
        });
        let mediaRecoverAt = 0;
        let mediaRecoverCount = 0;
        let networkRecoverAt = 0;
        const tryRecoverMediaError = (reason) => {
          if (!isCurrent()) return false;
          const now = Date.now();
          if (now - mediaRecoverAt < 500) return true;
          if (now - mediaRecoverAt > 60000) mediaRecoverCount = 0;
          if (mediaRecoverCount >= 3) {
            clearRecoveryTimer();
            onFailure(reason);
            return false;
          }
          mediaRecoverCount++;
          mediaRecoverAt = now;
          const prevTime = Number.isFinite(video.currentTime) ? video.currentTime : 0;
          const liveSync = Number.isFinite(hls.liveSyncPosition) ? hls.liveSyncPosition : 0;
          if (mediaRecoverCount === 2) {
            try { hls.swapAudioCodec(); } catch {}
          }
          clearRecoveryTimer();
          recoveryTimer = setTimeout(() => {
            if (!isCurrent()) return;
            if (video.paused || video.error) {
              onFailure('视频解码恢复超时');
            }
          }, 15000);
          video.addEventListener('canplay', () => {
            if (isCurrent() && video.paused) attemptPlay();
          }, { once: true, signal: ac.signal });
          try {
            hls.recoverMediaError();
            if (liveStream) {
              const targetPos = liveSync > prevTime + 1 ? liveSync : -1;
              try {
                if (targetPos > 0) hls.startLoad(targetPos);
                else hls.startLoad(-1, true);
              } catch {}
            }
          } catch {
            clearRecoveryTimer();
            onFailure(reason);
            return false;
          }
          return true;
        };
        video.addEventListener('error', () => {
          if (!isCurrent()) return;
          if (video.error?.code === MediaError.MEDIA_ERR_ABORTED) return;
          tryRecoverMediaError('视频源解码异常');
        }, { signal: ac.signal });
        hls.on(window.Hls.Events.ERROR, (_e, data) => {
          if (!isCurrent() || !data.fatal) return;
          const now = Date.now();
          if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR) {
            tryRecoverMediaError(`流媒体播放失败（${data.details || data.type}）`);
            return;
          }
          if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR && playback.started && (now - networkRecoverAt > 30000)) {
            const code = Number(data.response?.code || 0);
            if (code !== 401 && code !== 403 && code !== 404 && code !== 410) {
              networkRecoverAt = now;
              hls.startLoad();
              return;
            }
          }
          clearRecoveryTimer();
          onFailure(`流媒体播放失败（${data.details || data.type}）`);
        });

        hls.loadSource(resolved.url);
        hls.attachMedia(video);
      } else {
        video.src = resolved.url;
        attemptPlay();
      }
    } catch (err) {
      if (runId !== slot.playRunId || ac.signal.aborted) return;
      handleSlotFailure(slot, ch, err?.message || '连接失败', failoverDepth, runId);
    }
  }

  function handleSlotFailure(slot, ch, reason, failoverDepth, runId) {
    if (!slot || runId !== slot.playRunId) return;
    const isFocused = slot.index === state.activeSlot;
    destroySlotHls(slot);
    slot.health = 'error';
    slot.telemetry = '连接异常';
    if (isFocused) {
      setLineHealth('error');
      $('telemetry-text').textContent = '连接异常';
    }

    if (state.prefs.autoFailover && ch.lines.length > 1 && failoverDepth + 1 < ch.lines.length) {
      const nextIdx = (slot.lineIndex + 1) % ch.lines.length;
      slot.lineIndex = nextIdx;
      if (isFocused) {
        syncActiveMirror();
        updateStageIdentity(ch, slot);
        renderLineMenu(ch, slot);
        toast(`线路异常，已自动切换至线路 ${nextIdx + 1}：${ch.lines[nextIdx].label}`, '');
      }
      playSlotLine(slot, failoverDepth + 1);
      return;
    }

    if (slot.everStarted && slot.retryCount < 120) {
      const delay = Math.min(3000 * (2 ** Math.min(slot.retryCount, 4)), 30000);
      slot.retryCount++;
      slot.health = 'loading';
      slot.telemetry = '自动重连中…';
      if (isFocused) {
        setLineHealth('loading');
        $('telemetry-text').textContent = '自动重连中…';
      }
      showSlotOverlay(slot, `直播连接中断`, `${Math.round(delay / 1000)} 秒后自动重新连接 ${ch.name}…`, {
        loading: true,
        actions: [{ label: '立即重连', primary: true, onClick: () => { slot.retryCount = 0; playSlotLine(slot, 0); } }]
      });
      slot.retryTimer = setTimeout(() => {
        if (runId === slot.playRunId) {
          slot.lineIndex = 0;
          if (slot.index === state.activeSlot) {
            syncActiveMirror();
            updateStageIdentity(ch, slot);
            renderLineMenu(ch, slot);
          }
          playSlotLine(slot, 0, true);
        }
      }, delay);
      return;
    }

    const actions = [
      { label: '重新连接', primary: true, onClick: () => { slot.retryCount = 0; playSlotLine(slot, 0); } }
    ];
    if (ch.lines.length > 1) {
      actions.push({
        label: '切换下一线路',
        onClick: () => {
          slot.lineIndex = (slot.lineIndex + 1) % ch.lines.length;
          if (slot.index === state.activeSlot) {
            syncActiveMirror();
            updateStageIdentity(ch, slot);
            renderLineMenu(ch, slot);
          }
          playSlotLine(slot, 0);
        }
      });
    }
    actions.push({
      label: '编辑线路 / 试播',
      onClick: () => openManage(ch.kind === 'world' ? 'world' : 'domestic', ch.id)
    });
    showSlotOverlay(slot, '播放暂时不可用', reason, { actions });
  }

  function startTelemetryLoop() {
    clearInterval(state.telemetryTimer);
    state.telemetryTimer = setInterval(() => {
      advanceEpgClock();
      const slot = activeSlotObj();
      if (!slot || !slot.channelId) return;
      const video = slot.video;
      if (video.readyState < 2) return;
      const parts = ['LIVE'];
      if (video.videoHeight) parts.push(`${video.videoHeight}P`);
      if (video.buffered && video.buffered.length) {
        const ahead = Math.max(0, video.buffered.end(video.buffered.length - 1) - video.currentTime);
        parts.push(`缓冲 ${ahead.toFixed(1)}s`);
      }
      slot.telemetry = parts.join(' · ');
      $('telemetry-text').textContent = slot.telemetry;
    }, 1500);
  }

  function updatePlayPauseIcon() {
    const slot = activeSlotObj();
    const paused = !slot || slot.video.paused;
    const svg = $('icon-play-pause');
    if (paused) {
      svg.innerHTML = '<polygon points="6 4 20 12 6 20 6 4"/>';
    } else {
      svg.innerHTML = '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>';
    }
  }

  function syncVolumeUI() {
    const slot = activeSlotObj();
    const video = slot?.video;
    const muted = !video || video.muted || video.volume === 0;
    $('volume-slider').value = muted ? '0' : String(video.volume);
    $('btn-mute').setAttribute('aria-pressed', String(muted));
    $('room-mute').textContent = muted ? '已静音' : Math.round(video.volume * 100) + '%';
    $('room-mute').setAttribute('aria-pressed', String(muted));
    const svg = $('icon-volume');
    if (muted) {
      svg.innerHTML = '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6m0-6 6 6"/>';
    } else {
      svg.innerHTML = '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14"/>';
    }
  }

  function resetHudHideTimer() {
    const stage = $('video-stage');
    stage.classList.remove('hud-hidden');
    clearTimeout(state.hudTimer);
    if (!state.prefs.autoHideHud) return;
    state.hudTimer = setTimeout(() => {
      const slot = activeSlotObj();
      const overlayVisible = Boolean(slot && !slot.overlayEl.hidden) || !$('video-overlay').hidden || Boolean(state.pipWindow);
      if (slot && !slot.video.paused && !overlayVisible && $('line-menu').hidden && $('quality-menu').hidden) {
        stage.classList.add('hud-hidden');
      }
    }, 3200);
  }

  /* ==================== PICTURE-IN-PICTURE (DOCUMENT + VIDEO PIP) ==================== */
  function isPipActive() {
    return Boolean(
      state.pipWindow ||
      document.pictureInPictureElement ||
      state.slots.some(s => s.video.webkitPresentationMode === 'picture-in-picture')
    );
  }

  function syncPipUI() {
    const active = isPipActive();
    for (const id of ['btn-pip', 'btn-pip-top']) {
      const btn = $(id);
      if (!btn) continue;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
      btn.title = active ? '退出画中画 (P)' : '画中画 (P)';
    }
  }

  function queueMoveResume(wasPlayingMap) {
    const resume = () => {
      state.slots.forEach(s => {
        if (wasPlayingMap.get(s) && s.video.paused) {
          s.video.play().catch(() => {});
        }
      });
    };
    requestAnimationFrame(resume);
    setTimeout(resume, 140);
  }

  function closeDocumentPip() {
    const pipWin = state.pipWindow;
    const grid = getPlayerGrid();
    const stage = $('video-stage');
    state.pipWindow = null;

    const wasPlaying = new Map(state.slots.map(s => [s, !s.video.paused]));

    if (state.pipPlaceholder) {
      state.pipPlaceholder.remove();
      state.pipPlaceholder = null;
    }
    if (grid && grid.parentElement !== stage) {
      stage.insertBefore(grid, stage.firstChild);
      queueMoveResume(wasPlaying);
    }
    if (pipWin && !pipWin.closed) {
      try { pipWin.close(); } catch {}
    }
    syncPipUI();
    updatePlayPauseIcon();
  }

  async function openDocumentPip() {
    if (window.self !== window.top) return false;
    const dpip = window.documentPictureInPicture;
    if (!dpip || typeof dpip.requestWindow !== 'function') return false;

    const dims = state.layout === 1
      ? { width: 520, height: 300 }
      : state.layout === 2
        ? { width: 680, height: 220 }
        : { width: 680, height: 400 };

    const pipWin = await dpip.requestWindow(dims);
    const pipDoc = pipWin.document;
    pipDoc.title = '直播电视 · 画中画';

    const style = pipDoc.createElement('style');
    style.textContent = `
      *, *::before, *::after { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; color: #f3f5f9; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; overflow: hidden; }
      .player-grid { width: 100%; height: 100%; display: grid; grid-template-columns: 1fr; grid-template-rows: 1fr; gap: 0; background: #05070b; }
      .player-grid[data-layout="2"] { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: 1fr; gap: 2px; }
      .player-grid[data-layout="4"] { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: repeat(2, minmax(0, 1fr)); gap: 2px; }
      .player-tile { position: relative; width: 100%; height: 100%; min-width: 0; min-height: 0; background: #000; overflow: hidden; display: flex; align-items: center; justify-content: center; cursor: pointer; }
      .player-tile video { width: 100%; height: 100%; object-fit: contain; display: block; background: #000; }
      .player-grid:not([data-layout="1"]) .player-tile::after { content: ""; position: absolute; inset: 0; border: 1px solid rgba(255,255,255,.12); pointer-events: none; z-index: 4; }
      .player-grid:not([data-layout="1"]) .player-tile.is-active::after { border: 2px solid #3b82f6; }
      .tile-badge { position: absolute; top: 6px; left: 6px; max-width: calc(100% - 12px); display: inline-flex; align-items: center; gap: 5px; padding: 3px 7px 3px 4px; border-radius: 999px; background: rgba(11,13,18,.76); border: 1px solid rgba(255,255,255,.14); z-index: 5; }
      .player-grid[data-layout="1"] .tile-badge { display: none; }
      .tile-index { width: 16px; height: 16px; border-radius: 999px; background: rgba(255,255,255,.14); color: #e5e7eb; font-size: 10.5px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .player-tile.is-active .tile-index { background: #3b82f6; color: #fff; }
      .tile-name { font-size: 11px; font-weight: 600; color: #f3f5f9; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .tile-audio-btn { width: 18px; height: 18px; border: 0; background: transparent; color: #9aa4b8; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; flex-shrink: 0; }
      .tile-audio-btn.unmuted { color: #60a5fa; }
      .tile-audio-btn svg { width: 12px; height: 12px; }
      .tile-overlay { position: absolute; inset: 0; background: rgba(7,9,13,.78); display: flex; align-items: center; justify-content: center; padding: 10px; z-index: 6; }
      .tile-overlay[hidden] { display: none !important; }
      .tile-overlay-card { background: rgba(22,27,40,.94); border: 1px solid #313b54; border-radius: 10px; padding: 10px 12px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 6px; }
      .tile-overlay-card h4 { margin: 0; font-size: 12.5px; }
      .tile-overlay-card p { margin: 0; font-size: 11px; color: #9aa4b8; }
      .pip-return-btn { position: fixed; top: 8px; right: 8px; z-index: 20; padding: 5px 10px; border-radius: 999px; border: 1px solid rgba(255,255,255,.18); background: rgba(14,17,24,.82); color: #f3f5f9; font-size: 11.5px; font-weight: 600; cursor: pointer; opacity: 0; transition: opacity .18s; }
      body:hover .pip-return-btn, .pip-return-btn:focus-visible { opacity: 1; }
    `;
    pipDoc.head.appendChild(style);

    const grid = getPlayerGrid();
    const stage = $('video-stage');
    const wasPlaying = new Map(state.slots.map(s => [s, !s.video.paused]));

    const placeholder = el('div', '', 'pip-placeholder');
    placeholder.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="4" width="20" height="16" rx="2"/><rect x="12" y="11" width="8" height="6" rx="1" fill="currentColor" stroke="none"/></svg>';
    placeholder.append(
      el('h3', `画中画浮动窗口播放中（${state.layout} 画面）`),
      el('p', '可继续在主界面切台或查看节目单，双击浮动窗口可随时返回')
    );
    const backBtn = el('button', '返回主窗口', 'primary-btn');
    backBtn.type = 'button';
    backBtn.onclick = closeDocumentPip;
    placeholder.appendChild(backBtn);

    stage.insertBefore(placeholder, stage.firstChild);
    state.pipPlaceholder = placeholder;
    state.pipWindow = pipWin;

    pipDoc.body.appendChild(grid);
    const returnBtn = pipDoc.createElement('button');
    returnBtn.type = 'button';
    returnBtn.className = 'pip-return-btn';
    returnBtn.textContent = '返回主窗口';
    returnBtn.onclick = closeDocumentPip;
    pipDoc.body.appendChild(returnBtn);

    pipDoc.body.addEventListener('dblclick', closeDocumentPip);
    pipWin.addEventListener('pagehide', closeDocumentPip, { once: true });

    queueMoveResume(wasPlaying);
    syncPipUI();
    return true;
  }

  async function openVideoPip(slot) {
    const video = slot?.video;
    if (!video) return false;
    const ch = findChannelById(slot.channelId);

    if (typeof video.requestPictureInPicture === 'function' && document.pictureInPictureEnabled) {
      if (video.readyState < 1) {
        toast('请等待当前视频加载出画面后再开启画中画', '');
        return false;
      }
      await video.requestPictureInPicture();
      if (state.layout > 1 && ch) {
        toast(`已将聚焦画面「${ch.name}」切入画中画`, 'ok');
      }
      syncPipUI();
      return true;
    }

    if (typeof video.webkitSupportsPresentationMode === 'function' &&
        video.webkitSupportsPresentationMode('picture-in-picture')) {
      video.webkitSetPresentationMode('picture-in-picture');
      syncPipUI();
      return true;
    }

    toast('当前浏览器环境暂不支持画中画', '');
    return false;
  }

  async function togglePip() {
    try {
      if (state.pipWindow) {
        closeDocumentPip();
        return;
      }
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        syncPipUI();
        return;
      }
      const webkitPipSlot = state.slots.find(s => s.video.webkitPresentationMode === 'picture-in-picture');
      if (webkitPipSlot) {
        webkitPipSlot.video.webkitSetPresentationMode('inline');
        syncPipUI();
        return;
      }

      // Priority 1: Document PiP (supports full 1/2/4 multi-view wall in top-level contexts)
      try {
        const openedDocPip = await openDocumentPip();
        if (openedDocPip) return;
      } catch {
        // Clean fallthrough to native Video PiP (e.g. inside iframe or unsupported browser)
        closeDocumentPip();
      }

      // Priority 2: Standard / Safari Video PiP on focused slot
      await openVideoPip(activeSlotObj());
    } catch {
      toast('开启画中画失败，请确认当前视频已出画面或浏览器允许画中画', '');
      syncPipUI();
    }
  }

  /* ==================== EPG PROGRAM GUIDE ==================== */
  async function fetchEpg(epgCode, ymd) {
    if (!epgCode) return null;
    const key = `${epgCode}:${ymd}`;
    const hit = state.epgCache.get(key);
    if (hit && Date.now() - hit.fetchedAt < 10 * 60 * 1000) return hit.items;

    const url = `https://api.cntv.cn/epg/epginfo?c=${encodeURIComponent(epgCode)}&serviceId=tvcctv&d=${ymd}`;
    const resp = await fetch(url, { mode: 'cors', credentials: 'omit', signal: AbortSignal.timeout(10000) });
    if (!resp.ok) throw new Error('EPG unavailable');
    const data = await resp.json();
    const bucket = data?.[epgCode];
    const rawList = Array.isArray(bucket?.program) ? bucket.program : [];
    const items = rawList.map(p => ({
      title: String(p.t || ''),
      start: Number(p.st || 0) * 1000,
      end: Number(p.et || 0) * 1000,
      showTime: String(p.showTime || '')
    }));
    state.epgCache.set(key, { items, fetchedAt: Date.now() });
    return items;
  }

  function currentProgramInfo(items, now = Date.now()) {
    if (!Array.isArray(items) || !items.length) return null;
    const idx = items.findIndex(p => now >= p.start && now < p.end);
    if (idx < 0) return null;
    const cur = items[idx];
    const next = items[idx + 1] || null;
    const pct = cur.end > cur.start ? Math.max(0, Math.min(100, Math.round(((now - cur.start) / (cur.end - cur.start)) * 100))) : 0;
    return { cur, next, pct };
  }

  function hhmm(ms, fallback) {
    if (fallback && /^\d{2}:\d{2}/.test(fallback)) return fallback.slice(0, 5);
    if (!ms) return '';
    const d = new Date(ms);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function paintEpgRow(row, mode, pct) {
    if (row.mode !== mode) {
      row.mode = mode;
      row.card.className = 'epg-item' + (mode ? ' ' + mode : '');
      if (mode) {
        if (!row.tag) row.top.appendChild(row.tag = el('span'));
        row.tag.textContent = mode === 'current' ? '播出中' : '已播';
        row.tag.className = 'epg-tag' + (mode === 'current' ? ' live' : '');
      } else if (row.tag) {
        row.tag.remove();
        row.tag = null;
      }
      if (mode === 'current' && !row.progress) {
        row.progress = el('div', '', 'ch-progress');
        row.fill = document.createElement('i');
        row.progress.appendChild(row.fill);
        row.card.appendChild(row.progress);
      } else if (mode !== 'current' && row.progress) {
        row.progress.remove();
        row.progress = row.fill = null;
      }
    }
    if (row.fill) row.fill.style.width = `${pct}%`;
  }

  function nextEpgBoundary(items, now) {
    let boundary = Infinity;
    for (const p of items) {
      if (p.start > now) boundary = Math.min(boundary, p.start);
      if (p.end > now) boundary = Math.min(boundary, p.end);
    }
    return boundary;
  }

  function paintSidebarEpgRow(row, ymd, now) {
    const ch = row.channel;
    const cached = state.epgCache.get(`${ch.epgCode}:${ymd}`);
    const items = cached?.items || [];
    const info = currentProgramInfo(items, now);
    const subtitle = info
      ? `${info.cur.title} · ${hhmm(info.cur.start, info.cur.showTime)}-${hhmm(info.cur.end)}`
      : `${ch.lines.length} 条可用线路`;
    if (row.subtitle.textContent !== subtitle) row.subtitle.textContent = subtitle;
    if (info && ch.id === state.activeChannelId) {
      if (!row.progress) {
        row.progress = el('div', '', 'ch-progress');
        row.fill = document.createElement('i');
        row.progress.appendChild(row.fill);
        row.content.appendChild(row.progress);
      }
      row.fill.style.width = `${info.pct}%`;
    } else if (row.progress) {
      row.progress.remove();
      row.progress = row.fill = null;
    }
    row.nextChangeAt = nextEpgBoundary(items, now);
  }

  function updateSidebarEpg(ymd, now, changedCode) {
    const view = state.epgSidebar;
    if (!view?.rows.length || state.epgDayOffset !== 0) return;
    const allDue = view.ymd !== ymd || now < view.checkedAt;
    if (!allDue && now < view.nextChangeAt && !changedCode) return;
    const host = $('channel-list');
    const scrollTop = host.scrollTop;
    view.nextChangeAt = Infinity;
    for (const row of view.rows) {
      if (allDue || now >= row.nextChangeAt || row.channel.epgCode === changedCode) {
        paintSidebarEpgRow(row, ymd, now);
      }
      view.nextChangeAt = Math.min(view.nextChangeAt, row.nextChangeAt);
    }
    if (host.scrollTop !== scrollTop) host.scrollTop = scrollTop;
    view.checkedAt = now;
    view.ymd = ymd;
  }

  function updateTodayEpg(view, now) {
    const info = currentProgramInfo(view.items, now);
    const next = info ? info.next : view.items.find(p => p.start > now);
    $('stage-now-program').textContent = info
      ? `正在播出：${info.cur.title} (${hhmm(info.cur.start, info.cur.showTime)} - ${hhmm(info.cur.end)})`
      : '暂无节目单';
    $('stage-next-program').textContent = next ? `下一档：${next.title} (${hhmm(next.start, next.showTime)})` : '';
    let currentRow;
    for (const row of view.rows) {
      const p = row.program;
      const current = p === info?.cur;
      paintEpgRow(row, current ? 'current' : p.end <= now ? 'past' : '', info?.pct);
      if (current) currentRow = row.card;
    }
    view.nextChangeAt = nextEpgBoundary(view.items, now);
    view.checkedAt = now;
    return currentRow;
  }

  function advanceEpgClock() {
    if (state.epgDayOffset !== 0 || (!state.epgLive && !state.epgSidebar?.rows.length)) return;
    const ymd = dateYMD(0);
    const now = Date.now();
    updateSidebarEpg(ymd, now);
    const view = state.epgLive;
    if (!view || state.activeChannelId !== view.channel.id) return;
    if (view.ymd !== ymd) {
      // Refresh once when "today" changes; renderEpgPanel clears epgLive while the request is pending.
      renderEpgPanel(view.channel, { automatic: true });
      return;
    }
    if (view.rows.length && (now >= view.nextChangeAt || now < view.checkedAt)) {
      const body = $('epg-body');
      const scrollTop = body.scrollTop;
      updateTodayEpg(view, now);
      body.scrollTop = scrollTop;
    }
  }

  async function renderEpgPanel(ch, { automatic = false } = {}) {
    const requestId = ++state.epgRequestId;
    state.epgLive = null;
    const body = $('epg-body');
    const datesEl = $('epg-dates');
    $('epg-heading').textContent = ch.kind === 'world' ? '频道详情' : '节目单';
    $('epg-sub').textContent = ch.kind === 'world' ? (ch.countryLabel || '全球电视') : dayLabel(state.epgDayOffset);
    datesEl.hidden = ch.kind === 'world' || !ch.epgCode;

    if (ch.kind === 'world') {
      body.replaceChildren();
      const card = el('div', '', 'world-meta-card');
      card.appendChild(el('h4', ch.name));
      const rows = [
        ['国家 / 地区', ch.countryLabel || '未标注'],
        ['分类分组', ch.group || '其他'],
        ['播出语言', ch.language || '未标注'],
        ['来源协议', ch.externalOnly ? '外部网页' : (ch.lines[0]?.protocol || '').toUpperCase()],
        ['地区限制', ch.geo ? '可能存在地区限制' : '未标注']
      ];
      for (const [k, v] of rows) {
        const r = el('div', '', 'world-meta-row');
        r.append(el('span', k), el('strong', v));
        card.appendChild(r);
      }
      const urlBox = el('div', ch.lines[0]?.url || '', 'url-box');
      card.appendChild(urlBox);
      const act = el('div', '', 'wd-actions');
      const copyBtn = el('button', '复制地址', 'outline-btn');
      copyBtn.type = 'button';
      copyBtn.onclick = () => copyText(ch.lines[0]?.url || '');
      act.appendChild(copyBtn);
      if (ch.lines[0]?.url) {
        const openA = el('a', '打开来源 ↗', 'ghost-btn');
        openA.href = ch.lines[0].url;
        openA.target = '_blank';
        openA.rel = 'noopener noreferrer';
        act.appendChild(openA);
      }
      card.appendChild(act);
      body.appendChild(card);
      return;
    }

    if (!ch.epgCode) {
      $('stage-now-program').textContent = `${ch.kind === 'satellite' ? '卫视频道' : '电视频道'} · 暂无在线节目单`;
      $('stage-next-program').textContent = '';
      body.replaceChildren(el('p', '当前频道暂无 CNTV 节目单数据', 'empty-tip'));
      return;
    }

    const day = state.epgDayOffset;
    const ymd = dateYMD(day);
    if (!automatic) {
      body.replaceChildren(el('p', '正在加载节目单…', 'empty-tip'));
      if (!day || body.dataset.channel !== ch.id) {
        body.dataset.channel = ch.id;
        $('stage-now-program').textContent = day ? '节目单' : '正在查询节目单…';
        $('stage-next-program').textContent = '';
      }
    }
    let items;
    let unavailable = false;
    try {
      items = await fetchEpg(ch.epgCode, ymd);
    } catch {
      unavailable = true;
    }
    if (requestId !== state.epgRequestId || state.activeChannelId !== ch.id || state.epgDayOffset !== day) return;
    if (!day && ymd !== dateYMD(0)) return renderEpgPanel(ch, { automatic: true });

    const now = Date.now();
    const scrollTop = body.scrollTop;
    const view = { channel: ch, ymd, items: items || [], rows: [], nextChangeAt: Infinity, checkedAt: now };
    if (!day) {
      state.epgLive = view;
      updateSidebarEpg(ymd, now, ch.epgCode);
    }
    if (unavailable || !view.items.length) {
      if (!day) {
        $('stage-now-program').textContent = unavailable ? '节目单暂时无法读取（不影响直播观看）' : '暂无节目单';
        $('stage-next-program').textContent = '';
      }
      body.replaceChildren(el('p', unavailable ? '节目单暂时无法读取，请稍后重试' : '当天暂无节目单安排', 'empty-tip'));
      return;
    }

    body.replaceChildren();
    for (const p of view.items) {
      const card = el('div', '', 'epg-item');
      const top = el('div', '', 'epg-item-top');
      top.appendChild(el('span', `${hhmm(p.start, p.showTime)} - ${hhmm(p.end)}`));
      const row = { program: p, card, top, mode: '' };
      card.append(top, el('div', p.title, 'epg-item-title'));
      body.appendChild(card);
      view.rows.push(row);
      if (day) paintEpgRow(row, day < 0 ? 'past' : '', 0);
    }

    const activeRow = !day ? updateTodayEpg(view, now) : null;
    if (automatic) {
      body.scrollTop = scrollTop;
    } else if (activeRow) {
      renderChannelList();
      activeRow.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  /* ==================== CHANNEL LIST RENDERING ==================== */
  function visibleChannels() {
    const q = state.searchQuery.trim().toLowerCase();
    const list = allChannels();
    return list.filter(ch => {
      if (state.scope === 'cctv' && ch.kind !== 'cctv') return false;
      if (state.scope === 'satellite' && ch.kind !== 'satellite') return false;
      if (state.scope === 'world' && ch.kind !== 'world') return false;
      if (state.scope === 'fav' && !state.favorites.has(ch.id)) return false;
      if (state.scope === 'world' && state.worldCountry) {
        if (ch.countryLabel !== state.worldCountry) return false;
      }
      if (q) {
        const hay = `${ch.name} ${ch.pinyin || ''} ${ch.shortCode || ''} ${ch.countryLabel || ''} ${ch.group || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function populateWatchCountryFilter() {
    const sel = $('watch-country-filter');
    const prev = sel.value;
    const countries = [...new Set(
      (state.worldCache.channels || []).map(w => M3U.countryLabel(w.country, w.group))
    )].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    sel.replaceChildren(new Option(`全部国家 / 地区 (${countries.length})`, ''));
    for (const c of countries) sel.add(new Option(c, c));
    sel.value = countries.includes(prev) ? prev : '';
    state.worldCountry = sel.value;
  }

  function renderChannelList() {
    const showCountry = state.scope === 'world' && state.worldCache.channels.length > 0;
    $('watch-country-wrap').hidden = !showCountry;

    const items = visibleChannels();
    const host = $('channel-list');
    host.replaceChildren();

    // Limit initial DOM paint for huge world lists to stay 60fps smooth
    const MAX_RENDER = 300;
    const slice = items.slice(0, MAX_RENDER);
    const todayYmd = dateYMD(0);
    const now = Date.now();
    const sidebar = state.epgSidebar = { rows: [], ymd: todayYmd, nextChangeAt: Infinity, checkedAt: now };

    for (const ch of slice) {
      const active = ch.id === state.activeChannelId;
      const btn = el('button', '', 'channel-row' + (active ? ' active' : ''));
      btn.type = 'button';
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(active));

      const badgeText = ch.kind === 'world' ? ch.shortCode : (ch.shortCode || ch.name.slice(0, 4));
      const badge = el('span', badgeText, 'ch-badge' + (ch.uhd ? ' badge-uhd' : ''));

      const info = el('div', '', 'ch-info');
      const nameLine = el('div', '', 'ch-name-line');
      nameLine.appendChild(el('span', ch.kind === 'cctv' && ch.displayName !== ch.name ? ch.displayName : ch.name, 'ch-name'));
      info.appendChild(nameLine);

      const subtitle = el('span', '', 'ch-sub');
      info.appendChild(subtitle);
      if (ch.kind === 'world') {
        subtitle.textContent = `${ch.countryLabel} · ${ch.group}`;
      } else if (ch.epgCode) {
        const row = { channel: ch, subtitle, content: info, nextChangeAt: Infinity };
        paintSidebarEpgRow(row, todayYmd, now);
        sidebar.rows.push(row);
        sidebar.nextChangeAt = Math.min(sidebar.nextChangeAt, row.nextChangeAt);
      } else {
        subtitle.textContent = ch.externalOnly ? '官网入口' : `${ch.lines.length} 条可用线路`;
      }

      const right = el('div', '', 'ch-right');
      if (state.layout > 1) {
        state.slots.forEach((s, slotIdx) => {
          if (s.channelId === ch.id) {
            right.appendChild(el('span', String(slotIdx + 1), 'ch-slot-pill' + (slotIdx === state.activeSlot ? ' focused' : '')));
          }
        });
      }
      if (active) right.appendChild(el('i', '', 'live-dot'));
      if (state.favorites.has(ch.id)) right.appendChild(el('span', '★', 'star-mark'));

      btn.append(badge, info, right);
      btn.dataset.channel = ch.id;
      btn.onclick = () => {
        if (isRoom()) roomPanel('');
        selectChannel(ch.id, 0);
      };
      host.appendChild(btn);
    }

    if (!items.length) {
      let msg = '没有匹配的频道';
      if (state.scope === 'fav' && !state.favorites.size) msg = '还没有收藏频道，点击播放器星标即可收藏';
      else if (state.scope === 'world' && !state.worldCache.channels.length) {
        msg = state.worldPulling ? '正在拉取全球电视订阅源…' : '尚未拉取全球电视列表';
      }
      const empty = el('div', '', 'empty-tip');
      empty.appendChild(el('p', msg));
      if (state.scope === 'world' && !state.worldCache.channels.length && !state.worldPulling) {
        const pullBtn = el('button', '立即拉取全球频道', 'primary-btn');
        pullBtn.type = 'button';
        pullBtn.onclick = () => pullWorldChannels(true);
        empty.appendChild(pullBtn);
      }
      host.appendChild(empty);
    } else if (items.length > MAX_RENDER) {
      host.appendChild(el('p', `已显示前 ${MAX_RENDER} 个频道（共 ${items.length} 个），请输入关键词或筛选国家精准查找`, 'empty-tip'));
    }

    $('channel-count-label').textContent = `共 ${items.length} 个频道`;
    if (isRoom()) cueChannel(0);
  }

  function setMobileTab(tab) {
    state.mobileTab = tab;
    $('workspace').classList.toggle('mobile-epg-active', tab === 'epg');
    document.querySelectorAll('#mobile-tabs .mobile-tab').forEach(b => {
      const selected = b.dataset.mtab === tab;
      b.classList.toggle('active', selected);
      b.setAttribute('aria-selected', String(selected));
    });
  }

  function setScope(scope) {
    state.scope = scope;
    if (isRoom()) {
      cuedId = '';
      $('room-globe').setAttribute('aria-expanded', String(scope === 'world' && $('view-watch').dataset.panel === 'channels'));
    }
    document.querySelectorAll('#desktop-scope-tabs .scope-tab').forEach(b => {
      const on = b.dataset.scope === scope;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    if (scope !== 'all') setMobileTab(scope);
    if (scope === 'world' && !state.worldCache.channels.length && !state.worldPulling) {
      hydrateWorldChannels();
    }
    renderChannelList();
  }

  function stepChannel(delta) {
    const items = visibleChannels();
    if (!items.length) return;
    const idx = items.findIndex(c => c.id === state.activeChannelId);
    const nextIdx = idx < 0 ? 0 : (idx + delta + items.length) % items.length;
    selectChannel(items[nextIdx].id, 0);
  }

  /* ==================== WORLD TV M3U PULL & HYDRATION ==================== */
  async function hydrateWorldChannels() {
    if (state.worldPulling) return;
    if (!state.worldCache.channels.length) {
      await pullWorldChannels(false);
    } else if (state.worldConfig.autoRefresh) {
      const last = new Date(state.worldCache.checkedAt || state.worldCache.updatedAt || 0).getTime();
      const periodMs = Math.max(1, Number(state.worldConfig.intervalHours || 6)) * 3600 * 1000;
      if (Date.now() - last >= periodMs) {
        pullWorldChannels(false);
      }
    }
  }

  async function fetchWorldSourceText(url, interactive) {
    if (M3U.isServerProxiedURL(url)) {
      const qs = new URLSearchParams({ url });
      if (interactive) qs.set('refresh', '1');
      const proxyUrl = `${detectApiBase()}/api/proxy/fetch?${qs.toString()}`;
      let proxyErr = '';
      try {
        const resp = await fetch(proxyUrl, {
          credentials: 'omit',
          cache: 'no-store',
          signal: AbortSignal.timeout(35000)
        });
        if (resp.ok) return await resp.text();
        try {
          const payload = await resp.json();
          proxyErr = payload?.error || payload?.message || `服务端代理返回 HTTP ${resp.status}`;
        } catch {
          proxyErr = `服务端代理返回 HTTP ${resp.status}`;
        }
      } catch (e) {
        proxyErr = e?.message || '服务端代理请求失败';
      }
      // Fallback to direct browser fetch when running standalone without backend
      try {
        const direct = await fetch(url, {
          mode: 'cors',
          credentials: 'omit',
          cache: 'no-store',
          signal: AbortSignal.timeout(20000)
        });
        if (direct.ok) return await direct.text();
        throw new Error(`上游订阅返回 HTTP ${direct.status}`);
      } catch (directErr) {
        throw new Error(proxyErr || directErr?.message || '拉取失败');
      }
    }

    const resp = await fetch(url, {
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(30000)
    });
    if (!resp.ok) throw new Error(`上游订阅返回 HTTP ${resp.status}`);
    return await resp.text();
  }

  async function pullWorldChannels(interactive = true) {
    if (state.worldPulling) return;
    const url = (state.worldConfig.source || '').trim();
    if (!M3U.isHttpsURL(url)) {
      const err = '请先填写有效的公网 HTTPS M3U / M3U8 订阅地址';
      state.worldCache.error = err;
      if (interactive) toast(err, 'error');
      renderManageWorldStatus();
      return;
    }

    const importRevision = state.worldLocalImportRevision;
    state.worldPulling = true;
    renderManageWorldStatus();
    renderChannelList();

    const started = performance.now();
    try {
      const text = await fetchWorldSourceText(url, interactive);
      if (importRevision !== state.worldLocalImportRevision) return;
      const channels = M3U.parseM3U(text);
      const nowIso = new Date().toISOString();
      state.worldCache = {
        source: url,
        checkedAt: nowIso,
        updatedAt: nowIso,
        durationMs: Math.round(performance.now() - started),
        error: '',
        channels
      };
      saveWorldCache();
      populateWatchCountryFilter();
      populateManageWorldCountries();
      if (interactive) toast(`全球频道拉取成功：共 ${channels.length} 个频道`, 'ok');
    } catch (e) {
      if (importRevision !== state.worldLocalImportRevision) return;
      // Keep previous successful channel list on error
      state.worldCache.checkedAt = new Date().toISOString();
      state.worldCache.error = e?.message || '拉取失败（可能是网络或目标源不支持 CORS）';
      saveWorldCache();
      if (interactive) toast('拉取失败：' + state.worldCache.error, 'error');
    } finally {
      if (importRevision === state.worldLocalImportRevision) {
        state.worldPulling = false;
        renderManageWorldStatus();
        renderManageWorldList();
        renderChannelList();
      }
    }
  }

  /* ==================== BUILT-IN MANAGEMENT STUDIO ==================== */
  function openManage(tab = 'domestic', focusChannelId = '') {
    state.manageOpen = true;
    state.manageTab = tab;
    $('view-manage').hidden = false;

    // Pause all mounted player slots cleanly while managing / previewing
    state.slots.forEach(s => {
      if (s.video && !s.video.paused) s.video.pause();
    });
    updatePlayPauseIcon();

    switchManageTab(tab);

    if (tab === 'domestic') {
      const domChannels = state.defaultCatalog?.channels || [];
      if (focusChannelId && domChannels.some(c => c.id === focusChannelId)) {
        state.mgrDomSelectedId = focusChannelId;
      } else if (!state.mgrDomSelectedId && domChannels.length) {
        state.mgrDomSelectedId = domChannels[0].id;
      }
      renderManageDomestic();
    } else if (tab === 'world') {
      if (focusChannelId && state.worldCache.channels.some(c => c.id === focusChannelId)) {
        state.mgrWorldSelectedId = focusChannelId;
      }
      renderManageWorld();
    } else {
      renderManagePrefs();
    }
  }

  function closeManage() {
    stopDomPreview();
    stopWorldPreview();
    state.manageOpen = false;
    $('view-manage').hidden = true;
    renderChannelList();
    const activeSlot = activeSlotObj();
    const activeCh = activeSlot ? findChannelById(activeSlot.channelId) : null;
    if (activeCh && activeSlot) {
      activeSlot.lineIndex = Math.min(activeSlot.lineIndex, Math.max(0, activeCh.lines.length - 1));
      syncActiveMirror();
      updateStageIdentity(activeCh, activeSlot);
      renderLineMenu(activeCh, activeSlot);
    }
  }

  function switchManageTab(tab) {
    stopDomPreview();
    stopWorldPreview();
    state.manageTab = tab;
    document.querySelectorAll('#manage-tabs .manage-tab').forEach(b => {
      const on = b.dataset.tab === tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    $('panel-domestic').hidden = tab !== 'domestic';
    $('panel-world').hidden = tab !== 'world';
    $('panel-prefs').hidden = tab !== 'prefs';

    if (tab === 'domestic') renderManageDomestic();
    else if (tab === 'world') renderManageWorld();
    else renderManagePrefs();
  }

  /* ---- TAB 1: DOMESTIC CHANNEL EDITOR ---- */
  function getDomDraft(ch) {
    if (!state.mgrDomDrafts.has(ch.id)) {
      state.mgrDomDrafts.set(ch.id, effectiveDomesticConfig(ch));
    }
    return state.mgrDomDrafts.get(ch.id);
  }

  function isDomDraftDirty(ch) {
    if (!state.mgrDomDrafts.has(ch.id)) return false;
    return !equal(state.mgrDomDrafts.get(ch.id), effectiveDomesticConfig(ch));
  }

  function validateLine(line, ids) {
    if (line.protocol === 'cctv-live') {
      return Boolean(ids && /^[1-9][0-9]{0,18}$/.test(ids.pid || '') && /^[1-9][0-9]{0,18}$/.test(ids.streamId || ''));
    }
    if (line.protocol === 'web') {
      return M3U.isHttpsURL(line.url);
    }
    if (line.protocol === 'https') {
      return M3U.isHttpsURL(line.url);
    }
    return Boolean(line.url || line.original);
  }

  function renderManageDomestic() {
    const channels = state.defaultCatalog?.channels || [];
    const q = state.mgrDomSearch.trim().toLowerCase();
    const filtered = channels.filter(ch => {
      const grp = domesticGroup(ch);
      if (state.mgrDomFilter !== 'all' && grp !== state.mgrDomFilter) return false;
      if (q && !`${ch.name} ${ch.pinyin || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const listHost = $('mgr-dom-list');
    listHost.replaceChildren();
    for (const ch of filtered) {
      const active = ch.id === state.mgrDomSelectedId;
      const dirty = isDomDraftDirty(ch);
      const custom = isDomesticCustomized(ch.id);
      const draft = getDomDraft(ch);
      const btn = el('button', '', 'mgr-ch-row' + (active ? ' active' : ''));
      btn.type = 'button';
      btn.appendChild(el('span', ch.name, 'mgr-ch-title'));
      const right = el('span', '', 'mgr-ch-right');
      if (dirty) right.appendChild(el('span', '草稿', 'draft-pill'));
      else if (custom) right.appendChild(el('span', '已改', 'custom-pill'));
      else right.appendChild(el('span', `${draft.lines.length} 条`));
      btn.appendChild(right);
      btn.onclick = () => {
        stopDomPreview();
        state.mgrDomSelectedId = ch.id;
        state.mgrDomOpenLine = 0;
        renderManageDomestic();
      };
      listHost.appendChild(btn);
    }
    if (!filtered.length) {
      listHost.appendChild(el('p', '没有匹配的频道', 'empty-tip'));
    }

    const ch = channels.find(c => c.id === state.mgrDomSelectedId) || filtered[0];
    if (!ch) return;
    state.mgrDomSelectedId = ch.id;
    const draft = getDomDraft(ch);
    const key = officialKeyOfChannel(ch);

    $('mgr-ch-name').textContent = ch.name;
    $('mgr-ch-meta').textContent = `ID: ${ch.id}${key ? ` · 央视频键: ${key}` : ''} · ${domesticGroup(ch) === 'satellite' ? '卫视频道' : '央视频道'}`;

    const stack = $('mgr-lines-list');
    stack.replaceChildren();
    const openIdx = Math.max(0, Math.min(state.mgrDomOpenLine, draft.lines.length - 1));
    state.mgrDomOpenLine = openIdx;

    draft.lines.forEach((line, idx) => {
      const isOpen = idx === openIdx;
      const card = el('div', '', 'line-card' + (isOpen ? ' open' : ''));
      const head = el('button', '', 'line-card-head');
      head.type = 'button';
      head.setAttribute('aria-expanded', String(isOpen));
      const left = el('div', '', 'line-card-head-left');
      left.appendChild(el('strong', line.label || '播放线路'));
      left.appendChild(el('span', idx === 0 ? '首选 #1' : `备用 #${idx + 1}`, 'rank-badge' + (idx === 0 ? ' primary' : '')));
      if (!isOpen && line.protocol === 'https' && line.url) {
        left.appendChild(el('span', line.url, 'line-url-preview'));
      }
      head.append(left, el('span', isOpen ? '收起 ▲' : '展开 ▼', 'muted-hint'));
      head.onclick = () => {
        state.mgrDomOpenLine = idx;
        renderManageDomestic();
      };
      card.appendChild(head);

      if (isOpen) {
        const body = el('div', '', 'line-card-body');

        if (line.protocol === 'cctv-live') {
          if (!draft.ids) draft.ids = defaultIdsOf(ch) || { pid: '', streamId: '' };
          const pair = el('div', '', 'field-pair');

          const fPid = el('label', '', 'field-group');
          fPid.appendChild(el('span', '频道编号 PID'));
          const inPid = document.createElement('input');
          inPid.type = 'text';
          inPid.inputMode = 'numeric';
          inPid.maxLength = 19;
          inPid.value = draft.ids.pid || '';
          inPid.oninput = () => { draft.ids.pid = inPid.value.trim(); updateDomSavebar(ch); };
          fPid.appendChild(inPid);

          const fStream = el('label', '', 'field-group');
          fStream.appendChild(el('span', '流编号 streamId'));
          const inStream = document.createElement('input');
          inStream.type = 'text';
          inStream.inputMode = 'numeric';
          inStream.maxLength = 19;
          inStream.value = draft.ids.streamId || '';
          inStream.oninput = () => { draft.ids.streamId = inStream.value.trim(); updateDomSavebar(ch); };
          fStream.appendChild(inStream);

          pair.append(fPid, fStream);
          body.appendChild(pair);

          const pickRow = el('div', '', 'line-actions');
          const pickBtn = el('button', '从官方目录选择 ↗', 'outline-btn');
          pickBtn.type = 'button';
          pickBtn.onclick = () => openDirectoryModal(chosen => {
            draft.ids = { pid: chosen.pid, streamId: chosen.stream };
            renderManageDomestic();
            toast(`已填入「${chosen.name}」的 PID 与 streamId`, 'ok');
          });
          pickRow.appendChild(pickBtn);
          body.appendChild(pickRow);
        } else if (line.protocol === 'https' || line.protocol === 'web') {
          const fLabel = el('label', '', 'field-group');
          fLabel.appendChild(el('span', '线路名称'));
          const inLabel = document.createElement('input');
          inLabel.type = 'text';
          inLabel.value = line.label || '';
          inLabel.oninput = () => { line.label = inLabel.value; updateDomSavebar(ch); };
          fLabel.appendChild(inLabel);

          const fUrl = el('label', '', 'field-group');
          fUrl.appendChild(el('span', line.protocol === 'web' ? '官方频道页地址（HTTPS）' : '播放直链地址（HTTPS .m3u8）'));
          const inUrl = document.createElement('input');
          inUrl.type = 'url';
          inUrl.value = line.url || '';
          inUrl.placeholder = 'https://.../index.m3u8';
          inUrl.oninput = () => { line.url = inUrl.value.trim(); line.original = line.url; updateDomSavebar(ch); };
          fUrl.appendChild(inUrl);
          body.append(fLabel, fUrl);
        } else {
          body.appendChild(el('p', '内置浏览器直连取址线路（播放时自动解析官方流地址），支持调整优先级或添加自定义 HTTPS 备用直链。', 'muted-sub'));
        }

        const actions = el('div', '', 'line-actions');
        const verifyBtn = el('button', line.protocol === 'web' ? '打开官网核对 ↗' : '验证此线路', 'outline-btn');
        verifyBtn.type = 'button';
        verifyBtn.onclick = () => runDomPreview(ch, idx);
        actions.appendChild(verifyBtn);

        if (idx > 0) {
          const topBtn = el('button', '设为首选', 'ghost-btn');
          topBtn.type = 'button';
          topBtn.onclick = () => {
            draft.lines.unshift(draft.lines.splice(idx, 1)[0]);
            state.mgrDomOpenLine = 0;
            renderManageDomestic();
          };
          actions.appendChild(topBtn);
        }
        if (idx < draft.lines.length - 1) {
          const downBtn = el('button', '下移', 'ghost-btn');
          downBtn.type = 'button';
          downBtn.onclick = () => {
            [draft.lines[idx], draft.lines[idx + 1]] = [draft.lines[idx + 1], draft.lines[idx]];
            state.mgrDomOpenLine = idx + 1;
            renderManageDomestic();
          };
          actions.appendChild(downBtn);
        }
        if (draft.lines.length > 1) {
          const delBtn = el('button', '移除', 'danger-btn');
          delBtn.type = 'button';
          delBtn.onclick = () => {
            draft.lines.splice(idx, 1);
            state.mgrDomOpenLine = Math.min(idx, draft.lines.length - 1);
            renderManageDomestic();
          };
          actions.appendChild(delBtn);
        }
        body.appendChild(actions);
        card.appendChild(body);
      }
      stack.appendChild(card);
    });

    // Omitted built-in lines that can be re-added
    const defLines = defaultLinesOf(ch);
    const omitted = defLines.filter(dl => !draft.lines.some(l => l.id && l.id === dl.id));
    const omitBox = $('mgr-omitted-lines');
    omitBox.replaceChildren();
    if (omitted.length) {
      omitBox.hidden = false;
      omitBox.appendChild(el('span', '已移除的内置线路：'));
      for (const ol of omitted) {
        const b = el('button', `+ 加回 ${ol.label}`, 'ghost-btn');
        b.type = 'button';
        b.onclick = () => {
          if (draft.lines.length >= 16) return toast('每个频道最多 16 条线路', 'error');
          draft.lines.push(clone(ol));
          state.mgrDomOpenLine = draft.lines.length - 1;
          renderManageDomestic();
        };
        omitBox.appendChild(b);
      }
    } else {
      omitBox.hidden = true;
    }

    updateDomSavebar(ch);
  }

  function updateDomSavebar(ch) {
    const dirty = isDomDraftDirty(ch);
    const ind = $('mgr-dirty-status');
    ind.classList.toggle('dirty', dirty);
    ind.textContent = dirty ? `● ${ch.name} 有未保存的修改` : '当前频道配置已同步';
    $('btn-discard-ch').disabled = !dirty;
    $('btn-save-ch').disabled = !dirty;
  }

  function saveDomDraft() {
    const ch = (state.defaultCatalog?.channels || []).find(c => c.id === state.mgrDomSelectedId);
    if (!ch) return;
    const draft = getDomDraft(ch);
    if (!draft.lines.length || !draft.lines.every(l => validateLine(l, draft.ids))) {
      toast('有线路地址或 PID/streamId 编号格式无效，请检查后再保存', 'error');
      return;
    }
    const def = { lines: defaultLinesOf(ch), ids: defaultIdsOf(ch) };
    if (equal(draft, def)) {
      delete state.domesticOverrides[ch.id];
    } else {
      state.domesticOverrides[ch.id] = clone(draft);
    }
    state.mgrDomDrafts.set(ch.id, clone(draft));
    saveStorage();
    renderManageDomestic();
    renderChannelList();
    toast(`已保存「${ch.name}」的私有线路配置`, 'ok');
  }

  /* ---- INLINE DOMESTIC PREVIEW VERIFIER ---- */
  function setVerifyStep(stepName, status, text) {
    const li = document.querySelector(`#dom-verify-steps li[data-step="${stepName}"]`);
    if (!li) return;
    li.dataset.status = status;
    li.lastElementChild.textContent = text;
  }

  function resetVerifySteps() {
    $('dom-verify-badge').dataset.state = '';
    $('dom-verify-badge').textContent = '就绪';
    setVerifyStep('resolve', '', '等待发起线路取址');
    setVerifyStep('manifest', '', '等待 HLS 清单解析');
    setVerifyStep('frame', '', '等待首帧画面输出');
  }

  function stopDomPreview() {
    state.domPreviewRun++;
    state.domPreviewAbort?.abort();
    state.domPreviewAbort = null;
    if (state.domPreviewHls) {
      try { state.domPreviewHls.destroy(); } catch {}
      state.domPreviewHls = null;
    }
    const v = $('dom-preview-video');
    v.pause();
    v.removeAttribute('src');
    v.load();
    v.hidden = true;
    $('dom-preview-placeholder').hidden = false;
    $('btn-stop-dom-preview').hidden = true;
    resetVerifySteps();
  }

  async function runDomPreview(ch, lineIdx) {
    const draft = getDomDraft(ch);
    const line = draft.lines[lineIdx];
    if (!line) return;
    if (!validateLine(line, draft.ids)) {
      toast('请先填写有效的 HTTPS 地址或数字编号', 'error');
      return;
    }
    if (line.protocol === 'web') {
      window.open(line.url, '_blank', 'noopener,noreferrer');
      toast('已在新窗口打开官网频道页', '');
      return;
    }

    stopDomPreview();
    const runId = ++state.domPreviewRun;
    const ac = new AbortController();
    state.domPreviewAbort = ac;

    $('dom-verify-badge').dataset.state = 'loading';
    $('dom-verify-badge').textContent = '验证中…';
    $('btn-stop-dom-preview').hidden = false;
    setVerifyStep('resolve', 'loading', `正在取址：${line.label}…`);

    const t0 = performance.now();
    try {
      const channelProxy = { officialKey: officialKeyOfChannel(ch), ids: draft.ids };
      const resolved = await resolveStreamLine(channelProxy, line, draft.ids, ac.signal);
      if (runId !== state.domPreviewRun) return;
      const ms = Math.round(performance.now() - t0);
      setVerifyStep('resolve', 'ok', `取址成功 (${ms}ms)`);
      setVerifyStep('manifest', 'loading', '正在解析 HLS 播放清单…');

      const v = $('dom-preview-video');
      v.hidden = false;
      v.muted = true;
      $('dom-preview-placeholder').hidden = true;

      if (window.Hls?.isSupported()) {
        const hls = createHlsInstance(resolved.transform, true);
        state.domPreviewHls = hls;
        hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
          if (runId !== state.domPreviewRun) return;
          setVerifyStep('manifest', 'ok', 'HLS 清单解析正常');
          setVerifyStep('frame', 'loading', '等待首帧画面输出…');
          v.play().catch(() => {});
        });
        hls.on(window.Hls.Events.ERROR, (_e, data) => {
          if (runId !== state.domPreviewRun || !data.fatal) return;
          $('dom-verify-badge').dataset.state = 'error';
          $('dom-verify-badge').textContent = '验证失败';
          setVerifyStep('manifest', 'error', `播放错误：${data.details || data.type}`);
        });
        hls.loadSource(resolved.url);
        hls.attachMedia(v);
      } else {
        setVerifyStep('manifest', 'ok', '原生播放器加载中');
        v.src = resolved.url;
        v.play().catch(() => {});
      }

      v.addEventListener('playing', () => {
        if (runId !== state.domPreviewRun) return;
        const totalMs = Math.round(performance.now() - t0);
        setVerifyStep('frame', 'ok', `首帧已出画 (${totalMs}ms)`);
        $('dom-verify-badge').dataset.state = 'ok';
        $('dom-verify-badge').textContent = `● 可播放 ${totalMs}ms`;
      }, { once: true });
    } catch (e) {
      if (runId !== state.domPreviewRun) return;
      $('dom-verify-badge').dataset.state = 'error';
      $('dom-verify-badge').textContent = '取址失败';
      setVerifyStep('resolve', 'error', e?.message || '取址失败');
    }
  }

  /* ---- TAB 2: WORLD TV SUBSCRIPTION MANAGER ---- */
  function populateManageWorldCountries() {
    const sel = $('mgr-world-country');
    const prev = sel.value;
    const countries = [...new Set(
      (state.worldCache.channels || []).map(w => M3U.countryLabel(w.country, w.group))
    )].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    sel.replaceChildren(new Option(`全部国家 / 地区 (${countries.length})`, ''));
    for (const c of countries) sel.add(new Option(c, c));
    sel.value = countries.includes(prev) ? prev : '';
    state.mgrWorldCountry = sel.value;
  }

  function renderManageWorldStatus() {
    const banner = $('world-status-banner');
    const main = $('world-status-main');
    const count = state.worldCache.channels.length;

    if (state.worldPulling) {
      banner.dataset.state = 'loading';
      main.textContent = '正在拉取并解析全球 M3U 订阅源…';
    } else if (state.worldCache.error) {
      banner.dataset.state = 'error';
      main.textContent = `最近拉取失败：${state.worldCache.error}（已保留 ${count} 个频道）`;
    } else if (count > 0) {
      banner.dataset.state = 'ok';
      const dur = state.worldCache.durationMs ? ` · 耗时 ${(state.worldCache.durationMs / 1000).toFixed(1)}s` : '';
      main.textContent = `最近拉取成功 · ${count.toLocaleString()} 个频道${dur}`;
    } else {
      banner.dataset.state = 'idle';
      main.textContent = '尚未拉取全球订阅列表，请点击「立即拉取」或导入本地 .m3u 文件';
    }

    $('world-status-last').textContent = `上次成功：${formatTimeCN(state.worldCache.updatedAt)}`;
    if (state.worldConfig.autoRefresh && state.worldCache.updatedAt) {
      const nextMs = new Date(state.worldCache.updatedAt).getTime() + Number(state.worldConfig.intervalHours || 6) * 3600000;
      $('world-status-next').textContent = `下次自动刷新：${formatTimeCN(new Date(nextMs).toISOString())}`;
    } else {
      $('world-status-next').textContent = state.worldConfig.autoRefresh ? '自动刷新：首次拉取后生效' : '自动刷新：已关闭';
    }

    $('btn-world-pull').disabled = state.worldPulling;
    $('btn-world-pull').textContent = state.worldPulling ? '拉取中…' : '立即拉取';
  }

  function renderManageWorld() {
    $('world-source-input').value = state.worldConfig.source || M3U.DEFAULT_SOURCE;
    $('world-auto-toggle').checked = Boolean(state.worldConfig.autoRefresh);
    document.querySelectorAll('#world-interval-group .seg-btn').forEach(b => {
      b.classList.toggle('active', Number(b.dataset.hours) === Number(state.worldConfig.intervalHours));
    });

    const presetHost = $('world-presets');
    if (!presetHost.childElementCount) {
      for (const p of M3U.PRESET_SOURCES) {
        const b = el('button', p.label, 'preset-pill');
        b.type = 'button';
        b.title = p.note;
        b.onclick = () => {
          $('world-source-input').value = p.url;
          state.worldConfig.source = p.url;
          saveStorage();
          toast(`已填入预设源「${p.label}」，点击立即拉取生效`, '');
        };
        presetHost.appendChild(b);
      }
    }

    populateManageWorldCountries();
    renderManageWorldStatus();
    renderManageWorldList();
  }

  function renderManageWorldList() {
    const q = state.mgrWorldSearch.trim().toLowerCase();
    const countryFilter = state.mgrWorldCountry;
    const list = state.worldCache.channels || [];
    const visible = list.filter(w => {
      const cLabel = M3U.countryLabel(w.country, w.group);
      if (countryFilter && cLabel !== countryFilter) return false;
      if (q && !`${w.name} ${cLabel} ${w.group || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    $('mgr-world-count').textContent = `共 ${list.length} 个频道 · 当前匹配 ${visible.length} 个`;
    const host = $('mgr-world-list');
    host.replaceChildren();

    if (!visible.some(w => w.id === state.mgrWorldSelectedId)) {
      state.mgrWorldSelectedId = visible[0]?.id || '';
    }

    for (const w of visible.slice(0, 250)) {
      const active = w.id === state.mgrWorldSelectedId;
      const btn = el('button', '', 'world-row' + (active ? ' active' : ''));
      btn.type = 'button';
      btn.appendChild(el('span', M3U.countryCode(w), 'country-code-box'));
      const info = el('span', '', 'world-row-info');
      info.append(
        el('strong', w.name),
        el('small', `${M3U.countryLabel(w.country, w.group)} · ${w.group || '其他'}`)
      );
      btn.appendChild(info);
      btn.onclick = () => {
        stopWorldPreview();
        state.mgrWorldSelectedId = w.id;
        renderManageWorldList();
      };
      host.appendChild(btn);
    }

    if (!visible.length) {
      host.appendChild(el('p', list.length ? '没有匹配的全球频道' : '尚无频道，请先拉取或导入 M3U', 'empty-tip'));
    }

    const sel = visible.find(w => w.id === state.mgrWorldSelectedId) || null;
    renderManageWorldDetail(sel);
  }

  function renderManageWorldDetail(w) {
    $('wd-name').textContent = w ? w.name : '请选择频道';
    const tags = $('wd-tags');
    tags.replaceChildren();
    if (w) {
      tags.appendChild(el('span', M3U.countryLabel(w.country, w.group), 'wd-tag'));
      tags.appendChild(el('span', w.group || '其他', 'wd-tag'));
      if (w.language) tags.appendChild(el('span', w.language, 'wd-tag'));
      if (w.geo) tags.appendChild(el('span', '可能限地区', 'wd-tag'));
    }
    const url = w && M3U.isSafeWebURL(w.url) ? w.url : '';
    const proto = !w ? '' : w.external ? '外部网页' : url.startsWith('https:') ? 'HTTPS' : 'HTTP';
    $('wd-proto').textContent = proto;
    $('wd-proto').hidden = !proto;
    $('wd-url').textContent = url;

    $('btn-wd-watch').disabled = !w;
    $('btn-wd-copy').disabled = !url;
    $('btn-wd-preview').disabled = !w || w.external || (location.protocol === 'https:' && !url.startsWith('https:'));
    const openA = $('btn-wd-open');
    openA.hidden = !url;
    if (url) openA.href = url;
    else openA.removeAttribute('href');
  }

  function stopWorldPreview() {
    state.wdPreviewRun++;
    state.wdPreviewAbort?.abort();
    state.wdPreviewAbort = null;
    if (state.wdPreviewHls) {
      try { state.wdPreviewHls.destroy(); } catch {}
      state.wdPreviewHls = null;
    }
    const v = $('wd-preview-video');
    v.pause();
    v.removeAttribute('src');
    v.load();
    v.hidden = true;
    $('wd-preview-placeholder').hidden = false;
    $('wd-preview-status').textContent = '';
  }

  function startWorldPreview(w) {
    if (!w || !M3U.isSafeWebURL(w.url)) return;
    stopWorldPreview();
    const runId = ++state.wdPreviewRun;
    const v = $('wd-preview-video');
    v.hidden = false;
    v.muted = true;
    $('wd-preview-placeholder').hidden = true;
    $('wd-preview-status').textContent = '正在直连源站试播…';

    if (window.Hls?.isSupported()) {
      const hls = createHlsInstance(null, true);
      state.wdPreviewHls = hls;
      hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
        if (runId !== state.wdPreviewRun) return;
        v.play().catch(() => {});
      });
      hls.on(window.Hls.Events.ERROR, (_e, data) => {
        if (runId !== state.wdPreviewRun || !data.fatal) return;
        $('wd-preview-status').textContent = `试播失败：${data.details || data.type}（可能受跨域或地区限制）`;
      });
      hls.loadSource(w.url);
      hls.attachMedia(v);
    } else {
      v.src = w.url;
      v.play().catch(() => {});
    }

    v.addEventListener('playing', () => {
      if (runId === state.wdPreviewRun) $('wd-preview-status').textContent = '● 已出画面 · 浏览器直连正常';
    }, { once: true });
  }

  /* ---- TAB 3: PREFS & BACKUP ---- */
  function renderManagePrefs() {
    $('pref-failover').checked = Boolean(state.prefs.autoFailover);
    $('pref-lowlatency').checked = Boolean(state.prefs.lowLatency);
    $('pref-autohide').checked = Boolean(state.prefs.autoHideHud);
    $('pref-theater').checked = Boolean(state.prefs.defaultTheater);
    $('pref-api-base').value = state.prefs.apiBase || '';
    $('pref-save-hint').textContent = '';
  }

  /* ---- OFFICIAL DIRECTORY MODAL ---- */
  function renderDirectoryRows() {
    const q = $('dir-search').value.trim().toLowerCase();
    const matches = state.dirEntries.filter(ch => ch.name.toLowerCase().includes(q));
    const tbody = $('dir-rows');
    tbody.replaceChildren();
    for (const ch of matches) {
      const tr = tbody.insertRow();
      tr.insertCell().textContent = ch.name;
      tr.insertCell().textContent = ch.pid;
      tr.insertCell().textContent = ch.stream;
      const td = tr.insertCell();
      const b = el('button', '选用', 'outline-btn');
      b.type = 'button';
      b.style.padding = '4px 10px';
      b.onclick = () => {
        state.dirOnSelect?.(ch);
        $('modal-directory').close();
      };
      td.appendChild(b);
    }
    $('dir-status').textContent = matches.length ? `共 ${matches.length} 个官方频道` : '没有匹配的官方频道';
    $('dir-table-wrap').hidden = !matches.length;
  }

  async function openDirectoryModal(onSelect) {
    state.dirOnSelect = onSelect;
    state.dirEntries = [];
    $('dir-search').value = '';
    $('dir-table-wrap').hidden = true;
    $('dir-status').textContent = '正在读取央视频官方目录…';
    $('modal-directory').showModal();

    try {
      const resp = await fetch(`${detectApiBase()}/api/cctv-live/official-directory`, {
        credentials: 'omit',
        cache: 'no-store',
        signal: AbortSignal.timeout(10000)
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const buf = await resp.arrayBuffer();
      const entries = YspDir.parseDirectory(buf);
      if (!entries.length) throw new Error('未解析到官方频道');
      state.dirEntries = entries;
      renderDirectoryRows();
    } catch {
      $('dir-status').textContent = '在线读取官方目录暂不可用，可点击下方链接下载原文件后点击「导入本地 PG00000004」。';
    }
  }

  async function copyText(text) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast('已复制到剪贴板', 'ok');
    } catch {
      toast('复制失败，请手动选中复制', 'error');
    }
  }

  /* ==================== EVENTS BINDING ==================== */
  // Room controls point at this very player's slots and channel list. Do not
  // reparent a playing video (which can reset HLS, PiP or the active stream).
  const isRoom = () => document.documentElement.hasAttribute('data-voxel');
  let cuedId = '';
  function cueChannel(delta) {
    const list = $('channel-list');
    const rows = [...list.querySelectorAll('.channel-row')];
    let index = rows.findIndex(row => row.dataset.channel === (cuedId || state.activeChannelId));
    if (index < 0) index = rows.findIndex(row => row.classList.contains('active'));
    const row = rows[index < 0 ? 0 : (index + delta + rows.length) % rows.length];
    list.querySelector('.cued')?.classList.remove('cued');
    cuedId = row?.dataset.channel || '';
    $('room-cue').textContent = row ? row.querySelector('.ch-name').textContent : '暂无频道';
    for (const key of ['room-ok','room-up','room-down']) $(key).disabled = !row;
    if (!row || $('view-watch').dataset.panel !== 'channels') return;
    row.classList.add('cued');
    if (delta || !list.scrollTop) row.scrollIntoView({ block: 'nearest' });
  }

  function roomPanel(panel) {
    $('view-watch').dataset.panel = panel;
    $('room-remote').setAttribute('aria-expanded', String(panel === 'channels'));
    $('room-globe').setAttribute('aria-expanded', String(panel === 'channels' && state.scope === 'world'));
    $('room-guide').setAttribute('aria-expanded', String(panel === 'guide'));
    cuedId = '';
    if (panel === 'channels') cueChannel(0);
    if (panel === 'guide') $('epg-body').querySelector('.current')?.scrollIntoView({block:'nearest'});
  }

  function setRoom(on) {
    document.documentElement.toggleAttribute('data-voxel', on);
    $('btn-room').textContent = on ? '2D' : '3D';
    if (on) document.querySelector('.room-head').after($('desktop-scope-tabs'));
    else document.querySelector('.topbar-right').before($('desktop-scope-tabs'));
    roomPanel('');
    resetHudHideTimer();
  }

  function bindRoom() {
    setRoom(isRoom());
    $('btn-room').onclick = () => setRoom(!isRoom());
    $('room-remote').onclick = () => roomPanel($('view-watch').dataset.panel === 'channels' ? '' : 'channels');
    $('room-guide').onclick = () => roomPanel($('view-watch').dataset.panel === 'guide' ? '' : 'guide');
    $('room-close').onclick = () => roomPanel('');
    $('room-globe').onclick = () => {
      if ($('room-globe').getAttribute('aria-expanded') === 'true') return roomPanel('');
      state.searchQuery = $('channel-search').value = $('mobile-channel-search').value = '';
      setScope('world');
      roomPanel('channels');
    };
    $('room-up').onclick = () => cueChannel(-1);
    $('room-down').onclick = () => cueChannel(1);
    $('room-ok').onclick = () => {
      const selected = cuedId;
      if (!selected) return;
      roomPanel('');
      if (selected !== state.activeChannelId) selectChannel(selected, 0);
    };
    $('room-mute').onclick = () => $('btn-mute').click();
    $('room-star').onclick = () => $('btn-fav').click();
    for (const [id, delta] of [['room-quieter', -.1], ['room-louder', .1]]) {
      $(id).onclick = () => {
        const slider = $('volume-slider');
        slider.value = String(Number(slider.value) + delta);
        slider.dispatchEvent(new Event('input'));
      };
    }
    $('video-stage').addEventListener('dblclick', e => {
      if (isRoom() && e.target.closest('.player-tile') && !e.target.closest('button,a,.tile-overlay')) $('btn-fullscreen').click();
    });
    $('video-stage').addEventListener('focusin', resetHudHideTimer);
    window.addEventListener('pagehide', e => {
      if (!isRoom()) return;
      if (e.persisted) state.slots.forEach(s => s.video.pause());
      else state.slots.forEach(destroySlot);
    });
  }

  function bindEvents() {
    bindRoom();
    // Desktop scope tabs
    document.querySelectorAll('#desktop-scope-tabs .scope-tab').forEach(btn => {
      btn.onclick = () => setScope(btn.dataset.scope);
    });

    const searchChannels = value => {
      state.searchQuery = value;
      $('channel-search').value = value;
      $('mobile-channel-search').value = value;
      renderChannelList();
    };
    const showMobileSearch = open => {
      $('mobile-search-bar').hidden = !open;
      $('btn-mobile-search').setAttribute('aria-expanded', String(open));
      if (open) {
        // The guide and the results occupy the same space on phones.
        if (state.mobileTab === 'epg') setScope(state.scope === 'all' ? 'cctv' : state.scope);
        $('mobile-channel-search').focus();
      } else if (state.searchQuery) searchChannels('');
    };

    // Mobile segmented tabs
    document.querySelectorAll('#mobile-tabs .mobile-tab').forEach(btn => {
      btn.onclick = () => {
        const t = btn.dataset.mtab;
        if (t === 'epg') {
          showMobileSearch(false);
          setMobileTab(t);
        } else setScope(t);
      };
    });

    // Mobile search toggle
    $('btn-mobile-search').onclick = () => showMobileSearch($('mobile-search-bar').hidden);
    $('mobile-channel-search').oninput = $('channel-search').oninput = e => searchChannels(e.target.value);

    $('watch-country-filter').onchange = e => {
      state.worldCountry = e.target.value;
      renderChannelList();
    };
    $('btn-watch-pull-world').onclick = () => pullWorldChannels(true);

    // Topbar actions: Multi-view layout, multi-audio & PiP
    document.querySelectorAll('#layout-controls .layout-btn').forEach(btn => {
      btn.onclick = () => setLayout(Number(btn.dataset.layout));
    });
    $('btn-multi-audio').onclick = toggleMultiSound;
    $('btn-pip-top').onclick = togglePip;

    $('btn-theater').onclick = () => {
      state.theater = !state.theater;
      $('workspace').classList.toggle('theater-mode', state.theater);
      $('btn-theater').classList.toggle('active', state.theater);
      $('btn-theater').setAttribute('aria-pressed', String(state.theater));
    };

    const toggleEpg = () => {
      state.epgOpen = !state.epgOpen;
      if (state.theater && state.epgOpen) {
        state.theater = false;
        $('workspace').classList.remove('theater-mode');
        $('btn-theater').classList.remove('active');
      }
      $('workspace').classList.toggle('no-epg', !state.epgOpen);
      $('btn-epg-toggle').classList.toggle('active', state.epgOpen);
      $('btn-epg-toggle').setAttribute('aria-pressed', String(state.epgOpen));
    };
    $('btn-epg-toggle').onclick = toggleEpg;
    $('btn-epg-close').onclick = () => isRoom() ? roomPanel('') : toggleEpg();

    $('btn-open-manage').onclick = () => openManage(state.scope === 'world' ? 'world' : 'domestic', state.activeChannelId);
    $('btn-sidebar-manage').onclick = () => openManage(state.scope === 'world' ? 'world' : 'domestic', state.activeChannelId);

    // EPG dates
    document.querySelectorAll('#epg-dates .epg-date-btn').forEach(btn => {
      btn.onclick = () => {
        state.epgDayOffset = Number(btn.dataset.offset);
        document.querySelectorAll('#epg-dates .epg-date-btn').forEach(b => b.classList.toggle('active', b === btn));
        const ch = findChannelById(state.activeChannelId);
        if (ch) renderEpgPanel(ch);
      };
    });

    // Player HUD (operates on currently focused slot)
    $('btn-play-pause').onclick = () => {
      const slot = activeSlotObj();
      if (!slot) return;
      if (slot.video.paused) slot.video.play().catch(() => {});
      else slot.video.pause();
      updatePlayPauseIcon();
    };

    $('btn-reload').onclick = () => {
      const slot = activeSlotObj();
      if (slot) playSlotLine(slot, 0);
    };

    $('btn-mute').onclick = () => toggleSlotAudio(state.activeSlot);
    $('volume-slider').oninput = e => {
      const val = Number(e.target.value);
      // Zero mutes all outputs. Keep the last usable level for the next unmute.
      if (val > 0) state.prefs.volume = val;
      state.prefs.muted = val === 0;
      if (state.layout > 1 && state.multiSound) {
        const slot = activeSlotObj();
        if (val === 0) state.slots.forEach(s => { s.userMuted = true; });
        else if (slot) slot.userMuted = false;
      }
      applyAudioRouting();
      saveStorage();
    };

    $('btn-fav').onclick = () => {
      const slot = activeSlotObj();
      const ch = slot ? findChannelById(slot.channelId) : null;
      if (!ch) return;
      if (state.favorites.has(ch.id)) {
        state.favorites.delete(ch.id);
        toast(`已取消收藏「${ch.name}」`, '');
      } else {
        state.favorites.add(ch.id);
        toast(`已收藏「${ch.name}」`, 'ok');
      }
      saveStorage();
      updateStageIdentity(ch, slot);
      renderChannelList();
    };

    $('btn-pip').onclick = togglePip;

    const stage = $('video-stage');
    const togglePhone = phoneFullscreen(stage, $('btn-fullscreen'), resetHudHideTimer);
    $('btn-fullscreen').onclick = async () => {
      if (togglePhone()) return;
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        try { await exit?.call(document); } catch {}
        return;
      }
      const request = stage.requestFullscreen || stage.webkitRequestFullscreen;
      try {
        if (request) return await request.call(stage);
      } catch {}
      try { activeSlotObj()?.video?.webkitEnterFullscreen?.(); } catch {}
    };

    window.addEventListener('beforeunload', () => {
      if (state.pipWindow && !state.pipWindow.closed) {
        try { state.pipWindow.close(); } catch {}
      }
    });

    // Popover menus (Line & Quality)
    let menuTrigger = null;
    const setMenu = (menuId, trigger) => {
      $('line-menu').hidden = menuId !== 'line-menu';
      $('quality-menu').hidden = menuId !== 'quality-menu';
      $('btn-line-picker').setAttribute('aria-expanded', String(!$('line-menu').hidden));
      $('btn-mobile-line').setAttribute('aria-expanded', String(!$('line-menu').hidden));
      $('btn-quality-picker').setAttribute('aria-expanded', String(!$('quality-menu').hidden));
      menuTrigger = trigger;
      resetHudHideTimer();
    };
    const toggleMenu = id => e => {
      e.stopPropagation();
      if ($(id).hidden) setMenu(id, e.currentTarget);
      else setMenu();
    };
    $('btn-line-picker').onclick = $('btn-mobile-line').onclick = toggleMenu('line-menu');
    $('btn-quality-picker').onclick = toggleMenu('quality-menu');
    document.addEventListener('click', () => { if (menuTrigger) setMenu(); });

    $('btn-prev-channel').onclick = () => stepChannel(-1);
    $('btn-next-channel').onclick = () => stepChannel(1);

    // HUD auto-hide mouse activity
    stage.addEventListener('mousemove', resetHudHideTimer);
    stage.addEventListener('touchstart', resetHudHideTimer, { passive: true });

    // Management studio navigation
    $('btn-manage-back').onclick = closeManage;
    document.querySelectorAll('#manage-tabs .manage-tab').forEach(btn => {
      btn.onclick = () => switchManageTab(btn.dataset.tab);
    });
    $('btn-open-help').onclick = () => $('modal-help').showModal();
    $('btn-help-close').onclick = () => $('modal-help').close();

    // Tab 1: Domestic controls
    $('mgr-dom-search').oninput = e => { state.mgrDomSearch = e.target.value; renderManageDomestic(); };
    document.querySelectorAll('#mgr-dom-filters .pill-filter').forEach(btn => {
      btn.onclick = () => {
        state.mgrDomFilter = btn.dataset.filter;
        document.querySelectorAll('#mgr-dom-filters .pill-filter').forEach(b => b.classList.toggle('active', b === btn));
        renderManageDomestic();
      };
    });

    $('btn-add-line').onclick = () => {
      const ch = (state.defaultCatalog?.channels || []).find(c => c.id === state.mgrDomSelectedId);
      if (!ch) return;
      const draft = getDomDraft(ch);
      if (draft.lines.length >= 16) return toast('每个频道最多 16 条线路', 'error');
      draft.lines.push({
        id: 'custom-' + Date.now(),
        protocol: 'https',
        label: '自定义 HTTPS 直链',
        url: '',
        original: ''
      });
      state.mgrDomOpenLine = draft.lines.length - 1;
      renderManageDomestic();
    };

    $('btn-reset-ch').onclick = () => {
      const ch = (state.defaultCatalog?.channels || []).find(c => c.id === state.mgrDomSelectedId);
      if (!ch) return;
      state.mgrDomDrafts.set(ch.id, { lines: defaultLinesOf(ch), ids: defaultIdsOf(ch) });
      state.mgrDomOpenLine = 0;
      renderManageDomestic();
      toast('已载入内置默认线路到草稿，点击「保存并应用」生效', '');
    };

    $('btn-discard-ch').onclick = () => {
      const ch = (state.defaultCatalog?.channels || []).find(c => c.id === state.mgrDomSelectedId);
      if (!ch) return;
      state.mgrDomDrafts.delete(ch.id);
      stopDomPreview();
      renderManageDomestic();
    };

    $('btn-save-ch').onclick = saveDomDraft;
    $('btn-verify-active').onclick = () => {
      const ch = (state.defaultCatalog?.channels || []).find(c => c.id === state.mgrDomSelectedId);
      if (ch) runDomPreview(ch, state.mgrDomOpenLine);
    };
    $('btn-stop-dom-preview').onclick = stopDomPreview;

    // Tab 2: World TV controls
    document.querySelectorAll('#world-interval-group .seg-btn').forEach(btn => {
      btn.onclick = () => {
        state.worldConfig.intervalHours = Number(btn.dataset.hours);
        document.querySelectorAll('#world-interval-group .seg-btn').forEach(b => b.classList.toggle('active', b === btn));
      };
    });

    $('world-config-form').onsubmit = e => {
      e.preventDefault();
      const src = $('world-source-input').value.trim();
      const errEl = $('world-error');
      if (!M3U.isHttpsURL(src)) {
        errEl.hidden = false;
        errEl.textContent = '请输入有效的公网 HTTPS M3U / M3U8 订阅地址';
        return;
      }
      errEl.hidden = true;
      state.worldConfig.source = src;
      state.worldConfig.autoRefresh = $('world-auto-toggle').checked;
      saveStorage();
      renderManageWorldStatus();
      toast('全球电视订阅配置已保存', 'ok');
    };

    $('btn-world-pull').onclick = async () => {
      const src = $('world-source-input').value.trim();
      if (!M3U.isHttpsURL(src)) {
        $('world-error').hidden = false;
        $('world-error').textContent = '请输入有效的公网 HTTPS M3U / M3U8 订阅地址';
        return;
      }
      $('world-error').hidden = true;
      state.worldConfig.source = src;
      state.worldConfig.autoRefresh = $('world-auto-toggle').checked;
      saveStorage();
      await pullWorldChannels(true);
    };

    $('world-file-import').onchange = async e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const importId = ++state.worldLocalImportSequence;
      try {
        const text = await file.text();
        if (importId < state.worldLocalImportRevision) return;
        const channels = M3U.parseM3U(text);
        // A successful local import supersedes any network pull that began before it.
        state.worldLocalImportRevision = importId;
        state.worldPulling = false;
        const nowIso = new Date().toISOString();
        state.worldCache = {
          source: `本地导入：${file.name}`,
          checkedAt: nowIso,
          updatedAt: nowIso,
          durationMs: 0,
          error: '',
          channels
        };
        saveWorldCache();
        populateWatchCountryFilter();
        populateManageWorldCountries();
        renderManageWorld();
        renderChannelList();
        toast(`已从本地导入 ${channels.length} 个全球频道`, 'ok');
      } catch (err) {
        if (importId >= state.worldLocalImportRevision) {
          toast('导入失败：' + (err?.message || '格式无效'), 'error');
        }
      }
    };

    $('mgr-world-search').oninput = e => { state.mgrWorldSearch = e.target.value; renderManageWorldList(); };
    $('mgr-world-country').onchange = e => { state.mgrWorldCountry = e.target.value; renderManageWorldList(); };

    $('btn-wd-watch').onclick = () => {
      const w = state.worldCache.channels.find(c => c.id === state.mgrWorldSelectedId);
      if (!w) return;
      closeManage();
      setScope('world');
      selectChannel(w.id, 0);
    };
    $('btn-wd-preview').onclick = () => {
      const w = state.worldCache.channels.find(c => c.id === state.mgrWorldSelectedId);
      if (w) startWorldPreview(w);
    };
    $('btn-wd-copy').onclick = () => {
      const w = state.worldCache.channels.find(c => c.id === state.mgrWorldSelectedId);
      if (w) copyText(w.url);
    };

    // Tab 3: Preferences & Backup
    const syncPrefsFromUI = () => {
      state.prefs.autoFailover = $('pref-failover').checked;
      state.prefs.lowLatency = $('pref-lowlatency').checked;
      state.prefs.autoHideHud = $('pref-autohide').checked;
      state.prefs.defaultTheater = $('pref-theater').checked;
      state.prefs.apiBase = $('pref-api-base').value.trim();
      saveStorage();
      $('pref-save-hint').textContent = '已保存';
      toast('播放偏好已保存', 'ok');
    };
    $('btn-save-prefs').onclick = syncPrefsFromUI;
    for (const id of ['pref-failover', 'pref-lowlatency', 'pref-autohide', 'pref-theater']) {
      $(id).onchange = syncPrefsFromUI;
    }

    $('btn-export-config').onclick = () => {
      const payload = {
        schema: 1,
        exportedAt: new Date().toISOString(),
        domesticOverrides: state.domesticOverrides,
        worldConfig: state.worldConfig,
        favorites: [...state.favorites],
        prefs: state.prefs
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `bookstark-live-tv-backup-${dateYMD(0)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('已导出配置文件', 'ok');
    };

    $('input-import-config').onchange = async e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (parsed.domesticOverrides) state.domesticOverrides = parsed.domesticOverrides;
        if (parsed.worldConfig) state.worldConfig = { ...DEFAULT_WORLD_CONFIG, ...parsed.worldConfig };
        if (Array.isArray(parsed.favorites)) state.favorites = new Set(parsed.favorites);
        if (parsed.prefs) state.prefs = { ...DEFAULT_PREFS, ...parsed.prefs };
        state.mgrDomDrafts.clear();
        saveStorage();
        renderManagePrefs();
        renderChannelList();
        toast('配置已导入并生效', 'ok');
      } catch {
        toast('配置文件格式无效', 'error');
      }
    };

    $('btn-reset-all').onclick = () => {
      if (!confirm('确定要清空所有自定义线路、全球订阅缓存与偏好设置吗？')) return;
      state.domesticOverrides = {};
      state.worldConfig = { ...DEFAULT_WORLD_CONFIG };
      state.worldCache = { source: '', checkedAt: '', updatedAt: '', durationMs: 0, error: '', channels: [] };
      state.favorites.clear();
      state.prefs = { ...DEFAULT_PREFS };
      state.mgrDomDrafts.clear();
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(WORLD_CACHE_KEY);
      renderManagePrefs();
      renderChannelList();
      toast('已恢复全部默认配置', 'ok');
    };

    // Official directory modal
    $('btn-dir-close').onclick = () => $('modal-directory').close();
    $('dir-search').oninput = renderDirectoryRows;
    $('dir-file-input').onchange = async e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        if (file.size > 2 * 1024 * 1024) throw new Error('文件超过 2 MiB');
        const entries = YspDir.parseDirectory(await file.arrayBuffer());
        if (!entries.length) throw new Error('未解析到频道数据');
        state.dirEntries = entries;
        renderDirectoryRows();
      } catch (err) {
        $('dir-status').textContent = '文件解析失败：' + (err?.message || '请确认是 PG00000004 原文件');
      }
    };

    // Keyboard shortcuts
    document.addEventListener('keydown', e => {
      if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.target?.isContentEditable) return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (e.key === 'Escape' && menuTrigger) {
        e.preventDefault();
        menuTrigger.focus({preventScroll: true});
        setMenu();
        return;
      }
      if (e.key === ' ' && tag === 'button') return;
      if (isRoom() && !state.manageOpen && !document.querySelector('dialog[open]')) {
        const panel = $('view-watch').dataset.panel;
        if (e.key === 'Escape' && panel) {
          roomPanel('');
          $(panel === 'guide' ? 'room-guide' : 'room-remote').focus();
          return;
        }
        if (['input','textarea','select'].includes(tag)) return;
        if (e.key.toLowerCase() === 'e') return $('room-guide').click();
        if (e.key.toLowerCase() === 'r') return $('room-remote').click();
        if (e.key.toLowerCase() === 't') return $('btn-fullscreen').click();
        if (panel === 'channels' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
          e.preventDefault();
          cueChannel(e.key === 'ArrowUp' ? -1 : 1);
          $('room-ok').focus({preventScroll:true});
          return;
        }
      }
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.key === 'Escape') {
        if ($('modal-directory').open) $('modal-directory').close();
        else if ($('modal-help').open) $('modal-help').close();
        else if (state.manageOpen) closeManage();
        return;
      }

      if (state.manageOpen) return;

      if (e.key === '1') { setLayout(1); }
      else if (e.key === '2') { setLayout(2); }
      else if (e.key === '4') { setLayout(4); }
      else if (e.key.toLowerCase() === 'p') { togglePip(); }
      else if (e.key.toLowerCase() === 'a') { toggleMultiSound(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); stepChannel(-1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); stepChannel(1); }
      else if (e.key === ' ') { e.preventDefault(); $('btn-play-pause').click(); }
      else if (e.key.toLowerCase() === 'm') { $('btn-mute').click(); }
      else if (e.key.toLowerCase() === 'f') { $('btn-fullscreen').click(); }
      else if (e.key.toLowerCase() === 't') { $('btn-theater').click(); }
      else if (e.key.toLowerCase() === 'e') { $('btn-epg-toggle').click(); }
      else if (e.key.toLowerCase() === 's') { e.preventDefault(); $('btn-open-manage').click(); }
    });
  }

  /* ==================== BOOT ==================== */
  window.LiveTVWall = {
    getState: () => ({
      layout: state.layout,
      activeSlot: state.activeSlot,
      multiSound: state.multiSound,
      pipActive: isPipActive(),
      docPipOpen: Boolean(state.pipWindow),
      slots: state.slots.map(s => ({
        index: s.index,
        channelId: s.channelId,
        lineIndex: s.lineIndex,
        muted: s.video.muted,
        paused: s.video.paused,
        health: s.health
      }))
    }),
    setLayout,
    selectSlot,
    toggleMultiSound,
    togglePip
  };

  async function boot() {
    loadStorage();
    getPlayerGrid();
    bindEvents();

    const [catResp, idsResp] = await Promise.all([
      fetch('lib/default-channels.json'),
      fetch('lib/official-ids.json')
    ]);
    state.defaultCatalog = await catResp.json();
    state.officialIds = await idsResp.json();

    if (state.prefs.defaultTheater) {
      state.theater = true;
      $('workspace').classList.add('theater-mode');
      $('btn-theater').classList.add('active');
    }

    populateWatchCountryFilter();
    populateManageWorldCountries();
    await setLayout(1);
    syncPipUI();
    startTelemetryLoop();

    // Pick initial channel (restore last watched or default CCTV-1)
    const initialId = state.prefs.lastChannelId && findChannelById(state.prefs.lastChannelId)
      ? state.prefs.lastChannelId
      : (state.defaultCatalog.defaultChannelId || state.defaultCatalog.channels[0]?.id || '');

    const initialCh = findChannelById(initialId);
    if (initialCh) {
      const initialScope = initialCh.kind === 'world' ? 'world' : initialCh.kind;
      setScope(initialScope);
      await selectChannel(initialCh.id, 0, 0);
    } else {
      renderChannelList();
    }

    // Background hydrate world channels if cache exists and auto-refresh is due
    if (state.worldCache.channels.length && state.worldConfig.autoRefresh) {
      hydrateWorldChannels();
    }
  }

  boot().catch(err => {
    showGlobalOverlay('初始化失败', err?.message || '无法加载内置频道数据');
  });
})();
