import { bindTrash, refreshTrash } from './trash.js';
import { needsNotes } from '../../platform/records.js';
import { ensureNotes } from '../../app/store.js';
import { refreshSnapshots } from './history.js';
import { $, showToast } from '../../ui/dom.js';
import { DEVICE_THEME_KEY, writeDevicePref } from '../../platform/storage.js';
import { viewPrefs, state, saveViewPrefs } from '../../app/store.js';
import { applyViewLayout } from '../../app/layout.js';

const system = matchMedia('(prefers-color-scheme: dark)');
let themeChoice;

export function applyTheme(theme = 'system') {
  themeChoice = theme;
  const dark = theme === 'dark' || (theme === 'system' && system.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  for (const button of document.querySelectorAll('[data-theme-choice]')) {
    button.classList.toggle('active', button.dataset.themeChoice === theme);
  }
  writeDevicePref(DEVICE_THEME_KEY, theme);
}

function updateDisplay() {
  const root = document.documentElement;
  root.dataset.density = viewPrefs.compact ? 'compact' : 'normal';
  root.classList.toggle('lightweight', viewPrefs.lightweight);
  $('compactMode').checked = viewPrefs.compact;
  $('lightMode').checked = viewPrefs.lightweight;
}

export function closeSettingsMenu() {
  $('settingsMenu').close();
  $('settingsMenu').hidden = true;
  $('settingsMenuBtn').setAttribute('aria-expanded', 'false');
}

export function bindDrawer() {
  system.addEventListener('change', () => { if (themeChoice === 'system') applyTheme('system'); });
  for (const [id, key] of [['compactMode', 'compact'], ['lightMode', 'lightweight']]) {
    $(id).onchange = () => {
      viewPrefs[key] = $(id).checked;
      if (!saveViewPrefs()) viewPrefs[key] = !viewPrefs[key];
      updateDisplay();
    };
  }
  updateDisplay();
  $('closeSettings').onclick = closeSettingsMenu;
  const cancelPurge = bindTrash();
  $('settingsMenu').oncancel = (event) => {
    if (cancelPurge()) event.preventDefault();
    else closeSettingsMenu();
  };
  function updatePanel() {
    refreshTrash();
    if (!$('backup').hidden) {
      refreshSnapshots();
      document.dispatchEvent(new Event('sync-status'));
    }
  }
  $('settingsTabs').onclick = ({ target }) => {
    const selected = target.closest('button');
    if (!selected || selected.classList.contains('active')) return;
    for (const tab of $('settingsTabs').children) {
      const active = tab === selected;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-pressed', String(active));
      $(tab.getAttribute('aria-controls')).hidden = !active;
    }
    updatePanel();
  };
  $('settingsMenuBtn').onclick = async () => {
    if (needsNotes() && !await ensureNotes()) return;
    const menu = $('settingsMenu');
    const open = menu.hidden;
    if (open) updatePanel();
    if (!open) return closeSettingsMenu();
    menu.hidden = false;
    menu.showModal();
    $('settingsMenuBtn').setAttribute('aria-expanded', String(open));
  };
  $('settingsMenu').onclick = (e) => {
    if (e.target !== e.currentTarget) return;
    const box = e.target.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
      closeSettingsMenu();
  };
  const onModuleToggle = (key, inputEl) => {
    const nextNav = key === 'nav' ? inputEl.checked : viewPrefs.showNav;
    const nextNotes = key === 'notes' ? inputEl.checked : viewPrefs.showNotes;
    if (!nextNav && !nextNotes) {
      inputEl.checked = true;
      showToast('至少保留 1 个显示模块');
      return;
    }
    const previous = { ...viewPrefs };
    viewPrefs.showNav = nextNav;
    viewPrefs.showNotes = nextNotes;
    if (!saveViewPrefs()) {
      Object.assign(viewPrefs, previous);
      applyViewLayout();
      return;
    }
    if (nextNav && nextNotes && viewPrefs.lastView) {
      state.activeView = viewPrefs.lastView;
    }
    applyViewLayout();
  };
  $('modNavCheck').onchange = () => onModuleToggle('nav', $('modNavCheck'));
  $('modNotesCheck').onchange = () => onModuleToggle('notes', $('modNotesCheck'));
  $('defaultViewPills').onclick = (e) => {
    const btn = e.target.closest('[data-default-view]');
    if (!btn) return;
    const previous = viewPrefs.defaultView;
    viewPrefs.defaultView = btn.dataset.defaultView;
    if (!saveViewPrefs()) { viewPrefs.defaultView = previous; return; }
    applyViewLayout();
    showToast('已更新启动默认页');
  };
  $('themePills').onclick = (e) => {
    const btn = e.target.closest('[data-theme-choice]');
    if (!btn) return;
    applyTheme(btn.dataset.themeChoice);
  };
}
