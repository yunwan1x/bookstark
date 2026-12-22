import { focusText } from './live-markdown.js';
import { $, esc } from '../../ui/dom.js';
import { state } from '../../app/store.js';
import { computeTagStats, PRESET_TAGS, renderTagRail, tagTone } from './tags.js';
import { applyTags, filterKey, parseTags, validTag } from './syntax.js';
import { tagDetails, editTag } from './tag-manager.js';

export const tagDialog = `
<dialog id="tagDialog" class="modal" aria-labelledby="tagTitle">
  <div class="modal-box">
    <div class="tag-header">
      <button type="button" id="tagBack" aria-label="返回标签列表" hidden><i class="fa-solid fa-arrow-left"></i></button>
      <h2 id="tagTitle"></h2>
      <button type="button" id="manageTags">管理</button>
      <button type="button" id="tagClose" aria-label="关闭标签面板" autofocus><i class="fa-solid fa-xmark"></i></button>
    </div>
    <div id="tagBrowser">
      <label class="tag-search"><i class="fa-solid fa-magnifying-glass"></i>
        <input type="search" id="tagSearch" aria-label="搜索标签" autocomplete="off" enterkeyhint="search">
      </label>
      <div id="tagChoices"></div>
      <div id="tagSelection">
        <span id="tagSummary" aria-live="polite"></span>
        <button type="button" class="btn" id="tagCancel">取消</button>
        <button type="button" class="btn btn-primary" id="applyTags">完成</button>
      </div>
    </div>
    ${tagDetails}
  </div>
</dialog>`;

const labelFor = (name) =>
  '<span class="tag-dot dot-' + tagTone(name) + '"></span><span>#' + esc(name) + '</span>';

