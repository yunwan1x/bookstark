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

async function readSlot(slot) {
  const bytes = await window.BookStark.files.read(slots[slot]);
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
  const record = await readSlot(slot);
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
export async function availableSnapshots() {
  const all = await Promise.allSettled(slots.map((_, i) => readSlot(i)));
  return all
    .filter((x) => x.status === 'fulfilled')
    .map((x) => x.value)
    .sort((a, b) => (b.time || 0) - (a.time || 0));
}
export async function saveWorkspaceSnapshot(data, automatic = false) {
  const files = window.BookStark.files;
  if (!automatic) {
    const latest = await readSlot(0).catch(() => null);
    if (latest) await files.write(slots[1], latest.bytes);
    await files.write(slots[0], encode({ ...data, snapshotTime: Date.now() }));
    return;
  }
  await settled();
  await hydrateNotes(data);
  const versions = (await availableSnapshots()).filter((x) => x.slot >= 2);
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
