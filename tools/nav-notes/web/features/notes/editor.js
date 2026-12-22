import { focusText } from './live-markdown.js';
import { outline } from '../../ui/outline.js';
import { insertTools, bindInsertTools } from './insert.js';
import { setEditing } from '../../ui/edit-mode.js';
import { $, genId, showToast } from '../../ui/dom.js';
import { data, commitData, viewPrefs } from '../../app/store.js';
import { settled, usingRecords } from '../../platform/records.js';
import { options, refresh } from '../../ui/sheet.js';
import { recycle } from '../settings/trash.js';
import { readDraft, writeDraft } from './drafts.js';
import { fenceAt, tableAt } from './blocks.js';
import { tagPrefix } from './syntax.js';
import { confirmDelete } from '../../ui/confirm-delete.js';

export const noteDialog = `
<dialog class="modal" id="noteDialog" aria-labelledby="editNoteTitle">
  <form class="modal-box" id="editNoteForm" aria-label="编辑速记">
    <div class="modal-head">
      <h2 id="editNoteTitle">编辑速记</h2>

      <button type="button" class="icon-close" data-fold-edit aria-label="收起并保留草稿" title="收起并保留草稿">${outline("close")}</button>
    </div>
    <div class="modal-body">
      ${insertTools}
      <textarea id="editNoteText" aria-label="速记内容" required autofocus></textarea>
    </div>
    <div class="modal-foot">
      <button type="button" id="editTags" class="tag-trigger" aria-haspopup="dialog">
        <span>＋ 标签</span>
      </button>
      <details id="editExtras">
        <summary aria-label="更多速记操作" title="关联网址、置顶、归档和删除">⋯</summary>
        <div class="editor-actions">
          <label id="noteLinkField" class="note-link-field">${outline("link")}
            <select id="noteLink" aria-label="关联网址"></select>
          </label>
          <div class="note-options">
            <button type="button" class="btn" id="pinNote" aria-pressed="false">${outline("pin")} 置顶</button>
            <button type="button" class="btn" id="archiveNote" aria-pressed="false">${outline("archive")} 归档</button>
          </div>
          <button type="button" class="btn btn-danger-ghost" id="deleteNote">${outline("trash")} 删除</button>
        </div>
      </details>
      <span id="editStatus" role="status"></span>
      <div class="modal-foot-right">
        <button type="button" class="btn" data-cancel-edit>取消</button>
        <button type="submit" class="btn btn-primary">保存</button>
      </div>
    </div>
  </form>
</dialog>`;

function updateOptions(pinned, archived) {
  $('pinNote').setAttribute('aria-pressed', String(pinned));
  $('archiveNote').setAttribute('aria-pressed', String(archived));
  $('pinNote').title = pinned ? '取消置顶' : '置顶';
  $('archiveNote').title = archived ? '恢复到列表' : '归档';
  $('editExtras').classList.toggle('has-options', pinned || archived || !!$('noteLink').value);
}

const changedDraft = '原文已变化，草稿仍保留。请先复制草稿，或取消后重新打开原文。';
const changedMetadata = '归档、置顶或关联网址有变化，草稿仍保留。请核对后再保存。';
const waitingSave = '正在保存速记…';
const failedSave = '保存未完成，草稿留在当前页面。';
const offlineSave = '已存入本机待同步队列。';
const pendingEdits = new Set();
let activeEdit, deferredRefresh;

function metadata(note) {
  return {
    flags: (note?.pinned ? 1 : 0) | (note?.archived ? 2 : 0),
    linkId: typeof note?.linkId === 'string' ? note.linkId : '',
  };
}

function isMetadata(value) {
  return Number.isInteger(value?.flags) && value.flags >= 0 && value.flags <= 3 && typeof value.linkId === 'string';
}

function mergeMetadata(current, base, draft) {
  const value = {}, nextBase = {};
  let conflict = false;
  // Pin and archive are one choice; never combine two incompatible choices.
  for (const key of ['flags', 'linkId']) {
    const bothChanged = current[key] !== base[key] && draft[key] !== base[key] && draft[key] !== current[key];
    value[key] = draft[key] === base[key] ? current[key] : draft[key];
    nextBase[key] = bothChanged ? base[key] : current[key];
    conflict ||= bothChanged;
  }
  return { value, base: nextBase, conflict };
}

export function refreshAfterNoteSave(render = refresh) {
  if (activeEdit?.open) deferredRefresh = render;
  else {
    deferredRefresh = null;
    render();
  }
}

