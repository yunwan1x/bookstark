import { esc } from './dom.js';

// Short-lived dialogs keep their event handlers and state local to one interaction.
export function sheet(id, title, content, actions = '') {
  const dialog = document.createElement('dialog');
  dialog.id = id;
  dialog.className = 'modal sheet';
  dialog.setAttribute('aria-labelledby', id + 'Heading');
  dialog.innerHTML = `<div class="modal-box">
    <div class="modal-head"><h2 id="${id}Heading">${esc(title)}</h2>
      <button type="button" class="icon-close" aria-label="关闭" data-dismiss autofocus>×</button></div>
    <div class="modal-body">${content}</div>
    ${actions ? '<div class="modal-foot">' + actions + '</div>' : ''}
  </div>`;
  document.getElementById('overlays').append(dialog);
  let backdropPress = false;
  dialog.addEventListener('pointerdown', (event) => { backdropPress = event.target === dialog; });
  dialog.addEventListener('click', (event) => {
    if ((event.target === dialog && backdropPress) || event.target.closest('[data-dismiss]')) dialog.close();
  });
  dialog.addEventListener('close', () => {
    const toast = dialog.querySelector('#toast');
    if (toast) document.body.append(toast);
    dialog.remove();
  }, { once: true });
  dialog.showModal();
  return dialog;
}

export function button(id, label, style = '') {
  return `<button type="button" class="btn ${style}" id="${id}">${esc(label)}</button>`;
}

export function options(records, selected) {
  return records.map(({ id, name }) =>
    `<option value="${esc(id)}"${selected === id ? ' selected' : ''}>${esc(name)}</option>`,
  ).join('');
}

export function refresh() {
  document.dispatchEvent(new Event('desk-refresh'));
}
