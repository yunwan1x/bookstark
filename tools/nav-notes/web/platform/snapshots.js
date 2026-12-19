import { WORKSPACE_SNAPSHOT_PATH } from './storage.js';

export const slots = [WORKSPACE_SNAPSHOT_PATH, 'backups/nav-notes-previous.json',
  ...Array.from({ length: 5 }, (_, i) => 'backups/nav-notes-auto-' + i + '.json')];

export async function readSnapshot(slot = 0) {
  const bytes = await window.BookStark.files.read(slots[slot]);
  const { snapshotTime, ...data } = JSON.parse(new TextDecoder().decode(bytes));
  if (!Array.isArray(data.notes) || !Array.isArray(data.links)) throw Error('Invalid snapshot');
  return { time: snapshotTime, data, bytes, slot };
}

export async function availableSnapshots() {
  const all = await Promise.allSettled(slots.map((_, i) => readSnapshot(i)));
  return all.filter((x) => x.status === 'fulfilled').map((x) => x.value)
    .sort((a, b) => (b.time || 0) - (a.time || 0));
}

export async function saveWorkspaceSnapshot(data, automatic = false) {
  const files = window.BookStark.files;
  const bytes = new TextEncoder().encode(JSON.stringify({ ...data, snapshotTime: Date.now() }));
  if (automatic) {
    const versions = (await availableSnapshots()).filter((x) => x.slot >= 2);
    const free = slots.findIndex((_, i) => i >= 2 && !versions.some((x) => x.slot === i));
    await files.write(slots[free === -1 ? versions.at(-1).slot : free], bytes);
  } else {
    const latest = await readSnapshot().catch(() => null);
    if (latest) await files.write(slots[1], latest.bytes);
    await files.write(slots[0], bytes);
  }
}
