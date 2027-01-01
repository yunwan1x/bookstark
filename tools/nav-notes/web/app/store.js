import { openRecords, persist, usingRecords, hydrateNotes } from '../platform/records.js';
import { $, esc, showToast } from '../ui/dom.js';
import { defaultData, ensureNetworks } from './defaults.js';
import {
  DATA_KEY,
  DEVICE_ENV_KEY,
  DEVICE_VIEW_PREFS_KEY,
  readDevicePref,
  loadData,
  loadViewPrefs,
  resolveInitialView,
} from '../platform/storage.js';

const localWriteLock = DATA_KEY + ':write';
const localBuckets = new Set(['links', 'notes', 'trash', 'envs']);
let localPending = false, hasLocalBaseline = false, refreshWanted = false;
const conflictMessage = '另一窗口已修改相关记录，当前改动未覆盖。请核对后重试。';
class LocalConflict extends Error {}
class LocalLockUnavailable extends Error {}

function compatibleLock() {
  return globalThis.navigator?.locks;
}
async function inLocalLock(callback) {
  const locks = compatibleLock();
  if (typeof locks?.request !== 'function') throw new LocalLockUnavailable();
  const wait = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = wait && setTimeout(() => wait.abort(), 5000);
  try {
    return await locks.request(localWriteLock, wait ? {mode:'exclusive',signal:wait.signal} : {mode:'exclusive'}, callback);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
function readLocalWorkspace(raw = localStorage.getItem(DATA_KEY)) {
  return raw === null ? null : validateData(JSON.parse(raw));
}

// ZIP export reads the confirmed standalone workspace, not this tab's live editor.
// An atomic storage read is the click-time snapshot; do not wait for a pending
// writer or install the view. Fail closed if it changes while the ZIP is packed.
export function readLocalBackupView() {
  let raw, current;
  try {
    raw = localStorage.getItem(DATA_KEY);
    current = readLocalWorkspace(raw);
  } catch { /* No fallback to an old live view or recreated samples. */ }
  if (!current) throw Error('无法读取本机已保存的完整数据，请检查存储后重试');
  return { data: current, checkCurrent() {
    let unchanged = false;
    try { unchanged = localStorage.getItem(DATA_KEY) === raw; } catch { /* Read failure is not confirmation. */ }
    if (!unchanged) throw Error('本机数据在导出期间已变化或无法确认，请重新导出');
  }};
}
async function openLocalWorkspace() {
  // Allocate the initial example IDs only once, under the same lock as edits.
  // An unsupported browser can still read/export; it must not do an unlocked write.
  try {
    return await inLocalLock(() => {
      const saved = readLocalWorkspace();
      const initial = saved ?? validateData(loadData());
      const previousCount = initial.envs.length;
      ensureNetworks(initial);
      if (!saved || initial.envs.length !== previousCount)
        localStorage.setItem(DATA_KEY, JSON.stringify(initial));
      hasLocalBaseline = true;
      return initial;
    });
  } catch {
    const saved = readLocalWorkspace(); // A corrupt old value is never replaced with examples.
    hasLocalBaseline = !!saved;
    return saved ?? loadData();
  }
}

function equal(a,b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b))
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v,i) => equal(v,b[i]));
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b,k) && equal(a[k],b[k]));
}

function mergeRows(before,desired,latest) {
  if (equal(before,latest)) return desired;
  if (equal(before,desired)) return latest;
  const index = rows => new Map(rows.map(row => [row.id,row]));
  const b = index(before), d = index(desired), l = index(latest), merged = new Map();
  for (const id of new Set([...b.keys(),...d.keys(),...l.keys()])) {
    const old = b.get(id), edit = d.get(id), fresh = l.get(id);
    if (equal(edit,old)) {
      if (fresh) merged.set(id,fresh);
    } else if (equal(fresh,old) || edit && equal(edit,fresh)) {
      if (edit) merged.set(id,edit);
    } else {
      // Reject a duplicate removal too: it may otherwise create another trash entry.
      throw new LocalConflict();
    }
  }
  const surviving = rows => rows.map(row => row.id).filter(id => merged.has(id));
  const originals = row => row.filter(id => b.has(id));
  const oldOrder = originals(surviving(before)), wanted = surviving(desired), fresh = surviving(latest);
  const wantedOrder = originals(wanted), freshOrder = originals(fresh);
  const reordered = !equal(wantedOrder,oldOrder);
  if (reordered && !equal(freshOrder,oldOrder) && !equal(wantedOrder,freshOrder)) throw new LocalConflict();

  // Keep the explicit order of surviving original records, then place the
  // other window's new records next to their surviving neighbors.
  let order = (reordered ? wanted : fresh).slice(), anchor;
  const other = reordered ? fresh : wanted, placed = new Set(order);
  for (let i=0;i<other.length;) {
    if (placed.has(other[i])) {
      anchor = other[i++];
      continue;
    }
    const start = i;
    while (i<other.length && !placed.has(other[i])) i++;
    const prev = anchor == null ? -1 : order.indexOf(anchor), next = other[i];
    if (next != null && order.indexOf(next) <= prev) throw new LocalConflict();
    order = order.slice(0,prev+1).concat(other.slice(start,i),order.slice(prev+1));
  }
  return order.map(id => merged.get(id));
}

