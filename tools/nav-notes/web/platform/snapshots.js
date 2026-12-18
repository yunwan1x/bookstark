import { WORKSPACE_SNAPSHOT_PATH } from './storage.js';

const paths = [WORKSPACE_SNAPSHOT_PATH, 'backups/nav-notes-previous.json'];

export async function readSnapshot(slot = 0) {
  const bytes = await window.BookStark.files.read(paths[slot]);
  const { snapshotTime, ...data } = JSON.parse(new TextDecoder().decode(bytes));
  if (!Array.isArray(data.notes) || !Array.isArray(data.links)) throw Error('Invalid snapshot');
  return { time: snapshotTime, data, bytes };
}

export async function saveWorkspaceSnapshot(data) {
  const files = window.BookStark.files;
  const bytes = new TextEncoder().encode(JSON.stringify({ ...data, snapshotTime: Date.now() }));
  // Keep the latest file compatible with existing single-snapshot installations.
  const latest = await readSnapshot().catch(() => null);
  if (latest) await files.write(paths[1], latest.bytes);
  await files.write(paths[0], bytes);
}
