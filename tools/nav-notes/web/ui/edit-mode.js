import { $ } from './dom.js';

export function editControls(view, createButton) {
  return `<div class="edit-controls">
    ${createButton}
    <button type="button" class="mode-switch" role="switch" data-edit-mode="${view}" aria-checked="false">
      ${view === 'nav'
        ? '<i class="fa-solid fa-pen" aria-hidden="true"></i>编辑'
        : '编辑<span class="mode-track" aria-hidden="true"></span>'}
    </button>
  </div>`;
}

export function setEditing(view) {
  const root = $('appRoot');
  root.dataset.editing = view;
  for (const button of root.querySelectorAll('[data-edit-mode]')) {
    button.setAttribute('aria-checked', String(button.dataset.editMode === view));
  }
  syncTargets($('urlGrid'), 'nav');
  syncTargets($('memoGrid'), 'notes');
}

// While editing, each card is a single keyboard target. Its links, tags and
// checkboxes must not perform their usual actions, including via Tab or Enter.
export function syncTargets(grid, view) {
  const editing = $('appRoot').dataset.editing === view;
  for (const card of grid.querySelectorAll('article')) {
    if (editing) {
      card.setAttribute('role', 'button');
      card.tabIndex = 0;
      const label = card.querySelector('.u-txt strong,.memo-body')?.textContent || card.textContent;
      card.setAttribute('aria-label', '编辑 ' + label.trim().slice(0, 64));
    } else {
      card.removeAttribute('role');
      card.removeAttribute('tabindex');
      card.removeAttribute('aria-label');
    }
    for (const child of card.children) child.inert = editing;
  }
}

export function bindItemEditing(grid, view, open, hold = open) {
  const find = (e) => e.target.closest('article');
  const editing = () => $('appRoot').dataset.editing === view;
  let timer, start, held;
  function cancel() {
    clearTimeout(timer);
    start = null;
  }
  grid.addEventListener('pointerdown', (e) => {
    cancel();
    held = null;
    const card = find(e);
    if (card?.querySelector('[data-select-note]') || !card || e.button !== 0 || !e.isPrimary || editing()) return;
    start = e;
    timer = setTimeout(() => {
      cancel();
      if (!card.getClientRects().length || document.querySelector('dialog[open]')) return;
      held = card;
      hold(card);
    }, 550);
  });
  grid.addEventListener('pointermove', (e) => {
    if (start && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > 9) cancel();
  });
  for (const event of ['pointerup', 'pointercancel', 'pointerleave', 'dragstart']) {
    grid.addEventListener(event, cancel);
  }
  grid.addEventListener('contextmenu', (e) => {
    const card = find(e);
    if (!card) return;
    e.preventDefault();
    cancel();
    if (held !== card) hold(card);
    held = card;
  });
  grid.addEventListener(
    'click',
    (e) => {
      const card = find(e);
      if (!card || (!editing() && held !== card)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (held !== card) open(card);
      held = null;
    },
    true,
  );
  grid.addEventListener('keydown', (e) => {
    if (editing() && !e.repeat && find(e) && ['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      open(find(e));
    }
  });
}
