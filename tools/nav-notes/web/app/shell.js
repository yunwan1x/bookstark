import { bindPalette } from '../features/search/palette.js';
import { setEditing } from '../ui/edit-mode.js';
import { $ } from '../ui/dom.js';
import { viewPrefs, state } from './store.js';
import { renderUrlGrid } from '../features/navigation/board.js';
import { closeEnvPopover } from '../features/navigation/quick-menu.js';
import { renderMemoGrid } from '../features/notes/notebook.js';
import { updateSearchBadges, setActiveView } from './layout.js';
import { closeSettingsMenu } from '../features/settings/drawer.js';

export function bindShell() {
  const openPalette = bindPalette();
  const top = $('toTop');
  const checkScroll = () => { top.hidden = scrollY < innerHeight * 0.75; };
  window.addEventListener('scroll', checkScroll, { passive: true });
  top.onclick = () => window.scrollTo({ top: 0, behavior: 'instant' });
  $('searchShortcut').onmousedown = (event) => event.preventDefault();
  const searchInput = $('globalSearch');
  searchInput.oninput = () => {
    state.searchQuery = searchInput.value;
    renderUrlGrid();
    renderMemoGrid();
    updateSearchBadges();
  };
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]') || e.isComposing) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openPalette();
    } else if (e.altKey && !e.ctrlKey && !e.metaKey && ['1', '2'].includes(e.key)) {
      const map = { 1: 'nav', 2: 'notes' };
      if (viewPrefs.showNav && viewPrefs.showNotes) {
        e.preventDefault();
        setActiveView(map[e.key]);
      }
    } else if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) {
      e.preventDefault();
      searchInput.focus();
    } else if (e.key === 'Escape') {
      closeEnvPopover();
      closeSettingsMenu();
      if ($('appRoot').dataset.editing) {
        setEditing('');
      } else if (document.activeElement === searchInput && searchInput.value) {
        searchInput.value = '';
        state.searchQuery = '';
        renderUrlGrid();
        renderMemoGrid();
        updateSearchBadges();
      }
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#settingsDropdown')) {
      closeSettingsMenu();
    }
    if (!e.target.closest('#envPopover') && !e.target.closest('[data-open-env-pop]')) {
      closeEnvPopover();
    }
  });
  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.onclick = () => btn.closest('dialog')?.close();
  });
}
