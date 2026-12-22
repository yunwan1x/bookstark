import { showToast } from '../../ui/dom.js';
import { settled } from '../../platform/records.js';

// Drafts use their own namespace. They never enter the sync/export collection.
const prefix = 'bookstark_nav_notes_draft_';
const drafts = new Map(),
  dirty = new Set();
let db,
  flushing = false;
export async function initDrafts() {
  if (!window.BookStark?.db) return;
  db = window.BookStark.db.open('nav-drafts');
  const snapshot = await db.snapshot();
  for (const row of snapshot.rows) drafts.set(row.id, row);
  window.addEventListener('beforeunload', (event) => {
    if (dirty.size || flushing) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
}
export function readDraft(key) {
  if (db) return drafts.get(key)?.value ?? null;
  try {
    return JSON.parse(localStorage.getItem(prefix + key)) || null;
  } catch {
    return null;
  }
}
async function flush() {
  if (flushing) return;
  flushing = true;
  try {
    while (dirty.size) {
      const ids = [...dirty];
      const batch = ids.map((id) => ({ ...drafts.get(id) }));
      dirty.clear();
      try {
        // Never remove the last draft until its submitted record has committed.
        if (batch.some((r) => !r.value)) await settled();
        const result = await db.batch(batch);
        for (const row of result.rows) {
          drafts.get(row.id).version = row.version;
        }
      } catch {
        for (const id of ids) dirty.add(id);
        showToast('草稿保存失败，请保留当前页面');
        break;
      }
    }
  } finally {
    flushing = false;
  }
}
export function writeDraft(key, draft) {
  const value = draft?.text || draft?.base !== undefined ? draft : null;
  if (db) {
    const previous = drafts.get(key);
    if (!value && !previous) return true;
    drafts.set(key, { bucket: 'drafts', id: key, version: previous?.version || 0, value });
    dirty.add(key);
    flush();
    return true;
  }
  try {
    if (value) localStorage.setItem(prefix + key, JSON.stringify(value));
    else localStorage.removeItem(prefix + key);
    return true;
  } catch {
    showToast('草稿暂未保存，请保留当前页面');
    return false;
  }
}
