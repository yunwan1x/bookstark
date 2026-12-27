function audible(p) {
  return !p.video.muted && p.video.volume > 0 && !p.channel.externalOnly;
}

function setVolume(index, value) {
  const p = players[index];
  if (!p || !Number.isFinite(value)) return false;
  const volume = Math.max(0, Math.min(1, value));
  // At zero, keep the last audible volume for the unmute button.
  if (volume > 0) {
    try {
      p.video.volume = volume;
    } catch {
      return false;
    }
    // Some mobile browsers allow the setter but ignore the value.
    if (Math.abs(p.video.volume - volume) > 0.001) return false;
  }
  setSound(index, volume > 0);
  return true;
}

function setSound(index, on = true) {
  const target = players[index];
  if (!target) return;
  if (multiSound) {
    target.video.muted = !on;
    if (on) audioOwner = index;
    else if (audioOwner === index) audioOwner = players.find(audible)?.index ?? -1;
    target.paintSound();
    return;
  }
  audioOwner = on ? index : -1;
  for (const p of players) {
    p.video.muted = p.index !== audioOwner;
    p.paintSound();
  }
}
function paintAudioMode() {
  const b = $('multi-audio');
  b.setAttribute('aria-pressed', String(multiSound));
  b.setAttribute(
    'aria-label',
    multiSound ? '关闭多路声音，恢复只听一路' : '开启多路声音，同时播放多个画面的声音',
  );
  b.title = multiSound
    ? '多路声音：已开启。可分别静音各画面；关闭后只保留选中画面的声音。'
    : '多路声音：已关闭，当前只听一路。点击允许多个画面同时出声。';
  b.querySelector('.audio-count').textContent = multiSound ? '+' : '1';
}
function toggleAudioMode() {
  if (!multiSound) {
    multiSound = true;
    for (const p of players) if (!p.channel.externalOnly) setSound(p.index, true);
  } else {
    multiSound = false;
    setSound(activeIndex, audible(active()));
  }
  paintAudioMode();
  renderShared();
}

