import { $, esc, showToast } from '../../ui/dom.js';
import { DEVICE_ENV_KEY, writeDevicePref } from '../../platform/storage.js';
import { data, state } from '../../app/store.js';
import { openEnvDialog } from './manager.js';
import { renderUrlGrid } from '../navigation/board.js';
import { closeEnvPopover } from '../navigation/quick-menu.js';
import { sheet } from '../../ui/sheet.js';

export function renderEnvBar() {
  const host = $('envBar');
  host.innerHTML =
    '<div class="env-scroll"><div class="env-options">' +
    data.envs
      .map((env) => {
        const active = env.id === state.activeEnv;
        return (
          '<button type="button" class="env-pill' +
          (active ? ' active' : '') +
          '" role="radio" aria-checked="' +
          active +
          '" data-env-id="' +
          esc(env.id) +
          '">' +
          '<span class="dot dot-' +
          esc(env.color || 'blue') +
          '"></span>' +
          '<span>' +
          esc(env.name) +
          '</span>' +
          '</button>'
        );
      })
      .join('') +
    '<div class="track"><div class="thumb"></div></div></div></div><button type="button" class="env-manage-btn" id="openEnvManageBtn" title="管理自定义环境" aria-label="管理环境"><i class="fa-solid fa-gear"></i></button>';
  const selected = host.querySelector('.active');
  const choose = document.createElement('button');
  choose.id = 'chooseEnv';
  choose.type = 'button';
  choose.textContent = '当前环境 · ' + selected.textContent.trim() + '  ▾';
  host.prepend(choose);
  const scroll = host.querySelector('.env-scroll');
  scroll.scrollLeft = Math.max(0, selected.offsetLeft - (scroll.clientWidth - selected.offsetWidth) / 2);
  positionLever(host, selected);
}

function positionLever(host, selected) {
  const track = host.querySelector('.track');
  const thumb = host.querySelector('.thumb');
  const pills = [...host.querySelectorAll('[data-env-id]')];
  const step = 100 / pills.length;
  thumb.style.width = Math.min(34, step * 0.82) + '%';
  thumb.style.left =
    (pills.length === 1
      ? 33
      : ((100 - parseFloat(thumb.style.width)) * pills.indexOf(selected)) / (pills.length - 1)) + '%';
  track.dataset.env = selected.dataset.envId;
}

export function bindSwitch() {
  const bar = $('envBar');
  let drag;
  bar.onpointerdown = (e) => {
    if (!e.target.closest('.track')) return;
    const track = e.target.closest('.track');
    track.setPointerCapture(e.pointerId);
    drag = track;
    preview(e);
  };
  function preview(e) {
    if (!drag) return;
    const rect = drag.getBoundingClientRect();
    const pills = bar.querySelectorAll('[data-env-id]');
    const index = Math.floor(((e.clientX - rect.left) * pills.length) / rect.width);
    positionLever(bar, pills[Math.max(0, Math.min(index, pills.length - 1))]);
  }
  bar.onpointermove = preview;
  bar.onpointerup = () => {
    if (!drag) return;
    const id = drag.dataset.env;
    drag = null;
    [...bar.querySelectorAll('[data-env-id]')].find((p) => p.dataset.envId === id)?.click();
  };
  bar.onpointercancel = () => {
    drag = null;
    positionLever(bar, bar.querySelector('.active'));
  };
  $('envBar').onclick = (e) => {
    if (e.target.closest('#chooseEnv')) {
      const dialog = sheet('envPicker', '选择环境', data.envs.map((env) =>
        `<button class="desk-row" data-choose="${esc(env.id)}" aria-pressed="${state.activeEnv === env.id}">
          <span>${esc(env.name)}</span><small>${data.links.filter((l) => l.envUrls?.[env.id]).length} 个专属地址</small></button>`,
      ).join(''));
      dialog.onclick = (event) => {
        const option = event.target.closest('[data-choose]');
        if (!option) return;
        dialog.close();
        [...bar.querySelectorAll('[data-env-id]')].find((p) => p.dataset.envId === option.dataset.choose)?.click();
      };
      return;
    }
    if (e.target.closest('#openEnvManageBtn')) {
      openEnvDialog();
      return;
    }
    const pill = e.target.closest('[data-env-id]');
    if (!pill) return;
    state.activeEnv = pill.dataset.envId;
    writeDevicePref(DEVICE_ENV_KEY, state.activeEnv);
    closeEnvPopover();
    for (const option of bar.querySelectorAll('[data-env-id]')) {
      option.classList.toggle('active', option === pill);
      option.setAttribute('aria-checked', String(option === pill));
    }
    positionLever(bar, pill);
    renderUrlGrid();
    const envObj = data.envs.find((x) => x.id === state.activeEnv);
    $('chooseEnv').textContent = '当前环境 · ' + envObj.name + '  ▾';
    if (envObj) showToast('已切换到「' + envObj.name + '」环境');
  };
}
