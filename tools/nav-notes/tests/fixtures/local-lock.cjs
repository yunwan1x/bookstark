'use strict';

// Models only the Web Locks FIFO / exclusivity contract. The independent
// browser check exercises the native API; this fixture controls ordering.
const managers = new WeakMap();
function lockFor(storage) {
  if (managers.has(storage)) return managers.get(storage);
  const waits = new Map();
  const manager = {
    request(name,options,callback) {
      if (typeof options === 'function') { callback=options; options={}; }
      const before = waits.get(name) ?? Promise.resolve();
      const run = before.then(() => {
        if (options.signal?.aborted) throw new DOMException('cancelled','AbortError');
        return callback({name,mode:'exclusive'});
      });
      waits.set(name,run.catch(() => {}));
      return run;
    },
  };
  managers.set(storage,manager);
  return manager;
}
module.exports = {lockFor};
