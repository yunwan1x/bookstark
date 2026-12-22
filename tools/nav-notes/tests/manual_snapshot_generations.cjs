'use strict';
// node --experimental-vm-modules --test tools/nav-notes/tests/manual_snapshot_generations.cjs
// NAV_PACKAGE may point at an extracted release. Two VMs simulate independent pages.
const assert = require('node:assert/strict');
const test = require('node:test');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const web = path.resolve(process.env.NAV_PACKAGE || path.join(__dirname, '../web'));
const latest = 'backups/nav-notes-snapshot.json';
const previous = 'backups/nav-notes-previous.json';
const identity = 'attachment://' + 'a'.repeat(64);
const filePath = /^backups\/nav-notes-manual-v\d+-[a-f0-9]{32}\.json$/;
const plain = (version) => ({ schema: 1, envs: [{ id: 'public', name: '公网' }], defaultEnv: 'public',
  links: [{ id: 'guide', title: '测试手册', defaultUrl: 'https://example.invalid/guide' }],
  notes: [{ id: 'note', content: '合成正文 ' + version + '\n![合成图](' + identity + ')', linkId: 'guide' }],
  trash: [{ id: 'old', kind: 'links', item: { id: 'old-link', title: '旧测试项' } }],
});
const wire = (version) => Buffer.from(JSON.stringify({ ...plain(version), snapshotTime: version * 1000 }));
const clone = structuredClone;
const error = (message) => Error(message);
const defer = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};
function host({ legacy = true, records = true } = {}) {
  const files = new Map(legacy ? [[latest, wire(2)], [previous, wire(1)]] : []);
  const log = [];
  const faults = {};
  const automatic=require('./fixtures/automatic-index.cjs')();
  let row = null;
  const matches = (predicate, name) => typeof predicate === 'function' ? predicate(name) : predicate === name;
  const ports = (page) => {
    const fs = {
      async read(name) {
        log.push([page, 'read', name]);
        if (matches(faults.read, name)) { delete faults.read; throw error('temporary read error'); }
        if (!files.has(name)) throw error('not_found');
        const body = Uint8Array.from(files.get(name));
        if (matches(faults.truncate, name)) { delete faults.truncate; return body.slice(0, -5); }
        return body.buffer;
      },
      async write(name, value) {
        log.push([page, 'write', name]);
        const gate = faults.writeGate;
        if (gate?.page === page && filePath.test(name)) { gate.started.resolve(); await gate.resume.promise; }
        if (matches(faults.beforeWrite, name)) { delete faults.beforeWrite; throw error('write unavailable'); }
        files.set(name, Buffer.from(value));
        if (matches(faults.afterWrite, name)) { delete faults.afterWrite; throw error('lost file response'); }
        if (matches(faults.queued, name)) { delete faults.queued; return { offlineQueued: true }; }
      },
      async copy(src,dest) {if(!files.has(src))throw error('not_found');if(files.has(dest))throw error('already_exists');const v=Buffer.from(files.get(src));files.set(dest,v);return {path:dest,is_directory:false,size:v.length};},
      async list(name) {
        assert(name==='backups'||/^backups\/auto-v2-[0-9a-f]{32}$/.test(name)); log.push([page, 'list']);
        if (faults.list) throw error('listing unavailable');
        return [...files.keys()].filter(p=>p.startsWith(name+'/')&&!p.slice(name.length+1).includes('/')).map((p) => ({ path: p, is_directory: false }));
      },
      async remove(name) {
        log.push([page, 'remove', name]);
        if (faults.remove) throw error('cleanup unavailable');
        files.delete(name);
      },
    };
    const index = {
      async get(bucket, id) {
        assert.equal(bucket, 'snapshots'); assert.equal(id, 'manual');
        log.push([page, 'get index', row?.version || 0]);
        if (faults.get) throw error('index unavailable');
        return clone(row);
      },
      async snapshot(bucket) {
        assert.equal(bucket, 'snapshots');
        log.push([page, 'cached index']);
        return { rows: row ? [clone(row)] : [], offline: true };
      },
      async batch(patch, options) {
        assert.equal(patch.length, 1);
        assert.equal(options.onlineOnly, true);
        const next = patch[0];
        assert.equal(next.bucket, 'snapshots'); assert.equal(next.id, 'manual');
        assert.equal(files.has(next.value.latest), true);
        log.push([page, 'CAS', next.version]);
        if (faults.indexBefore) { delete faults.indexBefore; throw error('index write unavailable'); }
        if ((row?.version || 0) !== next.version) throw error('record_conflict');
        row = { ...clone(next), version: next.version + 1 };
        if (faults.indexAfter) {
          delete faults.indexAfter;
          if (faults.alsoOffline) faults.get = true;
          throw error('lost index acknowledgement');
        }
        // The production host acknowledges version/key, not the CAS payload.
        return { rows: [{ bucket: row.bucket, id: row.id, version: row.version }] };
      },
    };
    const data = plain(9);
    const dataRows = [
      { bucket: 'settings', id: 'workspace', version: 1, value: { schema: data.schema, envs: data.envs, defaultEnv: data.defaultEnv } },
      ...['notes','links','trash'].flatMap(bucket => data[bucket].map((item, rank) => ({ bucket, id: item.id, version: 1, value: { rank, item } }))),
    ];
    const regular = {
      async snapshot(bucket) { return { rows: clone(dataRows.filter(r => !bucket || r.bucket === bucket)) }; },
      async batch() { throw error('synthetic main data conflict'); },
    };
    return { files: fs, ...(records ? { db: { open(name) {
      if(name==='nav-auto-history')return automatic;
      assert(['nav-snapshot-history', 'nav-notes'].includes(name));
      return name === 'nav-snapshot-history' ? index : regular;
    } } } : {}) };
  };
  return { files, log, faults, ports, index: () => row };
}
async function page(backing, label = 'one') {
  const context = vm.createContext({
    window: { BookStark: backing.ports(label), addEventListener() {} },
    crypto: webcrypto, TextEncoder, TextDecoder, Uint8Array, structuredClone,
    document: { getElementById() {}, createElement() { return { setAttribute(){}, append(){} }; }, body: { append(){} } },
  });
  const modules = new Map();
  function load(name) {
    if (!modules.has(name)) modules.set(name, new vm.SourceTextModule(readFileSync(path.join(web, name), 'utf8'),
      { context, identifier: name }));
    return modules.get(name);
  }
  const entry = load('platform/snapshots.js');
  await entry.link((specifier, ref) => load(path.posix.normalize(path.posix.join(path.posix.dirname(ref.identifier), specifier))));
  await entry.evaluate();
  return { snaps: entry.namespace, records: load('platform/records.js').namespace };
}
async function titles(snaps) {
  const read = (i) => snaps.readSnapshot(i).then((x) => x.data.notes[0].content, (err) => {
    if (err.message !== 'not_found') throw err;
    return null;
  });
  return Promise.all([read(0), read(1)]);
}
const title = (v) => plain(v).notes[0].content;
const assertOldFiles = (h) => {
  assert.deepEqual(h.files.get(latest), wire(2));
  assert.deepEqual(h.files.get(previous), wire(1));
};
const generated = (h) => [...h.files.keys()].filter(name => filePath.test(name));

