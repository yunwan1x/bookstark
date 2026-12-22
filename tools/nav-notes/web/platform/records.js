// In-memory view shared by the existing editor, tag index and command palette.
// Only changed rows cross the bridge. Identity and ordering are independent.
const collections = ['notes', 'links', 'trash'];
const key = (bucket, id) => JSON.stringify([bucket, id]);
const rows = new Map();
let db,
  pending = Promise.resolve(),
  failure,
  getLiveWorkspace,
  busy = 0;
export const usingRecords = () => !!db;
export const settled = () => pending;

function config(data) {
  const { notes, links, trash, ...settings } = data;
  return settings;
}

function unpack(list) {
  rows.clear();
  for (const row of list) rows.set(key(row.bucket, row.id), row);
  const data = rows.get(key('settings', 'workspace'))?.value;
  if (!data) return null;
  const result = { ...data };
  for (const bucket of collections) {
    result[bucket] = list
      .filter((r) => r.bucket === bucket && r.value)
      .sort((a, b) => a.value.rank - b.value.rank)
      .map((r) => r.value.item);
  }
  return result;
}

function changes(data) {
  const batch = [],
    seen = new Set();
  function put(bucket, id, value) {
    const k = key(bucket, id),
      previous = rows.get(k);
    seen.add(k);
    if (previous?.value === value) return;
    batch.push({ bucket, id, version: previous?.version || 0, value });
  }
  const settings = config(data);
  if (JSON.stringify(settings) !== JSON.stringify(rows.get(key('settings', 'workspace'))?.value))
    put('settings', 'workspace', settings);
  for (const bucket of collections) {
    const list = data[bucket] || [];
    // Common edits, prepends and removals leave existing ranks untouched.
    let rank;
    for (let i = 0; i < list.length; i++) {
      const item = list[i],
        old = rows.get(key(bucket, item.id))?.value;
      if (rank == null) rank = old?.rank ?? (rows.get(key(bucket, list[i + 1]?.id))?.value?.rank ?? 1) - 1;
      else rank = old && old.rank > rank ? old.rank : rank + 1;
      put(bucket, item.id, old?.item === item && old.rank === rank ? old : { rank, item });
    }
  }
  for (const [k, row] of rows)
    if (collections.includes(row.bucket) && row.value && !seen.has(k) && !(row.bucket === 'notes' && unloadedNotes))
      put(row.bucket, row.id, null);
  return batch;
}

// The empty array belongs to the incomplete view; it is not an authoritative empty notebook.
let unloadedNotes = null, loading;
export const needsNotes = () => unloadedNotes !== null;
const orderedItems = slice => slice.filter(r => r.value).sort((a,b) => a.value.rank-b.value.rank).map(r => r.value.item);
function noteItems(slice) {
  const ids = new Set();
  for (const row of slice) {
    if (row.bucket !== 'notes' || !row.id || ids.has(row.id) ||
        (row.value && (row.value.item?.id !== row.id || typeof row.value.item?.content !== 'string')))
      throw Error('速记记录异常');
    ids.add(row.id);
  }
  return orderedItems(slice);
}
function installSlice(target, bucket, slice, items) {
  for (const [id,row] of rows) if (row.bucket === bucket) rows.delete(id);
  for (const row of slice) rows.set(key(bucket, row.id), row);
  target[bucket] = items;
}
export async function hydrateNotes(data) {
  if (!unloadedNotes) return;
  if (!loading) {
    const request = unloadedNotes;
    loading = db.snapshot('notes').then(snapshot => {
      if (unloadedNotes !== request) return; // A newer complete sync already installed the notes.
      const items = noteItems(snapshot.rows);
      installSlice(getLiveWorkspace?.() ?? data, 'notes', snapshot.rows, items);
      unloadedNotes = null;
    }).catch(err => {
      if (unloadedNotes === request) throw err;
    }).finally(() => { loading = null; });
  }
  await loading;
}
export async function openRecords(initial, validate, navOnly, currentWorkspace) {
  getLiveWorkspace = currentWorkspace;
  if (!window.BookStark?.db) return initial;
  db = window.BookStark.db.open('nav-notes');
  if (navOnly) {
    const settings = await db.snapshot('settings');
    if (settings.rows.some((r) => r.value && r.id === 'workspace')) {
      const slices = await Promise.all(['links', 'trash'].map((k) => db.snapshot(k)));
      const partial = unpack([settings, ...slices].flatMap((x) => x.rows));
      validate(partial);
      unloadedNotes = partial.notes;
      return partial;
    }
  }
  const snapshot = await db.snapshot();
  const current = unpack(snapshot.rows);
  if (current) {
    validate(current);
    return current;
  }
  if (snapshot.offline || snapshot.rows.length) throw Error('数据库未就绪');
  const batch = changes(validate(initial));
  const result = await db.batch(batch, { onlineOnly: true });
  for (const [i,row] of batch.entries()) {
    rows.set(key(row.bucket, row.id), {...row, version: result.rows[i].version});
  }
  return unpack([...rows.values()]);
}

