import { defaultData } from '../app/defaults.js';

export const DATA_KEY = 'bookstark_nav_notes_v1';
export const DEVICE_ENV_KEY = 'bookstark_nav_notes_device_env';
export const DEVICE_THEME_KEY = 'bookstark_nav_notes_theme';
export const DEVICE_VIEW_PREFS_KEY = 'bookstark_nav_notes_view_prefs_v1';
export const WORKSPACE_SNAPSHOT_PATH = 'backups/nav-notes-snapshot.json';
export function readDevicePref(key, fallback) {
  try {
    const v = sessionStorage.getItem(key);
    if (v) return v;
  } catch (_) {}
  try {
    const v = localStorage.getItem(key);
    if (v) return v;
  } catch (_) {}
  return fallback;
}

export function writeDevicePref(key, val) {
  try {
    sessionStorage.setItem(key, val);
    return;
  } catch (_) {}
  try {
    localStorage.setItem(key, val);
  } catch (_) {}
}

export function loadData() {
  try {
    const raw = localStorage.getItem(DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        Array.isArray(parsed.envs) &&
        Array.isArray(parsed.links) &&
        Array.isArray(parsed.notes)
      ) {
        if (!parsed.envs.length) parsed.envs = defaultData().envs;
        return parsed;
      }
    }
  } catch (_) {}
  return defaultData();
}

export function loadViewPrefs() {
  const fallback = {
    showNav: true,
    showNotes: true,
    defaultView: 'last',
    lastView: localStorageHasDesk() ? 'nav' : 'all',
  };
  try {
    const raw = localStorage.getItem(DEVICE_VIEW_PREFS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (p && typeof p === 'object') {
        const showNav = p.showNav !== false;
        const showNotes = p.showNotes !== false;
        const defaultView = ['last', 'nav', 'notes', 'all'].includes(p.defaultView)
          ? p.defaultView
          : 'last';
        const lastView = ['nav', 'notes', 'all'].includes(p.lastView) ? p.lastView : 'nav';
        return {
          showNav: showNav || !showNotes ? showNav : true,
          showNotes: showNotes || !showNav ? showNotes : true,
          defaultView,
          lastView,
        };
      }
    }
  } catch (_) {}
  return fallback;
}
export function resolveInitialView(prefs) {
  if (prefs.showNav && !prefs.showNotes) return 'nav';
  if (!prefs.showNav && prefs.showNotes) return 'notes';
  return prefs.defaultView === 'last' ? prefs.lastView : prefs.defaultView;
}

function localStorageHasDesk() {
  try {
    return Boolean(localStorage.getItem(DATA_KEY));
  } catch {
    return false;
  }
}