test('old fixed files remain readable and successful manual rotation restores full data and image references', async () => {
  const h = host();
  const { snaps } = await page(h);
  assert.deepEqual(await titles(snaps), [title(2), title(1)]);
  await snaps.saveWorkspaceSnapshot(plain(3));
  assert.deepEqual(await titles(snaps), [title(3), title(2)]);
  assert.deepEqual(clone((await snaps.readSnapshot(0)).data), plain(3));
  assert.deepEqual(clone((await snaps.readSnapshot(1)).data), plain(2));
  const list = Array.from(await snaps.availableSnapshots(), x => x.slot).sort();
  assert.deepEqual(list, [0,1]); assertOldFiles(h);
  assert.equal(h.index().version, 1);
  const write = h.log.findIndex(([, op]) => op === 'write');
  const ack = h.log.findIndex(([, op]) => op === 'CAS');
  assert(h.log.slice(write+1, ack).some(([, op, name]) => op === 'read' && filePath.test(name)));
});

for (const [name, setFault, expected] of [
  ['legacy latest transient read', h => { h.faults.read = latest; }, /temporary read error/],
  ['legacy previous transient read', h => { h.faults.read = previous; }, /temporary read error/],
  ['staging write rejects before storing', h => { h.faults.beforeWrite = n=>filePath.test(n); }, /write unavailable/],
  ['staging write may have stored despite a lost response', h => { h.faults.afterWrite = n=>filePath.test(n); }, /lost file response/],
  ['staging reports an offline queued write', h => { h.faults.queued = n=>filePath.test(n); }, /not written/],
  ['staging readback returned incomplete bytes', h => { h.faults.truncate = n=>filePath.test(n); }, /Invalid staged snapshot/],
  ['conditional pointer transaction rejects before committing', h => { h.faults.indexBefore = true; }, /index write unavailable/],
]) test(name + ' keeps both prior versions', async () => {
  const h = host();
  const { snaps } = await page(h);
  setFault(h);
  await assert.rejects(snaps.saveWorkspaceSnapshot(plain(3)), expected);
  assert.equal(h.index(), null);
  assert.deepEqual(await titles(snaps), [title(2), title(1)]); assertOldFiles(h);
  assert(!h.log.some(([, op]) => op === 'remove'));
  await snaps.saveWorkspaceSnapshot(plain(4));
  assert.deepEqual(await titles(snaps), [title(4), title(2)]);
  assert.equal(generated(h).length, 1, 'next confirmed save removes proven old orphan stages');
});

