(() => {
  'use strict';

  const STATE_KEY = 'bs_radio_state_v1';
  const CACHE_KEY = 'bs_radio_cache_v1';
  const $ = id => document.getElementById(id);
  const RS = window.RadioSources;

  const EQ_BANDS = [60, 230, 910, 3600, 14000];
  const EQ_LABELS = ['60Hz', '230Hz', '910Hz', '3.6kHz', '14kHz'];
  const EQ_PRESETS = {
    flat: { name: '原声', gains: [0, 0, 0, 0, 0] },
    vocal: { name: '人声清晰', gains: [-2, 1, 4, 3, 1] },
    night: { name: '深夜低音', gains: [4, 2, 0, 1, 3] },
    vinyl: { name: '黑胶暖声', gains: [3, 2, 1, -1, -2] },
    hall: { name: '音乐厅', gains: [2, 1, 0, 2, 4] }
  };

  const GENRE_FILTERS = [
    { id: '', label: '全部', rbTag: '' },
    { id: 'news', label: '新闻资讯', rbTag: 'news', match: /新闻|news|talk|财经|资讯/i },
    { id: 'pop', label: '流行金曲', rbTag: 'pop', match: /流行|pop|hits|金曲|华语/i },
    { id: 'jazz', label: '爵士 Jazz', rbTag: 'jazz', match: /爵士|jazz|groove|soul/i },
    { id: 'classical', label: '古典音乐', rbTag: 'classical', match: /古典|classical|piano|symphony/i },
    { id: 'lofi', label: 'Lo-Fi 专注', rbTag: 'lofi', match: /lo-?fi|chill|ambient|专注|drone|lush|groove salad|mixtape/i },
    { id: 'electronic', label: '氛围电子', rbTag: 'electronic', match: /电子|electro|electronic|techno|house|synth|space/i }
  ];

  const LANG_FILTERS = [
    { id: '', label: '全部语种' },
    { id: 'en', label: '英语' },
    { id: 'ja', label: '日语' },
    { id: 'ko', label: '韩语' },
    { id: 'fr', label: '法语' },
    { id: 'de', label: '德语' },
    { id: 'es', label: '西班牙语' },
    { id: 'yue', label: '粤语' }
  ];

  const state = {
    // Persisted user settings
    enabledSources: { chinese: true, global: true, somafm: true, curated: true, language: true },
    rbMirror: 'auto',
    favorites: [], // full station snapshots so favorites work offline
    recent: [],    // up to 30 recent station snapshots
    presets: [null, null, null, null, null, null], // 6 slots
    subscriptions: [], // [{ id, name, url, updatedAt, count, stations: [...] }]
    manualStations: [], // custom single stations
    eq: { enabled: true, preset: 'flat', gains: [0, 0, 0, 0, 0] },
    prefs: {
      volume: 0.85,
      muted: false,
      fadeout: true,
      autoReconnect: true,
      restoreLast: true,
      lastStation: null
    },

    // Live source caches
    catalogs: {
      chinese: RS.CNR_EVERGREEN.slice(),
      global: [],
      somafm: [],
      curated: (RS.CURATED_EVERGREEN || []).slice(),
      language: RS.LANGUAGE_EVERGREEN.slice()
    },
    sourceMeta: {
      chinese: { loaded: false, loading: false, latencyMs: 0, error: '' },
      global: { loaded: false, loading: false, latencyMs: 0, mirror: '', hasMore: false, offset: 0, error: '' },
      somafm: { loaded: false, loading: false, latencyMs: 0, error: '' },
      curated: { loaded: false, loading: false, latencyMs: 0, error: '' },
      language: { loaded: false, loading: false, latencyMs: 0, error: '' }
    },

    // UI state
    activeView: 'chinese', // chinese | global | somafm | curated | language | custom | favorites | recent
    searchQuery: '',
    countryFilter: '',
    countries: RS.FALLBACK_COUNTRIES.slice(),
    countriesLoaded: false,
    countriesLoading: null,
    countriesAt: 0,
    countryPickerOpen: false,
    countryPickerQuery: '',
    countryPickerActiveIdx: 0,
    countryPickerOptions: [],
    langFilter: '',
    genreFilter: '',
    langTabFilter: '',
    manageOpen: false,
    manageTab: 'sources',
    focusOpen: false,

    // Playback engine state
    currentStation: null,
    currentStreamIdx: 0,
    isPlaying: false,
    isLoading: false,
    status: 'idle',
    statusText: '',
    usingCorsAudio: false,
    playRunId: 0,
    hls: null,
    audioAbort: null,
    audioCtx: null,
    mediaSource: null,
    eqNodes: [],
    analyser: null,
    vizRaf: 0,
    nowPlayingTimer: null,
    globalSearchTimer: null,
    globalSearchRequest: null,

    // Sleep timer
    sleepEndAt: 0,
    sleepMinutes: 0,
    sleepInterval: null
  };

  /* ==================== DOM & UTILS ==================== */
  // A source refresh or playback transition can change several fields in one
  // turn. Send the room a single update, independent of the spectrum loop.
  let changeFrame = 0;
  function radioChanged() {
    if (changeFrame) return;
    changeFrame = requestAnimationFrame(() => {
      changeFrame = 0;
      window.dispatchEvent(new Event('radiochange'));
    });
  }

  function el(tag, text, cls) {
    const n = document.createElement(tag);
    if (text !== undefined && text !== null) n.textContent = String(text);
    if (cls) n.className = cls;
    return n;
  }

  function toast(msg, type = '') {
    const root = $('toast-root');
    const item = el('div', msg, 'toast' + (type ? ' ' + type : ''));
    root.replaceChildren(item);
    setTimeout(() => item.remove(), 3000);
  }

  function freqToPercent(freqStr) {
    const f = parseFloat(freqStr);
    if (!Number.isFinite(f)) return 50;
    return Math.max(2, Math.min(98, ((f - 88) / 20) * 100));
  }

  function buildDialTicks(containerId) {
    const host = $(containerId);
    if (!host) return;
    host.replaceChildren();
    for (let i = 0; i <= 60; i++) {
      const cls = i % 12 === 0 ? 'dial-tick major' : i % 6 === 0 ? 'dial-tick mid' : 'dial-tick';
      host.appendChild(el('i', '', cls));
    }
  }

  function customStationsAll() {
    const list = [];
    for (const st of state.manualStations) list.push(st);
    for (const sub of state.subscriptions) {
      if (Array.isArray(sub.stations)) {
        for (const st of sub.stations) list.push(st);
      }
    }
    return list;
  }

  /* ==================== PERSISTENCE ==================== */
  function validStation(st) {
    return typeof st?.id === 'string' && st.id && typeof st.name === 'string' && st.name.trim()
      && Array.isArray(st.streams) && st.streams.length
      && st.streams.every(url => typeof url === 'string' && RS.isSafeStreamUrl(url))
      && (st.badge == null || typeof st.badge === 'string')
      && (st.tags == null || (Array.isArray(st.tags) && st.tags.every(tag => typeof tag === 'string')));
  }

  function validSubscription(sub) {
    return typeof sub?.id === 'string' && sub.id && typeof sub.name === 'string'
      && (!sub.url || (typeof sub.url === 'string' && RS.isSafeHttps(sub.url)))
      && Array.isArray(sub.stations);
  }

  // Salvage usable local records, but reject incomplete backup files before writing.
  function readConfig(d, importing = false) {
    const requireValid = (condition) => {
      if (!condition && importing) throw new Error('invalid radio backup');
      return condition;
    };
    requireValid(d?.schema === 1 && Array.isArray(d.favorites) && Array.isArray(d.presets)
      && Array.isArray(d.manualStations) && Array.isArray(d.subscriptions));
    const stations = list => list.filter(st => requireValid(validStation(st))).map(RS.migrateStation);
    const next = {};
    for (const key of ['favorites', 'manualStations', 'recent']) {
      if (Array.isArray(d[key])) next[key] = stations(d[key]);
    }
    if (requireValid(Array.isArray(d.presets) && d.presets.length === 6)) {
      next.presets = d.presets.map(st => st === null || !requireValid(validStation(st)) ? null : RS.migrateStation(st));
    }
    if (Array.isArray(d.subscriptions)) {
      next.subscriptions = d.subscriptions.filter(sub => requireValid(validSubscription(sub)))
        .map(sub => ({...sub, stations: stations(sub.stations)}));
    }
    if (requireValid(['auto', 'de1', 'de2'].includes(d.rbMirror))) next.rbMirror = d.rbMirror;
    for (const key of ['enabledSources', 'eq', 'prefs']) {
      next[key] = {...state[key]};
      for (const [field, value] of Object.entries(state[key])) {
        const input = d[key]?.[field];
        if (typeof value === 'boolean' && input !== undefined && requireValid(typeof input === 'boolean')) next[key][field] = input;
      }
    }
    if (requireValid(Array.isArray(d.eq?.gains) && d.eq.gains.length === EQ_BANDS.length
      && d.eq.gains.every(g => Number.isFinite(g) && Math.abs(g) <= 12))) {
      next.eq.gains = d.eq.gains;
      next.eq.preset = Object.hasOwn(EQ_PRESETS, d.eq.preset) ? d.eq.preset : 'custom';
    }
    const volume = d.prefs?.volume;
    if (requireValid(Number.isFinite(volume) && volume >= 0 && volume <= 1)) next.prefs.volume = volume;
    if (d.prefs?.lastStation === null) next.prefs.lastStation = null;
    else if (requireValid(validStation(d.prefs?.lastStation))) next.prefs.lastStation = RS.migrateStation(d.prefs.lastStation);
    return next;
  }

  function loadStorage() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (raw) Object.assign(state, readConfig(JSON.parse(raw)));
    } catch {}

    try {
      const craw = localStorage.getItem(CACHE_KEY);
      if (craw) {
        const c = JSON.parse(craw);
        for (const src of ['chinese', 'somafm', 'curated', 'language']) {
          if (!Array.isArray(c[src])) continue;
          const usable = c[src].filter(validStation).map(RS.migrateStation)
            .filter(st => src !== 'chinese' || !RS.isKnownBlockedHlsUrl(st.streams[0]));
          if (usable.length) state.catalogs[src] = usable;
        }
        if (Array.isArray(c.countries) && c.countries.length) {
          state.countries = c.countries
            .filter(item => item && typeof item.code === 'string' && /^[A-Z]{2}$/.test(item.code))
            .map(item => RS.makeCountryEntry(item.code, item.count));
          if (!state.countries.length) state.countries = RS.FALLBACK_COUNTRIES.slice();
          state.countriesAt = Number(c.countriesAt || 0);
          state.countriesLoaded = state.countries.length > RS.FALLBACK_COUNTRIES.length && (Date.now() - state.countriesAt) < 24 * 3600 * 1000;
        }
      }
    } catch {}

    // Pre-populate sensible starter presets on first ever launch
    if (state.presets.every(p => !p)) {
      state.presets[0] = RS.CNR_EVERGREEN[0]; // CNR 中国之声
      state.presets[1] = RS.CNR_EVERGREEN[2]; // CNR 音乐之声
    }
  }

  function saveStorage(settings = state) {
    radioChanged();
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({
        enabledSources: settings.enabledSources,
        rbMirror: settings.rbMirror,
        favorites: settings.favorites,
        recent: settings.recent.slice(0, 30),
        presets: settings.presets,
        subscriptions: settings.subscriptions,
        manualStations: settings.manualStations,
        eq: settings.eq,
        prefs: settings.prefs
      }));
      return true;
    } catch {
      return false;
    }
  }

  function saveCache() {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        chinese: state.catalogs.chinese.slice(0, 120),
        somafm: state.catalogs.somafm.slice(0, 80),
        curated: state.catalogs.curated.slice(0, 60),
        language: state.catalogs.language.slice(0, 100),
        countries: state.countries.map(c => ({ code: c.code, count: c.count })),
        countriesAt: state.countriesAt
      }));
    } catch {}
  }

  /* ==================== WEBAUDIO 5-BAND EQ & VISUALIZER ==================== */
  function ensureWebAudio() {
    if (state.audioCtx) {
      if (state.audioCtx.state === 'suspended') state.audioCtx.resume().catch(() => {});
      return true;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    try {
      const ctx = new Ctx();
      const audioCors = $('audio-cors');
      const src = ctx.createMediaElementSource(audioCors);
      const filters = EQ_BANDS.map((freq, idx) => {
        const f = ctx.createBiquadFilter();
        f.type = idx === 0 ? 'lowshelf' : idx === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking';
        f.frequency.value = freq;
        f.Q.value = 1.1;
        f.gain.value = state.eq.enabled ? (state.eq.gains[idx] || 0) : 0;
        return f;
      });
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.8;

      let prev = src;
      for (const f of filters) { prev.connect(f); prev = f; }
      prev.connect(analyser);
      analyser.connect(ctx.destination);

      state.audioCtx = ctx;
      state.mediaSource = src;
      state.eqNodes = filters;
      state.analyser = analyser;
      return true;
    } catch {
      return false;
    }
  }

  function applyEqGains() {
    state.eqNodes.forEach((node, idx) => {
      node.gain.value = state.eq.enabled ? Number(state.eq.gains[idx] || 0) : 0;
    });
    const presetObj = EQ_PRESETS[state.eq.preset];
    const label = !state.eq.enabled ? '均衡器 · 关闭' : `均衡器 · ${presetObj ? presetObj.name : '自定义'}`;
    $('eq-pill-label').textContent = label;
    $('btn-eq-pill').classList.toggle('active', state.eq.enabled && state.eq.preset !== 'flat');
  }

  function startVisualizerLoop() {
    if (state.vizRaf) return;
    const freqData = new Uint8Array(32);

    const draw = (ts) => {
      if (!state.isPlaying) {
        state.vizRaf = 0;
        drawIdleSpectrum();
        return;
      }

      let hasRealFft = false;
      if (state.usingCorsAudio && state.analyser) {
        state.analyser.getByteFrequencyData(freqData);
        hasRealFft = freqData.some(v => v > 2);
      }

      // Main tuner canvas
      const mainCanvas = $('spectrum-canvas');
      if (mainCanvas) {
        const ctx = mainCanvas.getContext('2d');
        const w = mainCanvas.width, h = mainCanvas.height;
        ctx.clearRect(0, 0, w, h);
        const bars = 24;
        const gap = 3;
        const bw = (w - gap * (bars - 1)) / bars;
        for (let i = 0; i < bars; i++) {
          const v = hasRealFft
            ? (freqData[i % 24] / 255)
            : (0.22 + 0.52 * Math.abs(Math.sin(ts * 0.0038 + i * 0.55) * Math.cos(ts * 0.0021 + i * 0.31)));
          const bh = Math.max(4, Math.round(v * (h - 4)));
          const x = i * (bw + gap);
          const y = h - bh;
          const grad = ctx.createLinearGradient(0, y, 0, h);
          grad.addColorStop(0, '#fde68a');
          grad.addColorStop(0.5, '#f59e0b');
          grad.addColorStop(1, '#b45309');
          ctx.fillStyle = grad;
          ctx.fillRect(x, y, bw, bh);
        }
      }

      // Focus tabletop dual VU meters
      if (state.focusOpen) {
        for (const [cid, phase] of [['focus-vu-left', 0], ['focus-vu-right', 1.4]]) {
          const c = $(cid);
          if (!c) continue;
          const ctx = c.getContext('2d');
          ctx.clearRect(0, 0, c.width, c.height);
          const cols = 4, rows = 8;
          const cw = (c.width - 9) / cols, rh = (c.height - 14) / rows;
          for (let col = 0; col < cols; col++) {
            const level = hasRealFft
              ? Math.round((freqData[(col * 3 + Math.round(phase)) % 24] / 255) * rows)
              : Math.round((0.3 + 0.65 * Math.abs(Math.sin(ts * 0.004 + col + phase))) * rows);
            for (let row = 0; row < rows; row++) {
              const lit = row < level;
              const y = c.height - (row + 1) * (rh + 1.8);
              ctx.fillStyle = lit ? (row >= 6 ? '#ff7a1a' : '#f59e0b') : 'rgba(245,158,11,0.12)';
              ctx.fillRect(col * (cw + 3), y, cw, rh);
            }
          }
        }
      }

      state.vizRaf = requestAnimationFrame(draw);
    };

    state.vizRaf = requestAnimationFrame(draw);
  }

  function drawIdleSpectrum() {
    const mainCanvas = $('spectrum-canvas');
    if (mainCanvas) {
      const ctx = mainCanvas.getContext('2d');
      const w = mainCanvas.width, h = mainCanvas.height;
      ctx.clearRect(0, 0, w, h);
      const bars = 24, gap = 3, bw = (w - gap * (bars - 1)) / bars;
      ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
      for (let i = 0; i < bars; i++) ctx.fillRect(i * (bw + gap), h - 4, bw, 4);
    }
  }

  /* ==================== DUAL-PATH PLAYBACK ENGINE ==================== */
  function activeAudioEl() {
    return state.usingCorsAudio ? $('audio-cors') : $('audio-direct');
  }

  function stopAudioInternal() {
    if (state.audioAbort) {
      try { state.audioAbort.abort(); } catch {}
      state.audioAbort = null;
    }
    if (state.hls) {
      try { state.hls.destroy(); } catch {}
      state.hls = null;
    }
    for (const id of ['audio-cors', 'audio-direct']) {
      const a = $(id);
      a.pause();
      a.removeAttribute('src');
      a.load();
    }
    state.isPlaying = false;
    state.isLoading = false;
    clearInterval(state.nowPlayingTimer);
    state.nowPlayingTimer = null;
  }

  function syncAudioVolume() {
    const remaining = state.sleepEndAt - Date.now();
    // The timer only attenuates the output; the sliders and storage keep the user's target.
    const fade = state.sleepEndAt && state.prefs.fadeout && remaining < 30000
      ? Math.max(0.02, remaining / 30000)
      : 1;
    const vol = state.prefs.volume * fade;
    for (const id of ['audio-cors', 'audio-direct']) {
      const a = $(id);
      a.volume = Math.max(0, Math.min(1, vol));
      a.muted = Boolean(state.prefs.muted);
    }
    $('volume-slider').value = state.prefs.muted ? '0' : String(state.prefs.volume);
    $('focus-volume-slider').value = state.prefs.muted ? '0' : String(state.prefs.volume);
    $('btn-mute').setAttribute('aria-pressed', String(state.prefs.muted || state.prefs.volume === 0));
    const svg = $('icon-vol');
    if (state.prefs.muted || state.prefs.volume === 0) {
      svg.innerHTML = '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6m0-6 6 6"/>';
    } else {
      svg.innerHTML = '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14"/>';
    }
  }

  function setPlayIcons(playing) {
    const html = playing
      ? '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>'
      : '<polygon points="7 5 19 12 7 19 7 5"/>';
    $('icon-play').innerHTML = html;
    $('icon-focus-play').innerHTML = html;
  }

  function setStatusUI(mode, text, healthState, healthText) {
    state.status = mode;
    state.statusText = text;
    radioChanged();
    for (const [pillId, txtId] of [['tuner-status-pill', 'tuner-status-text'], ['focus-status-pill', 'focus-status-text']]) {
      $(pillId).dataset.state = mode;
      $(txtId).textContent = text;
    }
    $('stream-health-dot').dataset.state = healthState;
    $('stream-health-text').textContent = healthText;
  }

  function updateTunerIdentity(station) {
    if (!station) return;
    $('tuner-name').textContent = station.name;
    $('focus-name').textContent = station.name;
    const nowText = station.nowPlaying ? `正在播放：${station.nowPlaying}` : (station.subtitle || `${station.country} · ${station.genre}`);
    $('tuner-now-playing').textContent = nowText;
    $('focus-now').textContent = nowText;

    const codecLabel = [station.codec || 'AUDIO', station.bitrate ? `${station.bitrate}k` : ''].filter(Boolean).join(' ');
    $('tuner-codec').textContent = codecLabel || 'LIVE';
    $('tuner-region').textContent = [station.country || '全球', station.genre || '综合'].filter(Boolean).join(' · ');
    $('tuner-mode-pill').textContent = state.usingCorsAudio ? 'Hi-Fi 均衡器模式' : '音频直通模式';
    $('focus-tech').textContent = `${codecLabel || 'LIVE'} · FM ${station.freq || '98.0'} MHz`;

    // Artwork
    const img = $('tuner-art-img');
    const txt = $('tuner-art-text');
    txt.textContent = (station.badge || station.name.slice(0, 3)).slice(0, 5);
    if (station.favicon) {
      img.src = station.favicon;
      img.hidden = false;
      txt.hidden = true;
      img.onerror = () => { img.hidden = true; txt.hidden = false; };
    } else {
      img.hidden = true;
      txt.hidden = false;
    }

    // Dial needle position
    const pct = freqToPercent(station.freq);
    $('dial-needle').style.left = `${pct}%`;
    $('focus-dial-needle').style.left = `${pct}%`;

    // Favorite heart state
    const isFav = state.favorites.some(f => f.id === station.id);
    for (const id of ['btn-fav-main', 'btn-fav-mobile']) {
      const btn = $(id);
      btn.classList.toggle('fav-on', isFav);
      btn.querySelector('path').setAttribute('fill', isFav ? 'currentColor' : 'none');
    }

    renderPresetBanks();
    renderStationGrid();
  }

  function recordRecent(station) {
    state.recent = [station, ...state.recent.filter(s => s.id !== station.id)].slice(0, 30);
    state.prefs.lastStation = station;
    saveStorage();
    updateRailBadges();
  }

  async function playStation(station, streamIdx = 0, forceDirect = false, preferNativeHls = false) {
    if (!station || !Array.isArray(station.streams) || !station.streams.length) {
      toast('该电台缺少有效播放地址', 'error');
      return;
    }

    const runId = ++state.playRunId;
    stopAudioInternal();
    const abort = new AbortController();
    state.audioAbort = abort;
    state.currentStation = station;
    state.currentStreamIdx = streamIdx;
    state.isLoading = true;

    const rawUrl = station.streams[streamIdx] || station.streams[0];
    const url = RS.normalizeStreamUrl ? RS.normalizeStreamUrl(rawUrl) : rawUrl;
    const isHls = Boolean(station.hls) || /\.m3u8(\?|$)/i.test(url) || String(station.codec || '').toUpperCase() === 'HLS';
    // Use WebAudio CORS path when station supports CORS (not HLS) and not forced direct
    const tryCors = !forceDirect && Boolean(station.cors) && !isHls;
    state.usingCorsAudio = tryCors;
    if (tryCors) ensureWebAudio();

    updateTunerIdentity(station);
    setStatusUI('loading', '调谐中…', 'loading', `线路 ${streamIdx + 1} 连接中`);
    setPlayIcons(false);

    const audio = activeAudioEl();
    syncAudioVolume();

    const onPlaying = () => {
      if (runId !== state.playRunId) return;
      state.isLoading = false;
      state.isPlaying = true;
      setPlayIcons(true);
      setStatusUI('playing', 'ON AIR', 'ok', tryCors ? 'Hi-Fi · 正常' : '直通 · 正常');
      recordRecent(station);
      startVisualizerLoop();
      startNowPlayingPoller(station);
    };

    const onFail = (reason) => {
      if (runId !== state.playRunId) return;
      // Step 1: If CORS mode failed (e.g. server dropped CORS header), immediately retry Direct mode
      if (tryCors) {
        playStation(station, streamIdx, true, false);
        return;
      }
      // Step 2: If backup stream exists & autoReconnect enabled, try next stream
      if (state.prefs.autoReconnect && streamIdx + 1 < station.streams.length) {
        toast(`线路 ${streamIdx + 1} 异常，自动切换备用线路`, '');
        playStation(station, streamIdx + 1, false, false);
        return;
      }
      state.isLoading = false;
      state.isPlaying = false;
      setPlayIcons(false);
      setStatusUI('error', '无法播放', 'error', reason || '流不可用');
      toast(`「${station.name}」暂时无法播放：${reason || '流连接失败'}`, 'error');
    };

    audio.addEventListener('playing', onPlaying, { once: true, signal: abort.signal });
    audio.addEventListener('error', () => onFail('音频源无响应或格式受限'), { once: true, signal: abort.signal });

    const supportsNativeHls = Boolean(audio.canPlayType && (
      audio.canPlayType('application/vnd.apple.mpegurl') || audio.canPlayType('application/x-mpegURL')
    ));

    try {
      if (isHls && !preferNativeHls && window.Hls?.isSupported()) {
        const hls = new window.Hls({
          enableWorker: true,
          lowLatencyMode: false,
          backBufferLength: 30,
          maxBufferLength: 30
        });
        state.hls = hls;
        let mediaRecoveries = 0;
        let networkRetries = 0;

        hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
          if (runId !== state.playRunId) return;
          audio.play().catch(e => {
            if (e?.name === 'NotAllowedError') {
              if (runId !== state.playRunId) return;
              state.isLoading = false;
              setStatusUI('idle', '点击播放', 'ok', '请点击播放键');
            }
          });
        });
        hls.on(window.Hls.Events.ERROR, (_e, data) => {
          if (runId !== state.playRunId || !data.fatal) return;
          if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveries < 2) {
            mediaRecoveries++;
            hls.recoverMediaError();
            return;
          }
          const httpStatus = Number(data?.response?.code || 0);
          const isCorsManifestBlock = data.details === 'manifestLoadError' && httpStatus === 0;
          // On Safari/WebKit, native <audio src> plays HLS without requiring CORS headers.
          if (isCorsManifestBlock && supportsNativeHls) {
            playStation(station, streamIdx, true, true);
            return;
          }
          if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR && !isCorsManifestBlock && httpStatus !== 403 && httpStatus !== 404 && networkRetries < 1) {
            networkRetries++;
            hls.startLoad();
            return;
          }
          const reason = isCorsManifestBlock
            ? '电台源拒绝浏览器跨域访问 (CORS)'
            : `HLS 错误 (${data.details || data.type})`;
          onFail(reason);
        });
        hls.loadSource(url);
        hls.attachMedia(audio);
      } else {
        audio.src = url;
        await audio.play();
      }
    } catch (e) {
      if (runId !== state.playRunId) return;
      if (e?.name === 'NotAllowedError') {
        state.isLoading = false;
        setStatusUI('idle', '点击播放', 'ok', '待点击播放');
        return;
      }
      onFail(e?.message || '连接失败');
    }
  }

  function togglePlayPause() {
    if (!state.currentStation) {
      const list = getVisibleStations();
      if (list.length) playStation(list[0], 0);
      return;
    }
    const audio = activeAudioEl();
    if (state.isPlaying) {
      audio.pause();
      state.isPlaying = false;
      setPlayIcons(false);
      setStatusUI('idle', '已暂停', 'ok', '已暂停');
    } else if (audio.src || state.hls) {
      const runId = state.playRunId;
      if (state.usingCorsAudio) ensureWebAudio();
      audio.play().then(() => {
        if (runId !== state.playRunId) return;
        state.isPlaying = true;
        setPlayIcons(true);
        setStatusUI('playing', 'ON AIR', 'ok', state.usingCorsAudio ? 'Hi-Fi · 正常' : '直通 · 正常');
        startVisualizerLoop();
      }).catch(() => {
        // Switching stations interrupts the old play promise. Don't restart the new stream.
        if (runId === state.playRunId) playStation(state.currentStation, state.currentStreamIdx);
      });
    } else {
      playStation(state.currentStation, state.currentStreamIdx);
    }
  }

  function startNowPlayingPoller(station) {
    clearInterval(state.nowPlayingTimer);
    if (!station) return;

    const refresh = async () => {
      if (!state.isPlaying || state.currentStation?.id !== station.id) return;
      if (station.fipApiId) {
        const track = await RS.fetchFipNowPlaying(station.fipApiId);
        if (track && state.currentStation?.id === station.id) {
          station.nowPlaying = track;
          $('tuner-now-playing').textContent = `正在播放：${track}`;
          $('focus-now').textContent = `正在播放：${track}`;
          radioChanged();
        }
      } else if (station.source === 'somafm') {
        try {
          const { stations } = await RS.fetchSomaFM();
          state.catalogs.somafm = stations;
          const updated = stations.find(s => s.id === station.id);
          if (updated?.nowPlaying && state.currentStation?.id === station.id) {
            station.nowPlaying = updated.nowPlaying;
            $('tuner-now-playing').textContent = `正在播放：${updated.nowPlaying}`;
            $('focus-now').textContent = `正在播放：${updated.nowPlaying}`;
            radioChanged();
          }
        } catch {}
      }
    };

    if (station.fipApiId) refresh();
    state.nowPlayingTimer = setInterval(refresh, 30000);
  }

  /* ==================== SLEEP TIMER ==================== */
  function setSleepTimer(minutes) {
    clearInterval(state.sleepInterval);
    state.sleepInterval = null;
    state.sleepMinutes = Number(minutes) || 0;

    if (state.sleepMinutes <= 0) {
      state.sleepEndAt = 0;
      syncAudioVolume();
      $('sleep-pill-label').textContent = '睡眠定时';
      $('btn-sleep-pill').classList.remove('active');
      $('focus-timer').hidden = true;
      $('sleep-dialog-status').textContent = '定时结束后自动淡出并停止播放。';
      syncSleepButtons();
      return;
    }

    state.sleepEndAt = Date.now() + state.sleepMinutes * 60 * 1000;
    syncAudioVolume();
    $('btn-sleep-pill').classList.add('active');
    syncSleepButtons();

    const tick = () => {
      const remMs = state.sleepEndAt - Date.now();
      if (remMs <= 0) {
        clearInterval(state.sleepInterval);
        state.sleepInterval = null;
        state.sleepMinutes = 0;
        state.sleepEndAt = 0;
        if (state.isPlaying) togglePlayPause();
        syncAudioVolume();
        $('sleep-pill-label').textContent = '睡眠定时';
        $('btn-sleep-pill').classList.remove('active');
        $('focus-timer').hidden = true;
        syncSleepButtons();
        toast('睡眠定时已到，已自动停止播放', '');
        return;
      }

      if (state.prefs.fadeout && remMs < 30000) syncAudioVolume();

      const totalSec = Math.ceil(remMs / 1000);
      const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
      const ss = String(totalSec % 60).padStart(2, '0');
      $('sleep-pill-label').textContent = `定时 ${mm}:${ss}`;
      $('focus-timer').textContent = `定时 ${mm}:${ss}`;
      $('focus-timer').hidden = false;
      $('sleep-dialog-status').textContent = `剩余 ${mm}:${ss} 后自动停止播放`;
    };

    tick();
    state.sleepInterval = setInterval(tick, 1000);
    toast(`已设定 ${state.sleepMinutes} 分钟后自动停止播放`, 'ok');
  }

  function syncSleepButtons() {
    radioChanged();
    for (const sel of ['#sleep-pills .seg-btn', '#modal-sleep-pills .seg-btn']) {
      document.querySelectorAll(sel).forEach(b => {
        b.classList.toggle('active', Number(b.dataset.mins) === state.sleepMinutes);
      });
    }
  }

  /* ==================== SOURCE LOADING ==================== */
  function finishSourceLoad(srcId) {
    radioChanged();
    updateRailBadges();
    updateManageSourcePills();
    if (state.activeView === srcId) renderStationGrid();
  }

  function resetGlobalSearch() {
    clearTimeout(state.globalSearchTimer);
    state.globalSearchTimer = null;
    const previous = state.globalSearchRequest;
    state.globalSearchRequest = null;
    previous?.abort();
    if (!offline()) state.catalogs.global = [];
    Object.assign(state.sourceMeta.global, {
      loaded: false, loading: false, latencyMs: 0, mirror: '', hasMore: false, offset: 0, error: ''
    });
  }

  function loadGlobalSource(restart, delay = 0) {
    const meta = state.sourceMeta.global;
    if (!restart && (meta.loading || !meta.loaded || !meta.hasMore)) return;
    if (restart) resetGlobalSearch();
    if (offline()) {
      finishSourceLoad('global');
      return;
    }

    // Invalidate the old request on input, not at the end of the debounce.
    const request = new AbortController();
    state.globalSearchRequest = request;
    const options = {
      query: state.searchQuery.trim(),
      countryCode: state.countryFilter,
      language: state.langFilter,
      tag: GENRE_FILTERS.find(g => g.id === state.genreFilter)?.rbTag || '',
      offset: meta.offset,
      limit: 60,
      mirror: state.rbMirror
    };
    meta.loading = true;
    meta.error = '';
    if (state.activeView === 'global') renderStationGrid();

    const run = async () => {
      try {
        // Older runtimes can still discard stale responses by request identity.
        const signal = typeof AbortSignal.any === 'function' ? request.signal : undefined;
        const res = await RS.searchGlobalRadio(options, signal);
        if (state.globalSearchRequest !== request) return;
        state.catalogs.global = options.offset ? [...state.catalogs.global, ...res.stations] : res.stations;
        meta.offset = options.offset + res.stations.length;
        meta.hasMore = res.stations.length >= 45;
        meta.mirror = res.mirror;
        meta.latencyMs = res.latencyMs;
        meta.loaded = true;
      } catch (e) {
        if (state.globalSearchRequest === request) meta.error = e?.message || '拉取失败';
      } finally {
        if (state.globalSearchRequest === request) {
          state.globalSearchRequest = null;
          meta.loading = false;
          finishSourceLoad('global');
        }
      }
    };

    if (!delay) return run();
    state.globalSearchTimer = setTimeout(() => {
      state.globalSearchTimer = null;
      if (state.globalSearchRequest === request) run();
    }, delay);
  }

  function refreshGlobalFilters(delay = 0) {
    if (state.activeView === 'global') loadGlobalSource(true, delay);
    else resetGlobalSearch();
  }

  function offline() {
    return globalThis.navigator?.onLine === false;
  }

  // A re-opened tab and "refresh all" may share the same in-flight request.
  function loadSource(srcId, force = false) {
    if (srcId === 'global') return loadGlobalSource(force);
    const meta = state.sourceMeta[srcId];
    if (!meta || (meta.loaded && !force)) return;
    if (meta.pending) return meta.pending;
    if (offline()) {
      finishSourceLoad(srcId);
      return;
    }
    meta.loading = true;
    meta.error = '';
    updateManageSourcePills();
    if (state.activeView === srcId) renderStationGrid();
    meta.pending = fetchDirectory(srcId).finally(() => {
      meta.pending = null;
      meta.loading = false;
      finishSourceLoad(srcId);
    });
    return meta.pending;
  }

  async function fetchDirectory(srcId) {
    const meta = state.sourceMeta[srcId];
    try {
      const start = performance.now();
      let result;
      if (srcId === 'chinese') result = {stations: await RS.fetchChineseLive(state.rbMirror)};
      if (srcId === 'somafm') result = await RS.fetchSomaFM();
      if (srcId === 'curated') result = await RS.fetchCurated();
      if (srcId === 'language') result = await RS.fetchLanguageLearning(state.rbMirror);
      if (!result.stations.length || result.fallback) {
        if (!state.catalogs[srcId].length) state.catalogs[srcId] = result.stations;
        meta.error = '暂未更新';
        return;
      }
      state.catalogs[srcId] = result.stations;
      meta.latencyMs = result.latencyMs ?? Math.round(performance.now() - start);
      meta.loaded = true;
      saveCache();
    } catch {
      meta.error = '暂未更新';
    }
  }

  /* ==================== VIEW & RENDERING ==================== */
  function stationList(source) {
    if (source === 'custom') return customStationsAll();
    if (source === 'favorites') return state.favorites;
    if (source === 'recent') return state.recent;
    return Array.isArray(state.catalogs[source]) ? state.catalogs[source] : [];
  }

  function getVisibleStations() {
    const base = stationList(state.activeView);

    // Global source already filters server-side via Radio Browser API
    if (state.activeView === 'global' && !offline()) return base;

    const q = state.searchQuery.trim().toLowerCase();
    const gObj = GENRE_FILTERS.find(g => g.id === state.genreFilter);
    return base.filter(st => {
      if (state.activeView === 'global') {
        if (state.countryFilter && state.countryFilter !== st.countryCode) return false;
        if (state.langFilter && !String(st.language || '').toLowerCase().includes(state.langFilter)) return false;
      }
      if (state.activeView === 'language' && state.langTabFilter && st.langKey !== state.langTabFilter) {
        return false;
      }
      if (q) {
        const hay = `${st.name} ${st.subtitle || ''} ${st.country || ''} ${st.language || ''} ${st.genre || ''} ${st.nowPlaying || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (state.activeView !== 'language' && gObj && gObj.match) {
        const text = `${st.name} ${st.subtitle || ''} ${st.genre || ''} ${(st.tags || []).join(' ')}`;
        if (!gObj.match.test(text)) return false;
      }
      return true;
    });
  }

  function renderGenreBar() {
    const host = $('genre-bar');
    host.replaceChildren();
    if (state.activeView === 'language') {
      for (const lf of LANG_FILTERS) {
        const b = el('button', lf.label, 'genre-pill' + (state.langTabFilter === lf.id ? ' active' : ''));
        b.type = 'button';
        b.onclick = () => {
          state.langTabFilter = lf.id;
          renderGenreBar();
          renderStationGrid();
        };
        host.appendChild(b);
      }
      return;
    }
    for (const g of GENRE_FILTERS) {
      const b = el('button', g.label, 'genre-pill' + (state.genreFilter === g.id ? ' active' : ''));
      b.type = 'button';
      b.onclick = () => {
        const changed = state.genreFilter !== g.id;
        state.genreFilter = g.id;
        renderGenreBar();
        if (changed) refreshGlobalFilters();
        if (state.activeView !== 'global') renderStationGrid();
      };
      host.appendChild(b);
    }
  }

  function renderPresetBanks() {
    const mainHost = $('preset-bank');
    const focusHost = $('focus-presets');
    mainHost.replaceChildren();
    focusHost.replaceChildren();

    state.presets.forEach((st, idx) => {
      const isCurrent = Boolean(st && state.currentStation && st.id === state.currentStation.id);
      const b = el('button', '', 'preset-slot' + (isCurrent ? ' active' : ''));
      b.type = 'button';
      b.title = st ? `左键收听「${st.name}」，右键覆盖为当前电台` : '点击将当前电台存入此快捷位';
      b.append(
        el('span', String(idx + 1), 'slot-num'),
        el('span', st ? st.name.replace(/^(CNR|SomaFM)\s*·?\s*/i, '').slice(0, 7) : '+ 存入', 'slot-label')
      );
      b.onclick = () => usePreset(idx);
      b.oncontextmenu = e => {
        e.preventDefault();
        saveCurrentToPreset(idx);
      };
      mainHost.appendChild(b);

      const hb = el('button', String(idx + 1), 'hw-preset-btn' + (isCurrent ? ' active' : ''));
      hb.type = 'button';
      hb.title = st ? st.name : '空快捷位（右键存入）';
      hb.onclick = () => usePreset(idx);
      hb.oncontextmenu = e => { e.preventDefault(); saveCurrentToPreset(idx); };
      focusHost.appendChild(hb);
    });
  }

  function usePreset(idx, save = false) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= state.presets.length) return;
    if (!save && state.presets[idx]) return playStation(state.presets[idx]);
    saveCurrentToPreset(idx);
  }

  function saveCurrentToPreset(idx) {
    if (!state.currentStation) return toast('请先播放一个电台再存入快捷位', '');
    state.presets[idx] = { ...state.currentStation };
    saveStorage();
    renderPresetBanks();
    toast(`已将「${state.currentStation.name}」存入快捷位 ${idx + 1}`, 'ok');
  }

  /* ==================== GLOBAL COUNTRY SEARCHABLE PICKER ==================== */
  function loadGlobalCountries(force = false) {
    if (offline() || state.countriesLoading || (state.countriesLoaded && !force)) return state.countriesLoading;
    state.countriesLoading = RS.fetchGlobalCountries(state.rbMirror).then(res => {
      if (!res.countries?.length) return;
      state.countries = res.countries;
      state.countriesAt = Date.now();
      state.countriesLoaded = true;
      saveCache();
    }).catch(() => {
      // Keep the cached countries or the built-in fallback while offline.
    }).finally(() => {
      state.countriesLoading = null;
      updateCountryPickerTrigger();
      if (state.countryPickerOpen) renderCountryPickerList();
      radioChanged();
    });
    if (state.countryPickerOpen) renderCountryPickerList();
    return state.countriesLoading;
  }

  function findCountryEntry(code) {
    if (!code) return null;
    const upper = String(code).toUpperCase();
    return state.countries.find(c => c.code === upper) || RS.makeCountryEntry(upper, 0);
  }

  function updateCountryPickerTrigger() {
    const btn = $('country-picker-btn');
    const label = $('country-picker-label');
    const clearBtn = $('country-picker-clear');
    if (!btn || !label || !clearBtn) return;
    if (!state.countryFilter) {
      label.textContent = '国家/地区：全部';
      btn.classList.remove('has-value');
      clearBtn.hidden = true;
      return;
    }
    const entry = findCountryEntry(state.countryFilter);
    label.textContent = `${entry.nameZh} (${entry.code})`;
    btn.classList.add('has-value');
    clearBtn.hidden = false;
  }

  function buildCountryPickerGroups(query) {
    const q = String(query || '').trim().toLowerCase();
    const byCode = new Map(state.countries.map(c => [c.code, c]));
    const allItem = {
      code: '',
      nameZh: '全部国家/地区',
      nameEn: state.countriesLoading ? '正在加载全球国家列表…' : `共 ${state.countries.length} 个国家/地区`,
      count: 0
    };

    if (!q) {
      const popularSet = new Set(RS.POPULAR_COUNTRY_CODES);
      const popular = RS.POPULAR_COUNTRY_CODES
        .map(code => byCode.get(code) || RS.makeCountryEntry(code, 0));
      const rest = state.countries.filter(c => !popularSet.has(c.code));
      const groups = [
        { title: '', items: [allItem] },
        { title: '常用国家/地区', items: popular }
      ];
      if (rest.length) {
        groups.push({ title: `更多国家/地区（${rest.length}）`, items: rest });
      }
      return groups;
    }

    const matches = state.countries
      .filter(c => c.search.includes(q))
      .sort((a, b) => {
        const aExact = a.code.toLowerCase() === q ? 0 : 1;
        const bExact = b.code.toLowerCase() === q ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
        const aPre = (a.code.toLowerCase().startsWith(q) || a.nameZh.toLowerCase().startsWith(q) || a.nameEn.toLowerCase().startsWith(q)) ? 0 : 1;
        const bPre = (b.code.toLowerCase().startsWith(q) || b.nameZh.toLowerCase().startsWith(q) || b.nameEn.toLowerCase().startsWith(q)) ? 0 : 1;
        if (aPre !== bPre) return aPre - bPre;
        return b.count - a.count || a.code.localeCompare(b.code);
      });
    const groups = [];
    if ('全部国家/地区 all'.includes(q)) {
      groups.push({ title: '', items: [allItem] });
    }
    if (matches.length) {
      groups.push({ title: `匹配结果（${matches.length}）`, items: matches });
    }
    return groups;
  }

  function renderCountryPickerList() {
    const list = $('country-picker-list');
    if (!list) return;
    const groups = buildCountryPickerGroups(state.countryPickerQuery);
    const flat = [];
    const frag = document.createDocumentFragment();
    for (const g of groups) {
      if (g.title) {
        const header = document.createElement('div');
        header.className = 'country-picker-group';
        header.textContent = g.title;
        frag.appendChild(header);
      }
      for (const item of g.items) {
        const idx = flat.length;
        flat.push(item);
        const selected = item.code === state.countryFilter;
        const showEn = item.nameEn && item.nameEn.toLowerCase() !== item.nameZh.toLowerCase();

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'country-picker-option' + (selected ? ' is-selected' : '');
        btn.setAttribute('role', 'option');
        btn.setAttribute('aria-selected', String(selected));
        btn.dataset.idx = String(idx);
        btn.dataset.code = item.code;

        const main = document.createElement('span');
        main.className = 'country-picker-opt-main';
        const nameSpan = document.createElement('span');
        nameSpan.className = 'country-picker-opt-name';
        nameSpan.textContent = item.nameZh;
        main.appendChild(nameSpan);
        if (showEn) {
          const enSpan = document.createElement('span');
          enSpan.className = 'country-picker-opt-en';
          enSpan.textContent = item.nameEn;
          main.appendChild(enSpan);
        }
        btn.appendChild(main);

        const meta = document.createElement('span');
        meta.className = 'country-picker-opt-meta';
        if (item.code) {
          const codeSpan = document.createElement('span');
          codeSpan.className = 'country-picker-opt-code';
          codeSpan.textContent = item.code;
          meta.appendChild(codeSpan);
        }
        if (item.count > 0) {
          const countSpan = document.createElement('span');
          countSpan.className = 'country-picker-opt-count';
          countSpan.textContent = item.count.toLocaleString();
          meta.appendChild(countSpan);
        }
        btn.appendChild(meta);
        frag.appendChild(btn);
      }
    }
    state.countryPickerOptions = flat;
    list.replaceChildren();
    if (!flat.length) {
      const empty = document.createElement('div');
      empty.className = 'country-picker-empty';
      empty.textContent = state.countriesLoading ? '正在加载全球国家列表…' : '未找到匹配的国家或地区';
      list.appendChild(empty);
      state.countryPickerActiveIdx = -1;
      return;
    }
    list.appendChild(frag);
    if (state.countryPickerActiveIdx < 0 || state.countryPickerActiveIdx >= flat.length) {
      const selIdx = flat.findIndex(item => item.code === state.countryFilter);
      state.countryPickerActiveIdx = selIdx >= 0 ? selIdx : 0;
    }
    highlightCountryPickerOption(state.countryPickerActiveIdx, false);
  }

  function highlightCountryPickerOption(idx, scroll = true) {
    const list = $('country-picker-list');
    if (!list || !state.countryPickerOptions.length) return;
    const clamped = Math.max(0, Math.min(idx, state.countryPickerOptions.length - 1));
    state.countryPickerActiveIdx = clamped;
    list.querySelectorAll('.country-picker-option').forEach((el, i) => {
      const active = i === clamped;
      el.classList.toggle('is-active', active);
      if (active && scroll) el.scrollIntoView({ block: 'nearest' });
    });
  }

  function openCountryPicker() {
    if (state.countryPickerOpen) return;
    state.countryPickerOpen = true;
    state.countryPickerQuery = '';
    const btn = $('country-picker-btn');
    const pop = $('country-picker-popover');
    const input = $('country-picker-input');
    if (!btn || !pop || !input) return;
    btn.setAttribute('aria-expanded', 'true');
    pop.hidden = false;
    input.value = '';
    state.countryPickerActiveIdx = -1;
    renderCountryPickerList();
    if (!state.countriesLoaded) loadGlobalCountries(false);
    requestAnimationFrame(() => {
      input.focus();
      const selEl = $('country-picker-list')?.querySelector('.country-picker-option.is-selected');
      if (selEl) selEl.scrollIntoView({ block: 'nearest' });
    });
  }

  function closeCountryPicker(restoreFocus = false) {
    if (!state.countryPickerOpen) return;
    state.countryPickerOpen = false;
    const btn = $('country-picker-btn');
    const pop = $('country-picker-popover');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    if (pop) pop.hidden = true;
    if (restoreFocus && btn) btn.focus();
  }

  function selectCountryFilter(code) {
    const next = String(code || '').toUpperCase();
    const changed = next !== state.countryFilter;
    state.countryFilter = next;
    updateCountryPickerTrigger();
    closeCountryPicker(true);
    if (changed) refreshGlobalFilters();
  }

  function renderStationGrid() {
    const isGlobal = state.activeView === 'global';
    const isLang = state.activeView === 'language';
    $('filter-country').hidden = !isGlobal;
    if (!isGlobal) closeCountryPicker(false);
    updateCountryPickerTrigger();
    $('filter-lang').hidden = !isGlobal;
    const vb = $('btn-vocal-boost');
    vb.hidden = !isLang;
    vb.classList.toggle('active', state.eq.enabled && state.eq.preset === 'vocal');
    vb.style.borderColor = (state.eq.enabled && state.eq.preset === 'vocal') ? 'var(--amber)' : '';
    vb.style.color = (state.eq.enabled && state.eq.preset === 'vocal') ? '#fcd34d' : '';

    const host = $('station-grid');
    host.replaceChildren();

    const meta = state.sourceMeta[state.activeView];
    const list = getVisibleStations();
    $('btn-load-more').disabled = isGlobal && Boolean(meta?.loading);

    if (meta?.loading && !list.length) {
      host.appendChild(el('div', '正在连接实时电台目录…', 'empty-state'));
      $('load-more-wrap').hidden = true;
      return;
    }

    for (const st of list) {
      const active = Boolean(state.currentStation && state.currentStation.id === st.id);
      const card = el('button', '', 'station-card' + (active ? ' active' : ''));
      card.type = 'button';
      card.setAttribute('role', 'option');
      card.setAttribute('aria-selected', String(active));

      const emblem = el('div', '', 'st-emblem');
      const fallbackBadge = (st.badge || st.name.slice(0, 3)).slice(0, 5);
      if (st.favicon) {
        const img = document.createElement('img');
        img.src = st.favicon;
        img.alt = '';
        img.loading = 'lazy';
        img.onerror = () => { img.remove(); emblem.textContent = fallbackBadge; };
        emblem.appendChild(img);
      } else {
        emblem.textContent = fallbackBadge;
      }

      const info = el('div', '', 'st-info');
      info.appendChild(el('div', st.name, 'st-name'));
      const subParts = [st.country || '', st.genre || '', st.bitrate ? `${st.bitrate}k` : (st.codec || '')].filter(Boolean);
      info.appendChild(el('div', subParts.join(' · ') || st.subtitle || '在线广播', 'st-sub'));
      if (st.nowPlaying) {
        info.appendChild(el('div', '♪ ' + st.nowPlaying, 'st-track'));
      }

      const right = el('div', '', 'st-right');
      if (active && state.isPlaying) {
        const bars = el('span', '', 'live-bars');
        bars.append(el('i'), el('i'), el('i'));
        right.appendChild(bars);
      } else {
        const dot = el('i', '', 'health-dot');
        dot.dataset.state = 'ok';
        right.appendChild(dot);
      }

      card.append(emblem, info, right);
      card.onclick = () => playStation(st, 0);
      host.appendChild(card);
    }

    if (!list.length) {
      let msg = '没有找到匹配的电台';
      if (state.activeView === 'favorites' && !state.favorites.length) msg = '还没有收藏电台，点击播放器爱心即可收藏';
      else if (state.activeView === 'recent' && !state.recent.length) msg = '暂无收听记录';
      else if (state.activeView === 'custom' && !customStationsAll().length) msg = '还没有自定义电台，请在管理电台源中添加订阅或单台';
      else if (meta && !stationList(state.activeView).length && offline()) msg = '当前离线，本地暂无该目录。联网后可刷新';
      else if (meta?.error && !stationList(state.activeView).length) {
        const detail = isGlobal && !/failed to fetch|networkerror|load failed/i.test(meta.error) ? '（' + meta.error + '）' : '';
        msg = '目录暂时不可用' + detail + '，可点击「刷新源」重试';
      }
      host.appendChild(el('div', msg, 'empty-state'));
    }

    $('load-more-wrap').hidden = !(isGlobal && !offline() && state.sourceMeta.global.hasMore && list.length > 0);
  }

  function updateRailBadges() {
    $('badge-chinese').textContent = state.catalogs.chinese.length ? String(state.catalogs.chinese.length) : '—';
    $('badge-somafm').textContent = state.catalogs.somafm.length ? String(state.catalogs.somafm.length) : '51';
    $('badge-curated').textContent = state.catalogs.curated.length ? String(state.catalogs.curated.length) : '29';
    $('badge-language').textContent = state.catalogs.language.length ? String(state.catalogs.language.length) : '16';
    $('badge-custom').textContent = String(customStationsAll().length);
    $('badge-favorites').textContent = String(state.favorites.length);
    $('badge-recent').textContent = String(state.recent.length);

    // Show/hide disabled sources in nav
    for (const src of ['chinese', 'global', 'somafm', 'curated', 'language']) {
      const enabled = state.enabledSources[src] !== false;
      document.querySelectorAll(`[data-view="${src}"]`).forEach(btn => { btn.hidden = !enabled; });
    }
  }

  function setView(viewName) {
    if (state.enabledSources[viewName] === false) {
      viewName = ['chinese', 'language', 'somafm', 'curated', 'global'].find(src => state.enabledSources[src] !== false) || 'favorites';
    }
    state.activeView = viewName;
    document.querySelectorAll('#rail-sources .rail-item, #rail-personal .rail-item').forEach(b => {
      const on = b.dataset.view === viewName;
      b.classList.toggle('active', on);
      if (b.hasAttribute('aria-selected')) b.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('#mobile-sources .m-src-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.view === viewName);
    });

    if (['chinese', 'global', 'somafm', 'curated', 'language'].includes(viewName)) {
      if (viewName === 'global') {
        if (!state.countriesLoaded) loadGlobalCountries(false);
        const meta = state.sourceMeta.global;
        if (!meta.loaded && !meta.loading) loadSource('global', true);
      } else {
        loadSource(viewName, false);
      }
    }
    renderGenreBar();
    renderStationGrid();
  }

  function stepStation(delta, list = getVisibleStations()) {
    if (!list.length) return;
    const idx = state.currentStation ? list.findIndex(s => s.id === state.currentStation.id) : -1;
    const nextIdx = idx < 0 ? 0 : (idx + delta % list.length + list.length) % list.length;
    playStation(list[nextIdx], 0);
  }

  function tuneStation(targetFreq, list = getVisibleStations()) {
    if (!list.length) return;
    let best = list[0], bestDist = Infinity;
    for (const st of list) {
      const d = Math.abs(parseFloat(st.freq || '98') - targetFreq);
      if (d < bestDist) { bestDist = d; best = st; }
    }
    playStation(best, 0);
  }

  function setVolume(value) {
    if (!Number.isFinite(Number(value))) return;
    // Keep the last audible level so a mute button can restore it after dragging to zero.
    state.prefs.muted = Number(value) <= 0;
    if (!state.prefs.muted) state.prefs.volume = Math.min(1, Number(value));
    syncAudioVolume();
    saveStorage();
  }

  function toggleMute() {
    if (state.prefs.volume === 0) {
      setVolume(0.5); // Previously saved zero-volume settings.
      return;
    }
    state.prefs.muted = !state.prefs.muted;
    syncAudioVolume();
    saveStorage();
  }

  function toggleFavorite(st = state.currentStation) {
    if (!st) return;
    if (state.favorites.some(f => f.id === st.id)) {
      state.favorites = state.favorites.filter(f => f.id !== st.id);
      toast(`已取消收藏「${st.name}」`, '');
    } else {
      state.favorites.unshift({ ...st });
      toast(`已收藏「${st.name}」`, 'ok');
    }
    saveStorage();
    updateRailBadges();
    if (state.currentStation?.id === st.id) updateTunerIdentity(state.currentStation);
    else if (state.activeView === 'favorites') renderStationGrid();
  }

  function setEqGain(idx, db) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= EQ_BANDS.length || !Number.isFinite(Number(db))) return;
    state.eq.gains[idx] = Math.max(-12, Math.min(12, Math.round(Number(db))));
    state.eq.preset = 'custom';
    applyEqGains();
    saveStorage();
  }

  function openSleepTimer() {
    $('modal-sleep').showModal();
  }

  /* ==================== BUILT-IN MANAGEMENT STUDIO ==================== */
  let manageTrigger;
  function openManage(tab = 'sources', target = null) {
    if (!state.manageOpen) manageTrigger = document.activeElement;
    state.manageOpen = true;
    radioChanged();
    $('view-main').inert = $('view-focus').inert = true;
    $('view-manage').hidden = false;
    switchManageTab(tab);
    const destination = target && document.querySelector(target);
    (destination || $('btn-manage-back')).focus({preventScroll: true});
    if (destination) destination.closest('.eq-card').scrollIntoView({block: 'center'});
    else $('mpanel-' + tab).scrollTop = 0;
  }

  function closeManage() {
    state.manageOpen = false;
    radioChanged();
    $('view-manage').hidden = true;
    $('view-main').inert = $('view-focus').inert = false;
    updateRailBadges();
    if (state.enabledSources[state.activeView] === false) setView(state.activeView);
    else renderStationGrid();
    manageTrigger?.focus({preventScroll: true});
    manageTrigger = null;
  }

  function switchManageTab(tab) {
    state.manageTab = tab;
    document.querySelectorAll('#manage-tabs .manage-tab').forEach(b => {
      const on = b.dataset.tab === tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    $('mpanel-sources').hidden = tab !== 'sources';
    $('mpanel-custom').hidden = tab !== 'custom';
    $('mpanel-audio').hidden = tab !== 'audio';

    if (tab === 'sources') {
      updateManageSourcePills();
      renderEqControls();
    } else if (tab === 'custom') {
      renderCustomLists();
    }
  }

  function updateManageSourcePills() {
    for (const src of ['chinese', 'global', 'somafm', 'curated', 'language']) {
      const toggle = $(`src-toggle-${src}`);
      if (toggle) toggle.checked = state.enabledSources[src] !== false;
      const pill = $(`st-pill-${src}`);
      if (!pill) continue;
      const m = state.sourceMeta[src];
      const count = state.catalogs[src].length;
      const stale = offline() || Boolean(m.error);
      pill.classList.toggle('ok', !stale && !m.loading && (m.loaded || src === 'global'));
      if (offline()) pill.textContent = count ? `离线 · 本地 ${count} 台` : '离线';
      else if (m.loading) pill.textContent = '刷新中…';
      else if (m.error) pill.textContent = count ? `未更新 · 本地 ${count} 台` : '未能刷新';
      else if (src === 'global') pill.textContent = `● 40,000+ 电台${m.mirror ? ` · ${m.mirror} ${m.latencyMs}ms` : ''}`;
      else pill.textContent = `● ${count || '—'} 个频道${m.latencyMs ? ` · ${m.latencyMs}ms` : ''}`;
    }
    $('rb-mirror-select').value = state.rbMirror;
    $('pref-fadeout').checked = Boolean(state.prefs.fadeout);
    $('pref-reconnect').checked = Boolean(state.prefs.autoReconnect);
    $('pref-restore').checked = Boolean(state.prefs.restoreLast);
    syncSleepButtons();
  }

  function renderEqControls() {
    $('eq-enable-toggle').checked = Boolean(state.eq.enabled);
    const pHost = $('eq-presets');
    pHost.replaceChildren();
    for (const [key, def] of Object.entries(EQ_PRESETS)) {
      const b = el('button', def.name, 'eq-preset-btn' + (state.eq.preset === key ? ' active' : ''));
      b.type = 'button';
      b.onclick = () => {
        state.eq.preset = key;
        state.eq.gains = def.gains.slice();
        state.eq.enabled = true;
        applyEqGains();
        saveStorage();
        renderEqControls();
      };
      pHost.appendChild(b);
    }

    const sHost = $('eq-sliders');
    sHost.replaceChildren();
    EQ_BANDS.forEach((freq, idx) => {
      const band = el('div', '', 'eq-band');
      const g = Number(state.eq.gains[idx] || 0);
      const dbEl = el('span', (g > 0 ? '+' : '') + g + 'dB', 'eq-db');
      const inp = document.createElement('input');
      inp.type = 'range';
      inp.min = '-12';
      inp.max = '12';
      inp.step = '1';
      inp.value = String(g);
      inp.setAttribute('aria-label', `${EQ_LABELS[idx]} 增益`);
      inp.oninput = () => {
        const val = Number(inp.value);
        setEqGain(idx, val);
        dbEl.textContent = (val > 0 ? '+' : '') + val + 'dB';
        document.querySelectorAll('#eq-presets .eq-preset-btn').forEach(b => b.classList.remove('active'));
      };
      band.append(dbEl, inp, el('span', EQ_LABELS[idx], 'eq-freq'));
      sHost.appendChild(band);
    });
  }

  const refreshing = new Set();

  function saveCustom(key, items) {
    if (!saveStorage({...state, [key]: items})) {
      toast('保存失败，请检查存储空间后重试。已保留原配置', 'error');
      return false;
    }
    state[key] = items;
    updateRailBadges();
    renderCustomLists();
    return true;
  }

  function addSubscription(sub) {
    if (sub.url && state.subscriptions.some(s => s.url === sub.url)) {
      toast('已订阅该地址，可直接刷新', 'error');
      return false;
    }
    return saveCustom('subscriptions', [sub, ...state.subscriptions]);
  }

  function renderCustomLists() {
    const subHost = $('sub-list');
    subHost.replaceChildren();
    for (const sub of state.subscriptions) {
      const row = el('div', '', 'saved-item');
      const info = el('div', '', 'saved-item-info');
      info.append(
        el('strong', `${sub.name}（${(sub.stations || []).length} 个电台）`),
        el('small', sub.url || '本地文件导入')
      );
      const acts = el('div', '', 'saved-item-actions');
      if (sub.url) {
        const refBtn = el('button', '刷新', 'ghost-btn');
        refBtn.type = 'button';
        refBtn.disabled = refreshing.has(sub);
        if (refBtn.disabled) refBtn.textContent = '刷新中…';
        refBtn.onclick = () => refreshSubscription(sub.id);
        acts.appendChild(refBtn);
      }
      const delBtn = el('button', '删除', 'danger-btn');
      delBtn.type = 'button';
      delBtn.onclick = () => {
        saveCustom('subscriptions', state.subscriptions.filter(s => s.id !== sub.id));
      };
      acts.appendChild(delBtn);
      row.append(info, acts);
      subHost.appendChild(row);
    }
    if (!state.subscriptions.length) {
      subHost.appendChild(el('p', '暂无订阅源，可在上方添加公网 M3U/PLS 或导入本地文件', 'source-card-desc'));
    }

    const manHost = $('manual-list');
    manHost.replaceChildren();
    for (const st of state.manualStations) {
      const row = el('div', '', 'saved-item');
      const info = el('div', '', 'saved-item-info');
      info.append(el('strong', st.name), el('small', st.streams[0]));
      const acts = el('div', '', 'saved-item-actions');
      const playB = el('button', '播放', 'outline-btn');
      playB.type = 'button';
      playB.onclick = () => { closeManage(); playStation(st, 0); };
      const delB = el('button', '删除', 'danger-btn');
      delB.type = 'button';
      delB.onclick = () => {
        saveCustom('manualStations', state.manualStations.filter(x => x.id !== st.id));
      };
      acts.append(playB, delB);
      row.append(info, acts);
      manHost.appendChild(row);
    }
    if (!state.manualStations.length) {
      manHost.appendChild(el('p', '暂无手动添加的电台', 'source-card-desc'));
    }
  }

  async function refreshSubscription(subId) {
    const sub = state.subscriptions.find(s => s.id === subId);
    if (!sub?.url || refreshing.has(sub)) return;
    if (navigator.onLine === false) return toast('当前离线，继续使用上次的电台列表');
    refreshing.add(sub);
    renderCustomLists();
    try {
      const r = await fetch(sub.url, { mode: 'cors', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const stations = RS.parsePlaylist(await r.text(), sub.name);
      if (!state.subscriptions.includes(sub)) return;
      const updated = {...sub, stations, updatedAt: new Date().toISOString()};
      if (saveCustom('subscriptions', state.subscriptions.map(s => s === sub ? updated : s))) {
        toast(`已刷新「${sub.name}」：共 ${stations.length} 个电台`, 'ok');
      }
    } catch (e) {
      if (state.subscriptions.includes(sub)) toast('刷新失败，已保留原列表，请检查订阅地址或网络', 'error');
    } finally {
      refreshing.delete(sub);
      if (state.subscriptions.includes(sub)) renderCustomLists();
    }
  }

  /* ==================== EVENTS BINDING ==================== */
  function bindEvents() {
    // Left rail + mobile source tabs
    document.querySelectorAll('#rail-sources .rail-item, #rail-personal .rail-item, #mobile-sources .m-src-btn').forEach(btn => {
      btn.onclick = () => setView(btn.dataset.view);
    });

    // Search
    const onSearch = (val) => {
      const changed = state.searchQuery.trim() !== val.trim();
      state.searchQuery = val;
      $('search-input').value = val;
      $('m-search-input').value = val;
      if (changed) refreshGlobalFilters(280);
      if (state.activeView !== 'global') renderStationGrid();
    };
    $('search-input').oninput = e => onSearch(e.target.value);
    $('m-search-input').oninput = e => onSearch(e.target.value);
    $('btn-m-search').onclick = () => {
      const w = $('mobile-search-wrap');
      w.hidden = !w.hidden;
      $('btn-m-search').setAttribute('aria-expanded', String(!w.hidden));
      if (!w.hidden) $('m-search-input').focus();
      else onSearch('');
    };

    $('country-picker-btn').onclick = () => {
      if (state.countryPickerOpen) closeCountryPicker(false);
      else openCountryPicker();
    };
    $('country-picker-clear').onclick = e => {
      e.stopPropagation();
      selectCountryFilter('');
    };
    $('country-picker-input').oninput = e => {
      state.countryPickerQuery = e.target.value;
      state.countryPickerActiveIdx = 0;
      renderCountryPickerList();
    };
    $('country-picker-input').onkeydown = e => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        highlightCountryPickerOption(state.countryPickerActiveIdx + 1, true);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        highlightCountryPickerOption(state.countryPickerActiveIdx - 1, true);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const opt = state.countryPickerOptions[state.countryPickerActiveIdx];
        if (opt) selectCountryFilter(opt.code);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeCountryPicker(true);
      }
    };
    $('country-picker-list').onclick = e => {
      const btn = e.target.closest('.country-picker-option');
      if (!btn) return;
      selectCountryFilter(btn.dataset.code || '');
    };
    document.addEventListener('click', e => {
      if (state.countryPickerOpen && !e.target.closest('#filter-country')) {
        closeCountryPicker(false);
      }
    });
    updateCountryPickerTrigger();
    $('filter-lang').onchange = e => {
      state.langFilter = e.target.value;
      refreshGlobalFilters();
    };
    $('btn-vocal-boost').onclick = () => {
      if (state.eq.enabled && state.eq.preset === 'vocal') {
        state.eq.preset = 'flat';
        state.eq.gains = EQ_PRESETS.flat.gains.slice();
        toast('已恢复原声均衡器', '');
      } else {
        state.eq.enabled = true;
        state.eq.preset = 'vocal';
        state.eq.gains = EQ_PRESETS.vocal.gains.slice();
        toast('已开启「人声清晰 EQ」增强播音人声', 'ok');
      }
      applyEqGains();
      saveStorage();
      renderStationGrid();
    };
    $('btn-refresh-source').onclick = () => {
      if (offline()) return toast('当前离线，继续使用本地目录');
      if (['chinese', 'global', 'somafm', 'curated', 'language'].includes(state.activeView)) {
        if (state.activeView === 'global') loadGlobalCountries(true);
        loadSource(state.activeView, true);
        toast('正在刷新当前电台源…', '');
      }
    };
    $('btn-load-more').onclick = () => loadSource('global', false);

    // Transport controls
    $('btn-play').onclick = togglePlayPause;
    $('btn-focus-play').onclick = togglePlayPause;
    $('btn-prev').onclick = () => stepStation(-1);
    $('btn-next').onclick = () => stepStation(1);
    $('btn-focus-prev').onclick = () => stepStation(-1);
    $('btn-focus-next').onclick = () => stepStation(1);

    // Click frequency dial to tune closest station in current list
    $('dial-window').querySelector('.dial-scale-wrap').onclick = e => {
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      tuneStation(88 + ratio * 20);
    };

    // Volume
    $('volume-slider').oninput = e => setVolume(e.target.value);
    $('focus-volume-slider').oninput = e => setVolume(e.target.value);
    $('btn-mute').onclick = toggleMute;

    // Favorite toggle
    $('btn-fav-main').onclick = () => toggleFavorite();
    $('btn-fav-mobile').onclick = () => toggleFavorite();

    // Focus Tabletop Mode
    const setFocusMode = (on) => {
      state.focusOpen = on;
      $('view-focus').hidden = !on;
      radioChanged();
    };
    $('btn-open-focus').onclick = () => setFocusMode(true);
    $('btn-focus-top').onclick = () => setFocusMode(true);
    $('btn-exit-focus').onclick = () => setFocusMode(false);

    // Sleep timer triggers
    $('btn-sleep-pill').onclick = openSleepTimer;
    $('btn-m-sleep').onclick = openSleepTimer;
    $('btn-sleep-close').onclick = () => $('modal-sleep').close();
    for (const sel of ['#sleep-pills .seg-btn', '#modal-sleep-pills .seg-btn']) {
      document.querySelectorAll(sel).forEach(btn => {
        btn.onclick = () => {
          setSleepTimer(Number(btn.dataset.mins));
          if ($('modal-sleep').open) $('modal-sleep').close();
        };
      });
    }

    // Manage studio triggers
    $('btn-open-manage').onclick = () => openManage('sources');
    $('btn-m-manage').onclick = () => openManage('sources');
    $('btn-eq-pill').onclick = $('btn-eq-mobile').onclick = () => openManage('sources', '#eq-sliders input');
    $('btn-manage-back').onclick = closeManage;
    document.querySelectorAll('#manage-tabs .manage-tab').forEach(btn => {
      btn.onclick = () => switchManageTab(btn.dataset.tab);
    });

    // Source toggles & mirror
    for (const src of ['chinese', 'global', 'somafm', 'curated', 'language']) {
      $(`src-toggle-${src}`).onchange = e => {
        state.enabledSources[src] = e.target.checked;
        saveStorage();
        updateRailBadges();
      };
    }
    $('rb-mirror-select').onchange = e => {
      const changed = state.rbMirror !== e.target.value;
      state.rbMirror = e.target.value;
      if (changed) refreshGlobalFilters();
      saveStorage();
      toast('已切换 Radio Browser 节点策略', 'ok');
    };
    const refresh = $('btn-refresh-all-sources');
    refresh.onclick = async () => {
      if (offline()) return toast('当前离线，继续使用本地目录');
      const enabled = ['chinese', 'somafm', 'curated', 'language'].filter(s => state.enabledSources[s]);
      if (!enabled.length) return toast('请先启用一个电台目录');
      refresh.disabled = true;
      try {
        await Promise.all(enabled.map(s => loadSource(s, true)));
        const failed = enabled.filter(s => state.sourceMeta[s].error).length;
        if (failed) toast(`${failed} 个目录未更新，保留本地列表`);
        else toast('已刷新启用的电台目录', 'ok');
      } finally {
        refresh.disabled = false;
      }
    };
    const networkChanged = () => {
      if (offline() && state.globalSearchRequest) resetGlobalSearch();
      if (!offline() && state.activeView === 'global' && !state.sourceMeta.global.loaded) {
        loadGlobalCountries();
        loadGlobalSource(true);
      }
      updateManageSourcePills();
      if (state.sourceMeta[state.activeView]) renderStationGrid();
    };
    window.addEventListener?.('offline', networkChanged);
    window.addEventListener?.('online', networkChanged);

    // EQ & Prefs toggles
    $('eq-enable-toggle').onchange = e => {
      state.eq.enabled = e.target.checked;
      applyEqGains();
      saveStorage();
    };
    $('pref-fadeout').onchange = e => {
      state.prefs.fadeout = e.target.checked;
      syncAudioVolume();
      saveStorage();
    };
    $('pref-reconnect').onchange = e => { state.prefs.autoReconnect = e.target.checked; saveStorage(); };
    $('pref-restore').onchange = e => { state.prefs.restoreLast = e.target.checked; saveStorage(); };

    // Custom subscriptions & manual stations
    $('sub-form').onsubmit = async e => {
      e.preventDefault();
      const name = $('sub-name-input').value.trim();
      const url = $('sub-url-input').value.trim();
      if (!RS.isSafeHttps(url)) return toast('请输入有效的公网 HTTPS M3U / PLS 地址', 'error');
      if (!name) return toast('请输入订阅名称', 'error');
      if ($('btn-add-sub').disabled) return;
      if (state.subscriptions.some(s => s.url === url)) return toast('已订阅该地址，可直接刷新', 'error');
      if (navigator.onLine === false) return toast('当前离线，可先导入本地播放列表');
      $('btn-add-sub').disabled = true;
      try {
        const r = await fetch(url, { mode: 'cors', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const stations = RS.parsePlaylist(await r.text(), name);
        if (!addSubscription({
          id: RS.hashId('sublist', url + Date.now()),
          name,
          url,
          updatedAt: new Date().toISOString(),
          stations
        })) return;
        if ($('sub-name-input').value.trim() === name && $('sub-url-input').value.trim() === url) $('sub-form').reset();
        toast(`订阅「${name}」已添加，解析 ${stations.length} 个电台`, 'ok');
      } catch (err) {
        toast('拉取失败：' + (err?.message || '请确认地址支持 HTTPS 与 CORS'), 'error');
      } finally {
        $('btn-add-sub').disabled = false;
      }
    };

    $('input-import-playlist').onchange = async e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const stations = RS.parsePlaylist(await file.text(), file.name);
        if (!addSubscription({
          id: RS.hashId('local', file.name + Date.now()),
          name: file.name,
          url: '',
          updatedAt: new Date().toISOString(),
          stations
        })) return;
        toast(`已从本地导入 ${stations.length} 个电台`, 'ok');
      } catch (err) {
        toast('导入失败：' + (err?.message || '格式无效'), 'error');
      }
    };

    const buildManualStation = () => {
      const name = $('manual-name').value.trim();
      const url = $('manual-url').value.trim();
      if (!name) { toast('请输入电台名称', 'error'); return null; }
      if (!RS.isSafeStreamUrl(url)) { toast('请输入有效的 HTTP / HTTPS 音频流地址', 'error'); return null; }
      return {
        id: RS.hashId('man', url),
        source: 'custom',
        name,
        subtitle: '手动添加电台',
        badge: 'FM',
        freq: RS.stableFreq(url),
        country: $('manual-country').value.trim() || '自定义',
        countryCode: '',
        language: '',
        genre: $('manual-genre').value.trim() || '综合',
        codec: url.includes('.m3u8') ? 'HLS' : 'AUDIO',
        bitrate: 0,
        cors: RS.inferCorsSafe(url),
        streams: [url]
      };
    };

    $('manual-form').onsubmit = e => {
      e.preventDefault();
      const st = buildManualStation();
      if (!st) return;
      if (state.manualStations.some(x => x.streams[0] === st.streams[0])) {
        return toast('该电台地址已存在', 'error');
      }
      if (!saveCustom('manualStations', [st, ...state.manualStations])) return;
      $('manual-form').reset();
      toast(`已添加电台「${st.name}」`, 'ok');
    };

    $('btn-test-manual').onclick = () => {
      const st = buildManualStation();
      if (st) playStation(st, 0);
    };

    // Export / Import / Reset JSON
    const exportJson = () => {
      const blob = new Blob([JSON.stringify({
        schema: 1,
        exportedAt: new Date().toISOString(),
        enabledSources: state.enabledSources,
        rbMirror: state.rbMirror,
        favorites: state.favorites,
        presets: state.presets,
        subscriptions: state.subscriptions,
        manualStations: state.manualStations,
        eq: state.eq,
        prefs: state.prefs
      }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `bookstark-radio-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('已导出收音机配置备份', 'ok');
    };
    $('btn-export-json').onclick = exportJson;
    $('btn-export-json-2').onclick = exportJson;

    let importRequest = 0;
    $('input-import-json').onchange = async e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const request = ++importRequest;
      let settings;
      try {
        const text = await file.text();
        if (request !== importRequest) return;
        settings = readConfig(JSON.parse(text), true);
      } catch {
        if (request === importRequest) toast('备份 JSON 格式无效，已保留原配置', 'error');
        return;
      }
      if (!saveStorage({...state, ...settings})) {
        toast('保存失败，请检查存储空间后重试。已保留原配置', 'error');
        return;
      }
      const changedMirror = settings.rbMirror !== state.rbMirror;
      Object.assign(state, settings);
      if (changedMirror) refreshGlobalFilters();
      applyEqGains();
      syncAudioVolume();
      updateRailBadges();
      updateTunerIdentity(state.currentStation);
      updateManageSourcePills();
      renderEqControls();
      renderCustomLists();
      toast('配置已导入并生效', 'ok');
    };

    $('btn-reset-all').onclick = () => {
      if (!confirm('确定要清空所有收藏、快捷位、自定义源和均衡器配置吗？')) return;
      localStorage.removeItem(STATE_KEY);
      localStorage.removeItem(CACHE_KEY);
      location.reload();
    };

    // Keyboard shortcuts
    document.addEventListener('keydown', e => {
      if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
      if (state.manageOpen && e.key === 'Escape' && !document.querySelector('dialog[open]')) {
        closeManage();
        return;
      }
      if (e.target?.isContentEditable || e.target?.closest?.('input, textarea, select, dialog, [role="dialog"]')) return;
      if (document.querySelector('dialog[open]')) return;

      if (e.key === 'Escape') {
        if (state.focusOpen) setFocusMode(false);
        return;
      }
      if (state.manageOpen) {
        if (e.key.toLowerCase() === 's' && !e.repeat) closeManage();
        return;
      }
      if (e.key === ' ' && e.target?.closest?.('button, [role="button"]')) return;
      // Room-specific arrows and focus shortcuts belong to the visible controls.
      if (document.documentElement.hasAttribute('data-voxel') && ['ArrowUp', 'ArrowDown', 'd', 'D'].includes(e.key)) return;

      if (e.key === ' ') { e.preventDefault(); togglePlayPause(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); stepStation(-1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); stepStation(1); }
      else if (e.key.toLowerCase() === 'm') { $('btn-mute').click(); }
      else if (e.key.toLowerCase() === 'd') { setFocusMode(!state.focusOpen); }
      else if (e.key.toLowerCase() === 's' && !e.repeat) { e.preventDefault(); openManage('sources'); }
      else if (/^[1-6]$/.test(e.key)) {
        const st = state.presets[Number(e.key) - 1];
        if (st) playStation(st, 0);
      }
    });
  }

  // The 2D tuner and the room share audio elements, source caches and storage.
  // Globe searches keep their own results, leaving the 2D list and filters intact.
  function countryList() {
    return state.countries.map(c => ({ ...c, name: c.nameZh }));
  }

  window.radioDesk = Object.freeze({
    getState() {
      const station = state.currentStation;
      return {
        station,
        playing: state.isPlaying,
        loading: state.isLoading,
        status: state.status,
        statusText: state.statusText,
        volume: state.prefs.volume,
        muted: state.prefs.muted,
        favorite: state.favorites.some(st => st.id === station?.id),
        favorites: state.favorites.slice(),
        recent: state.recent.slice(),
        presets: state.presets.slice(),
        eq: { ...state.eq, gains: state.eq.gains.slice() },
        hiFi: Boolean(state.usingCorsAudio && state.analyser),
        sleepEndAt: state.sleepEndAt,
        sleepMinutes: state.sleepMinutes,
        enabledSources: { ...state.enabledSources },
        countries: countryList(),
        manageOpen: state.manageOpen,
        focusOpen: state.focusOpen
      };
    },
    play: station => playStation(station),
    toggle: togglePlayPause,
    step: stepStation,
    tune: tuneStation,
    favorite: toggleFavorite,
    volume: setVolume,
    mute: toggleMute,
    preset: usePreset,
    gain: setEqGain,
    manage: openManage,
    sleep: openSleepTimer,
    stations(source) {
      return state.enabledSources[source] === false ? [] : stationList(source).slice();
    },
    async countries() {
      if (state.enabledSources.global) await loadGlobalCountries();
      return countryList();
    },
    async global(code, query = '', signal) {
      if (!state.enabledSources.global || offline()) return [];
      const result = await RS.searchGlobalRadio({ countryCode: code, query, mirror: state.rbMirror }, signal);
      return result.stations;
    }
  });

  /* ==================== BOOT ==================== */
  function boot() {
    loadStorage();
    buildDialTicks('dial-ticks');
    buildDialTicks('focus-dial-ticks');
    drawIdleSpectrum();
    bindEvents();
    applyEqGains();
    syncAudioVolume();
    renderGenreBar();
    renderPresetBanks();
    updateRailBadges();

    // Restore last station identity (don't auto-blast sound until user clicks play, unless user interacts)
    const initialSt = (state.prefs.restoreLast && state.prefs.lastStation) || RS.CNR_EVERGREEN[0];
    if (initialSt) {
      state.currentStation = initialSt;
      updateTunerIdentity(initialSt);
      setStatusUI('idle', '就绪', 'ok', '点击播放');
    }

    setView('chinese');
    // Quietly pre-warm SomaFM, Curated & Language Learning in background so switching tabs is instant!
    if (state.enabledSources.somafm) loadSource('somafm', false);
    if (state.enabledSources.curated) loadSource('curated', false);
    if (state.enabledSources.language) loadSource('language', false);
  }

  boot();
})();
