import { focusText } from './live-markdown.js';
import { bindInsertTools } from './insert.js';
import { $, genId, showToast } from '../../ui/dom.js';
import { data, state, saveData } from '../../app/store.js';
import { renderTagRail } from './tags.js';
import { matchesView, renderMemoGrid } from './notebook.js';
import { filterName } from './syntax.js';
import { readDraft, writeDraft } from './drafts.js';

const partialTag = (ta) =>
  ta.value.slice(0, ta.selectionStart).match(/(?:^|[\s,，;；(（\[【])#([\u4e00-\u9fa5A-Za-z0-9_./-]*)$/);

export function bindComposer() {
  bindInsertTools($('noteInput'));
  let prefill = '';
  $('noteInput').value = readDraft('new')?.text || '';
  function markDraft(saved) {
    const exists = !!$('noteInput').value && $('noteInput').value !== prefill;
    $('write').lastChild.textContent = exists ? ' 续写' : ' 新建';
    $('syncStatus').textContent = !exists ? '' : saved ? '草稿已保存' : '草稿未保存';
  }
  markDraft(true);
  const fold = () => $('noteComposer').querySelector(':focus')?.blur();
  // Some touch browsers blur the textarea before the tapped button receives a click.
  $('noteComposer').addEventListener('mousedown', (event) => {
    if (event.target.closest('button')) event.preventDefault();
  });
  $('noteComposer').addEventListener('keydown', (e) => {
    if (e.key === "Escape" && !e.isComposing) { e.stopPropagation(); fold(); }
  });
  $('write').onclick = () => {
    const composer = $('noteComposer');
    composer.classList.add('opening');
    const input = $('noteInput');
    const name = filterName(state.activeTag);
    if (!input.value || input.value === prefill) {
      prefill = name ? '#' + name + ' ' : '';
      input.value = prefill;
    }
    composer.dispatchEvent(new Event('editor-reset'));
    focusText(input);
    input.dispatchEvent(new Event('input'));
    composer.classList.remove('opening');
  };
  $('quickTagChips').onclick = (e) => {
    const btn = e.target.closest('[data-insert-tag]');
    if (!btn) return;
    const ta = $('noteInput');
    const tagText = '#' + btn.dataset.insertTag + ' ';
    const partial = partialTag(ta);
    const start = ta.selectionStart - (partial ? partial[1].length + 1 : 0);
    const end = ta.selectionEnd ?? ta.value.length;
    const prefix = start > 0 && !/\s/.test(ta.value[start - 1]) ? ' ' : '';
    ta.value = ta.value.slice(0, start) + prefix + tagText + ta.value.slice(end);
    const nextPos = start + prefix.length + tagText.length;
    focusText(ta);
    ta.setSelectionRange(nextPos, nextPos);
    ta.dispatchEvent(new Event('input'));
  };

  $('noteInput').oninput = ({ target }) => {
    if (target.value !== prefill) prefill = '';
    markDraft(writeDraft('new', { text: target.value === prefill ? '' : target.value }));
    const partial = partialTag(target);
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
      focusText(ta);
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
    if (!saveData('速记已保存')) {
      data.notes.shift();
      return;
    }
    ta.value = '';
    ta.form.dispatchEvent(new Event('editor-reset'));
    prefill = '';
    writeDraft('new');
    markDraft(true);
    state.todoOnly = false;
    $('noteComposer').classList.remove('suggesting');
    if (!matchesView(data.notes[0], state.activeTag)) state.activeTag = 'ALL';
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
    if (!e.isComposing && (e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      submitComposer();
    }
  });
}