function selectPlayer(index) {
  if (!players[index] || index === activeIndex) return;
  activeIndex = index;
  fullError = '';
  if (!multiSound && audioOwner >= 0) setSound(index, true);
  for (const p of players) {
    p.tile.classList.toggle('is-active', p.index === index);
    p.tile.setAttribute('aria-current', String(p.index === index));
  }
  renderActive(true);
  syncCompactControls();
  showControls();
}
class Player {
  constructor(index, channel, screen) {
    this.channel = channel;
    this.screen = screen;
    this.video = screen.querySelector('video');
    this.tile = screen.closest('.player-tile');
    this.setSlot(index);
    this.state = 'idle';
    this.seq = 0;
    this.controller = null;
    this.hls = null;
    this.watch = null;
    this.started = false;
    this.userPaused = false;
    this.everStarted = false;
    this.retryTimer = null;
    this.retryCount = 0;
    this.disposed = false;
    this.destroyEvents = new AbortController();
    this.sourceId = '';
    this.lastError = null;
    this.nodes = { quality: document.createElement('select') };
    this.nodes.quality.append(new Option('自动', '-1'));
    this.nodes.quality.disabled = true;
    this.video.muted = multiSound ? channel.externalOnly || audioOwner < 0 : index !== audioOwner;
    if (active() && active().video.volume !== this.video.volume) {
      try {
        this.video.volume = active().video.volume;
      } catch {} // System volume only.
    }
    const on = (el, event, fn) => el.addEventListener(event, fn, { signal: this.destroyEvents.signal });
    for (const e of ['loadedmetadata', 'canplay', 'pause', 'emptied'])
      on(this.video, e, () => queueMoveResume(this));
    on(this.screen, 'click', (e) => {
      if (pipWindow && !e.target.closest('button, input, select, a') && this.video.paused && this.started)
        this.play();
    });
    on(this.tile, 'pointerdown', (e) => {
      if (!isFull() && !e.target.closest('.tile-audio')) selectPlayer(this.index);
    });
    on(this.tile, 'focusin', (e) => {
      if (!isFull() && !e.target.closest('.tile-audio')) selectPlayer(this.index);
    });
    on(this.tile, 'keydown', (e) => {
      if (e.target === this.tile && ['Enter', ' '].includes(e.key)) {
        e.preventDefault();
        if (['loading', 'buffering'].includes(this.state)) this.cancel();
        else this.video.paused ? this.play() : this.pause();
      }
    });
    on(this.tile.querySelector('.tile-audio'), 'click', () => {
      const on = this.video.muted || this.video.volume === 0;
      selectPlayer(this.index);
      setSound(this.index, on);
    });
    for (const e of [
      'enterpictureinpicture',
      'leavepictureinpicture',
      'webkitpresentationmodechanged',
      'loadedmetadata',
      'emptied',
    ])
      on(this.video, e, paintPip);
    on(this.video, 'volumechange', () => this.paintSound());
    for (const e of ['resize', 'loadedmetadata']) on(this.video, e, () => this.paintResolution());
    this.selectSource();
    this.paint();
  }
  setSlot(index) {
    this.index = index;
    this.tile.dataset.slot = String(index);
    this.tile.setAttribute('aria-label', '画面 ' + (index + 1));
    this.video.id = index ? 'video-' + index : 'video';
    this.video.setAttribute('aria-label', '画面 ' + (index + 1) + ' 直播视频');
  }
  source() {
    return this.channel.sources.find((s) => s.id === this.sourceId);
  }
  selectSource() {
    this.sourceId =
      this.channel.sources.find((s) => s.id === remembered[this.channel.id] && canResolve(s))?.id ||
      this.channel.sources.find((s) => s.id === this.channel.preferredSourceId && canResolve(s))?.id ||
      this.channel.sources.find(canResolve)?.id ||
      '';
  }
  load(channel) {
    if (!channel || this.disposed) return;
    if (channel.id === this.channel.id) {
      this.play();
      return;
    }
    this.channel = channel;
    this.selectSource();
    this.retry();
    if (this.index === activeIndex) renderActive(true);
  }
  retry() {
    this.everStarted = false;
    this.retryCount = 0;
    this.lastError = null;
    this.play(true);
  }
  close() {
    cancelMoveResume(this);
    closePip(this.video);
    this.seq++;
    clearTimeout(this.watch);
    this.watch = null;
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.controller?.abort();
    this.controller = null;
    const old = this.hls;
    this.hls = null;
    try {
      old?.destroy();
    } catch {}
    this.started = false;
    this.userPaused = false;
    this.video.pause();
    this.video.removeAttribute('src');
    this.video.load();
    this.nodes.quality.replaceChildren(new Option('自动画质', '-1'));
    this.nodes.quality.disabled = true;
  }
  stop() {
    this.everStarted = false;
    this.retryCount = 0;
    this.close();
    this.state = 'stopped';
    this.message = '已停止播放，点击播放重新连接。';
    this.paint();
  }
  cancel() {
    if (this.state === 'loading' || this.state === 'buffering') this.stop();
  }
  pause() {
    if (this.state === 'loading' || this.state === 'buffering') return this.cancel();
    cancelMoveResume(this);
    clearTimeout(this.watch);
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.userPaused = true;
    this.video.pause();
    this.state = 'paused';
    this.paint();
  }
  play(reconnect = false) {
    if (this.disposed) return;
    if (!reconnect && ['playing', 'loading', 'buffering'].includes(this.state)) return;
    if (!reconnect && this.controller && this.state === 'paused' && !this.video.ended && !this.video.error) {
      this.userPaused = false;
      this.requestPlay(this.seq);
      return;
    }
    if (this.channel.externalOnly) {
      this.close();
      this.state = 'official';
      this.paint();
      return;
    }
    const first = this.source(),
      candidates = first ? [first] : [];
    for (const source of this.channel.sources) {
      if (candidates.length >= 3) break;
      if (source.id !== first?.id && canResolve(source)) candidates.push(source);
    }
    this.connect(candidates, 0);
  }
  requestPlay(seq) {
    if (this.disposed || seq !== this.seq || this.userPaused) return;
    this.video.play()?.catch((e) => {
      if (seq !== this.seq || this.userPaused) return;
      if (e.name === 'AbortError') {
        queueMoveResume(this);
        return;
      }
      if (e.name === 'NotAllowedError') {
        cancelMoveResume(this);
        clearTimeout(this.watch);
        this.userPaused = true;
        this.state = 'paused';
        this.message = '浏览器暂停了自动播放，请点击播放。';
        this.paint();
      } else {
        this.close();
        this.state = 'error';
        this.message = '浏览器暂不支持此视频。';
        this.paint();
      }
    });
  }
  async connect(candidates, index, reconnecting = false, urlList = null, urlIndex = 0) {
    if (this.disposed) return;
    this.close();
    const source = candidates[index];
    if (!source) {
      this.state = 'error';
      this.message = '当前频道暂无可用播放线路。';
      this.paint();
      return;
    }

    this.sourceId = source.id;
    this.state = 'loading';
    this.message = (reconnecting ? '正在重新连接 ' : '正在连接 ') + this.channel.name + '，请稍候。';
    this.controller = new AbortController();
    const { signal } = this.controller;
    const seq = this.seq;
    const valid = () => !this.disposed && !signal.aborted && seq === this.seq;
    let playback;
    let activeUrls = Array.isArray(urlList) ? urlList : null;

    const failure = (message) => {
      if (!valid()) return;
      if (this.userPaused) {
        // Keep the paused state. A later play action will obtain a fresh stream.
        this.close();
        return;
      }
      const wasStable = Boolean(playback?.stable);
      const wasStarted = Boolean(playback?.started);
      if (wasStable) this.retryCount = 0;

      const urlsFresh = Date.now() - (activeUrls?.resolvedAt || Date.now()) < 90000;
      if (!wasStable && urlsFresh && activeUrls && urlIndex + 1 < activeUrls.length) {
        this.connect(candidates, index, true, activeUrls, urlIndex + 1);
        return;
      }

      if (wasStarted && (!reconnecting || wasStable)) {
        const nextCandidates =
          wasStable && index !== 0 ? [...candidates.slice(index), ...candidates.slice(0, index)] : candidates;
        const nextIndex = wasStable && index !== 0 ? 0 : index;
        const delay = Math.min(2000 * 2 ** Math.min(this.retryCount, 3), 15000);
        this.retryCount++;
        this.close();
        this.state = 'loading';
        this.message = '连接波动，正在自动重连 ' + this.channel.name + '…';
        this.paint();
        this.retryTimer = setTimeout(() => {
          if (!this.disposed) this.connect(nextCandidates, nextIndex, true);
        }, delay);
        return;
      }

      if (index + 1 < candidates.length) {
        this.connect(candidates, index + 1, false);
        return;
      }

      if (this.everStarted && this.retryCount < 120) {
        const delay = Math.min(3000 * 2 ** Math.min(this.retryCount, 4), 30000);
        this.retryCount++;
        this.close();
        this.state = 'loading';
        this.message = '直播连接中断，' + Math.round(delay / 1000) + ' 秒后自动重连…';
        this.paint();
        this.retryTimer = setTimeout(() => {
          if (!this.disposed) this.connect(candidates, 0, true);
        }, delay);
        return;
      }

      this.close();
      this.state = 'error';
      this.message = message || '线路暂时不可用，请重试或切换频道。';
      this.paint();
    };

    this.paint();
    this.watch = setTimeout(() => failure('直播连接超时，请重试或切换频道。'), 25000);
    try {
      let resolved;
      if (activeUrls && activeUrls[urlIndex]) {
        resolved = {
          url: activeUrls[urlIndex],
          fallbacks: activeUrls.slice(urlIndex + 1),
          transform: activeUrls.transform || null,
        };
      } else {
        resolved = await SuperliveResolvers.resolve(source, { signal });
      }
      if (!valid()) return;
      const mediaUrl = url(resolved?.url);
      if (!mediaUrl) throw Error('无有效播放地址');
      if (
        resolved.referer ||
        resolved.userAgent ||
        (resolved.headers && Object.keys(resolved.headers).length)
      )
        throw Error('来源要求额外请求头');
      if (resolved.transform && !SuperliveTransforms.supported(resolved.transform))
        throw Error('视频转换未适配');
      if (!activeUrls) {
        const seen = new Set([mediaUrl]);
        const list = [mediaUrl];
        for (const fb of Array.isArray(resolved.fallbacks) ? resolved.fallbacks : []) {
          const safe = url(fb);
          if (safe && !seen.has(safe)) {
            seen.add(safe);
            list.push(safe);
          }
        }
        list.transform = resolved.transform || null;
        list.resolvedAt = Date.now();
        activeUrls = list;
      }

      playback = LiveTVPlaybackWatch.watch(this.video, signal, () =>
        failure('直播画面停止更新，请重试或切换频道。'),
      );
      const on = (event, fn) =>
        this.video.addEventListener(
          event,
          () => {
            if (valid()) fn();
          },
          { signal },
        );
      on('playing', () => {
        if (this.video.paused) return;
        clearTimeout(this.watch);
        this.userPaused = false;
        this.started = true;
        this.everStarted = true;
        this.state = 'playing';
        this.message = '';
        this.lastError = null;
        if (remembered[this.channel.id] !== source.id) {
          remembered[this.channel.id] = source.id;
          storage.set('sources', remembered);
        }
        this.paint();
      });
      on('waiting', () => {
        if (!this.video.paused) {
          this.state = 'buffering';
          this.message = '正在缓冲…';
          this.paint();
        }
      });
      on('pause', () => {
        if (this.started && this.video.paused && !this.video.ended) {
          clearTimeout(this.watch);
          this.state = 'paused';
          this.paint();
        }
      });
      const direct = /\.(?:mp4|m4v|webm|ogv)(?:[?#]|$)/i.test(mediaUrl);
      const nativeFallback =
        !resolved.transform &&
        (direct || (!Hls.isSupported() && this.video.canPlayType('application/vnd.apple.mpegurl')));
      let liveStream = false;
      let recoveryTimer = null;
      const clearRecoveryTimer = () => {
        if (recoveryTimer) {
          clearTimeout(recoveryTimer);
          recoveryTimer = null;
        }
      };
      signal.addEventListener('abort', clearRecoveryTimer, { once: true });
      on('playing', clearRecoveryTimer);
      if (nativeFallback) {
        on('error', () => {
          const code = this.video.error?.code;
          if (code === MediaError.MEDIA_ERR_ABORTED) return;
          this.lastError = { mediaError: code || 0 };
          failure();
        });
      }
      on('ended', () => {
        if (liveStream) {
          failure('直播流已结束，请重试或切换频道。');
        } else {
          this.state = 'paused';
          this.paint();
        }
      });
      if (nativeFallback) {
        if (!direct)
          on('durationchange', () => {
            liveStream ||= this.video.duration === Infinity;
          });
        this.video.src = mediaUrl;
        this.requestPlay(seq);
        return;
      }
      if (!Hls.isSupported()) throw Error('浏览器不支持');

      const rawSrc = source.original || '';
      const isCctvEmas = source.protocol === 'cctv' || /^cctv:\/\//i.test(rawSrc);
      const isCctvLive = source.protocol === 'cctv-live' || /^cctvlive:\/\//i.test(rawSrc);
      const pLoader =
        typeof SuperliveTransforms.createRefreshingPlaylistLoader === 'function'
          ? isCctvEmas
            ? SuperliveTransforms.createRefreshingPlaylistLoader(Hls, {
                initialUrl: mediaUrl,
                refreshMs: 75000,
                resolveFresh: () => SuperliveResolvers.resolve(source, { signal }),
              })
            : isCctvLive
              ? SuperliveTransforms.createRefreshingPlaylistLoader(Hls, {
                  initialUrl: mediaUrl,
                  refreshMs: 600000,
                  matchAnyPath: true,
                  resolveFresh: () => SuperliveResolvers.resolve(source, { signal }),
                })
              : null
          : null;
      const engine = new Hls({
        ...(resolved.transform
          ? { fLoader: SuperliveTransforms.createFragmentLoader(resolved.transform, Hls) }
          : {}),
        ...(pLoader ? { pLoader } : {}),
        enableWorker: true,
        lowLatencyMode: false,
        capLevelToPlayerSize: true,
        backBufferLength: layout === 1 ? 20 : 6,
        maxBufferLength: layout === 1 ? 25 : 12,
        maxMaxBufferLength: 30,
        maxBufferSize: layout === 1 ? 24 * 1024 * 1024 : 12 * 1024 * 1024,
        playlistLoadPolicy: {
          default: {
            maxTimeToFirstByteMs: 10000,
            maxLoadTimeMs: 20000,
            timeoutRetry: { maxNumRetry: 3, retryDelayMs: 500, maxRetryDelayMs: 4000 },
            errorRetry: { maxNumRetry: 4, retryDelayMs: 1000, maxRetryDelayMs: 6000 },
          },
        },
      });
      this.hls = engine;
      let sourceLoaded = false;
      engine.on(Hls.Events.MEDIA_ATTACHED, () => {
        if (!valid() || sourceLoaded) return;
        sourceLoaded = true;
        engine.loadSource(mediaUrl);
      });
      engine.on(Hls.Events.MANIFEST_PARSED, () => {
        if (!valid()) return;
        const quality = this.nodes.quality;
        quality.replaceChildren(new Option('自动画质', '-1'));
        engine.levels.forEach((level, i) =>
          quality.append(
            new Option(
              level.width && level.height
                ? level.width + '×' + level.height
                : Math.round(level.bitrate / 1000) + ' kbps',
              String(i),
            ),
          ),
        );
        quality.disabled = engine.levels.length < 2;
        this.requestPlay(seq);
      });
      engine.on(Hls.Events.LEVEL_LOADED, (_, data) => {
        liveStream ||= Boolean(data.details?.live);
      });
      let mediaRecoverAt = 0;
      let mediaRecoverCount = 0;
      let networkRecoverAt = 0;
      const tryRecoverMediaError = (errInfo) => {
        if (!valid()) return false;
        const now = Date.now();
        if (now - mediaRecoverAt < 500) return true;
        if (now - mediaRecoverAt > 60000) mediaRecoverCount = 0;
        if (mediaRecoverCount >= 3) {
          clearRecoveryTimer();
          if (errInfo) this.lastError = errInfo;
          failure();
          return false;
        }
        mediaRecoverCount++;
        mediaRecoverAt = now;
        const prevTime = Number.isFinite(this.video.currentTime) ? this.video.currentTime : 0;
        const liveSync = Number.isFinite(engine.liveSyncPosition) ? engine.liveSyncPosition : 0;
        if (mediaRecoverCount === 2) {
          try {
            engine.swapAudioCodec();
          } catch {}
        }
        clearRecoveryTimer();
        recoveryTimer = setTimeout(() => {
          if (!valid()) return;
          if (this.video.paused || this.video.error) {
            this.lastError = errInfo || {
              details: 'mediaRecoverTimeout',
              mediaError: this.video.error?.code || 0,
            };
            failure('视频解码恢复超时，请重试或切换频道。');
          }
        }, 15000);
        this.video.addEventListener(
          'canplay',
          () => {
            if (valid() && this.video.paused) this.requestPlay(seq);
          },
          { once: true, signal },
        );
        try {
          engine.recoverMediaError();
          if (liveStream) {
            const targetPos = liveSync > prevTime + 1 ? liveSync : -1;
            try {
              if (targetPos > 0) engine.startLoad(targetPos);
              else engine.startLoad(-1, true);
            } catch {}
          }
        } catch {
          clearRecoveryTimer();
          if (errInfo) this.lastError = errInfo;
          failure();
          return false;
        }
        return true;
      };
      on('error', () => {
        const code = this.video.error?.code;
        if (code === MediaError.MEDIA_ERR_ABORTED) return;
        tryRecoverMediaError({ mediaError: code || 0 });
      });
      engine.on(Hls.Events.ERROR, (_, error) => {
        if (!valid() || !error.fatal) return;
        const now = Date.now();
        if (error.type === Hls.ErrorTypes.MEDIA_ERROR) {
          tryRecoverMediaError({
            details: error.details,
            status: error.response?.code || null,
            mediaError: this.video.error?.code || 0,
          });
          return;
        }
        if (
          error.type === Hls.ErrorTypes.NETWORK_ERROR &&
          playback?.started &&
          now - networkRecoverAt > 30000
        ) {
          const code = Number(error.response?.code || 0);
          if (code !== 401 && code !== 403 && code !== 404 && code !== 410) {
            networkRecoverAt = now;
            engine.startLoad();
            return;
          }
        }
        clearRecoveryTimer();
        this.lastError = {
          details: error.details,
          status: error.response?.code || null,
          mediaError: this.video.error?.code || 0,
        };
        failure();
      });
      engine.attachMedia(this.video);
    } catch (error) {
      if (valid()) failure(error.userMessage);
    }
  }
  paint() {
    this.tile.dataset.state = this.state;
    this.tile.dataset.channel = this.channel.id;
    this.tile.querySelector('.tile-name').textContent = this.channel.name;
    this.tile.querySelector('.tile-state').textContent =
      this.state === 'playing' ? '' : statuses[this.state] || '';
    this.paintSound();
    if (this.index === activeIndex) renderActive(false);
    renderTileActions(this);
  }
  paintSound() {
    const b = this.tile.querySelector('.tile-audio'),
      on = !this.video.muted && this.video.volume > 0;
    b.setAttribute('aria-pressed', String(on));
    b.querySelector('use').setAttribute('href', on ? '#i-volume' : '#i-muted');
    b.setAttribute('aria-label', (on ? '静音' : '开启声音') + ' · ' + this.channel.name);
    if (this.index === activeIndex) renderShared();
  }
  paintResolution() {
    if (this.index === activeIndex) renderShared();
  }
  destroy() {
    this.disposed = true;
    this.destroyEvents.abort();
    this.close();
    this.tile.remove();
  }
}
function mount(index, channel) {
  const tile = document.createElement('article');
  tile.className = 'player-tile' + (index === activeIndex ? ' is-active' : '');
  tile.tabIndex = 0;
  tile.setAttribute('aria-current', String(index === activeIndex));
  tile.innerHTML =
    '<div class="tile-header"><span class="tile-name"></span><span class="tile-state"></span><button type="button" class="tile-audio" aria-pressed="false"><svg aria-hidden="true"><use href="#i-volume"/></svg></button></div><div class="screen"><video playsinline preload="none"></video></div>';
  $('player-grid').append(tile);
  const p = new Player(index, channel, tile.querySelector('.screen'));
  players.push(p);
  return p;
}
function nextChannel(index) {
  const defaults = ['10001', '10002', '10005', '10013'];
  const available = channels.filter(
    (c) => !c.externalOnly && c.sources.some(canResolve) && !players.some((p) => p.channel.id === c.id),
  );
  return available.find((c) => c.id === defaults[index]) || available[0] || channels[index];
}

function setLayout(count) {
  if (![1, 2, 4].includes(count) || count === layout || !active()) return;
  const selected = active();
  const previousSound = players[audioOwner];
  const expanding = count > layout;
  closeSettings();
  // Removing only the other tiles keeps the selected video connected, even
  // when it moves from the last slot into the first one.
  for (let index = players.length - 1; players.length > count; index--) {
    if (players[index] !== selected) players.splice(index, 1)[0].destroy();
  }
  layout = count;
  activeIndex = players.indexOf(selected);
  players.forEach((p, index) => p.setSlot(index));
  while (players.length < count) {
    const index = players.length;
    mount(index, nextChannel(index));
  }
  if (multiSound) {
    audioOwner =
      players.includes(previousSound) && audible(previousSound)
        ? previousSound.index
        : (players.find(audible)?.index ?? -1);
  } else {
    setSound(activeIndex, !selected.video.muted);
  }
  $('player-grid').dataset.layout = String(count);
  $('player-wall').dataset.layout = String(count);
  for (const b of document.querySelectorAll('[data-layout-count]'))
    b.setAttribute('aria-pressed', String(Number(b.dataset.layoutCount) === count));
  for (const p of players) {
    p.tile.classList.toggle('is-active', p.index === activeIndex);
    p.tile.setAttribute('aria-current', String(p.index === activeIndex));
    if (p.hls) {
      p.hls.config.backBufferLength = count === 1 ? 20 : 6;
      p.hls.config.maxBufferLength = count === 1 ? 25 : 12;
      p.hls.config.maxBufferSize = count === 1 ? 24 * 1024 * 1024 : 12 * 1024 * 1024;
    }
    if (expanding && p.state === 'idle') p.play();
  }
  renderActive(true);
  syncCompactControls();
  showControls();
}