export function bindTagPicker(renderMemoGrid, updateSearchBadges) {
  const dialog = $('tagDialog');
  const search = $('tagSearch');
  const list = $('tagChoices');
  let mode, stats, input, selection, choices, applyBatch;

  function refreshNotes() {
    renderTagRail();
    renderMemoGrid();
    updateSearchBadges();
  }

  function renderChoices() {
    const selecting = mode === 'select';
    const managing = mode === 'manage';
    const query = search.value.trim().replace(/^#/, '');
    const rows = [];
    function addRow(key, label, count, checked) {
      const mark = managing ? 'ellipsis' : checked ? 'check' : '';
      rows.push(`<button type="button" class="tag-choice" data-key="${esc(key)}"
        ${managing ? '' : 'aria-pressed="' + checked + '"'}>
        ${label}<small>${count ?? ''}</small>
        <i class="fa-solid ${mark ? 'fa-' + mark : ''}"></i></button>`);
    }
    if (mode === 'filter' && !query) {
      addRow('ALL', '<i class="fa-solid fa-layer-group"></i><span>全部记录</span>',
        stats.totalActive, state.activeTag === 'ALL');
      addRow(':untagged', '<i class="fa-solid fa-inbox"></i><span>未分类</span>',
        stats.untaggedCount, state.activeTag === ':untagged');
    }
    if (selecting && query && !choices.has(query)) {
      rows.push(validTag(query)
        ? `<button type="button" class="tag-create" data-create="${esc(query)}">
             <i class="fa-solid fa-plus"></i> 新建并选中 #${esc(query)}</button>`
        : '<p>标签限 1–24 个中文、字母、数字或 _ . / -，不能以点结尾。</p>');
    }
    for (const [name, count] of choices) {
      if (!name.toLowerCase().includes(query.toLowerCase())) continue;
      const key = filterKey(name);
      addRow(key, labelFor(name), count, selecting ? selection.has(name) : state.activeTag === key);
    }
    const details = $('tagDetails');
    if (list.contains(details)) {
      $('tagBrowser').after(details);
      details.hidden = $('tagBack').hidden = true;
      $('manageTags').hidden = selecting;
    }
    list.innerHTML = rows.join('') || '<p>' +
      (query ? '找不到这个标签' : '还没有标签，写速记时可以添加。') + '</p>';
    $('tagSummary').textContent = '已选 ' + selection.size + ' 个';
  }

  function showList(next, reset = true) {
    mode = next;
    const selecting = mode === 'select';
    const managing = mode === 'manage';
    stats = computeTagStats(mode !== 'filter');
    choices = new Map(stats.sortedTags);
    if (selecting) {
      const names = new Set([...selection, ...choices.keys(), ...PRESET_TAGS]);
      choices = new Map([...names].map((name) => [name, choices.get(name)]));
    }
    $('tagDetails').hidden = $('tagBack').hidden = true;
    $('tagBrowser').hidden = false;
    $('tagTitle').textContent = selecting ? '选择标签' : managing ? '管理标签' : '筛选标签';
    $('manageTags').hidden = selecting;
    $('manageTags').textContent = managing ? '返回筛选' : '管理';
    $('tagSelection').hidden = !selecting;
    search.placeholder = selecting ? '搜索或新建标签' : '搜索标签';
    if (reset) {
      search.value = '';
      list.scrollTop = 0;
    }
    renderChoices();
  }

  function open(target, batch) {
    applyBatch = batch;
    input = target;
    selection = new Set(target ? parseTags(target.value) : []);
    if (target === $('noteInput')) $('noteComposer').classList.add('opening');
    showList(target || batch ? 'select' : 'filter');
    if (batch) $('tagTitle').textContent = '批量添加标签';
    dialog.showModal();
    if (matchMedia('(pointer: fine)').matches) search.focus();
  }

  function back() {
    showList('manage', false);
    $('manageTags').focus({ preventScroll: true });
  }

  $('openTags').onclick = () => open(null);
  document.addEventListener('choose-batch-tags', (e) => open(null, e.detail));
  for (const [button, field] of [['composeTags', 'noteInput'], ['editTags', 'editNoteText']]) {
    $(button).onclick = () => open($(field));
    $(field).addEventListener('input', () => {
      const tags = parseTags($(field).value);
      const label = $(button).querySelector('span');
      if (button === 'editTags') {
        label.textContent = tags.length ? '#' + tags[0] + (tags.length > 1 ? ' +' + (tags.length - 1) : '') : '＋ 标签';
        $(button).title = tags.length ? '编辑标签 · ' + tags.join('、') : '添加标签';
      } else label.textContent = tags.length ? String(tags.length) : '';
    });
  }
  $('manageTags').onclick = () => showList(mode === 'manage' ? 'filter' : 'manage', false);
  $('tagBack').onclick = back;
  $('tagClose').onclick = $('tagCancel').onclick = () => dialog.close();
  dialog.onclick = (event) => {
    if (event.target === dialog) dialog.close();
  };
  dialog.oncancel = (event) => {
    if (!$('tagDetails').hidden) {
      event.preventDefault();
      back();
    }
  };
  dialog.onclose = () => {
    if (dialog.open) return;
    if (input) focusText(input);
    $('noteComposer').classList.remove('opening');
  };

  search.oninput = () => {
    list.scrollTop = 0;
    renderChoices();
  };
  search.onkeydown = (event) => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      const exact = filterKey(search.value.trim().replace(/^#/, ''));
      const match = [...list.querySelectorAll('[data-key]')].find((b) => b.dataset.key === exact);
      (match || list.querySelector('button'))?.click();
    }
  };

  list.onclick = (event) => {
    if (event.target.closest('#tagDetails')) return;
    const button = event.target.closest('button');
    if (!button) return;
    const { key, create } = button.dataset;
    if (mode === 'filter') {
      state.activeTag = key;
      state.todoOnly = false;
      dialog.close();
      refreshNotes();
      return;
    }
    const name = create || key.replace(/^#/, '');
    if (mode === 'manage') {
      $('manageTags').hidden = true;
      button.after($('tagDetails'));
      $('tagDetails').hidden = $('tagBack').hidden = false;

      editTag(name, choices, () => {
        refreshNotes();
        showList('manage');
        $('manageTags').focus();
      });
      $('tagDetails').scrollIntoView({block:'nearest'});
      return;
    }
    if (selection.has(name)) selection.delete(name);
    else selection.add(name);
    if (create) {
      choices = new Map([[name, undefined], ...choices]);
      search.value = '';
      list.scrollTop = 0;
    }
    const index = [...list.children].indexOf(button);
    renderChoices();
    list.children[create ? 0 : index]?.focus({ preventScroll: true });
  };

  $('applyTags').onclick = async () => {
    if (applyBatch) {
      if (!selection.size) return search.focus();
      const batch = applyBatch, apply = $('applyTags');
      if (apply.disabled) return;
      apply.disabled = true;
      try {
        if (await batch(new Set(selection)) && applyBatch === batch) dialog.close();
      } finally {
        apply.disabled = false;
      }
      return;
    }
    const before = input.value;
    const next = applyTags(before, selection);
    if (next !== before) {
      const { selectionStart, selectionEnd } = input;
      const delta = next.length - before.length;
      input.value = next;
      input.setSelectionRange(Math.max(0, selectionStart + delta), Math.max(0, selectionEnd + delta));
      input.dispatchEvent(new Event('input'));
    }
    dialog.close();
  };
}
