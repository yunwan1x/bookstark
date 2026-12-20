import { $, esc } from '../../ui/dom.js';
import { DEVICE_ENV_KEY, writeDevicePref } from '../../platform/storage.js';
import { networks, state } from '../../app/store.js';
import { renderUrlGrid } from '../navigation/board.js';
import { renderMemoGrid } from '../notes/notebook.js';

export function renderEnvBar() {
  const host = $('envBar');
  host.innerHTML = `<div class="env-scroll"><div class="env-options">
    ${networks.map((env) => `<button type="button" class="env-pill" role="radio" data-env-id="${esc(env.id)}">
      <span class="dot" aria-hidden="true"></span><span>${env.name}</span>
    </button>`).join('')}
    <div class="track" aria-hidden="true"><div class="thumb"></div></div>
  </div></div>`;
  syncSwitch(host);
}

function syncSwitch(bar) {
  for (const option of bar.querySelectorAll('[data-env-id]')) {
    const active = option.dataset.envId === state.activeEnv;
    option.classList.toggle('active', active);
    option.setAttribute('aria-checked', String(active));
    option.tabIndex = active ? 0 : -1;
  }
  bar.querySelector('.track').classList.toggle('right', state.activeEnv === networks[1].id);
}

export function bindSwitch() {
  const bar = $('envBar');
  function select(env) {
    if (env.id === state.activeEnv) return;
    state.activeEnv = env.id;
    writeDevicePref(DEVICE_ENV_KEY, env.id);
    syncSwitch(bar);
    renderUrlGrid();
    if ($('memoGrid').querySelector('.relation')) renderMemoGrid();
  }

  bar.onclick = (e) => {
    const option = e.target.closest('[data-env-id]');
    if (option) select(networks.find((env) => env.id === option.dataset.envId));
  };
  bar.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    select(networks.find((env) => env.id !== state.activeEnv));
    bar.querySelector('.active').focus();
  };

  let drag;
  function preview(e) {
    if (drag?.id !== e.pointerId) return;
    const rect = drag.track.getBoundingClientRect();
    drag.track.classList.toggle('right', e.clientX >= rect.left + rect.width / 2);
  }
  bar.onpointerdown = (e) => {
    const track = e.target.closest('.track');
    if (!track || drag || e.button !== 0) return;
    track.setPointerCapture(e.pointerId);
    drag = { track, id: e.pointerId };
    preview(e);
  };
  bar.onpointermove = preview;
  bar.onpointerup = (e) => {
    // A browser may suppress the first synthetic click immediately after a swipe.
    if (!drag && e.pointerType === 'touch' && e.isPrimary) {
      const button = e.target.closest('[data-env-id]');
      if (button?.contains(document.elementFromPoint(e.clientX, e.clientY))) button.click();
      return;
    }
    if (drag?.id !== e.pointerId) return;
    preview(e);
    const right = drag.track.classList.contains('right');
    drag = null;
    select(networks[right ? 1 : 0]);
  };
  bar.onlostpointercapture = bar.onpointercancel = (e) => {
    if (drag?.id !== e.pointerId) return;
    drag = null;
    syncSwitch(bar);
  };
}