function taskMarks(content) {
  // Match the editable checkboxes in a saved card, excluding code and tables.
  const body = content.slice(tagPrefix(content).length).trimStart();
  let offset = content.length - body.length;
  const lines = body.split('\n'), result = [];
  const lineAt = index => lines[index]?.replace(/\r$/, '');
  for (let i = 0; i < lines.length; i++) {
    const line = lineAt(i), start = offset;
    offset += lines[i].length + 1;
    const next = delta => lineAt(i + delta);
    const fence = fenceAt(line, next);
    const table = !fence && tableAt(line, next);
    if (fence || table) {
      const skip = fence ? fence.size - 1 : table.rows.length;
      for (let j = 0; j < skip; j++) offset += lines[++i].length + 1;
      continue;
    }
    const task = line.match(/^- \[([ xX])\] (.+)$/);
    if (task) result.push({ offset: start + 3, label: task[2] });
  }
  return result;
}

function mergeDraftTaskMarks(base, saved, draft) {
  if (base.length !== saved.length) return null;
  const before = taskMarks(base);
  const changes = [];
  let start = 0;
  for (let i = 0; i < before.length; i++) {
    const { offset, label } = before[i];
    if (base.slice(start, offset) !== saved.slice(start, offset)) return null;
    if (base[offset] !== saved[offset]) {
      // The card only writes a checked x or an unchecked space.
      if (saved[offset] !== ' ' && saved[offset] !== 'x') return null;
      changes.push({ i, label, mark: saved[offset] });
    }
    start = offset + 1;
  }
  if (!changes.length || base.slice(start) !== saved.slice(start)) return null;

  const after = taskMarks(draft);
  const sameOrder = before.length === after.length && before.every((task, i) => task.label === after[i].label);
  const uniqueByLabel = (tasks) => {
    const index = new Map();
    for (const task of tasks) index.set(task.label, index.has(task.label) ? null : task);
    return index;
  };
  const beforeLabels = !sameOrder && uniqueByLabel(before);
  const afterLabels = !sameOrder && uniqueByLabel(after);
  const patch = [];
  for (const { i, label, mark } of changes) {
    // Whole ordered task lists can keep repeated labels by occurrence. If the
    // draft adds or moves tasks, only match a uniquely named task.
    const task = sameOrder ? after[i] : beforeLabels.get(label) && afterLabels.get(label);
    if (!task) return null;
    patch.push({ offset: task.offset, mark });
  }
  patch.sort((a, b) => a.offset - b.offset);
  let merged = '', at = 0;
  for (const { offset, mark } of patch) {
    merged += draft.slice(at, offset) + mark;
    at = offset + 1;
  }
  return merged + draft.slice(at);
}

// The same form is used for a new linked note from the URL menu and inline edits.
// Park it back outside the feed before replacing the list, retaining its listeners.
export function parkEditor() {
  const form = $('editNoteForm');
  if (!form.closest('#memoGrid')) return;
  if (activeEdit) activeEdit.open = false;
  form.previousElementSibling.hidden = false;
  $('noteDialog').append(form);
  form.removeAttribute('data-inline');
}

