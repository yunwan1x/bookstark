import { insertTools, bindInsertTools } from './insert.js';
import { setEditing } from '../../ui/edit-mode.js';
import { $, genId, showToast } from '../../ui/dom.js';
import { data, commitData, viewPrefs } from '../../app/store.js';
import { options, refresh } from '../../ui/sheet.js';
import { recycle } from '../settings/trash.js';
import { readDraft, writeDraft } from './drafts.js';
import { confirmDelete } from '../../ui/confirm-delete.js';

export const noteDialog = `
<dialog class="modal" id="noteDialog" aria-labelledby="editNoteTitle">
  <form class="modal-box" id="editNoteForm" aria-label="编辑速记">
    <div class="modal-head">
      <h2 id="editNoteTitle">编辑速记</h2>
      <span id="editStatus" role="status"></span>
      <button type="button" class="icon-close" data-fold-edit aria-label="收起并保留草稿" title="收起并保留草稿"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <div class="modal-body">
      ${insertTools}
      <textarea id="editNoteText" aria-label="速记内容" required autofocus></textarea>
      <button type="button" id="editTags" class="tag-trigger" aria-haspopup="dialog">
        <i class="fa-solid fa-tags"></i> 标签<span></span><i class="fa-solid fa-chevron-right"></i>
      </button>
      <label id="noteLinkField" class="note-link-field"><i class="fa-solid fa-link"></i>
        <select id="noteLink" aria-label="关联网址"></select>
      </label>
      <div class="note-options">
        <button type="button" class="btn" id="pinNote" aria-pressed="false"><i class="fa-solid fa-thumbtack"></i> 置顶</button>
        <button type="button" class="btn" id="archiveNote" aria-pressed="false"><i class="fa-solid fa-box-archive"></i> 归档</button>
      </div>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn btn-danger-ghost" id="deleteNote"><i class="fa-solid fa-trash"></i> 删除</button>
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
}

// The same form is used for a new linked note from the URL menu and inline edits.
// Park it back outside the feed before replacing the list, retaining its listeners.
export function parkEditor() {
  const form = $('editNoteForm');
  if (!form.closest('#memoGrid')) return;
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
  form.dataset.id = id || '';
  form.dataset.key = id ? 'edit-' + id : 'link-' + link.id;
  const draft = readDraft(form.dataset.key);
  const restored = draft && draft.base === note.content;
  const text = restored ? draft.text : note.content;
  $('editNoteTitle').textContent = id ? '编辑速记' : '新建关联速记';
  $('deleteNote').hidden = !id;
  $('noteLinkField').hidden = !viewPrefs.showNav || !data.links.length;
  const choices = data.links.map((l) => ({ id: l.id, name: l.title }));
  if (note.linkId && !choices.some((item) => item.id === note.linkId)) {
    choices.push({ id: note.linkId, name: '原网址已移除' });
  }
  $('noteLink').innerHTML = '<option value="">关联网址（可选）</option>' + options(choices, note.linkId);
  if (id) {
    card.after(form);
    form.dataset.inline = '';
    card.hidden = true;
  }
  $('editNoteText').value = text;
  $('editStatus').textContent = restored ? '草稿已恢复' : '';
  form.dataset.base = note.content;
  if (restored && draft.linkId !== undefined) $('noteLink').value = draft.linkId;
  const flags = restored ? draft : note;
  updateOptions(flags.pinned ?? !!note.pinned, flags.archived ?? !!note.archived);
  form.dispatchEvent(new Event('editor-reset'));
  if (!id) $('noteDialog').showModal();
  form.dataset.loading = 'true';
  $('editNoteText').dispatchEvent(new Event('input'));
  delete form.dataset.loading;
  $('editNoteText').focus({ preventScroll: true });
  form.scrollIntoView({ block: 'nearest' });
  $('editNoteText').setSelectionRange(text.length, text.length);
  if (restored) showToast('已恢复未提交的草稿');
}

export function bindNoteEditor() {
  bindInsertTools($('editNoteText'));
  const form = $('editNoteForm');
  const pressed = (id) => $(id).getAttribute('aria-pressed') === 'true';
  const field = $('editNoteText');
  function draft() {
    const saved = writeDraft(form.dataset.key, {
      base: form.dataset.base, text: field.value, pinned: pressed('pinNote'),
      archived: pressed('archiveNote'), linkId: $('noteLink').value,
    });
    $('editStatus').textContent = saved ? '草稿已保存' : '暂未保存';
  }
  $('pinNote').onclick = () => { updateOptions(!pressed('pinNote'), false); draft(); };
  $('archiveNote').onclick = () => { updateOptions(false, !pressed('archiveNote')); draft(); };
  $('noteLink').onchange = draft;
  field.oninput = () => {
    if (!form.dataset.loading) draft();
    field.style.height = 'auto';
    field.style.height = Math.max(146, field.scrollHeight + 4) + 'px';
  };
  function fold() {
    parkEditor();
    $('noteDialog').close();
    if (!data.notes.length) setEditing('');
  }
  function finish() {
    writeDraft(form.dataset.key);
    fold();
  }
  form.querySelector('[data-cancel-edit]').onclick = finish;
  form.querySelector('[data-fold-edit]').onclick = fold;
  $('noteDialog').oncancel = fold;
  form.addEventListener('keydown', (e) => {
    if (e.isComposing || e.defaultPrevented) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      fold();
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      form.requestSubmit();
    }
  });
  form.onsubmit = (e) => {
    e.preventDefault();
    const content = field.value.trim();
    if (form.dataset.id && data.notes.find(n => n.id === form.dataset.id)?.content !== form.dataset.base)
      return showToast('原文有变化，请复制草稿后重新打开');
    if (!content) return showToast('内容不能为空');
    const archived = pressed('archiveNote');
    const changes = { content, pinned: pressed('pinNote'), archived };
    const linkId = $('noteLink').value;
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
    if (!commitData({ notes }, message)) return;
    finish();
    refresh();
    showToast(message);
  };
  $('deleteNote').onclick = async () => {
    if (await confirmDelete('速记')) recycle('notes', new Set([form.dataset.id]), finish);
  };
}
