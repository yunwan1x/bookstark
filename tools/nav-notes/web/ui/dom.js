export const $ = (id) => document.getElementById(id);

export function genId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID().slice(0, 12);
  return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
let toastTimer = 0;

export function showToast(msg, undo) {
  const el = $('toast');
  const modal = [...document.querySelectorAll('dialog:modal')].at(-1);
  (modal || document.body).append(el);
  el.textContent = msg;
  if (undo) {
    const btn = document.createElement('button');
    btn.textContent = '撤销';
    btn.onclick = () => {
      el.hidden = true;
      undo();
    };
    // A browser may suppress the synthetic click immediately after a horizontal swipe.
    btn.addEventListener('touchend', (event) => {
      const touch = event.changedTouches[0];
      if (touch && document.elementFromPoint(touch.clientX, touch.clientY) === btn) {
        event.preventDefault();
        btn.click();
      }
    }, { passive: false });
    el.append(btn);
  }
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, undo ? 6500 : 2400);
}