function mergeWorkspace(before,desired,latest,strict) {
  if (equal(before,latest)) return desired;
  if (strict) throw new LocalConflict();
  const workspace = new Map(Object.entries(latest));
  for (const key of new Set([...Object.keys(before),...Object.keys(desired)])) {
    const old = before[key], edit = desired[key], fresh = latest[key];
    if (equal(edit,old)) continue;
    if (localBuckets.has(key)) workspace.set(key,mergeRows(old??[],edit??[],fresh??[]));
    else if (equal(fresh,old) || equal(edit,fresh)) {
      if (Object.hasOwn(desired,key)) workspace.set(key,edit);
      else workspace.delete(key);
    } else throw new LocalConflict();
  }
  return Object.fromEntries(workspace);
}

export const viewPrefs = loadViewPrefs();
export let data;
export async function ensureNotes(){
  try {await hydrateNotes(data);document.dispatchEvent(new Event('desk-refresh'));return true;}
  catch {showToast('读取速记失败，请联网后重试');return false;}
}
try {
  data = window.BookStark?.db
    ? await openRecords(defaultData(), validateData, resolveInitialView(viewPrefs) === 'nav', () => data)
    : await openLocalWorkspace();
} catch (err) {
  document.body.textContent = (window.BookStark?.db
    ? '无法安全读取速记数据库，已停止写入。请检查网络与工作区权限后刷新。'
    : '无法读取本机速记，未写入或覆盖以前的数据。') + err.message;
  throw err;
}
export let networks = ensureNetworks(data);

export const state = {
  activeView: resolveInitialView(viewPrefs),
  activeEnv: readDevicePref(DEVICE_ENV_KEY, data.defaultEnv),
  activeGroup: 'ALL',
  linkView: 'all',
  todoOnly: false,
  selecting: false,
  selection: new Set(),
  activeTag: 'ALL',
  searchQuery: '',
  lastUrlMatchCount: 0,
  lastMemoMatchCount: 0,
};
if (!networks.some((env) => env.id === state.activeEnv)) state.activeEnv = networks[0].id;
export function saveViewPrefs() {
  try {
    localStorage.setItem(DEVICE_VIEW_PREFS_KEY, JSON.stringify(viewPrefs));
    return true;
  } catch {
    showToast('偏好未保存，请检查存储空间');
    return false;
  }
}
function badge(text, saved = false) {
  const el = $('syncStatus');
  if (!el) return;
  if (saved) el.innerHTML = '<i class="fa-solid fa-circle-check"></i> ' + esc(text);
  else el.textContent = text;
}
function installLocal(next) {
  data = next;
  networks = ensureNetworks(data);
  if (!networks.some(env => env.id === state.activeEnv)) state.activeEnv = networks[0].id;
}
async function commitLocal(previous, changes, label, strict, noteId) {
  if (localPending) {
    showToast('上一项仍在保存，请稍后重试');
    return false;
  }
  localPending = true;
  badge('正在保存…');
  try {
    // Freeze both views before another DOM action can change a former array.
    const before = validateData(previous), desired = validateData(changes);
    ensureNetworks(before);
    ensureNetworks(desired);
    const next = await inLocalLock(() => {
      const current = readLocalWorkspace();
      // Browser storage was removed after this page loaded. Never recreate the old workspace silently.
      if (!current && hasLocalBaseline) throw new LocalConflict();
      if (current) ensureNetworks(current);
      // Even a no-op editor submission must not acknowledge a stale deleted/edited note.
      if (current && noteId) {
        const original = before.notes.find(note => note.id === noteId);
        const edit = desired.notes.find(note => note.id === noteId);
        if (equal(original,edit) && !equal(original,current.notes.find(note => note.id === noteId)))
          throw new LocalConflict();
      }
      const merged = validateData(mergeWorkspace(before,desired,current??before,strict));
      ensureNetworks(merged);
      if (!current || !equal(merged,current)) localStorage.setItem(DATA_KEY,JSON.stringify(merged));
      hasLocalBaseline = true;
      return merged;
    });
    installLocal(next);
  } catch (err) {
    if (err instanceof LocalConflict) refreshWanted = true;
    badge('未保存');
    showToast(err instanceof LocalConflict ? conflictMessage
      : err instanceof LocalLockUnavailable ? '此浏览器无法安全保存到本机，请在支持跨窗口保存的浏览器中重试。'
      : err?.name === 'AbortError' ? '另一窗口正在保存，本次未写入。请稍后重试。'
      : '本机保存失败，未覆盖原数据。请检查存储空间。');
    return false;
  } finally {
    localPending = false;
  }
  badge(label || '已自动保存',true);
  document.dispatchEvent(new CustomEvent('desk-saved',{detail:Date.now()}));
  return true;
}

