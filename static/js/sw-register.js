/* ===== BookStark Service Worker Registration ===== */
(function() {
  'use strict';

  var toastShown = false;
  var deferredInstallPrompt = null;

  function dispatchPWAChange() {
    window.dispatchEvent(new CustomEvent('bs:pwa-status-change'));
  }

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }

  function formatBytes(bytes) {
    bytes = Number(bytes || 0);
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  }

  function getStorageEstimate() {
    if (!navigator.storage || !navigator.storage.estimate) {
      return Promise.resolve({ usageText: '-', quotaText: '-', percent: 0 });
    }
    return navigator.storage.estimate().then(function(info) {
      var usage = info.usage || 0;
      var quota = info.quota || 0;
      return {
        usage: usage,
        quota: quota,
        usageText: formatBytes(usage),
        quotaText: quota ? formatBytes(quota) : '-',
        percent: quota ? Math.round(usage / quota * 100) : 0
      };
    });
  }

  function getStatus() {
    return Promise.all([getStorageEstimate(), getCacheDetails()]).then(function(results) {
      var storage = results[0];
      var caches = results[1];
      return {
        standalone: isStandalone(),
        installable: !!deferredInstallPrompt,
        serviceWorker: 'serviceWorker' in navigator,
        caches: 'caches' in window,
        cacheDetails: caches,
        online: navigator.onLine !== false,
        storage: storage
      };
    });
  }

  function promptInstall() {
    if (!deferredInstallPrompt) return Promise.resolve({ available: false });
    var promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    promptEvent.prompt();
    return promptEvent.userChoice.then(function(choice) {
      dispatchPWAChange();
      return choice;
    }).catch(function(err) {
      dispatchPWAChange();
      throw err;
    });
  }

  function cacheModuleName(key) {
    if (key.indexOf('bookstark-static') === 0) return 'static';
    if (key.indexOf('bookstark-dynamic') === 0 || key.indexOf('bookstark-tools') === 0) return 'dynamic';
    return 'other';
  }

  function broadcastCloseDB(dbName) {
    try {
      if (typeof BroadcastChannel === 'function') {
        var ch = new BroadcastChannel('bookstark-idb-close');
        ch.postMessage({ db: dbName });
        ch.close();
      }
    } catch (_) {}
  }

  function deleteIndexedDB(dbName) {
    return new Promise(function(resolve) {
      if (typeof indexedDB === 'undefined') { resolve(true); return; }
      broadcastCloseDB(dbName);
      var attempts = 0;
      function run() {
        attempts++;
        var settled = false;
        var timer = setTimeout(function() {
          if (!settled) { settled = true; resolve(false); }
        }, 1500);
        function done(ok) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(ok);
        }
        try {
          var req = indexedDB.deleteDatabase(dbName);
          req.onsuccess = function() { done(true); };
          req.onerror = function() { done(false); };
          req.onblocked = function() {
            if (attempts < 2) {
              clearTimeout(timer);
              settled = true;
              broadcastCloseDB(dbName);
              setTimeout(run, 250);
            } else {
              done(false);
            }
          };
        } catch (_) {
          done(false);
        }
      }
      run();
    });
  }

  function clearToolOfflineDB(options) {
    var preserveQueue = !!(options && options.preserveQueue);
    if (!preserveQueue) {
      return deleteIndexedDB('bookstark-tool-offline-v1');
    }
    return new Promise(function(resolve) {
      if (typeof indexedDB === 'undefined') { resolve(); return; }
      try {
        var req = indexedDB.open('bookstark-tool-offline-v1', 1);
        req.onupgradeneeded = function(e) {
          var db = e.target.result;
          ['lists', 'runtimes', 'resources'].forEach(function(name) {
            if (!db.objectStoreNames.contains(name)) {
              db.createObjectStore(name, { keyPath: name === 'lists' ? 'workspace' : 'key' });
            }
          });
          if (!db.objectStoreNames.contains('queue')) {
            db.createObjectStore('queue', { keyPath: 'seq', autoIncrement: true });
          }
        };
        req.onsuccess = function(e) {
          var db = e.target.result;
          var targets = ['lists', 'runtimes', 'resources'].filter(function(name) {
            return db.objectStoreNames.contains(name);
          });
          if (!targets.length) { db.close(); resolve(); return; }
          try {
            var tx = db.transaction(targets, 'readwrite');
            targets.forEach(function(name) { tx.objectStore(name).clear(); });
            tx.oncomplete = tx.onerror = tx.onabort = function() { db.close(); resolve(); };
          } catch (_) {
            db.close();
            resolve();
          }
        };
        req.onerror = req.onblocked = function() { resolve(); };
      } catch (_) {
        resolve();
      }
    });
  }

  function clearOfflineQueueData() {
    var tasks = [];
    if (window.BSOfflineQueue && window.BSOfflineQueue.clearQueue) {
      tasks.push(window.BSOfflineQueue.clearQueue().catch(function() {}));
    }
    if (window.BSOfflineQueue && window.BSOfflineQueue.closeDB) {
      try { window.BSOfflineQueue.closeDB(); } catch (_) {}
    }
    return Promise.all(tasks).then(function() {
      return deleteIndexedDB('bookstark-offline-queue');
    });
  }

  function clearLocalSessionStorage() {
    try {
      if (!window.localStorage) return;
      for (var i = localStorage.length - 1; i >= 0; i--) {
        var k = localStorage.key(i);
        if (!k) continue;
        if (k.indexOf('bookstark_draft_') === 0 || k.indexOf('bookstark:blog-password:v1:') === 0) {
          localStorage.removeItem(k);
        }
      }
    } catch (_) {}
  }

  function postSWMessageWithAck(message, timeoutMs) {
    return new Promise(function(resolve) {
      try {
        if (!navigator.serviceWorker || !navigator.serviceWorker.controller) {
          resolve(false);
          return;
        }
        var settled = false;
        var timer = setTimeout(function() {
          if (!settled) { settled = true; resolve(false); }
        }, timeoutMs || 1500);
        if (typeof MessageChannel !== 'undefined') {
          var ch = new MessageChannel();
          ch.port1.onmessage = function() {
            if (!settled) { settled = true; clearTimeout(timer); resolve(true); }
          };
          navigator.serviceWorker.controller.postMessage(message, [ch.port2]);
        } else {
          navigator.serviceWorker.controller.postMessage(message);
          settled = true;
          clearTimeout(timer);
          resolve(true);
        }
      } catch (_) {
        resolve(false);
      }
    });
  }

  function getCacheDetails() {
    if (!('caches' in window)) return Promise.resolve([]);
    return caches.keys().then(function(keys) {
      return Promise.all(keys.map(function(key) {
        return caches.open(key).then(function(cache) {
          return cache.keys().then(function(reqs) {
            return {
              key: key,
              module: cacheModuleName(key),
              count: reqs.length
            };
          });
        }).catch(function() {
          return { key: key, module: cacheModuleName(key), count: 0 };
        });
      }));
    });
  }

  function clearCaches(scope) {
    if (!('caches' in window)) return Promise.resolve(0);
    scope = scope || 'all';
    return caches.keys().then(function(keys) {
      var filtered = keys.filter(function(key) {
        if (scope === 'all') return true;
        return cacheModuleName(key) === scope;
      });
      return Promise.all(filtered.map(function(key) { return caches.delete(key); })).then(function(results) {
        var count = results.filter(Boolean).length;
        // Preserve unsynced tool queue items when clearing dynamic caches; full clear deletes all.
        var extra = scope === 'all'
          ? clearToolOfflineDB({ preserveQueue: false })
          : (scope === 'dynamic' ? clearToolOfflineDB({ preserveQueue: true }) : Promise.resolve());
        return extra.then(function() {
          dispatchPWAChange();
          return count;
        });
      });
    });
  }

  function isCachedPageRequest(request) {
    var accept = request.headers && request.headers.get ? (request.headers.get('accept') || '') : '';
    if (request.mode === 'navigate' || request.destination === 'document' || accept.indexOf('text/html') !== -1) {
      return true;
    }
    try {
      var p = new URL(request.url).pathname;
      return p.indexOf('/api/') !== 0 && p.indexOf('/__') !== 0 && p.indexOf('/static/') !== 0;
    } catch (_) {
      return false;
    }
  }

  function clearPageCache() {
    var options = arguments[0] || {};
    var includeTools = options.includeTools === true;
    var clearLangBundle = options.clearLangBundle === true;
    if (!('caches' in window)) return Promise.resolve(0);
    return caches.keys().then(function(keys) {
      var dynamicKeys = keys.filter(function(key) {
        return cacheModuleName(key) === 'dynamic';
      });
      var tasks = [
        Promise.all(dynamicKeys.map(function(key) {
          if (key.indexOf('bookstark-tools') === 0) {
            if (!includeTools) return Promise.resolve(0);
            return caches.delete(key).then(function(ok) { return ok ? 1 : 0; });
          }
          return caches.open(key).then(function(cache) {
            return cache.keys().then(function(requests) {
              var toDelete = requests.filter(function(req) {
                if (isCachedPageRequest(req)) return true;
                if (clearLangBundle) {
                  try { return new URL(req.url).pathname === '/api/lang/bundle'; } catch (_) {}
                }
                return false;
              });
              return Promise.all(toDelete.map(function(request) {
                return cache.delete(request);
              })).then(function(results) {
                return results.filter(Boolean).length;
              });
            });
          });
        }))
      ];
      if (includeTools) {
        tasks.push(clearToolOfflineDB({ preserveQueue: false }));
      }
      return Promise.all(tasks).then(function(parts) {
        return parts[0].reduce(function(total, count) { return total + count; }, 0);
      });
    });
  }

  function clearDirectApiCache() {
    if (!('caches' in window)) return Promise.resolve();
    return caches.keys().then(function(keys) {
      var dynamicKeys = keys.filter(function(key) { return key.indexOf('bookstark-dynamic') === 0; });
      return Promise.all(dynamicKeys.map(function(key) {
        return caches.open(key).then(function(cache) {
          return cache.keys().then(function(requests) {
            return Promise.all(requests.map(function(req) {
              try {
                var p = new URL(req.url).pathname;
                if (p.indexOf('/api/') === 0 || p === '/__bookstark_api_cache_meta__') {
                  return cache.delete(req);
                }
              } catch (_) {}
            }));
          });
        });
      }));
    }).catch(function() {});
  }

  function clearSessionCache() {
    clearLocalSessionStorage();
    return Promise.all([
      postSWMessageWithAck({ type: 'CLEAR_API_CACHE', scope: 'session', includeTools: true }, 1500),
      clearDirectApiCache(),
      clearPageCache({ includeTools: true }),
      clearOfflineQueueData(),
      deleteIndexedDB('bookstark-editor-drafts'),
      deleteIndexedDB('bookstark-offline-vault')
    ]).catch(function() {});
  }

  window.BookStarkPWA = {
    getStatus: getStatus,
    promptInstall: promptInstall,
    clearCaches: clearCaches,
    clearPageCache: clearPageCache,
    clearSessionCache: clearSessionCache,
    getCacheDetails: getCacheDetails,
    isStandalone: isStandalone
  };

  window.addEventListener('beforeinstallprompt', function(event) {
    event.preventDefault();
    deferredInstallPrompt = event;
    dispatchPWAChange();
  });

  window.addEventListener('appinstalled', function() {
    deferredInstallPrompt = null;
    dispatchPWAChange();
    if (typeof BSDialog !== 'undefined' && BSDialog.toast) {
      BSDialog.toast('已安装到设备', 'success', 3000);
    }
  });

  if (!('serviceWorker' in navigator)) return;

  function registerAfterLoad() {
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(function(reg) {
    // register already performs an update check; do not immediately repeat it.
    reg.addEventListener('updatefound', function() {
      var newWorker = reg.installing;
      newWorker.addEventListener('statechange', function() {
        if (newWorker.state === 'activated' && navigator.serviceWorker.controller) {
          showUpdateToast();
        }
      });
    });
  }).catch(function(err) {
    console.warn('SW registration failed:', err);
  });
  }
  function scheduleRegistration() {
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(registerAfterLoad, { timeout: 2000 });
    } else {
      window.setTimeout(registerAfterLoad, 1000);
    }
  }
  // Do not wait for window.load: a stalled decorative image/media request can
  // otherwise prevent registration indefinitely even after the UI is usable.
  if (document.readyState !== 'loading') scheduleRegistration();
  else document.addEventListener('DOMContentLoaded', scheduleRegistration, { once: true });

  // Also detect controller change (e.g. after skipWaiting)
  var refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', function() {
    if (refreshing) return;
    refreshing = true;
    showUpdateToast();
  });

  function showUpdateToast() {
    if (toastShown) return;
    toastShown = true;
    if (typeof BSDialog !== 'undefined' && BSDialog.toast) {
      var ver = window.BS_VERSION || '';
      var msg = ver ? '新版本 ' + ver + ' 已就绪' : '新版本已就绪';
      BSDialog.toast(msg, 'info', 5000);
    }
  }

  // Listen for pre-cache result from service worker
  navigator.serviceWorker.addEventListener('message', function(event) {
    if (event.data && event.data.type === 'PRECACHE_RESULT') {
      var d = event.data.data;
      if (d && typeof BSDialog !== 'undefined' && BSDialog.toast) {
        var pct = d.total > 0 ? Math.round(d.ok / d.total * 100) : 0;
        var msg = '预缓存 ' + d.total + ' 个资源，成功 ' + d.ok +
                  ' 个，复用 ' + (d.reused || 0) + ' 个，失败 ' + d.fail + ' 个（' + pct + '%）';
        BSDialog.toast(msg, d.fail > 0 ? 'warning' : 'success', 6000);
      }
    }
  });
})();
