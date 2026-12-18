import { looksLikeCommandOrPath } from './commands.js';
import { $, genId, showToast } from '../../ui/dom.js';
import { data, state, saveData } from '../../app/store.js';
import { renderTagRail } from './tags.js';
import { renderMemoGrid } from './notebook.js';

export function bindComposer() {
  const input = $('noteInput');
  const mirror = $('draftLight');
  function markLines() {
    const lines = input.value.split('\n');
    mirror.replaceChildren(
      ...lines.map((line) => {
        const div = document.createElement('div');
        div.textContent = line || '\u200b';
        if (looksLikeCommandOrPath(line)) div.className = 'draft-command';
        return div;
      }),
    );
    mirror.scrollTop = input.scrollTop;
  }
  input.addEventListener('scroll', () => {
    mirror.scrollTop = input.scrollTop;
  });
  input.addEventListener('focus', markLines);
  input.addEventListener('input', markLines);
  const fold = () => $('noteComposer').querySelector(':focus')?.blur();
  $('closeDraft').onclick = $('foldDraft').onclick = fold;
  $('noteComposer').addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.isComposing) fold();
  });
  $('filterTab').onclick = () => $('notesSection').classList.toggle('filters-open');
  $('writeTab').onclick = $('write').onclick = () => {
    const composer = $('noteComposer');
    composer.classList.add('opening');
    $('noteInput').focus();
    composer.classList.remove('opening');
  };
  $('quickTagChips').onclick = (e) => {
    const btn = e.target.closest('[data-insert-tag]');
    if (!btn) return;
    const ta = $('noteInput');
    const tagText = '#' + btn.dataset.insertTag + ' ';
    const partial = ta.value.slice(0, ta.selectionStart).match(/#[^#\s]*$/);
    const start = ta.selectionStart - (partial?.[0].length || 0);
    const end = ta.selectionEnd ?? ta.value.length;
    const prefix = start > 0 && !/\s/.test(ta.value[start - 1]) ? ' ' : '';
    ta.value = ta.value.slice(0, start) + prefix + tagText + ta.value.slice(end);
    const nextPos = start + prefix.length + tagText.length;
    $('noteComposer').classList.remove('suggesting');
    for (const chip of $('quickTagChips').children) chip.hidden = chip.dataset.extra === 'true';
    ta.focus();
    ta.setSelectionRange(nextPos, nextPos);
    markLines();
  };

  $('noteInput').oninput = ({ target }) => {
    const partial = target.value.slice(0, target.selectionStart).match(/#([^#\s]*)$/);
    $('noteComposer').classList.toggle('suggesting', !!partial);
    for (const chip of $('quickTagChips').children) {
      chip.hidden = partial
        ? !chip.dataset.insertTag.startsWith(partial[1])
        : chip.dataset.extra === 'true';
    }
  };

  // Note Composer Submit
  function submitComposer() {
    const ta = $('noteInput');
    const content = ta.value.trim();
    if (!content) {
      showToast('先写点内容再记下来吧');
      ta.focus();
      return;
    }
    const now = Date.now();
    data.notes.unshift({
      id: genId(),
      content,
      pinned: false,
      archived: false,
      createdAt: now,
      updatedAt: now,
    });
    if (!saveData('随记已保存')) {
      data.notes.shift();
      return;
    }
    ta.value = '';
    mirror.replaceChildren();
    $('noteComposer').classList.remove('suggesting');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      $('noteComposer').animate(
        [
          { transform: 'rotateX(-12deg) translateY(-12px)', opacity: 0.6 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 260 },
      );
    }
    if (state.activeTag === 'ARCHIVED') state.activeTag = 'ALL';
    fold();
    renderTagRail();
    renderMemoGrid();
    showToast('已记下来');
  }
  $('noteComposer').onsubmit = (e) => {
    e.preventDefault();
    submitComposer();
  };
  $('noteInput').addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      submitComposer();
    }
  });
}
