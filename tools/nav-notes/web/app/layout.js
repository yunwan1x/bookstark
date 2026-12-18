import { $ } from '../ui/dom.js';
import { viewPrefs, state, saveViewPrefs } from './store.js';
import { renderEnvBar } from '../features/environments/switch.js';
import { renderGroupTabs, renderUrlGrid } from '../features/navigation/board.js';
import { closeEnvPopover } from '../features/navigation/quick-menu.js';
import { renderTagRail } from '../features/notes/tags.js';
import { renderMemoGrid } from '../features/notes/notebook.js';

export function applyViewLayout() {
  $('appRoot').dataset.view =
    viewPrefs.showNav && viewPrefs.showNotes ? state.activeView : viewPrefs.showNav ? 'nav' : 'notes';
  const bothEnabled = viewPrefs.showNav && viewPrefs.showNotes;
  if (!bothEnabled) {
    state.activeView = viewPrefs.showNav ? 'nav' : 'notes';
  } else if (!['nav', 'notes', 'all'].includes(state.activeView)) {
    state.activeView = 'nav';
  }
  const showNavPanel = viewPrefs.showNav && (state.activeView === 'nav' || state.activeView === 'all');
  const showNotesPanel =
    viewPrefs.showNotes && (state.activeView === 'notes' || state.activeView === 'all');

  $('urlBoardSection').hidden = !showNavPanel;
  $('notesSection').hidden = !showNotesPanel;
  $('viewSeg').hidden = !bothEnabled;

  const singleNav = showNavPanel && !showNotesPanel;
  document.querySelector('.clock-face').disabled = singleNav;
  $('appRoot').classList.toggle('single-nav-mode', singleNav);
  if (singleNav) {
    $('urlBoardBody').hidden = false;
    $('toggleBoardBtn').setAttribute('aria-expanded', 'true');
  } else {
    $('urlBoardBody').hidden = state.boardCollapsed;
    $('toggleBoardBtn').setAttribute('aria-expanded', String(!state.boardCollapsed));
  }

  $('viewSeg')
    .querySelectorAll('[data-view-tab]')
    .forEach((btn) => {
      const on = btn.dataset.viewTab === state.activeView;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', String(on));
    });

  $('modNavCheck').checked = viewPrefs.showNav;
  $('modNotesCheck').checked = viewPrefs.showNotes;
  $('defaultViewPills')
    .querySelectorAll('[data-default-view]')
    .forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.defaultView === viewPrefs.defaultView);
    });

  updateSearchBadges();
}

export function updateSearchBadges() {
  const q = state.searchQuery.trim();
  const navBadge = $('navSearchBadge');
  const notesBadge = $('notesSearchBadge');
  if (!navBadge || !notesBadge) return;
  if (q && state.activeView === 'notes' && viewPrefs.showNav && state.lastUrlMatchCount > 0) {
    navBadge.textContent = String(state.lastUrlMatchCount);
    navBadge.hidden = false;
  } else {
    navBadge.hidden = true;
  }
  if (q && state.activeView === 'nav' && viewPrefs.showNotes && state.lastMemoMatchCount > 0) {
    notesBadge.textContent = String(state.lastMemoMatchCount);
    notesBadge.hidden = false;
  } else {
    notesBadge.hidden = true;
  }
}

export function setActiveView(view) {
  if (!['nav', 'notes', 'all'].includes(view)) return;
  if (view === 'nav' && !viewPrefs.showNav) return;
  if (view === 'notes' && !viewPrefs.showNotes) return;
  if (view === 'all' && !(viewPrefs.showNav && viewPrefs.showNotes)) return;
  state.activeView = view;
  viewPrefs.lastView = view;
  saveViewPrefs();
  closeEnvPopover();
  applyViewLayout();
}

export function renderAll() {
  renderEnvBar();
  renderGroupTabs();
  renderUrlGrid();
  renderTagRail();
  renderMemoGrid();
  applyViewLayout();
}

export function bindLayout() {
  $('viewSeg').onclick = (e) => {
    const btn = e.target.closest('[data-view-tab]');
    if (!btn) return;
    setActiveView(btn.dataset.viewTab);
  };
}
