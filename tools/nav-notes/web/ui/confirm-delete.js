import { $ } from './dom.js';

export const deleteDialog = `
<dialog class="modal" id="deleteDialog" aria-labelledby="deleteHeading">
  <form method="dialog" class="modal-box">
    <h2 id="deleteHeading"></h2>
    <p>移入回收站，可在「设置 → 数据与备份」中恢复。</p>
    <div class="modal-foot-right">
      <button class="btn" value="cancel" autofocus>取消</button>
      <button class="btn" value="delete">确认删除</button>
    </div>
  </form>
</dialog>`;

export function confirmDelete(kind) {
  const dialog = $('deleteDialog');
  $('deleteHeading').textContent = kind === '网址' ? '删除这个网址？' : '删除这条速记？';
  return new Promise((resolve) => {
    const form = dialog.querySelector('form');
    const finish = (confirmed) => {
      form.onsubmit = null;
      dialog.oncancel = null;
      dialog.close();
      resolve(confirmed);
    };
    form.onsubmit = (event) => {
      event.preventDefault();
      finish(event.submitter?.value === 'delete');
    };
    dialog.oncancel = (event) => {
      event.preventDefault();
      finish(false);
    };
    dialog.showModal();
  });
}