export function openNoteEditor(id, link) {
  parkEditor();
  const card = id && [...$('memoGrid').querySelectorAll('article')].find(c => c.dataset.noteId === id);
  if (id && !card) return;
  const note = id ? data.notes.find((n) => n.id === id) : { content: '', linkId: link?.id };
  if (!note) return;
  const form = $('editNoteForm');
  $('editExtras').open = false;
  form.dataset.id = id || '';
  form.dataset.key = id ? 'edit-' + id : 'link-' + link.id;
  const draft = readDraft(form.dataset.key);
  const hasDraft = typeof draft?.base === 'string' && typeof draft?.text === 'string';
  const merged = !hasDraft ? null : draft.base === note.content || draft.text.trim() === note.content ? draft.text
    : mergeDraftTaskMarks(draft.base, note.content, draft.text);
  const restored = merged !== null;
  const conflict = hasDraft && !restored;
  const text = hasDraft ? merged ?? draft.text : note.content;
  const currentMeta = metadata(note);
  const knownBase = hasDraft && isMetadata(draft.baseMeta);
  // Old drafts never recorded which option the user changed. Recover their
  // text but do not use those stale defaults to replace a saved setting.
  const meta = knownBase ? mergeMetadata(currentMeta, draft.baseMeta, metadata(draft))
    : { value: currentMeta, base: currentMeta, conflict: false };
  const legacy = hasDraft && !knownBase &&
    (metadata(draft).flags !== currentMeta.flags || metadata(draft).linkId !== currentMeta.linkId);
  activeEdit = { key: form.dataset.key, id, baseMeta: meta.base, open: true };
  $('editNoteTitle').textContent = id ? '编辑速记' : '新建关联速记';
  $('deleteNote').hidden = !id;
  $('noteLinkField').hidden = !viewPrefs.showNav || !data.links.length;
  const choices = data.links.map((l) => ({ id: l.id, name: l.title }));
  for (const linkId of [currentMeta.linkId, meta.value.linkId]) {
    if (linkId && !choices.some((item) => item.id === linkId)) choices.push({ id: linkId, name: '原网址已移除' });
  }
  $('noteLink').innerHTML = '<option value="">关联网址（可选）</option>' + options(choices, meta.value.linkId);
  $('noteLink').value = meta.value.linkId;
  if (id) {
    card.after(form);
    form.dataset.inline = '';
    card.hidden = true;
  }
  $('editNoteText').value = text;
  $('editStatus').textContent = pendingEdits.has(activeEdit.key) ? waitingSave
    : conflict ? changedDraft : meta.conflict ? changedMetadata
      : legacy ? '草稿已恢复；置顶、归档和关联网址沿用已保存的设置。' : restored ? '草稿已恢复' : '';
  // A real conflict must not become writable just because the editor reopened.
  form.dataset.base = conflict ? draft.base : note.content;
  updateOptions(!!(meta.value.flags & 1), !!(meta.value.flags & 2));
  form.dispatchEvent(new Event('editor-reset'));
  if (!id) $('noteDialog').showModal();
  form.dataset.loading = 'true';
  $('editNoteText').dispatchEvent(new Event('input'));
  delete form.dataset.loading;
  focusText($('editNoteText'));
  form.scrollIntoView({ block: 'nearest' });
  $('editNoteText').setSelectionRange(text.length, text.length);
  if (pendingEdits.has(activeEdit.key)) return;
  if (conflict) showToast(changedDraft);
  else if (meta.conflict) showToast(changedMetadata);
  else if (restored) showToast('已恢复未提交的草稿');
}

