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
  <form class="modal-box" id="editNoteForm">
    <div class="modal-head">
      <h2 id="editNoteTitle">编辑速记</h2>
      <button type="button" class="icon-close" data-close-dialog aria-label="关闭"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <div class="modal-body">
      ${insertTools}
      <textarea id="editNoteText" aria-label="速记内容" required autofocus></textarea>
      <button type="button" id="editTags" class="tag-trigger" aria-haspopup="dialog">
        <i class="fa-solid fa-tags"></i> 编辑标签<span></span><i class="fa-solid fa-chevron-right"></i>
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
        <button type="button" class="btn" data-close-dialog>取消</button>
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

export function openNoteEditor(id, link) {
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
  $('editNoteText').value = text;
  $('editNoteText').dispatchEvent(new Event('input'));
  updateOptions(!!note.pinned, !!note.archived);
  $('noteDialog').showModal();
  $('editNoteText').setSelectionRange(text.length, text.length);
  if (restored) showToast('已恢复未提交的草稿');
}

export function bindNoteEditor() {
  bindInsertTools($('editNoteText'));
  const form = $('editNoteForm');
  const pressed = (id) => $(id).getAttribute('aria-pressed') === 'true';
  $('pinNote').onclick = () => updateOptions(!pressed('pinNote'), false);
  $('archiveNote').onclick = () => updateOptions(false, !pressed('archiveNote'));
  $('editNoteText').oninput = (e) => {
    if (!$('noteDialog').open) return;
    const base = data.notes.find((n) => n.id === form.dataset.id)?.content || '';
    writeDraft(form.dataset.key, { base, text: e.target.value });
  };
  form.addEventListener('click', (event) => {
    if (event.target.closest('[data-close-dialog]')) writeDraft(form.dataset.key);
  });
  $('noteDialog').oncancel = () => writeDraft(form.dataset.key);
  $('editNoteText').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      form.requestSubmit();
    }
  };
  function finish() {
    writeDraft(form.dataset.key);
    $('noteDialog').close();
    if (!data.notes.length) setEditing('');
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    const content = $('editNoteText').value.trim();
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
