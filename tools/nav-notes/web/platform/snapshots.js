import { WORKSPACE_SNAPSHOT_PATH } from './storage.js';
import { usingRecords, snapshotParts, settled, hydrateNotes } from './records.js';

export const slots = [
  WORKSPACE_SNAPSHOT_PATH,
  'backups/nav-notes-previous.json',
  ...Array.from({ length: 5 }, (_, i) => 'backups/nav-notes-auto-' + i + '.json'),
];

const encode = (value) => new TextEncoder().encode(JSON.stringify(value));
const decode = (bytes) => JSON.parse(new TextDecoder().decode(bytes));
const digest = async (bytes) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('');
const path = (id) => 'backups/parts/' + id + '.json';

const manualBucket = 'snapshots', manualID = 'manual';
const manualFormat = 'nav-manual-index-1';
const generation = /^backups\/nav-notes-manual-v(0|[1-9]\d*)-[0-9a-f]{32}\.json$/;
const legacyManual = slots.slice(0, 2);
const manualDB = () => window.BookStark?.db?.open('nav-snapshot-history');
const absent = (err) => ['not_found', 'file_not_found'].some((code) => err?.message === code || err?.code === code);
let manualTail = Promise.resolve();

function birthVersion(file) {
  const match = typeof file === 'string' && file.match(generation);
  const version = match ? Number(match[1]) : NaN;
  return Number.isSafeInteger(version) ? version : NaN;
}

function validateManualIndex(row) {
  if (!row) return null;
  const { version, value } = row;
  if (!Number.isSafeInteger(version) || version < 1 || value?.format !== manualFormat ||
      !(birthVersion(value.latest) < version) || value.latest === value.previous ||
      (value.previous !== null && !legacyManual.includes(value.previous) &&
        !(birthVersion(value.previous) < version))) throw Error('Invalid manual snapshot index');
  return row;
}

async function readManualIndex(db, allowCache = false) {
  if (!db) return null;
  let row;
  try {
    row = await db.get(manualBucket, manualID);
  } catch (err) {
    if (!allowCache) throw err;
    const snapshot = await db.snapshot(manualBucket);
    row = snapshot.rows.find((r) => r.id === manualID && r.bucket === manualBucket);
  }
  return validateManualIndex(row);
}

function manualPaths(index) {
  return index ? [index.value.latest, index.value.previous] : legacyManual;
}

async function readSlot(slot, file = slots[slot]) {
  if (!file) throw Error('not_found');
  const bytes = await window.BookStark.files.read(file);
  const { snapshotTime, ...data } = decode(bytes);
  if (data.format === 'nav-shards-1') {
    return { time: snapshotTime, bytes, slot, manifest: data, counts: data.counts };
  }
  if (!Array.isArray(data.notes) || !Array.isArray(data.links)) throw Error('Invalid snapshot');
  return {
    time: snapshotTime,
    data,
    bytes,
    slot,
    counts: { notes: data.notes.length, links: data.links.length },
  };
}
export async function readSnapshot(slot = 0) {
  const file = slot < 2 ? manualPaths(await readManualIndex(manualDB(), true))[slot] : slots[slot];
  const record = await readSlot(slot, file);
  if (!record.manifest) return record;
  const { settings, parts } = record.manifest;
  const groups = { links: [], notes: [], trash: [] };
  for (const [name, id] of Object.entries(parts)) {
    const bucket = name.split('-')[0];
    if (!Object.hasOwn(groups, bucket) || !/^[0-9a-f]{64}$/.test(id)) throw Error('Invalid shard');
    const bytes = await window.BookStark.files.read(path(id));
    if ((await digest(bytes)) !== id) throw Error('Damaged snapshot');
    groups[bucket].push(...decode(bytes));
  }
  const data = { ...settings };
  for (const [bucket, values] of Object.entries(groups)) {
    data[bucket] = values.sort((a, b) => a.rank - b.rank).map((v) => v.item);
    if (data[bucket].length !== record.counts[bucket]) throw Error('Incomplete snapshot');
  }
  return { ...record, data };
}
async function listSnapshots(reads) {
  return (await Promise.allSettled(reads))
    .filter((x) => x.status === 'fulfilled')
    .map((x) => x.value)
    .sort((a, b) => (b.time || 0) - (a.time || 0));
}
const autoReads = () => slots.slice(2).map((_, i) => readSlot(i + 2));

