import { $, esc, genId, showToast } from '../../ui/dom.js';
import { sheet, button } from '../../ui/sheet.js';
import { outline } from '../../ui/outline.js';
import { DEVICE_ENV_KEY, writeDevicePref } from '../../platform/storage.js';
import { data, networks, state, saveNetworks } from '../../app/store.js';
import { renderUrlGrid } from '../navigation/board.js';
import { renderMemoGrid } from '../notes/notebook.js';

const colors = ['green','blue','amber','purple','pink','cyan'];
function tone(env, index) {
  return index < 2 || !colors.includes(env.color) ? colors[index % colors.length] : env.color;
}

export function renderEnvBar() {
  const current = networks.findIndex(env => env.id === state.activeEnv);
  const env = networks[current];
  $('envBar').innerHTML = `<button id="envTrigger" class="net-${tone(env,current)}" aria-expanded="false" aria-controls="envMenu" title="${esc(env.name)} · 切换环境">
    <span class="dot"></span><span>${esc(env.name)}</span><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></button>
    <div id="envMenu" hidden>
      <div role="radiogroup" aria-label="当前环境">
        ${networks.map((item,i) => `<button class="env-pill net-${tone(item,i)}${i===current?' active':''}" role="radio"
          data-env-id="${esc(item.id)}" aria-checked="${i===current}" tabindex="${i===current?0:-1}"><span class="dot"></span>${esc(item.name)}${i===current ? outline('check') : ''}</button>`).join('')}
      </div>
      <button id="manageNetworks">${outline('settings')}管理环境</button>
    </div>`;
}

function select(id) {
  state.activeEnv = id;
  writeDevicePref(DEVICE_ENV_KEY,id);
  renderEnvBar();
  renderUrlGrid();
  if ($('memoGrid').querySelector('.relation')) renderMemoGrid();
  $('envTrigger').focus({preventScroll:true});
}

function manage() {
  if ($('linkDialog').open) return showToast('请先保存或关闭正在编辑的网址');
  const draft = networks.map((env,i) => ({...env,color:tone(env,i)}));
  const dialog = sheet('networkManager','管理环境','<div id="networkRows"></div><button class="btn" id="addNetwork">＋ 添加环境</button>',
    '<button class="btn" data-dismiss>取消</button>'+button('saveNetworks','保存','btn-primary'));
  function render() {
    $('networkRows').innerHTML = draft.map((env,i) => `<div class="net-row net-${env.color}">
      <span class="dot"></span><input aria-label="环境名称" maxlength="16" placeholder="例如：办公室" value="${esc(env.name)}" ${i<2?'readonly':''}>
      ${i<2?'<small>内置</small>':'<button aria-label="删除环境">'+outline('trash')+'</button>'}</div>`).join('');
    for (const [i,row] of [...$('networkRows').children].entries()) {
      if (i<2) continue;
      row.querySelector('input').oninput = e => { draft[i].name = e.target.value; };
      row.querySelector('button').onclick = () => {
        const used = link => link.envUrls?.[draft[i].id];
        if (data.links.some(used) || data.trash?.some(t => t.kind==='links' && used(t.item)))
          return showToast('网址或回收站仍使用该环境，请先移除对应地址');
        draft.splice(i,1);
        render();
      };
    }
  }
  render();
  $('addNetwork').onclick = () => {
    draft.push({id:genId(),name:'',color:colors[draft.length%colors.length]});
    render();
    $('networkRows').lastElementChild.querySelector('input').focus();
  };
  $('saveNetworks').onclick = async () => {
    const names = draft.map(env => env.name.trim());
    if (names.includes('') || new Set(names).size !== names.length) return showToast('环境名称不能为空或重复');
    if (!(await saveNetworks(draft.map((env,i) => i<2 ? data.envs.find(x => x.id===env.id) : {...env,name:names[i]})))) return;
    dialog.close();
    select(networks.some(env => env.id===state.activeEnv) ? state.activeEnv : networks[0].id);
  };
}

export function bindSwitch() {
  const bar = $('envBar');
  function toggle(open) {
    $('envMenu').hidden = !open;
    $('envTrigger').setAttribute('aria-expanded',String(open));
  }
  bar.onclick = e => {
    if (e.target.closest('#envTrigger')) return toggle($('envMenu').hidden);
    const option = e.target.closest('[data-env-id]');
    if (option) select(option.dataset.envId);
    if (e.target.closest('#manageNetworks')) {
      toggle(false);
      $('envTrigger').focus();
      manage();
    }
  };
  bar.onkeydown = e => {
    if (e.key==='Escape' && !$('envMenu').hidden) {
      e.stopPropagation();
      toggle(false);
      $('envTrigger').focus();
      return;
    }
    if (!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    if ($('envMenu').hidden || e.target === $('envTrigger')) {
      toggle(true);
      bar.querySelector('.active').focus();
      return;
    }
    const options = [...bar.querySelectorAll('.env-pill')];
    const step = ['ArrowDown','ArrowRight'].includes(e.key) ? 1 : -1;
    const next = options[(options.indexOf(e.target)+step+options.length)%options.length];
    select(next.dataset.envId);
    toggle(true);
    bar.querySelector('.active').focus();
  };
  const dismiss = e => {
    if (!bar.contains(e.target) && $('envMenu') && !$('envMenu').hidden) toggle(false);
  };
  document.addEventListener('pointerdown',dismiss);
  document.addEventListener('focusin',dismiss);
}
