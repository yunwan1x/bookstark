import { focusText } from './live-markdown.js';
import { bindInsertTools } from './insert.js';
import { $, genId, showToast } from '../../ui/dom.js';
import { data, state, commitData } from '../../app/store.js';
import { renderTagRail } from './tags.js';
import { matchesView, renderMemoGrid } from './notebook.js';
import { refreshAfterNoteSave } from './editor.js';
import { settled, usingRecords } from '../../platform/records.js';
import { filterName } from './syntax.js';
import { readDraft, writeDraft } from './drafts.js';

const partialTag = (ta) =>
  ta.value.slice(0, ta.selectionStart).match(/(?:^|[\s,，;；(（\[【])#([\u4e00-\u9fa5A-Za-z0-9_./-]*)$/);

export function bindComposer() {
  bindInsertTools($('noteInput'));
  let prefill = '', saving = false;
  $('noteInput').value = readDraft('new')?.text || '';
  function markDraft(saved) {
    const exists = !!$('noteInput').value && $('noteInput').value !== prefill;
    $('write').lastChild.textContent = exists ? ' 续写' : ' 新建';
    $('syncStatus').textContent = saving ? '正在保存速记…' : !exists ? '' : saved ? '草稿已保存' : '草稿未保存';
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
  async function submitComposer() {
    if (saving) return;
    const ta = $('noteInput');
    const submitted = ta.value;
    const content = submitted.trim();
    if (!content) {
      showToast('先写点内容再记下来吧');
      focusText(ta);
      return;
    }
    const host = usingRecords();
    writeDraft('new', { text: submitted });
    const now = Date.now();
    const note = { id: genId(), content, pinned: false, archived: false, createdAt: now, updatedAt: now };
    const accepted = commitData({notes:[note,...data.notes]},'速记已保存');
    if (host && !accepted) return;
    const confirmation = host ? settled() : accepted;
    const tag = state.activeTag, todo = state.todoOnly;
    let response;
    saving = true;
    markDraft(true);
    try {
      response = await confirmation;
      if (!host && !response) {
        writeDraft('new',{text:ta.value});
        return;
      }
    } catch {
      $('syncStatus').textContent = '保存未完成，草稿留在当前页面。';
      showToast($('syncStatus').textContent);
      return;
    } finally {
      saving = false;
    }
    if (ta.value === submitted) {
      ta.value = '';
      ta.form.dispatchEvent(new Event('editor-reset'));
      prefill = '';
      if (host || readDraft('new')?.text === submitted) writeDraft('new');
      $('noteComposer').classList.remove('suggesting');
      fold();
    }
    markDraft(true);
    if (state.activeTag === tag && state.todoOnly === todo) {
      state.todoOnly = false;
      if (!matchesView(note, state.activeTag)) state.activeTag = 'ALL';
    }
    renderTagRail();
    refreshAfterNoteSave(renderMemoGrid);
    showToast(response?.offlineQueued ? '已存入本机待同步队列。' : '已记下来');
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
