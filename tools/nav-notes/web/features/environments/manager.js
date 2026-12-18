import { $, genId, esc, showToast } from '../../ui/dom.js';
import { DEVICE_ENV_KEY, writeDevicePref } from '../../platform/storage.js';
import { data, state, saveData } from '../../app/store.js';

import { renderUrlGrid } from '../navigation/board.js';

function renderEnvManageList() {
  const host = $('envManageList');
  host.innerHTML = data.envs
    .map((env, index) => {
      const usageCount = data.links.filter((l) => l.envUrls && l.envUrls[env.id]).length;

      const current = env.id === state.activeEnv;
      return `<div class="env-manage-item" data-row="${index}">
        <div class="env-manage-left" title="已绑定 ${usageCount} 个网址">
          <button class="grip" data-up="${index}" title="拖动排序，点击上移" aria-label="调整${esc(env.name)}顺序，方向键上下移动"><i class="fa-solid fa-grip-vertical"></i></button>
          <span class="tag-dot dot-${esc(env.color || 'blue')}"></span>${esc(env.name)}
          ${current ? '<small>当前</small>' : ''}
        </div>
        <div class="env-actions">
          <button aria-label="编辑" data-rename="${index}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21l1-5L17 3q1-1 2 0l2 2q1 1 0 2L8 20zM14 6l4 4"/></svg></button>
          ${data.envs.length > 1 ? '<button aria-label="删除" data-del-env="' + esc(env.id) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7"/></svg></button>' : ''}
        </div>
      </div>`;
    })
    .join('');
}

export function openEnvDialog() {
  resetEditor();
  renderEnvManageList();
  $('envDialog').showModal();
}

function resetEditor() {
  $('addEnvForm').reset();
  updateColors();
  delete $('addEnvForm').dataset.edit;
  $('addEnvForm').querySelector('[type=submit]').textContent = '添加';
}

function updateColors() {
  const picker = $('newEnvColorInput');
  const swatches = $('envColors');
  swatches.innerHTML = [...picker.options]
    .map(
      ({ value, text }) =>
        `<button type="button" class="dot-${value}" data-color="${value}" aria-label="${text}" aria-pressed="${picker.value === value}"></button>`,
    )
    .join('');
}
export function bindManager(renderEnvBar) {
  $('newEnvColorInput').onchange = updateColors;
  $('envColors').onclick = ({ target }) => {
    if (!target.dataset.color) return;
    $('newEnvColorInput').value = target.dataset.color;
    updateColors();
    $('envColors').querySelector('[aria-pressed=true]').focus();
  };

  const host = $('envManageList');
  function reorder(from, to) {
    if (from === to || to < 0 || to >= data.envs.length) return;
    data.envs.splice(to, 0, data.envs.splice(from, 1)[0]);
    saveData('环境已排序');
    renderEnvManageList();
    renderEnvBar();
    renderUrlGrid();
    host.querySelector('[data-up="' + to + '"]').focus();
  }
  let drag;
  host.onpointerdown = (e) => {
    const handle = e.target.closest('.grip');
    if (!handle || e.button !== 0 || drag) return;
    handle.setPointerCapture(e.pointerId);
    const from = Number(handle.dataset.up);
    drag = { id: e.pointerId, from, to: from, y: e.clientY };
  };
  host.onpointermove = (e) => {
    if (drag?.id !== e.pointerId || (Math.abs(e.clientY - drag.y) < 5 && !drag.moved)) return;
    drag.moved = true;
    const rows = [...host.children];
    const target = rows.findIndex((el) => el.getBoundingClientRect().bottom >= e.clientY);
    drag.to = target < 0 ? rows.length - 1 : target;
    rows.forEach((el, i) => el.classList.toggle('drop-target', i === drag.to));
  };
  host.onlostpointercapture =
    host.onpointercancel =
    host.onpointerup =
      (e) => {
        if (drag?.id !== e.pointerId) return;
        const { from, to, moved } = drag;
        drag = null;
        host.querySelector('.drop-target')?.classList.remove('drop-target');
        if (e.type === 'pointerup' && moved) {
          if (from !== to) reorder(from, to);
          else renderEnvManageList();
        }
      };
  host.onkeydown = (e) => {
    const handle = e.target.closest('.grip');
    if (!handle || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const from = Number(handle.dataset.up);
    reorder(from, from + (e.key === 'ArrowUp' ? -1 : 1));
  };
  host.onclick = (e) => {
    const { up, rename } = e.target.closest('button')?.dataset || {};
    if (rename !== undefined) {
      const env = data.envs[rename];
      $('newEnvNameInput').value = env.name;
      $('newEnvColorInput').value = env.color;
      updateColors();
      $('addEnvForm').dataset.edit = env.id;
      $('addEnvForm').querySelector('[type=submit]').textContent = '保存';
      $('newEnvNameInput').focus();
      return;
    }
    if (up !== undefined) {
      reorder(+up, +up - 1);
      return;
    }
    const btn = e.target.closest('[data-del-env]');
    if (!btn || data.envs.length <= 1) return;
    const delId = btn.dataset.delEnv;
    if (!confirm('删除该环境及其专属网址？')) return;
    resetEditor();
    data.envs = data.envs.filter((x) => x.id !== delId);
    for (const link of data.links) {
      if (link.envUrls && delId in link.envUrls) delete link.envUrls[delId];
    }
    if (data.defaultEnv === delId) data.defaultEnv = data.envs[0].id;
    if (state.activeEnv === delId) {
      state.activeEnv = data.envs[0].id;
      writeDevicePref(DEVICE_ENV_KEY, state.activeEnv);
    }
    saveData('环境已更新');
    renderEnvManageList();
    renderEnvBar();
    renderUrlGrid();
  };
  $('addEnvForm').onsubmit = (e) => {
    e.preventDefault();
    const name = $('newEnvNameInput').value.trim();
    const color = $('newEnvColorInput').value;
    if (!name) return;
    const existing = data.envs.find((env) => env.id === $('addEnvForm').dataset.edit);
    if (data.envs.some((x) => x.name === name && x !== existing)) {
      showToast('该环境名称已存在');
      return;
    }
    if (existing) Object.assign(existing, { name, color });
    else data.envs.push({ id: 'env_' + genId(), name, color });
    resetEditor();
    saveData('环境已保存');
    renderEnvManageList();
    renderEnvBar();
    renderUrlGrid();
  };
}
