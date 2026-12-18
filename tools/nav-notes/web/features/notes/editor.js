import { setEditing } from '../../ui/edit-mode.js';
import { $, showToast } from '../../ui/dom.js';
import { data, saveData } from '../../app/store.js';
import { renderTagRail } from './tags.js';
import { confirmDelete } from '../../ui/confirm-delete.js';

export const noteDialog = `
<dialog class="modal" id="noteDialog" aria-labelledby="editNoteTitle">
  <form class="modal-box" id="editNoteForm">
    <div class="modal-head">
      <h2 id="editNoteTitle">编辑速记</h2>
      <button type="button" class="icon-close" data-close-dialog aria-label="关闭"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <div class="modal-body">
      <textarea id="editNoteText" aria-label="速记内容" required autofocus></textarea>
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

export function openNoteEditor(id) {
  const note = data.notes.find((n) => n.id === id);
  if (!note) return;
  $('editNoteForm').dataset.id = id;
  $('editNoteText').value = note.content;
  updateOptions(!!note.pinned, !!note.archived);
  $('noteDialog').showModal();
  $('editNoteText').setSelectionRange(note.content.length, note.content.length);
}

export function bindNoteEditor(renderMemoGrid) {
  const form = $('editNoteForm');
  const pressed = (id) => $(id).getAttribute('aria-pressed') === 'true';
  $('pinNote').onclick = () => updateOptions(!pressed('pinNote'), false);
  $('archiveNote').onclick = () => updateOptions(false, !pressed('archiveNote'));
  $('editNoteText').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      form.requestSubmit();
    }
  };

  function commit(next, message) {
    const previous = data.notes;
    data.notes = next;
    if (!saveData(message)) {
      data.notes = previous;
      return;
    }
    $('noteDialog').close();
    renderTagRail();
    renderMemoGrid();
    if (!data.notes.length) setEditing('');
    showToast(message);
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    const content = $('editNoteText').value.trim();
    if (!content) return showToast('内容不能为空');
    const pinned = pressed('pinNote');
    const archived = pressed('archiveNote');
    commit(
      data.notes.map((n) =>
        n.id === form.dataset.id
          ? {
              ...n,
              content,
              pinned,
              archived,
              updatedAt: content === n.content ? n.updatedAt : Date.now(),
            }
          : n,
      ),
      archived ? '已保存到归档' : '速记已保存',
    );
  };
  $('deleteNote').onclick = async () => {
    if (await confirmDelete('速记')) {
      commit(
        data.notes.filter((n) => n.id !== form.dataset.id),
        '速记已删除',
      );
    }
  };
}
