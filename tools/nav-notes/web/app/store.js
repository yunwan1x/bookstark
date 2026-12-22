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

export const viewPrefs = loadViewPrefs();
export let data;
export async function ensureNotes(){
  try {await hydrateNotes(data);document.dispatchEvent(new Event('desk-refresh'));return true;}
  catch {showToast('读取速记失败，请联网后重试');return false;}
}
try {
  data = await openRecords(window.BookStark?.db ? defaultData() : loadData(), validateData,
    resolveInitialView(viewPrefs) === 'nav', () => data);
} catch (err) {
  document.body.textContent = '无法安全读取速记数据库，已停止写入。请检查网络与工作区权限后刷新。' + err.message;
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
export function saveData(label) {
  try {
    if(usingRecords()){
      persist(() => data, label);
      return true;
    }
    localStorage.setItem(DATA_KEY, JSON.stringify(data));
    document.dispatchEvent(new CustomEvent('desk-saved', { detail: Date.now() }));
    const badge = $('syncStatus');
    if (badge) {
      badge.innerHTML = '<i class="fa-solid fa-circle-check"></i> ' + esc(label || '已自动保存');
    }
    return true;
  } catch (err) {
    $('syncStatus').textContent = '未保存';
    showToast('保存失败，请检查存储空间');
    return false;
  }
}

// Always build replacements before changing live state, including nested records.
export function commitData(changes, label, replace = false) {
  const previous = data;
  data = replace ? changes : { ...previous, ...changes };
  if (saveData(label)) return true;
  data = previous;
  return false;
}

export function saveNetworks(envs) {
  const defaultEnv = envs.some(e => e.id === data.defaultEnv) ? data.defaultEnv : networks[0].id;
  if (!commitData({envs,defaultEnv},'已保存环境')) return false;
  networks = ensureNetworks(data);
  return true;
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
  const nextNetworks = ensureNetworks(next);
  if (!commitData(next, '已恢复', true)) return false;
  networks = nextNetworks;
  if (!networks.some((env) => env.id === state.activeEnv)) state.activeEnv = networks[0].id;
  state.activeGroup = state.activeTag = 'ALL';
  state.linkView = 'all';
  state.selecting = state.todoOnly = false;
  state.selection.clear();
  return true;
}