export async function availableSnapshots() {
  const manual = readManualIndex(manualDB(), true).then(manualPaths);
  return listSnapshots([0, 1].map((i) => manual.then((paths) => readSlot(i, paths[i]))).concat(autoReads()));
}

async function pruneManualFiles(files, db, committed) {
  try {
    const candidates = (await files.list('backups'))
      .filter((entry) => !entry.is_directory && birthVersion(entry.path) < committed.version &&
        ![committed.value.latest, committed.value.previous].includes(entry.path));
    // List first to avoid touching files created after a concurrent reset.
    const verified = await readManualIndex(db);
    if (verified?.version !== committed.version || verified.value.latest !== committed.value.latest ||
        verified.value.previous !== committed.value.previous) return;
    // An unpublished attempt below this CAS version can no longer be committed.
    await Promise.allSettled(candidates.slice(0, 12).map((entry) => files.remove(entry.path)));
  } catch {
    // A cleanup/connection failure never changes the published history.
  }
}

async function publishManual(files, bytes) {
  const db = manualDB();
  if (!db?.get || !db?.batch) throw Error('Manual snapshot index requires the connected workspace');
  const old = await readManualIndex(db);
  const paths = manualPaths(old);
  let previous = null;
  for (const [slot, file] of paths.entries()) {
    if (!file) continue;
    try {
      await readSlot(slot, file);
      previous ??= file;
    } catch (err) {
      if (old || !absent(err)) throw err;
    }
  }

  const version = old?.version ?? 0;
  if (version === Number.MAX_SAFE_INTEGER) throw Error('Manual snapshot index cannot advance');
  const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('');
  const file = 'backups/nav-notes-manual-v' + version + '-' + token + '.json';
  const write = await files.write(file, bytes);
  if (write?.offlineQueued) throw Error('Manual snapshot not written to the connected workspace');
  const stored = new Uint8Array(await files.read(file));
  if (stored.length !== bytes.length || !stored.every((byte, i) => byte === bytes[i])) throw Error('Invalid staged snapshot');

  const value = { format: manualFormat, latest: file, previous };
  let committed;
  try {
    const receipt = await db.batch([{ bucket: manualBucket, id: manualID, version, value }], { onlineOnly: true });
    if (receipt.offlineQueued || !receipt.rows?.some((r) =>
      r.bucket === manualBucket && r.id === manualID && r.version === version + 1)) throw Error('Manual snapshot not confirmed');
    committed = { version: version + 1, value };
  } catch (err) {
    // A lost acknowledgement is not proof of failure; only the real pointer can confirm it.
    committed = await readManualIndex(db).catch(() => null);
    if (!committed || (committed.value.latest !== file && committed.value.previous !== file)) throw err;
  }
  await pruneManualFiles(files, db, committed);
}

export async function saveWorkspaceSnapshot(data, automatic = false) {
  const files = window.BookStark.files;
  if (!automatic) {
    const bytes = encode({ ...data, snapshotTime: Date.now() });
    const operation = manualTail.then(() => publishManual(files, bytes));
    manualTail = operation.catch(() => {});
    return operation;
  }
  await settled();
  await hydrateNotes(data);
  const versions = await listSnapshots(autoReads());
  const free = slots.findIndex((_, i) => i >= 2 && !versions.some((x) => x.slot === i));
  const target = slots[free === -1 ? versions.at(-1).slot : free];
  if (!usingRecords() || !crypto.subtle) {
    await files.write(target, encode({ ...data, snapshotTime: Date.now() }));
    return;
  }
  const { settings, output } = snapshotParts();
  const parts = {},
    counts = { links: 0, notes: 0, trash: 0 };
  const known = new Set(versions.flatMap((x) => Object.values(x.manifest?.parts || {})));
  for (const [name, records] of output) {
    const bytes = encode(records),
      id = await digest(bytes);
    parts[name] = id;
    counts[name.split('-')[0]] += records.length;
    if (!known.has(id)) await files.write(path(id), bytes);
  }
  // Publish the manifest last. A failed upload cannot corrupt an older snapshot.
  await files.write(
    target,
    encode({ format: 'nav-shards-1', snapshotTime: Date.now(), settings, counts, parts }),
  );
}