test('failed read of an already indexed generation cannot replace or prune it', async () => {
  const h = host();
  const { snaps } = await page(h);
  await snaps.saveWorkspaceSnapshot(plain(3));
  await snaps.saveWorkspaceSnapshot(plain(4));
  const before = clone(h.index());
  h.faults.read = before.value.previous;
  h.log.length = 0;
  await assert.rejects(snaps.saveWorkspaceSnapshot(plain(5)), /temporary read error/);
  assert.deepEqual(h.index(), before);
  assert(!h.log.some(([, op]) => ['CAS', 'write', 'remove'].includes(op)));
  assert.deepEqual(await titles(snaps), [title(4), title(3)]);
});

test('a lost commit response can only succeed after online pointer readback', async () => {
  const h = host();
  const { snaps } = await page(h);
  h.faults.indexAfter = true;
  await snaps.saveWorkspaceSnapshot(plain(3));
  assert.deepEqual(await titles(snaps), [title(3), title(2)]);
  h.faults.indexAfter = h.faults.alsoOffline = true;
  await assert.rejects(snaps.saveWorkspaceSnapshot(plain(4)), /lost index acknowledgement/);
  assert.deepEqual(await titles(snaps), [title(4), title(3)], 'existing cached workspace readable, but online success was unconfirmed');
  assertOldFiles(h);
});

test('cross-page CAS loser cannot destroy the winner or old versions; the next publish collects its orphan', async () => {
  const h = host();
  const { snaps: a } = await page(h, 'A'), { snaps: b } = await page(h, 'B');
  const started = defer(), resume = defer();
  h.faults.writeGate = { page: 'A', started, resume };
  const own = a.saveWorkspaceSnapshot(plain(3));
  await started.promise;
  await b.saveWorkspaceSnapshot(plain(4));
  assert.deepEqual(await titles(b), [title(4), title(2)]);
  resume.resolve();
  await assert.rejects(own, /record_conflict/);
  assert.deepEqual(await titles(a), [title(4), title(2)]); assertOldFiles(h);
  assert.deepEqual(h.log.filter(([, op]) => op === 'CAS').map(([label,, base]) => [label,base]), [['B',0],['A',0]]);
  await b.saveWorkspaceSnapshot(plain(5));
  assert.deepEqual(await titles(b), [title(5), title(4)]);
  assert.equal(generated(h).length, 2);
});

