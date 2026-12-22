import { needsNotes } from '../platform/records.js';
import { setEditing } from '../ui/edit-mode.js';
import { $ } from '../ui/dom.js';
import { ensureNotes, data, viewPrefs, state, saveViewPrefs } from './store.js';
import { renderEnvBar } from '../features/environments/switch.js';
import { renderGroupTabs, renderUrlGrid } from '../features/navigation/board.js';
import { renderTagRail } from '../features/notes/tags.js';
import { renderMemoGrid, revealMemo } from '../features/notes/notebook.js';

export function applyViewLayout() {
  const bothEnabled = viewPrefs.showNav && viewPrefs.showNotes;
  if (!bothEnabled) state.activeView = viewPrefs.showNav ? 'nav' : 'notes';
  const showNav = state.activeView === 'nav';
  if ($('appRoot').dataset.view !== state.activeView) {
    setEditing('');
    if (state.selecting) {
      state.selecting = false;
      state.selection.clear();
      renderMemoGrid();
    }
  }
  $('appRoot').dataset.view = state.activeView;
  $('urlBoardSection').hidden = !showNav;
  $('notesSection').hidden = showNav;
  $('viewSeg').hidden = !bothEnabled;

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
  if(view==='notes'&&needsNotes()){
    ensureNotes().then(ok=>{if(ok)setActiveView(view)});
    return;
  }
  if (!['nav', 'notes'].includes(view)) return;
  if (view === 'nav' && !viewPrefs.showNav) return;
  if (view === 'notes' && !viewPrefs.showNotes) return;
  if(view==='notes'){renderTagRail();renderMemoGrid();}
  state.activeView = view;
  viewPrefs.lastView = view;
  saveViewPrefs();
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

export function focusMemo(id) {
  const note = data.notes.find((n) => n.id === id);
  if (!note || !viewPrefs.showNotes) return;
  setEditing('');
  state.activeTag = note.archived ? 'ARCHIVED' : 'ALL';
  state.todoOnly = state.selecting = false;
  state.selection.clear();
  state.searchQuery = $('globalSearch').value = '';
  setActiveView('notes');
  renderAll();
  if (![...$('memoGrid').querySelectorAll('article')].some(c=>c.dataset.noteId===id)) { revealMemo(id); renderMemoGrid(); }
  const card = [...$('memoGrid').querySelectorAll('article')].find((c) => c.dataset.noteId === id);
  if (!card) return;
  if (card.querySelector('.memo-body.collapsed')) card.querySelector('[data-expand]')?.click();
  card.tabIndex = -1;
  card.focus({ preventScroll: true });
  card.scrollIntoView({ block: 'center' });
  card.classList.add('located');
  setTimeout(() => card.classList.remove('located'), 2400);
}

export function bindLayout() {
  document.addEventListener('desk-refresh', renderAll);
  for (const button of document.querySelectorAll('[data-edit-mode]')) {
    button.onclick = () => {
      setEditing(button.getAttribute('aria-checked') === 'true' ? '' : button.dataset.editMode);
    };
  }
  $('viewSeg').onclick = (e) => {
    const btn = e.target.closest('[data-view-tab]');
    if (!btn) return;
    setActiveView(btn.dataset.viewTab);
  };
}