// Host writes keep their existing synchronous acceptance/settled protocol.
// Standalone writes report only after the shared per-origin lock has completed.
export function commitData(changes,label,replace=false,{strict=false,noteId}={}) {
  const previous = data, next = replace ? changes : { ...previous,...changes };
  if (!usingRecords()) return commitLocal(previous,next,label,strict || replace,noteId);
  data = next;
  try {
    persist(() => data,label);
    return true;
  } catch {
    data = previous;
    badge('未保存');
    showToast('保存失败，请检查存储空间');
    return false;
  }
}

function afterCommit(result, done) {
  return typeof result?.then === 'function'
    ? result.then(ok => ok && done()) : result && done();
}
export function saveNetworks(envs) {
  const defaultEnv = envs.some(e => e.id === data.defaultEnv) ? data.defaultEnv : networks[0].id;
  return afterCommit(commitData({envs,defaultEnv},'已保存环境'),() => {
    networks = ensureNetworks(data);
    return true;
  });
}

function refreshLocal() {
  if (!refreshWanted || localPending || state.selecting || document.hidden ||
      $('appRoot')?.dataset?.editing ||
      document.querySelector?.('#editNoteForm[data-inline],dialog[open],.cm-focused,#noteComposer:focus-within')) return;
  try {
    const current = readLocalWorkspace();
    if (!current) return; // Clearing storage is not an instruction to reopen the old view.
    ensureNetworks(current);
    hasLocalBaseline = true;
    refreshWanted = false;
    if (equal(current,data)) return;
    installLocal(current);
    document.dispatchEvent(new Event('desk-refresh'));
  } catch {
    // Future explicit writes still check the storage and report any failure.
  }
}
if (!usingRecords()) {
  window.addEventListener('storage',e => {
    if ((e.key !== DATA_KEY && e.key !== null) || e.storageArea && e.storageArea !== localStorage) return;
    refreshWanted = true;
    refreshLocal();
  });
  window.addEventListener('focus',refreshLocal);
  window.addEventListener('beforeunload',e => {
    if (!localPending) return;
    e.preventDefault();
    e.returnValue = '';
  });
  document.addEventListener('focusout',() => queueMicrotask(refreshLocal));
  document.addEventListener('close',refreshLocal,true);
  document.addEventListener('visibilitychange',refreshLocal);
}

function invalidLink(link) {
  if (link.description != null && typeof link.description !== 'string') return true;
  if (link.group != null && typeof link.group !== 'string') return true;
  if (link.defaultUrl != null && typeof link.defaultUrl !== 'string') return true;
  const urls = link.envUrls;
  return urls != null && (typeof urls !== 'object' || Array.isArray(urls) ||
    Object.values(urls).some((url) => typeof url !== 'string'));
}

export function validateData(source) {
  const parsed = structuredClone(source);
  if (!Array.isArray(parsed.links) || !Array.isArray(parsed.notes)) throw Error('invalid');
  if (parsed.envs == null || (Array.isArray(parsed.envs) && !parsed.envs.length)) parsed.envs = defaultData().envs;
  for (const [items, field] of [
    [parsed.links, 'title'],
    [parsed.notes, 'content'],
    [parsed.envs, 'name'],
  ]) {
    if (
      !Array.isArray(items) ||
      items.some((x) => typeof x?.id !== 'string' || !x.id || typeof x[field] !== 'string') ||
      new Set(items.map((x) => x.id)).size !== items.length
    )
      throw Error('invalid');
  }
  if (parsed.links.some(invalidLink)) throw Error('invalid link');
  if (parsed.trash != null) {
    if (!Array.isArray(parsed.trash) || parsed.trash.some(
      (x) => !x?.item?.id || typeof x.item.id !== 'string' || !x.id || typeof x.id !== 'string' ||
        !['links', 'notes'].includes(x.kind) ||
        typeof x.item[x.kind === 'notes' ? 'content' : 'title'] !== 'string' ||
        (x.kind === 'links' && invalidLink(x.item)),
    ) || new Set(parsed.trash.map((x) => x.id)).size !== parsed.trash.length) throw Error('invalid trash');
  }
  if (parsed.groupOrder != null && (!Array.isArray(parsed.groupOrder) ||
      parsed.groupOrder.some((name) => typeof name !== 'string'))) throw Error('invalid groups');
  if (!parsed.envs.some((env) => env.id === parsed.defaultEnv)) parsed.defaultEnv = parsed.envs[0].id;
  return parsed;
}

export function restoreData(parsed) {
  const next = validateData(parsed);
  ensureNetworks(next);
  return afterCommit(commitData(next,'已恢复',true),() => acceptRestoredData(data));
}

// The host backup flow calls this only after its version-guarded write/readback.
export function acceptRestoredData(next) {
  installLocal(next);
  state.activeGroup = state.activeTag = 'ALL';
  state.linkView = 'all';
  state.selecting = state.todoOnly = false;
  state.selection.clear();
  return true;
}