function syncStatus(text) {
  const badge = document.getElementById('syncStatus');
  if (badge) badge.textContent = text;
}

export function persist(getCurrentData, label) {
  if (failure) throw failure;
  const data = getCurrentData();
  if (unloadedNotes && (data.notes !== unloadedNotes || data.notes.length)) throw Error('请等待速记加载完成');
  const batch = changes(data);
  if (!batch.length) return;
  // Freeze the wire values before another edit can touch this view.
  const payload = structuredClone(batch);
  for (const row of batch) rows.set(key(row.bucket, row.id), { ...row, version: row.version + 1 });
  busy++;
  syncStatus('正在保存…');
  pending = pending
    .then(async () => {
      const response = await db.batch(payload);
      document.dispatchEvent(new CustomEvent('desk-saved', { detail: Date.now() }));
      if (busy === 1) syncStatus(response.offlineQueued ? '离线保存 · 待同步' : label || '已保存');
      return response;
    })
    .catch((err) => {
      if (!failure) {
        failure = err;
        syncStatus('未保存');
        const banner = document.createElement('div');
        banner.className = 'record-failure';
        banner.setAttribute('role', 'alert');
        banner.textContent =
          err.message === 'record_conflict'
            ? '其他设备已修改，当前更改未提交。'
            : '写入失败，当前更改未提交。';
        const download = document.createElement('button');
        download.textContent = '导出当前数据后刷新';
        download.onclick = () => {
          const a = document.createElement('a');
          // Other accepted edits may have replaced the workspace while this batch was in flight.
          a.href = URL.createObjectURL(new Blob([JSON.stringify(getCurrentData())], { type: 'application/json' }));
          a.download = 'nav-notes-recovery.json';
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        };
        banner.append(download);
        document.body.append(banner);
      }
      throw err;
    })
    .finally(() => busy--);
  pending.catch(() => {});
}
window.addEventListener('beforeunload', (e) => {
  if (busy || failure) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// Stable shards avoid shifting every subsequent page on a prepend.
export function snapshotParts() {
  const parts = new Map();
  for (const row of rows.values()) {
    if (!row.value || !collections.includes(row.bucket)) continue;
    let hash = 0;
    for (const c of row.id) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
    const prefix = row.bucket + '-' + (hash & 15);
    if (!parts.has(prefix)) parts.set(prefix, []);
    parts.get(prefix).push(row);
  }
  const output = new Map();
  for (const [name, items] of parts) {
    items.sort((a, b) => (a.id < b.id ? -1 : 1));
    for (let i = 0; i < items.length; i += 256)
      output.set(
        name + '-' + i,
        items.slice(i, i + 256).map((r) => r.value),
      );
  }
  return { settings: rows.get(key('settings', 'workspace')).value, output };
}

// Refresh only the two collections the sync host can change. Never swap an
// editor's backing rows while a user edit is pending.
let syncRequest = 0;
export async function refreshSynced(data, canApply) {
  const request = ++syncRequest, writes = pending, partial = unloadedNotes;
  await writes;
  const snapshot = await db.snapshot();
  if (request !== syncRequest || writes !== pending || partial !== unloadedNotes ||
      busy || failure || snapshot.offline || !canApply()) return false;
  const current = getLiveWorkspace?.() ?? data;
  const notes = snapshot.rows.filter(r => r.bucket === 'notes');
  const trash = snapshot.rows.filter(r => r.bucket === 'trash');
  const items = noteItems(notes), discarded = orderedItems(trash);
  installSlice(current, 'notes', notes, items);
  installSlice(current, 'trash', trash, discarded);
  unloadedNotes = null;
  return true;
}
