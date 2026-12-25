/* ===== BookStark Offline Status Center ===== */
(function() {
  'use strict';

  var state = { items: [], unavailable: true, count: 0, syncing: false, records: [], online: navigator.onLine !== false, probing: false };
  var refreshId = 0, refreshTimer, bound;
  var manual = false;
  var offlineToastShown = false, cachedToastShown = false;
  var localQueued = new Set();
  var views = [];

  function notice(zh, en, type, key) {
    var lang = window.__currentLang || document.documentElement?.lang;
    var message = /^en\b/i.test(lang) ? en : zh;
    if (window.BSDialog?.offlineToast) window.BSDialog.offlineToast(message, type, key);
    else window.BSDialog?.toast?.(message, type);
  }

  // A request can fail while the browser still reports an active connection.
  // Announce cached content only when the page actually rendered its local copy.
  function cached() {
    if (navigator.onLine === false || cachedToastShown) return;
    cachedToastShown = true;
    notice('正在使用本机内容', 'Showing local content', 'info', 'offline');
  }
  function saved(resource, retry) {
    if (navigator.onLine !== false && !retry) return false;
    localQueued.add(resource);
    notice('已存到本机，联网后自动同步', 'Saved locally. Will sync when online.', 'info', 'queued');
    return true;
  }
  function synced(resource) {
    if (localQueued.delete(resource) && !localQueued.size && !manual) {
      notice('更改已同步', 'Changes synced', 'success', 'synced');
    }
  }

  function statusPanelHTML(withClose) {
    return '' +
      '<div class="offline-status-head">' +
      '  <div class="offline-status-title"><i class="fa-solid fa-cloud"></i><span>同步状态</span></div>' +
      (withClose ? '  <button type="button" class="offline-status-close" data-offline-action="close" aria-label="关闭"><i class="fa-solid fa-xmark"></i></button>' : '') +
      '</div>' +
      '<div class="offline-status-body">' +
      '  <div class="offline-status-row"><span>网络</span><span class="offline-status-value" data-offline-field="network">-</span></div>' +
      '  <div class="offline-status-row"><span>离线队列</span><span class="offline-status-value" data-offline-field="queueCount">0</span></div>' +
      '  <div class="offline-status-row"><span>状态</span><span class="offline-status-value" data-offline-field="syncState">-</span></div>' +
      '  <div class="offline-status-section">' +
      '    <div class="offline-status-row"><span>安装状态</span><span class="offline-status-value" data-offline-field="installState">-</span></div>' +
      '    <div class="offline-status-row"><span>缓存占用</span><span class="offline-status-value" data-offline-field="cacheUsage">-</span></div>' +
      '    <div class="offline-cache-list" data-offline-field="cacheList"></div>' +
      '  </div>' +
      '  <div class="offline-queue-list" data-offline-field="queueList"></div>' +
      '  <div class="offline-status-actions">' +
      '    <button type="button" class="offline-status-btn" data-offline-action="install" style="display:none">安装应用</button>' +
      '    <button type="button" class="offline-status-btn" data-offline-action="clearDynamic">清理页面缓存</button>' +
      '    <button type="button" class="offline-status-btn" data-offline-action="clearAll">清理页面和工具缓存</button>' +
      '    <button type="button" class="offline-status-btn" data-offline-action="refresh">刷新</button>' +
      '    <button type="button" class="offline-status-btn primary" data-offline-action="replay">立即同步</button>' +
      '  </div>' +
      '</div>';
  }

  function bindView(root) {
    if (!root || root.__offlineStatusBound) return;
    root.__offlineStatusBound = true;
    views.push(root);
    var closeBtn = root.querySelector('[data-offline-action="close"]');
    if (closeBtn) closeBtn.addEventListener('click', close);
    var refreshBtn = root.querySelector('[data-offline-action="refresh"]');
    if (refreshBtn) refreshBtn.addEventListener('click', refreshWithProbe);
    var replayBtn = root.querySelector('[data-offline-action="replay"]');
    if (replayBtn) replayBtn.addEventListener('click', replay);
    var installBtn = root.querySelector('[data-offline-action="install"]');
    if (installBtn) installBtn.addEventListener('click', promptInstall);
    var clearDynamicBtn = root.querySelector('[data-offline-action="clearDynamic"]');
    if (clearDynamicBtn) clearDynamicBtn.addEventListener('click', function() { clearCache('dynamic'); });
    var clearAllBtn = root.querySelector('[data-offline-action="clearAll"]');
    if (clearAllBtn) clearAllBtn.addEventListener('click', function() { clearCache('all'); });
  }

  function findField(root, name) {
    return root ? root.querySelector('[data-offline-field="' + name + '"]') : null;
  }

  function forEachView(fn) {
    views = views.filter(function(root) { return root && document.documentElement.contains(root); });
    views.forEach(fn);
  }

  function setActionDisabled(action, disabled) {
    forEachView(function(root) {
      var btn = root.querySelector('[data-offline-action="' + action + '"]');
      if (btn) btn.disabled = !!disabled;
    });
  }

  function close() {
    var panel = document.getElementById('offlineStatusPanel');
    if (panel) panel.classList.remove('active');
  }

  function clearStatus(locked) {
    state.count = 0;
    state.records = [];
    state.notes = null;
    state.items = [];
    state.locked = locked;
    state.unavailable = !locked;
    render();
  }

  function countOK(n) { return Number.isSafeInteger(n) && n >= 0; }
  function same(owner, value) {
    return owner && value?.member_id === owner.member_id && value.epoch === owner.epoch;
  }
  function validResource(owner, name, value) {
    return same(owner, value) && value.resource === name && countOK(value.pending) &&
      countOK(value.blocked) && value.blocked <= value.pending && typeof value.prepared === 'boolean' &&
      ['idle','syncing','synced','offline','retry','auth','error','conflict'].includes(value.status);
  }
  function itemsExpected() {
    // Non-home pages run the status script before the deferred adapters. A
    // missing asset on a new page is not evidence of an empty resource queue.
    return !!(window.BookStarkOfflineItems || window.BookStarkResourceStore ||
      document.querySelector('script[src*="/static/js/offline-items-prepare.js"]'));
  }
  async function refresh(options) {
    clearTimeout(refreshTimer);
    var id = ++refreshId;
    var local = window.BookStarkLocal;
    try {
      var member = local && await local.ready;
      var owner = local && await local.active();
      if (id !== refreshId) return;
      if (local && (!member || owner?.member_id !== member || !owner.epoch || (bound && !same(bound, owner)))) {
        clearStatus(true);
        return;
      }
      if (local) bound = {member_id:member, epoch:owner.epoch};
      var includeItems = !!local && itemsExpected();
      // Summary reads count outboxes without displaying private text or URLs.
      var results = await Promise.allSettled([
        window.BSOfflineQueue?.getAllFromQueue?.() || [],
        local ? local.read(true) : null,
        includeItems ? window.BookStarkOfflineItems?.summary?.() : null
      ]);
      var current = local && await local.active();
      if (id !== refreshId) return;
      var queue = results[0].value, notes = results[1].value, summary = results[2].value;
      if (local && (!same(bound, current) || results.some(function(r) { return r.reason?.message === 'account-changed'; }) ||
          notes === null || (notes && notes.member_id !== member) || (summary && !same(bound, summary)))) {
        clearStatus(true);
        return;
      }
      state.locked = false;
      state.unavailable = !Array.isArray(queue) || (!!local && !countOK(notes?.pending));
      // Discard bodies and headers rather than retaining general queue payloads in UI state.
      state.records = Array.isArray(queue) ? queue.filter(function(r) { return member && r.member_id === member; })
        .map(function(r) { return {method:r.method, url:r.url, timestamp:r.timestamp}; }) : [];
      state.notes = countOK(notes?.pending) ? notes : null;
      state.count = state.records.length + (state.notes?.pending || 0);
      state.items = [];
      if (includeItems) ['tasks','bookmarks'].forEach(function(name) {
        var item = summary?.[name];
        if (!validResource(bound, name, item)) { state.unavailable = true; return; }
        state.items.push(item);
        state.count += item.pending; // blocked is already included
      });
      render();
    } catch (error) {
      if (id !== refreshId) return;
      clearStatus(error?.message === 'account-changed');
    }
    return options?.probe ? probeConnectivity() : state.online !== false;
  }
  function scheduleRefresh() {
    if (!views.length || manual) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(function() { refresh(); }, 30);
  }
  function refreshWithProbe() {
    renderPWA();
    return refresh({ probe: true });
  }

  function itemStatus(name) {
    return state.items.some(function(row) { return row.status === name; });
  }
  function needsAuth() { return state.notes?.auth || itemStatus('auth'); }
  function conflict() {
    return state.localState === 'conflict' || state.items.some(function(r) { return r.blocked > 0; });
  }
  function incomplete() {
    return (state.notes && !state.notes.disabled && !state.notes.prepared) ||
      state.items.some(function(r) { return !r.prepared; });
  }
  function failedSync() {
    return ['retry','error'].includes(state.localState) || itemStatus('retry') || itemStatus('error') || itemStatus('offline');
  }

  async function replay() {
    if (state.syncing || manual || state.locked || !state.online) return;
    manual = true;
    render();
    var failed = false;
    try {
      if (window.BookStarkLocal && !same(bound, await window.BookStarkLocal.active())) {
        clearStatus(true);
        return;
      }
      var results = await Promise.allSettled([
        window.BSOfflineQueue?.replayQueue(), window.BookStarkLocal?.sync(), window.BookStarkOfflineItems?.sync()
      ]);
      failed = results.some(function(r) {
        return r.status === 'rejected' || ['retry','error','auth','offline','conflict'].includes(r.value?.state) ||
          r.value?.failed || r.value?.pending;
      });
    } catch (_) {
      failed = true;
    } finally {
      await refresh();
      manual = false;
      render();
    }
    var warning = failed || state.count || state.unavailable || state.locked || needsAuth() ||
      state.online === false || conflict() || failedSync() || incomplete();
    var msg = state.locked ? ['已锁定', 'Locked'] : needsAuth() ? ['请登录原账号后同步', 'Sign back in to sync.'] :
      conflict() ? ['仍有更改需要核对', 'Some changes need review.'] : state.count ? ['仍有更改待同步', 'Some changes are still pending.'] :
      !state.unavailable && !failedSync() && incomplete() ? ['部分本机内容尚未准备完成', 'Some local content is not ready.'] :
      warning ? ['暂时无法确认同步结果', 'Could not confirm sync.'] : ['同步完成', 'Sync complete'];
    notice(msg[0], msg[1], warning ? 'warning' : 'success', warning ? 'error' : 'synced');
  }

  function setText(node, text) {
    if (node && node.textContent !== text) node.textContent = text;
  }
  function render() {
    var online = state.online !== false;

    forEachView(function(root) {
      var network = findField(root, 'network');
      var count = findField(root, 'queueCount');
      var syncState = findField(root, 'syncState');
      var replayBtn = root.querySelector('[data-offline-action="replay"]');
      var list = findField(root, 'queueList');
      setText(network, state.probing ? '检测中' : (online ? '在线' : '离线'));
      var busy = state.syncing || manual || state.localState === 'syncing' || itemStatus('syncing');
      setText(count, state.locked ? '-' : state.unavailable ?
        (state.count ? '至少 ' + state.count + ' 条' : '未知') : state.count + ' 条');
      setText(syncState, state.locked ? '已锁定' : needsAuth() ? '请重新登录原账号' :
        state.unavailable ? '部分同步状态未知' : busy ? '同步中' : conflict() ? '需要核对' : state.count ? '待同步' :
        !online || itemStatus('offline') ? '离线' : failedSync() ? '连接失败，稍后重试' :
        incomplete() ? '部分本机内容尚未准备完成' : state.notes?.disabled ? '本机速记已关闭' : '已同步');
      if (replayBtn) replayBtn.disabled = busy || !online || state.locked ||
        ((!state.notes || state.notes.disabled) && !state.items.length && !state.count);
      if (list) renderList(list);
    });
  }

  function setOnline(online) {
    online = !!online;
    if (state.online === online && !state.probing) return;
    state.online = online;
    state.probing = false;
    render();
  }

  function probeConnectivity() {
    if (state.probing) return Promise.resolve(state.online !== false);
    if (navigator.onLine === false) {
      setOnline(false);
      return Promise.resolve(false);
    }
    state.probing = true;
    render();
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timeout = setTimeout(function() {
      if (controller) controller.abort();
    }, 3500);
    return fetch('/api/lang/bundle?__online_probe=' + Date.now(), {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      signal: controller ? controller.signal : undefined,
      headers: { 'X-BookStark-Online-Probe': '1' }
    }).then(function(response) {
      clearTimeout(timeout);
      if (!response || !response.ok || response.headers.get('X-From-Cache') === 'true' || response.headers.get('X-Cache-Stale') === 'true' || response.headers.get('X-Offline-Queued') === 'true') {
        setOnline(false);
        return false;
      }
      setOnline(true);
      return true;
    }).catch(function() {
      clearTimeout(timeout);
      setOnline(false);
      return false;
    });
  }

  function renderPWA() {
    if (!views.length) return;
    if (!window.BookStarkPWA) {
      forEachView(function(root) {
        var installState = findField(root, 'installState');
        var cacheUsage = findField(root, 'cacheUsage');
        var installBtn = root.querySelector('[data-offline-action="install"]');
        var clearBtn = root.querySelector('[data-offline-action="clearAll"]');
        var clearDynamicBtn = root.querySelector('[data-offline-action="clearDynamic"]');
        var cacheList = findField(root, 'cacheList');
        if (installState) installState.textContent = '浏览器不支持';
        if (cacheUsage) cacheUsage.textContent = '-';
        if (installBtn) installBtn.style.display = 'none';
        if (clearBtn) clearBtn.disabled = true;
        if (clearDynamicBtn) clearDynamicBtn.disabled = true;
        if (cacheList) cacheList.innerHTML = '';
      });
      return;
    }
    BookStarkPWA.getStatus().then(function(status) {
      forEachView(function(root) {
        var installState = findField(root, 'installState');
        var cacheUsage = findField(root, 'cacheUsage');
        var installBtn = root.querySelector('[data-offline-action="install"]');
        var clearBtn = root.querySelector('[data-offline-action="clearAll"]');
        var clearDynamicBtn = root.querySelector('[data-offline-action="clearDynamic"]');
        var cacheList = findField(root, 'cacheList');
        if (installState) {
          installState.textContent = status.standalone ? '已安装' : (status.installable ? '可安装' : '浏览器中');
        }
        if (cacheUsage) {
          var storage = status.storage || {};
          cacheUsage.textContent = storage.quota ? storage.usageText + ' / ' + storage.quotaText + ' (' + storage.percent + '%)' : storage.usageText;
        }
        if (installBtn) installBtn.style.display = status.installable && !status.standalone ? '' : 'none';
        if (clearBtn) clearBtn.disabled = !status.caches;
        if (clearDynamicBtn) clearDynamicBtn.disabled = !status.caches;
        if (cacheList) cacheList.innerHTML = renderCacheDetails(status.cacheDetails || []);
      });
    });
  }

  function renderCacheDetails(details) {
    if (!details.length) return '<div class="offline-cache-empty">暂无浏览器缓存</div>';
    var modules = { static: { label: '静态资源', count: 0 }, dynamic: { label: '页面/API', count: 0 }, other: { label: '其他', count: 0 } };
    details.forEach(function(item) {
      var key = modules[item.module] ? item.module : 'other';
      modules[key].count += item.count || 0;
    });
    return Object.keys(modules).map(function(key) {
      return '<div class="offline-cache-row"><span>' + modules[key].label + '</span><span>' + modules[key].count + ' 项</span></div>';
    }).join('');
  }

  function promptInstall() {
    if (!window.BookStarkPWA) return;
    BookStarkPWA.promptInstall().then(function(result) {
      if (!result || result.available === false) {
        if (window.BSDialog && BSDialog.toast) BSDialog.toast('当前浏览器暂未提供安装入口', 'info');
      }
      renderPWA();
    });
  }

  function clearCache(scope) {
    if (!window.BookStarkPWA) return;
    var action = scope === 'dynamic' ? 'clearDynamic' : 'clearAll';
    setActionDisabled(action, true);
    BookStarkPWA.clearCaches(scope).then(function(count) {
      if (window.BSDialog && BSDialog.toast) BSDialog.toast('已清理 ' + count + ' 个缓存', 'success');
      return renderPWA();
    }).catch(function() {
      if (window.BSDialog && BSDialog.toast) BSDialog.toast('缓存清理失败', 'error');
    }).finally(function() {
      setActionDisabled(action, false);
    });
  }

  function renderList(list) {
    var lines = [];
    if (state.locked) lines.push('已锁定');
    else {
      if (state.unavailable) lines.push('部分待同步操作暂时无法读取');
      if (state.notes?.pending) lines.push('私人速记 · ' + state.notes.pending + ' 条待同步');
      state.items.forEach(function(r) {
        if (!r.pending) return;
        lines.push((r.resource === 'tasks' ? '待办' : '书签') + ' · ' + r.pending + ' 条待同步' +
          (r.blocked ? '，其中 ' + r.blocked + ' 条需要核对' : ''));
      });
      if (!lines.length && !state.records.length) lines.push('没有待同步操作');
    }
    var html = lines.map(function(text) {
      return '<div class="offline-queue-item"><span class="offline-queue-url">' + text + '</span></div>';
    }).join('') + state.records.slice(0, 20).map(function(record) {
      var path = '';
      try { path = new URL(record.url, window.location.origin).pathname; } catch(e) {}
      return '<div class="offline-queue-item">' +
        '<div><span class="offline-queue-method">' + escHtml(record.method || 'POST') + '</span><span class="offline-queue-url">' + escHtml(path) + '</span></div>' +
        (record.timestamp ? '<div class="offline-queue-time">' + new Date(record.timestamp).toLocaleString() + '</div>' : '') +
      '</div>';
    }).join('');
    if (list.__offlineHTML !== html) { list.innerHTML = html; list.__offlineHTML = html; }
  }

  function announceOffline() {
    if (offlineToastShown || navigator.onLine !== false) return;
    offlineToastShown = true;
    notice('网络已断开，可继续使用本机内容', 'Offline. Local content is still available.', 'info', 'offline');
  }

  window.addEventListener('online', function() {
    if (navigator.onLine === false) return;
    state.online = true;
    if (offlineToastShown) notice('网络已恢复', 'Back online', 'success', 'online');
    offlineToastShown = cachedToastShown = false;
    if (views.length) setTimeout(function() { refreshWithProbe(); }, 500);
  });
  window.addEventListener('offline', function() {
    if (navigator.onLine !== false) return;
    state.online = false;
    state.probing = false;
    announceOffline();
    if (views.length) refresh({ probe: false });
  });
  window.addEventListener('bs:local-change', function(event) {
    state.localState = event.detail?.state;
    if (state.localState === 'synced') synced('notes');
    if (state.localState === 'locked') {
      localQueued.clear();
      clearTimeout(refreshTimer);
      refreshId++;
      clearStatus(true);
    } else scheduleRefresh();
  });
  window.addEventListener('bs:offline-items-change', scheduleRefresh);
  window.addEventListener('bs:pwa-status-change', renderPWA);
  function resume() {
    if (!views.length) return;
    // BFCache or unsupported BroadcastChannel: hide the previous snapshot
    // until this tab has verified that the same local login is still active.
    refreshId++;
    clearStatus(true);
    scheduleRefresh();
  }
  window.addEventListener('pageshow', function(e) { if (e.persisted) resume(); });
  document.addEventListener('visibilitychange', function() {
    if (document.visibilityState === 'visible') resume();
  });
  window.addEventListener('bs:offline-queue-change', scheduleRefresh);
  window.addEventListener('bs:offline-queue-sync-start', function() { state.syncing = true; render(); });
  window.addEventListener('bs:offline-queue-sync-end', function() { state.syncing = false; scheduleRefresh(); });

  document.addEventListener('DOMContentLoaded', function() {
    announceOffline();
    scheduleRefresh();
  });

  window.BookStarkOfflineStatus = {
    cached: cached,
    encrypted: function() {
      notice('已从本机加密缓存打开', 'Opened from encrypted cache', 'info', 'offline');
    },
    unavailable: function(zh, en) {
      notice(zh, en, 'warning', 'unavailable');
    },
    saved: saved,
    synced: synced,
    refresh: refresh,
    probe: refreshWithProbe,
    open: function() {
      refreshWithProbe();
    },
    mount: function(target) {
      var container = typeof target === 'string' ? document.getElementById(target) : target;
      if (!container) return null;
      var panel = container.querySelector('.offline-status-popover');
      if (!panel) {
        panel = document.createElement('div');
        panel.className = 'offline-status-popover active';
        panel.innerHTML = statusPanelHTML(false);
        container.appendChild(panel);
      }
      bindView(panel);
      renderPWA();
      refresh({ probe: false });
      return panel;
    }
  };
})();
