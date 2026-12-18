import { $, esc, showToast } from '../ui/dom.js';
import { defaultData } from './defaults.js';
import {
  DATA_KEY,
  DEVICE_ENV_KEY,
  DEVICE_VIEW_PREFS_KEY,
  readDevicePref,
  loadData,
  loadViewPrefs,
  resolveInitialView,
} from '../platform/storage.js';

export let data = loadData();
export const viewPrefs = loadViewPrefs();
export const state = {
  activeView: resolveInitialView(viewPrefs),
  activeEnv: readDevicePref(DEVICE_ENV_KEY, data.defaultEnv),
  activeGroup: 'ALL',
  activeTag: 'ALL',
  searchQuery: '',
  lastUrlMatchCount: 0,
  lastMemoMatchCount: 0,
  boardCollapsed: false,
  editingNoteId: null,
};
if (!data.envs.some((env) => env.id === state.activeEnv)) state.activeEnv = data.envs[0].id;
export function saveViewPrefs() {
  try {
    localStorage.setItem(DEVICE_VIEW_PREFS_KEY, JSON.stringify(viewPrefs));
  } catch (_) {}
}
export function saveData(label) {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(data));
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

export function restoreData(parsed) {
  if (!Array.isArray(parsed.links) || !Array.isArray(parsed.notes)) throw Error('invalid');
  if (!parsed.envs?.length) parsed.envs = defaultData().envs;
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
  if (parsed.links.some((l) => l.group != null && typeof l.group !== 'string')) throw Error('invalid');
  if (
    parsed.links.some(
      (l) =>
        l.envUrls != null &&
        (typeof l.envUrls !== 'object' ||
          Array.isArray(l.envUrls) ||
          Object.values(l.envUrls).some((url) => typeof url !== 'string')),
    )
  )
    throw Error('invalid');
  if (!confirm('恢复会替换当前网址、随记和环境，继续吗？')) return false;
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(parsed));
  } catch {
    showToast('存储空间不足，未覆盖当前数据');
    return false;
  }
  data = parsed;
  if (!data.envs.some((env) => env.id === state.activeEnv)) state.activeEnv = data.envs[0].id;
  state.activeGroup = state.activeTag = 'ALL';
  state.editingNoteId = null;
  return true;
}
