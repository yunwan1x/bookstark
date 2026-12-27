(async () => {
  'use strict';
  let pipWindow = null,
    pipGrid = null,
    pipPlaceholder = null;
  const $ = (id) => document.getElementById(id) || pipWindow?.document.getElementById(id);
  const raw = JSON.parse($('channel-data').textContent);
  const defaults = raw.channels;
  let channels = defaults;
  async function refreshCatalog() {
    try {
      const endpoint = new URL('/api/cctv-live/channels', document.baseURI);
      const response = await fetch(endpoint, {
        credentials: 'omit',
        cache: 'no-store',
        signal: AbortSignal.timeout(3500),
      });
      if (response.ok) {
        const catalog = await response.json();
        const configured = new Map(catalog.channels.map((channel) => [channel.id, channel]));
        const merged = defaults.map((channel) => {
          const entry = configured.get(channel.id);
          if (
            !entry ||
            !Array.isArray(entry.sources) ||
            (!entry.externalOnly && !entry.sources.some((source) => source.id === entry.preferredSourceId))
          )
            throw Error('Invalid channel catalog');
          return {
            ...channel,
            sources: entry.sources,
            preferredSourceId: entry.preferredSourceId,
            externalOnly: !!entry.externalOnly,
            officialUrl: entry.officialUrl || channel.officialUrl,
            note: entry.note || '',
          };
        });
        // Leave an in-progress channel selection alone when the server
        // returns the same line choices as the embedded directory.
        if (
          merged.every((next, i) => {
            const old = channels[i];
            return (
              next.preferredSourceId === old.preferredSourceId &&
              next.externalOnly === !!old.externalOnly &&
              next.officialUrl === old.officialUrl &&
              JSON.stringify(next.sources) === JSON.stringify(old.sources)
            );
          })
        )
          return;
        channels = merged;
        for (const p of players) {
          if (!['idle', 'stopped', 'error', 'official'].includes(p.state)) continue;
          p.channel = channels.find((c) => c.id === p.channel.id);
          p.selectSource();
          if (p.state === 'official' && !p.channel.externalOnly) p.state = 'idle';
          p.paint();
        }
        delete $('line-source').dataset.channel;
        renderShared();
        renderChannels();
      }
    } catch {
      /* An unavailable settings service leaves the embedded release catalog usable. */
    }
  }
  const storage = {
    get(k, f) {
      try {
        return JSON.parse(localStorage.getItem('superlive.web.' + k)) ?? f;
      } catch {
        return f;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem('superlive.web.' + k, JSON.stringify(v));
        return true;
      } catch {
        return false;
      }
    },
  };
  const memory = storage.get('sources', {}),
    remembered = memory && typeof memory === 'object' && !Array.isArray(memory) ? memory : {};
  const players = [];
  let activeIndex = 0,
    layout = 1,
    audioOwner = 0,
    multiSound = false,
    tab = 'channels',
    programmeAbort = null,
    programmeSeq = 0,
    programmeChannel = '',
    programmeItems = [],
    programmeMessage = '',
    programmeDay = '',
    programmeFailed = false;
  const compactControls = document.querySelector('.shared-controls'),
    settingsPanel = $('playback-settings');
  const favoriteData = storage.get('favorites', []),
    favorites = new Set(Array.isArray(favoriteData) ? favoriteData : []);
  let channelFilter = 'all',
    controlsTimer = null,
    compactReady = false,
    drawerReturn = null;
  const compactMedia = matchMedia('(max-width:760px), (max-width:950px) and (orientation:landscape)');
  const compactScreen = () => compactMedia.matches;
  const statuses = {
    idle: '等待播放',
    loading: '正在连接',
    buffering: '正在缓冲',
    playing: '正在播放',
    paused: '已暂停',
    stopped: '已停止',
    error: '连接失败',
    official: '官网观看',
  };
  const active = () => players[activeIndex],
    canResolve = (s) => !!globalThis.SuperliveResolvers?.canResolve(s);
  function url(input) {
    try {
      const u = new URL(String(input));
      return u.protocol === 'https:' && !u.username && !u.password ? u.href : null;
    } catch {
      return null;
    }
  }
  const wallPhone = phoneFullscreen($('player-wall'), $('screen-fullscreen'), () => {
    syncFullscreen();
    showControls();
  });
  function isFull() {
    return (
      $('player-wall').hasAttribute('data-tv-landscape') ||
      document.fullscreenElement === $('player-wall') ||
      document.webkitFullscreenElement === $('player-wall')
    );
  }
  let fullError = '';

  /* include:controls.js */
  async function toggleFullscreen() {
    closeSettings();
    if (pipWindow) closeWallPip();
    if (wallPhone()) return;
    const wall = $('player-wall');
    try {
      if (isFull()) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) await document.webkitExitFullscreen();
      } else if (wall.requestFullscreen) {
        await wall.requestFullscreen();
      } else if (wall.webkitRequestFullscreen) {
        await wall.webkitRequestFullscreen();
      } else if (layout === 1 && active().video.webkitEnterFullscreen) {
        active().video.webkitEnterFullscreen();
      } else {
        fullError = '当前浏览器不支持多画面全屏，请使用浏览器全屏功能。';
        renderShared();
      }
    } catch {
      fullError = '暂时无法进入全屏，请使用浏览器全屏功能。';
      renderShared();
    }
  }
  let pipBusy = false;
  function documentPipApi() {
    try {
      return window.top.documentPictureInPicture || null;
    } catch {
      return null;
    }
  }
  function pipVideo() {
    return (
      document.pictureInPictureElement ||
      players.find((p) => p.video.webkitPresentationMode === 'picture-in-picture')?.video ||
      null
    );
  }
  function closePip(v) {
    if (pipVideo() !== v) return;
    try {
      if (document.pictureInPictureElement === v) document.exitPictureInPicture().catch(() => {});
      else if (v.webkitSetPresentationMode) v.webkitSetPresentationMode('inline');
    } catch {}
  }
  function supportsPip(v) {
    return (
      !!v &&
      ((document.pictureInPictureEnabled && typeof v.requestPictureInPicture === 'function') ||
        (typeof v.webkitSupportsPresentationMode === 'function' &&
          v.webkitSupportsPresentationMode('picture-in-picture')))
    );
  }
  function cancelMoveResume(p) {
    const m = p.moveResume;
    if (!m) return;
    clearTimeout(m.timer);
    clearTimeout(m.expiry);
    p.moveResume = null;
  }
  function queueMoveResume(p) {
    const m = p.moveResume;
    if (!m || p.disposed || p.seq !== m.seq) return;
    clearTimeout(m.timer);
    m.timer = setTimeout(() => {
      if (p.moveResume !== m || p.seq !== m.seq) return;
      if (Date.now() >= m.until || m.attempts >= 6) {
        cancelMoveResume(p);
        return;
      }
      if (p.video.paused && p.video.readyState > 0) {
        m.attempts++;
        p.requestPlay(m.seq);
      }
    }, 120);
  }
  function resumeMovedPlayers(running) {
    for (const p of running) {
      cancelMoveResume(p);
      const m = { seq: p.seq, attempts: 0, until: Date.now() + 8000, timer: null, expiry: null };
      p.moveResume = m;
      m.expiry = setTimeout(() => cancelMoveResume(p), 8000);
      p.requestPlay(p.seq);
      queueMoveResume(p);
    }
  }
  function restorePipGrid() {
    const running = players.filter((p) => !p.video.paused);
    if (pipGrid && pipPlaceholder?.isConnected) pipPlaceholder.replaceWith(pipGrid);
    resumeMovedPlayers(running);
    pipGrid = null;
    pipPlaceholder = null;
    pipWindow = null;
    syncCompactControls();
    paintPip();
  }
  function closeWallPip() {
    const w = pipWindow;
    if (!w) return;
    restorePipGrid();
    w.close();
  }
  function paintPip() {
    const b = $('wall-pip'),
      v = active()?.video,
      current = !!pipWindow || !!pipVideo(),
      supported = !!documentPipApi() || (layout === 1 && supportsPip(v)),
      ready = players.some(
        (p) => p.video.readyState > 0 && p.video.videoWidth > 0 && !p.channel.externalOnly,
      );
    b.disabled = pipBusy || (!current && (!supported || !ready));
    b.setAttribute('aria-pressed', String(current));
    b.setAttribute('aria-label', current ? '退出画中画' : '整个画面画中画');
    b.title = current
      ? '退出画中画，返回页面'
      : !supported
        ? layout > 1
          ? '当前浏览器不支持多宫格画中画，请使用桌面 Chrome 或 Edge'
          : '当前浏览器不支持网页画中画'
        : !ready
          ? '请先播放频道，再开启画中画'
          : '将当前 ' + layout + ' 个画面一起放入画中画';
  }
  async function togglePip() {
    if (pipBusy) return;
    pipBusy = true;
    fullError = '';
    paintPip();
    try {
      if (pipWindow) {
        closeWallPip();
        return;
      }
      const current = pipVideo();
      if (current) {
        if (document.pictureInPictureElement) await document.exitPictureInPicture();
        else current.webkitSetPresentationMode('inline');
        return;
      }
      const api = documentPipApi();
      if (api) {
        closeSettings();
        const running = players.filter((p) => !p.video.paused);
        const w = await api.requestWindow({
          width: layout === 2 ? 960 : 720,
          height: layout === 2 ? 270 : 405,
        });
        pipWindow = w;
        w.document.title = '电视直播 · ' + layout + ' 画面';
        const style = w.document.createElement('style');
        style.textContent =
          '*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#090a0e}.player-grid{display:grid;width:100vw;height:100vh;gap:2px;grid-template-columns:minmax(0,1fr);grid-auto-rows:minmax(0,1fr)}.player-grid[data-layout="2"],.player-grid[data-layout="4"]{grid-template-columns:repeat(2,minmax(0,1fr))}.player-tile,.screen{min-width:0;min-height:0;width:100%;height:100%;outline:none}.tile-header,.tile-actions{display:none}video{display:block;width:100%;height:100%;object-fit:contain;background:#000}';
        w.document.head.append(style);
        document.getElementById('player-wall').append(compactControls, settingsPanel);
        pipGrid = $('player-grid');
        pipPlaceholder = document.createElement('div');
        pipPlaceholder.className = 'pip-placeholder';
        pipPlaceholder.textContent = '直播画面已移到画中画窗口，可继续切换布局和频道；点击画中画按钮返回。';
        pipGrid.replaceWith(pipPlaceholder);
        w.document.body.append(pipGrid);
        resumeMovedPlayers(running);
        w.addEventListener(
          'pagehide',
          () => {
            if (pipWindow === w) restorePipGrid();
          },
          { once: true },
        );
      } else {
        const v = active()?.video;
        if (layout !== 1 || !supportsPip(v) || !v.videoWidth) throw Error('unsupported');
        if (document.pictureInPictureEnabled && v.requestPictureInPicture) await v.requestPictureInPicture();
        else v.webkitSetPresentationMode('picture-in-picture');
      }
    } catch (e) {
      if (pipWindow) closeWallPip();
      fullError =
        e.name === 'NotAllowedError'
          ? '请再次点击画中画按钮以开启。'
          : '当前浏览器无法开启此布局的画中画，请使用桌面 Chrome 或 Edge。';
    } finally {
      pipBusy = false;
      renderShared();
    }
  }

  /* include:players.js */
  /* include:gestures.js */
  function visibleChannels() {
    const q = $('search').value.trim().toLowerCase();
    return channels.filter(
      (c) =>
        (channelFilter === 'all' ||
          (channelFilter === 'cctv' && c.groupIds.some((g) => g === 'standard' || g === 'uhd')) ||
          (channelFilter === 'satellite' && c.groupIds.includes('satellite')) ||
          (channelFilter === 'favorites' && favorites.has(c.id))) &&
        (!q || [c.name, c.displayName, c.shortCode, c.pinyin].join(' ').toLowerCase().includes(q)),
    );
  }
  function renderChannels() {
    const host = $('channel-list');
    host.replaceChildren();
    for (const c of visibleChannels()) {
      const row = document.createElement('div');
      row.className = 'channel-row' + (active()?.channel.id === c.id ? ' selected' : '');
      row.dataset.channelId = c.id;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'channel-choice';
      b.setAttribute('aria-pressed', String(active()?.channel.id === c.id));
      b.setAttribute('aria-label', c.name);
      const code = document.createElement('span');
      code.className = 'channel-number';
      code.textContent = c.groupIds.includes('satellite') ? '' : c.shortCode;
      const text = document.createElement('span');
      text.className = 'channel-text';
      const name = document.createElement('span');
      name.className = 'channel-name';
      name.textContent = c.displayName;
      text.append(name);
      if (c.externalOnly) {
        const hint = document.createElement('span');
        hint.className = 'channel-group';
        hint.textContent = '官网观看 ↗';
        text.append(hint);
      }
      b.append(code, text);
      b.onclick = () => {
        fullError = '';
        active().load(c);
        closeSidebar();
        showControls();
      };
      const star = document.createElement('button');
      star.className = 'favorite';
      star.setAttribute('aria-label', (favorites.has(c.id) ? '取消收藏' : '收藏') + ' ' + c.name);
      star.setAttribute('aria-pressed', String(favorites.has(c.id)));
      star.innerHTML = '<svg aria-hidden="true"><use href="#i-star"/></svg>';
      star.onclick = () => {
        favorites.has(c.id) ? favorites.delete(c.id) : favorites.add(c.id);
        if (!storage.set('favorites', [...favorites])) showToast('无法保存收藏，仅本次打开有效');
        const index = [...host.children].indexOf(row);
        renderChannels();
        const items = host.querySelectorAll('.favorite');
        (
          items[Math.min(index, items.length - 1)] || document.querySelector('[data-filter="favorites"]')
        ).focus({ preventScroll: true });
      };
      row.append(b, star);
      host.append(row);
    }
    if (!host.children.length) {
      const e = document.createElement('p');
      e.className = 'empty';
      e.textContent =
        channelFilter === 'favorites' && !favorites.size
          ? '还没有收藏频道。在频道右侧点星标即可收藏。'
          : '没有找到匹配的频道。';
      host.append(e);
    }
  }
  function renderShared() {
    const p = active();
    if (!p) return;
    paintPip();
    const official = !!p.channel.externalOnly;
    const busy = ['loading', 'buffering'].includes(p.state);
    const label = busy ? '取消连接' : p.state === 'playing' ? '暂停' : p.state === 'error' ? '重试' : '播放';
    const pause = $('pause');
    pause
      .querySelector('use')
      .setAttribute('href', busy ? '#i-close' : p.state === 'playing' ? '#i-pause' : '#i-play');
    pause.querySelector('span').textContent = label;
    pause.title = label;
    pause.setAttribute('aria-label', label + ' · ' + p.channel.name);
    pause.disabled = official;
    compactControls.querySelector('.live-badge').hidden = p.state !== 'playing';
    const isMuted = p.video.muted || p.video.volume === 0;
    $('mute').setAttribute('aria-pressed', String(isMuted));
    $('mute').setAttribute('aria-label', isMuted ? '开启当前画面声音' : '静音');
    $('mute')
      .querySelector('use')
      .setAttribute('href', isMuted ? '#i-muted' : '#i-volume');
    $('volume').value = String(p.video.muted ? 0 : p.video.volume);
    $('current-name').textContent = p.channel.name;
    $('current-name').title = p.channel.name;
    const line = $('line-source');
    if (line.dataset.channel !== p.channel.id) {
      line.replaceChildren(...p.channel.sources.map((s) => new Option(s.label || '自动', s.id)));
      line.dataset.channel = p.channel.id;
    }
    line.value = p.sourceId;
    line.disabled = official || !p.channel.sources.length;
    const q = $('quality');
    const options = [...p.nodes.quality.options];
    const signature = options.map((o) => o.value + ':' + o.textContent).join('|');
    if (q.dataset.options !== signature) {
      q.replaceChildren(
        ...options.map((o) => new Option(o.textContent.replace('自动画质', '自动'), o.value)),
      );
      q.dataset.options = signature;
    }
    q.disabled = p.nodes.quality.disabled;
    q.value = p.nodes.quality.value;
    if (fullError) {
      showToast(fullError);
      fullError = '';
    }
  }
  function renderActive(changed) {
    const p = active();
    if (!p) return;
    renderShared();
    if (changed) {
      storage.set('recent', p.channel.id);
      renderChannels();
      if (programmeChannel !== p.channel.id) {
        programmeAbort?.abort();
        programmeSeq++;
        programmeChannel = '';
        programmeItems = [];
        programmeDay = '';
        programmeFailed = false;
      }
      if (tab === 'epg' || compactScreen()) ensureProgramme();
    }
    renderSummary();
    syncCompactControls();
  }
  const timeText = (s) =>
    new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(s * 1000));
  function updateProgramme() {
    renderSummary();
    const p = active();
    if (!p) return;
    $('epg-channel').textContent = p.channel.name;
    $('epg-date').textContent = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
    }).format(new Date());
    const now = Date.now() / 1000;
    for (const row of $('epg-list').querySelectorAll('.epg-row')) {
      const st = Number(row.dataset.start),
        en = Number(row.dataset.end),
        live = st <= now && en > now,
        past = en <= now;
      row.classList.toggle('is-current', live);
      row.classList.toggle('is-past', past);
      if (live && en > st) {
        row.style.setProperty(
          '--epg-progress',
          Math.max(4, Math.min(100, Math.round(((now - st) / (en - st)) * 100))) + '%',
        );
      }
      row.querySelector('.on-air').hidden = !live;
    }
  }
  function renderProgramme() {
    const host = $('epg-list');
    host.replaceChildren();
    if (!programmeItems.length) {
      const e = document.createElement('p');
      e.className = 'epg-empty';
      e.textContent = programmeMessage;
      host.append(e);
      if (programmeFailed) {
        const retry = document.createElement('button');
        retry.id = 'epg-retry';
        retry.type = 'button';
        retry.textContent = '重新加载';
        retry.onclick = () => loadProgramme(active().channel);
        host.append(retry);
      }
    }
    for (const p of programmeItems) {
      const row = document.createElement('div');
      row.className = 'epg-row';
      row.dataset.start = String(p.start);
      row.dataset.end = String(p.end);
      const time = document.createElement('time');
      time.dateTime = new Date(p.start * 1000).toISOString();
      time.textContent = timeText(p.start);
      const title = document.createElement('span');
      title.textContent = p.title;
      const badge = document.createElement('span');
      badge.className = 'on-air';
      badge.textContent = '● 直播中';
      badge.hidden = true;
      row.append(time, title, badge);
      host.append(row);
    }
    updateProgramme();
    const on = host.querySelector('.is-current');
    if (on) host.scrollTop = Math.max(0, on.offsetTop - host.offsetTop - 55);
  }
  async function loadProgramme(c) {
    programmeAbort?.abort();
    const seq = ++programmeSeq;
    programmeChannel = c.id;
    programmeItems = [];
    programmeDay = SuperliveEpg.dayKey();
    programmeFailed = false;
    programmeMessage = '正在获取节目单…';
    renderProgramme();
    if (!c.epgCode) {
      programmeMessage = '此频道暂无公开节目单。';
      renderProgramme();
      return;
    }
    programmeAbort = new AbortController();
    try {
      const items = await SuperliveEpg.load(c.epgCode, { signal: programmeAbort.signal });
      if (seq !== programmeSeq) return;
      programmeItems = items.filter(
        (p) => SuperliveEpg.dayKey(new Date(p.start * 1000)) === SuperliveEpg.dayKey(),
      );
      programmeMessage = programmeItems.length ? '当前时段暂无节目预告' : '暂未取得今天的节目单。';
      renderProgramme();
    } catch {
      if (seq !== programmeSeq) return;
      programmeFailed = true;
      programmeMessage = '节目单暂不可用';
      renderProgramme();
    }
  }
  function ensureProgramme() {
    const c = active()?.channel;
    if (!c) return;
    if (programmeChannel !== c.id || programmeDay !== SuperliveEpg.dayKey()) loadProgramme(c);
    else updateProgramme();
  }
  function setTab(next, focus = false) {
    tab = next;
    for (const name of ['channels', 'epg']) {
      const selected = name === next,
        b = $('tab-' + name);
      b.setAttribute('aria-selected', String(selected));
      b.tabIndex = selected ? 0 : -1;
      $(name + '-pane').hidden = !selected;
      if (selected && focus) b.focus();
    }
    if (next === 'epg') {
      if (programmeFailed) loadProgramme(active().channel);
      else ensureProgramme();
      const on = $('epg-list').querySelector('.is-current');
      if (on) $('epg-list').scrollTop = Math.max(0, on.offsetTop - $('epg-list').offsetTop - 55);
    }
  }
  for (const name of ['channels', 'epg']) {
    $('tab-' + name).onclick = () => setTab(name);
    $('tab-' + name).onkeydown = (e) => {
      if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
        e.preventDefault();
        setTab(
          e.key === 'Home' ? 'channels' : e.key === 'End' ? 'epg' : tab === 'channels' ? 'epg' : 'channels',
          true,
        );
      }
    };
  }
  const initial =
    channels.find((c) => c.id === storage.get('recent', null)) ||
    channels.find((c) => c.id === raw.defaultChannelId) ||
    channels[0];
  mount(0, initial);
  setupCompact();
  renderActive(true);
  compactMedia.addEventListener('change', syncSmallScreenLayout);
  syncSmallScreenLayout();
  for (const b of document.querySelectorAll('[data-layout-count]'))
    b.onclick = () => {
      fullError = '';
      setLayout(Number(b.dataset.layoutCount));
    };
  $('search').oninput = renderChannels;
  $('pause').onclick = () => togglePlay(active());
  $('mute').onclick = () => setSound(activeIndex, active().video.muted);
  $('volume').oninput = () => {
    if (!setVolume(activeIndex, Number($('volume').value))) {
      renderShared();
      showToast('请用设备音量键调节声音');
    }
  };
  $('line-source').onchange = () => {
    fullError = '';
    const p = active();
    p.everStarted = false;
    p.retryCount = 0;
    p.sourceId = $('line-source').value;
    closeSettings();
    showControls();
    p.connect([p.source()], 0);
  };
  $('quality').onchange = () => {
    const p = active();
    p.nodes.quality.value = $('quality').value;
    if (p.hls) p.hls.currentLevel = Number($('quality').value);
  };
  $('wall-fullscreen').onclick = toggleFullscreen;
  $('wall-pip').onclick = togglePip;
  $('multi-audio').onclick = toggleAudioMode;
  paintAudioMode();
  setupGestures();
  refreshCatalog();
  for (const event of ['fullscreenchange', 'webkitfullscreenchange'])
    document.addEventListener(event, () => {
      syncFullscreen();
    });
  const programmeTick = () => {
    if (
      (tab !== 'epg' && !compactScreen()) ||
      (isFull() && !app.classList.contains('drawer-open')) ||
      document.hidden
    )
      return;
    if (programmeDay !== SuperliveEpg.dayKey() || programmeChannel !== active()?.channel.id)
      return ensureProgramme();
    updateProgramme();
    const now = Date.now() / 1000;
    if (active().channel.epgCode && !programmeItems.some((p) => p.start <= now && p.end > now))
      loadProgramme(active().channel);
  };
  let programmeTimer = setInterval(programmeTick, 60000);
  window.addEventListener('pagehide', () => {
    closeWallPip();
    programmeAbort?.abort();
    programmeSeq++;
    programmeChannel = '';
    clearInterval(programmeTimer);
    players.forEach((p) => p.stop());
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      renderActive(true);
      clearInterval(programmeTimer);
      programmeTimer = setInterval(programmeTick, 60000);
    }
  });
  // Read-only diagnostics: no temporary playback URL or signature is exposed.
  globalThis.CctvWall = Object.freeze({
    snapshot: () => ({
      version: raw.version,
      pipMode: pipWindow ? 'wall' : pipVideo() ? 'video' : null,
      layout,
      activeIndex,
      audioOwner,
      multiSound,
      tab,
      slots: players.map((p) => ({
        index: p.index,
        channel: p.channel.id,
        state: p.state,
        muted: p.video.muted,
        width: p.video.videoWidth,
        height: p.video.videoHeight,
        time: p.video.currentTime,
        sourceId: p.sourceId,
        connected: !!p.controller,
        hasEngine: !!p.hls,
        lastError: p.lastError,
      })),
    }),
  });
})();
