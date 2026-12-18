import { refreshSnapshots } from './history.js';
import { $, showToast } from '../../ui/dom.js';
import { DEVICE_THEME_KEY, writeDevicePref } from '../../platform/storage.js';
import { viewPrefs, state, saveViewPrefs } from '../../app/store.js';
import { applyViewLayout } from '../../app/layout.js';

export function applyTheme(theme) {
  const dark = theme === 'dark';
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  $('themeLightBtn')?.classList.toggle('active', !dark);
  $('themeDarkBtn')?.classList.toggle('active', dark);
  writeDevicePref(DEVICE_THEME_KEY, dark ? 'dark' : 'light');
}

export function closeSettingsMenu() {
  $('settingsMenu').hidden = true;
  $('settingsMenuBtn').setAttribute('aria-expanded', 'false');
}

export function bindDrawer() {
  $('closeSettings').onclick = closeSettingsMenu;
  $('settingsTabs').onclick = ({ target }) => {
    if (!target.matches('button')) return;
    for (const tab of target.parentNode.children) tab.classList.toggle('active', tab === target);
    $('general').hidden = target !== target.parentNode.firstElementChild;
    $('backup').hidden = !$('general').hidden;
    if (!$('backup').hidden) refreshSnapshots();
  };
  $('settingsMenuBtn').onclick = (e) => {
    e.stopPropagation();
    const menu = $('settingsMenu');
    const open = menu.hidden;
    if (open && !$('backup').hidden) refreshSnapshots();
    menu.hidden = !open;
    $('settingsMenuBtn').setAttribute('aria-expanded', String(open));
  };
  $('settingsMenu').onclick = (e) => e.stopPropagation();
  const onModuleToggle = (key, inputEl) => {
    const nextNav = key === 'nav' ? inputEl.checked : viewPrefs.showNav;
    const nextNotes = key === 'notes' ? inputEl.checked : viewPrefs.showNotes;
    if (!nextNav && !nextNotes) {
      inputEl.checked = true;
      showToast('至少保留 1 个显示模块');
      return;
    }
    viewPrefs.showNav = nextNav;
    viewPrefs.showNotes = nextNotes;
    if (nextNav && nextNotes && viewPrefs.lastView) {
      state.activeView = viewPrefs.lastView;
    }
    saveViewPrefs();
    applyViewLayout();
  };
  $('modNavCheck').onchange = () => onModuleToggle('nav', $('modNavCheck'));
  $('modNotesCheck').onchange = () => onModuleToggle('notes', $('modNotesCheck'));
  $('defaultViewPills').onclick = (e) => {
    const btn = e.target.closest('[data-default-view]');
    if (!btn) return;
    viewPrefs.defaultView = btn.dataset.defaultView;
    saveViewPrefs();
    applyViewLayout();
    showToast('已更新启动默认页');
  };
  $('themePills').onclick = (e) => {
    const btn = e.target.closest('[data-theme-choice]');
    if (!btn) return;
    applyTheme(btn.dataset.themeChoice);
  };
}