test('same-page manual captures serialize and survive live edits while pending', async () => {
  const h = host();
  const { snaps } = await page(h);
  const started = defer(), resume = defer();
  h.faults.writeGate = { page: 'one', started, resume };
  const first = snaps.saveWorkspaceSnapshot(plain(3));
  await started.promise;
  const live = plain(4), second = snaps.saveWorkspaceSnapshot(live);
  live.notes[0].content = 'a later editor action';
  assert.equal(h.log.filter(([, op]) => op === 'write').length, 1);
  resume.resolve();
  await Promise.all([first, second]);
  assert.deepEqual(await titles(snaps), [title(4), title(3)]);
  assert.deepEqual(h.log.filter(([, op]) => op === 'CAS').map(([, , base]) => base), [0,1]);
});

test('repeated saves retain only two generated versions, even after previously failed cleanup', async () => {
  const h = host();
  h.files.set('backups/user-file.json', wire(77));
  h.files.set('backups/nav-notes-auto-0.json', wire(88));
  const { snaps } = await page(h);
  h.faults.remove = true;
  for (const v of [3,4,5]) await snaps.saveWorkspaceSnapshot(plain(v));
  assert.deepEqual(await titles(snaps), [title(5), title(4)]);
  assert.equal(generated(h).length, 3);
  delete h.faults.remove;
  h.faults.list = true;
  await snaps.saveWorkspaceSnapshot(plain(6));
  assert.deepEqual(await titles(snaps), [title(6), title(5)]);
  assert.equal(generated(h).length, 4);
  delete h.faults.list;
  await snaps.saveWorkspaceSnapshot(plain(7));
  assert.deepEqual(await titles(snaps), [title(7), title(6)]);
  assert.equal(generated(h).length, 2);
  assertOldFiles(h); assert.deepEqual(h.files.get('backups/user-file.json'), wire(77));
  assert.equal((await snaps.readSnapshot(2)).data.notes[0].content, title(88));
});

test('on a clean workspace only an actual missing-file code can start new history', async () => {
  const { snaps } = await page(host({ legacy: false }));
  assert.deepEqual(await titles(snaps), [null,null]);
  await snaps.saveWorkspaceSnapshot(plain(3));
  assert.deepEqual(await titles(snaps), [title(3),null]);
});

test('automatic original shard and legacy JSON restore without depending on manual pointer availability', async () => {
  const h = host();
  h.files.set('backups/nav-notes-auto-0.json', wire(8));
  const { snaps, records } = await page(h);
  const data = await records.openRecords(plain(9), x => x, false);
  h.faults.get = true;
  await snaps.saveWorkspaceSnapshot(data, true);
  assert(!h.log.some(([, op]) => op === 'get index'));
  const auto = await h.ports('inspect').db.open('nav-auto-history').get('history','head');
  const manifest = JSON.parse(h.files.get(auto.value.entries.find(e=>e.slot===3).file));
  assert.equal(manifest.format, 'nav-shards-2');
  assert.deepEqual(clone((await snaps.readSnapshot(3)).data), plain(9));
  assert.equal((await snaps.readSnapshot(2)).data.notes[0].content, title(8));
  assert.deepEqual(Array.from(await snaps.availableSnapshots(), x => x.slot).sort(), [0,1,2,3]);
});

test('the manual workspace recovery path remains usable when note persistence was rejected', async () => {
  const h = host();
  const { snaps, records } = await page(h);
  const data = await records.openRecords(plain(9), x => x, false);
  const unsaved = plain(10);
  records.persist(() => ({ ...data, notes: unsaved.notes }), 'edit pending');
  await assert.rejects(records.settled(), /synthetic main data conflict/);
  await snaps.saveWorkspaceSnapshot(unsaved);
  assert.deepEqual(await titles(snaps), [title(10),title(2)]);
});

test('file-only legacy reads work but no unguarded double write is attempted without connected records', async () => {
  const h = host({ records: false });
  const { snaps } = await page(h);
  assert.deepEqual(await titles(snaps), [title(2),title(1)]);
  await assert.rejects(snaps.saveWorkspaceSnapshot(plain(3)), /requires the connected workspace/);
  assert(!h.log.some(([, op]) => op === 'write')); assertOldFiles(h);
});