export function bindNoteEditor() {
  bindInsertTools($('editNoteText'));
  const form = $('editNoteForm');
  const extras = $('editExtras');
  document.addEventListener('pointerdown', e => {
    if (extras.open && !extras.contains(e.target) && !document.querySelector('#deleteDialog[open]')) extras.open = false;
  });
  const pressed = (id) => $(id).getAttribute('aria-pressed') === 'true';
  const field = $('editNoteText');
  const currentNote = () => data.notes.find(n => n.id === form.dataset.id);
  const hasConflict = () => form.dataset.id && currentNote()?.content !== form.dataset.base;
  const draftValue = () => ({
    base: form.dataset.base, baseMeta: activeEdit.baseMeta, text: field.value,
    pinned: pressed('pinNote'), archived: pressed('archiveNote'), linkId: $('noteLink').value,
  });
  function draft() {
    if (!activeEdit) return;
    const value = draftValue();
    const saved = writeDraft(activeEdit.key, value);
    const metaConflict = form.dataset.id && mergeMetadata(metadata(currentNote()), value.baseMeta, metadata(value)).conflict;
    $('editStatus').textContent = !saved ? '暂未保存'
      : pendingEdits.has(activeEdit.key) ? waitingSave : hasConflict() ? changedDraft : metaConflict ? changedMetadata : '草稿已保存';
  }
  $('pinNote').onclick = () => { updateOptions(!pressed('pinNote'), false); draft(); };
  $('archiveNote').onclick = () => { updateOptions(false, !pressed('archiveNote')); draft(); };
  $('noteLink').onchange = () => {
    updateOptions(pressed('pinNote'), pressed('archiveNote'));
    draft();
  };
  field.oninput = () => {
    if (!form.dataset.loading) draft();

  };
  function fold() {
    if (activeEdit) activeEdit.open = false;
    parkEditor();
    $('noteDialog').close();
    if (!data.notes.length) setEditing('');
    if (deferredRefresh) refreshAfterNoteSave(deferredRefresh);
  }
  function finish() {
    writeDraft(form.dataset.key);
    fold();
  }
  form.querySelector('[data-cancel-edit]').onclick = () => {
    if (activeEdit && pendingEdits.has(activeEdit.key)) return showToast(waitingSave);
    finish();
  };
  form.querySelector('[data-fold-edit]').onclick = fold;
  $('noteDialog').oncancel = fold;
  form.addEventListener('keydown', (e) => {
    if (e.isComposing || e.defaultPrevented) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (extras.open) extras.open = false;
      else fold();
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      form.requestSubmit();
    }
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const edit = activeEdit;
    if (!edit || pendingEdits.has(edit.key)) return;
    const content = field.value.trim();
    if (hasConflict()) return showToast(changedDraft);
    if (!content) return showToast('内容不能为空');
    const desired = metadata(draftValue());
    const result = edit.id ? mergeMetadata(metadata(currentNote()), edit.baseMeta, desired) : { value: desired };
    if (result.conflict) return showToast(changedMetadata);
    const { flags, linkId } = result.value;
    const archived = !!(flags & 2);
    const changes = { content, pinned: !!(flags & 1), archived };
    const now = Date.now();
    const update = (n) => {
      const next = { ...n, ...changes, updatedAt: content === n.content ? n.updatedAt : now };
      if (linkId) next.linkId = linkId;
      else delete next.linkId;
      return next;
    };
    const notes = form.dataset.id
      ? data.notes.map((n) => n.id === form.dataset.id ? update(n) : n)
      : [update({ id: genId(), createdAt: now }), ...data.notes];
    const message = archived ? '已保存到归档' : '速记已保存';
    const host = usingRecords();
    draft();
    const submittedDraft = readDraft(edit.key), submittedText = field.value;
    const accepted = commitData({ notes }, message, false, {noteId:edit.id});
    if (host && !accepted) return;
    // Capture the host receipt before the first await; local writes provide their own receipt.
    const confirmation = host ? settled() : accepted;
    pendingEdits.add(edit.key);
    $('editStatus').textContent = waitingSave;
    let response;
    try {
      response = await confirmation;
      if (!host && !response) {
        if (activeEdit === edit && edit.open) {
          writeDraft(edit.key,draftValue());
          $('editStatus').textContent = failedSave;
        }
        return;
      }
    } catch {
      if (activeEdit?.key === edit.key && activeEdit.open) $('editStatus').textContent = failedSave;
      showToast(failedSave);
      return;
    } finally {
      pendingEdits.delete(edit.key);
    }
    const latestDraft = readDraft(edit.key);
    const sameLocalEditor = !host && activeEdit === edit && edit.open &&
      field.value === submittedText && JSON.stringify(metadata(draftValue())) === JSON.stringify(desired);
    const sameSubmission = host ? latestDraft === submittedDraft
      : JSON.stringify(latestDraft) === JSON.stringify(submittedDraft) &&
        (activeEdit !== edit || !edit.open || sameLocalEditor);
    if (sameSubmission) writeDraft(edit.key);
    // Another tab's draft is not ours to remove, but it needn't keep our
    // already-confirmed dialog open when our own inputs have not changed.
    if (sameLocalEditor || host && sameSubmission && activeEdit?.key === edit.key && activeEdit.open) fold();
    else if (edit.id && latestDraft && submittedDraft &&
        (host || activeEdit === edit && edit.open && latestDraft.text === field.value) &&
        latestDraft.base === submittedDraft.base &&
        JSON.stringify(latestDraft.baseMeta) === JSON.stringify(submittedDraft.baseMeta) &&
        data.notes.find(n => n.id === edit.id)?.content === content) {
      // Text typed during this write belongs to a newer draft. Keep it, but
      // move that draft's baseline to the just-confirmed version.
      writeDraft(edit.key, { ...latestDraft, base: content, baseMeta: result.value });
      if (activeEdit?.key === edit.key && activeEdit.open) {
        form.dataset.base = content;
        activeEdit.baseMeta = result.value;
        $('editStatus').textContent = '本次保存已完成，之后的改动仍留在草稿。';
      }
    }
    refreshAfterNoteSave();
    // A receipt for a different card must not look like confirmation of
    // the note that is currently open or still waiting for its own receipt.
    if (!activeEdit?.open || activeEdit.key === edit.key) showToast(response?.offlineQueued ? offlineSave : message);
  };
  $('deleteNote').onclick = async () => {
    if (activeEdit && pendingEdits.has(activeEdit.key)) return showToast(waitingSave);
    if (await confirmDelete('速记')) await recycle('notes', new Set([form.dataset.id]), finish);
  };
}
