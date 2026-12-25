/* ===== BookStark Offline Queue ===== */
(function() {
  'use strict';

  var DB_NAME = 'bookstark-offline-queue';
  // Upgrade the legacy DB so older tabs cannot keep opening it and replaying
  // unscoped v1 writes. Preserve those records but never assign them a new owner.
  var DB_VERSION = 2;
  async function owner() {
    const local = window.BookStarkLocal;
    if (!local) return 0;
    const id = await local.ready;
    const current = await local.active();
    return id && id === current?.member_id ? id : 0;
  }
  var STORE_NAME = 'requests';
  var db = null;

  function closeDB() {
    if (db) {
      try { db.close(); } catch (_) {}
      db = null;
    }
  }

  try {
    if (typeof BroadcastChannel === 'function') {
      var idbCloseChannel = new BroadcastChannel('bookstark-idb-close');
      idbCloseChannel.onmessage = function(ev) {
        if (ev && ev.data && (ev.data.db === DB_NAME || ev.data.db === '*')) closeDB();
      };
    }
  } catch (_) {}

  function emit(name, detail) {
    try {
      window.dispatchEvent(new CustomEvent(name, { detail: detail || {} }));
    } catch(e) {}
  }

  function openDB() {
    if (db) return Promise.resolve(db);
    return new Promise(function(resolve, reject) {
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function(e) {
        var database = e.target.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          database.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
        }
      };
      req.onsuccess = function(e) {
        db = e.target.result;
        db.onversionchange = function() { closeDB(); };
        db.onclose = function() { db = null; };
        resolve(db);
      };
      req.onerror = function(e) {
        reject(e.target.error);
      };
    });
  }

  async function addToQueue(url, method, headers, body) {
    const member = await owner();
    const target = new URL(url, location.href);
    if (!member || target.origin !== location.origin || !target.pathname.startsWith('/api/') ||
        /^\/api\/(?:admin|profile|ai|tool-|login|logout|register|api-tokens|webdav|password|offline|shares|uploads|lang|forgot-password|reset-password)/.test(target.pathname) ||
        /verify-password/.test(target.pathname) || new Headers(headers).has('Authorization')) throw Error('not-queueable');
    return openDB().then(function(database) {
      return new Promise(function(resolve, reject) {
        var tx = database.transaction(STORE_NAME, 'readwrite');
        var store = tx.objectStore(STORE_NAME);
        var record = {
          member_id: member,
          url: url,
          method: method,
          headers: {'content-type':new Headers(headers).get('content-type') || 'application/json'},
          body: body,
          timestamp: Date.now()
        };
        var req = store.add(record);
        tx.onabort = function() { reject(tx.error || Error('not-saved')); };
        tx.oncomplete = function() {
          emit('bs:offline-queue-change', { action: 'add' });
          resolve(req.result);
        };
        req.onerror = function(e) { reject(e.target.error); };
      });
    });
  }

  async function getAllFromQueue() {
    const member = await owner();
    if (!member) return [];
    return openDB().then(function(database) {
      return new Promise(function(resolve, reject) {
        var tx = database.transaction(STORE_NAME, 'readonly');
        var store = tx.objectStore(STORE_NAME);
        var req = store.getAll();
        req.onsuccess = function() { resolve(req.result.filter(r => r.member_id === member)); };
        req.onerror = function(e) { reject(e.target.error); };
      });
    });
  }

  function removeFromQueue(id) {
    return openDB().then(function(database) {
      return new Promise(function(resolve, reject) {
        var tx = database.transaction(STORE_NAME, 'readwrite');
        var store = tx.objectStore(STORE_NAME);
        var req = store.delete(id);
        tx.onabort = function() { reject(tx.error || Error('not-removed')); };
        tx.oncomplete = function() {
          emit('bs:offline-queue-change', { action: 'remove' });
          resolve();
        };
        req.onerror = function(e) { reject(e.target.error); };
      });
    });
  }

  async function clearQueue() {
    const records = await getAllFromQueue();
    await Promise.all(records.map(r => removeFromQueue(r.id)));
  }

  function replayQueue() {
    // Share this lock with the service worker so a queued write is not sent twice.
    if (navigator.locks) return navigator.locks.request('bookstark-offline-replay', replayQueueUnlocked);
    if (!replayQueue.pending) {
      replayQueue.pending = replayQueueUnlocked().finally(function() { replayQueue.pending = null; });
    }
    return replayQueue.pending;
  }

  function replayQueueUnlocked() {
    emit('bs:offline-queue-sync-start');
    return getAllFromQueue().then(function(records) {
      if (!records || records.length === 0) return { success: 0, failed: 0 };
      var success = 0;
      var failed = 0;
      var stopped = false;
      return records.reduce(function(chain, record) {
        return chain.then(function() {
          if (stopped) return;
          var opts = {
            method: record.method,
            headers: new Headers(record.headers || {}),
            credentials: 'same-origin'
          };
          if (record.body) {
            opts.body = record.body;
          }
          // The original record already exists. Do not enqueue another copy if
          // the service worker encounters a network failure during this replay.
          opts.headers.set('X-BookStark-Offline-Policy', 'reject');
          opts.headers.set('X-BookStark-Offline-Member', String(record.member_id));
          opts.redirect = 'error';
          return fetchWithCurrentCSRF(record.url, opts).then(async function(res) {
            const ack = await res.clone().json().catch(() => ({}));
            if (res.ok && res.status !== 202 && ack.code === 0 && !ack.offlineQueued) {
              return removeFromQueue(record.id).then(function() {
                success++;
                notifySWMutationSuccess(record.url, record.method);
              });
            } else if (res.status === 408 || res.status === 429 || res.status >= 500) {
              // Retry transient server/rate-limit failures later without breaking FIFO order.
              stopped = true;
              return;
            } else {
              // Keep 409/403 and ambiguous acknowledgements for their owner to resolve.
              stopped = true;
              if (res.status !== 401 && !ack.csrf_error) failed++;
            }
          }).catch(function() {
            // Network error — preserve FIFO order for next attempt.
            stopped = true;
          });
        });
      }, Promise.resolve()).then(function() {
        return { success: success, failed: failed, pending: records.length - success };
      });
    }).then(function(result) {
      emit('bs:offline-queue-sync-end', result);
      return result;
    }, function(err) {
      emit('bs:offline-queue-sync-end', { error: true });
      throw err;
    });
  }

  function getQueueCount() {
    return getAllFromQueue().then(function(records) {
      return records ? records.length : 0;
    });
  }

  function registerSync() {
    if ('serviceWorker' in navigator && 'SyncManager' in window) {
      return navigator.serviceWorker.ready.then(function(reg) {
        return reg.sync.register('offline-queue');
      }).catch(function() {
        // Sync registration failed, will retry on next SW activation
      });
    }
    return Promise.resolve();
  }

  function notifySWCacheInvalidation() {
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_API_CACHE' });
    }
  }

  function notifySWMutationSuccess(url, method) {
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'API_MUTATION_SUCCESS', url: url, method: method });
    }
  }

  function english() {
    return /^en\b/i.test(window.__currentLang || window.document?.documentElement?.lang);
  }
  function showOfflineToast(message, type, key) {
    if (!message) {
      message = window.__?.('offline.queued');
      if (!message || message === 'offline.queued') message = english() ? 'Saved locally. Will sync when online.' : '已存到本机，联网后自动同步';
    }
    if (window.BSDialog?.offlineToast) window.BSDialog.offlineToast(message, type || 'info', key || 'queued');
    else window.BSDialog?.toast?.(message, type || 'info');
  }
  function announceReplay(result) {
    var en = english(), messages = [];
    if (result.success) messages.push(en ? 'Synced ' + result.success : result.success + ' 条操作已同步');
    if (result.failed) messages.push(en ? 'Failed ' + result.failed : result.failed + ' 条同步失败');
    if (messages.length) showOfflineToast(messages.join(en ? ' · ' : '，'),
      result.failed ? 'warning' : 'success', result.failed ? 'error' : 'synced');
  }

  // Expose for SW, logout/login cleanup, and csrfFetch
  window.BSOfflineQueue = {
    addToQueue: addToQueue,
    getAllFromQueue: getAllFromQueue,
    clearQueue: clearQueue,
    closeDB: closeDB,
    replayQueue: replayQueue,
    getQueueCount: getQueueCount,
    registerSync: registerSync,
    showOfflineToast: showOfflineToast,
    notifySWCacheInvalidation: notifySWCacheInvalidation,
    notifySWMutationSuccess: notifySWMutationSuccess
  };

  // Keep UI synchronized when the Service Worker enqueues or replays mutations
  if ('serviceWorker' in navigator && navigator.serviceWorker.addEventListener) {
    navigator.serviceWorker.addEventListener('message', function(event) {
      if (!event.data || event.data.type !== 'OFFLINE_QUEUE_CHANGED') return;
      emit('bs:offline-queue-change', event.data);
    });
  }

  // Auto-replay on online event (with delay for network stabilization)
  window.addEventListener('online', function() {
    setTimeout(function() {
      replayQueue().then(announceReplay).catch(function() {});
    }, 1500);
  });

  // Replay any queued requests on page load (in case we came back online)
  openDB().catch(function() {});
  if (navigator.onLine) {
    replayQueue().then(announceReplay).catch(function() {});
  }
})();
