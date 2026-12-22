import { $, esc, showToast } from '../../ui/dom.js';
import { button, options, refresh, sheet } from '../../ui/sheet.js';
import { data, state, commitData } from '../../app/store.js';

export const groupOf = (link) => link.group?.trim() || '常用';

export function orderedGroups() {
  const groups = new Set(data.links.map(groupOf));
  return [...new Set([...(data.groupOrder || []).filter((g) => groups.has(g)), ...groups])];
}

export async function changeGroup(ids, target, rename = '') {
  const group = target.trim();
  if (!group || group === 'ALL' || group.length > 24) return showToast('请填写有效分组名，最多 24 个字');
  const links = data.links.map((l) => ids.has(l.id) ? { ...l, group } : l);
  const order = orderedGroups();
  const groupOrder = rename && !order.includes(group) ? order.map((g) => g === rename ? group : g) : order;
  if (!(await commitData({ links, groupOrder }, '分组已更新'))) return;
  if (rename === state.activeGroup) state.activeGroup = group;
  refresh();
  return true;
}

export function groupEditor(name, done) {
  const members = data.links.filter((l) => groupOf(l) === name);
  const targets = orderedGroups().filter((g) => g !== name);
  const dialog = sheet('groupEditor', '整理分组',
    `<strong>${esc(name)} · ${members.length} 个网址</strong>
    <label>新名称<input id="groupName" maxlength="24" value="${esc(name)}"></label>
    <select id="mergeGroup" aria-label="合并分组" ${targets.length ? '' : 'hidden'}>
      <option value="">合并到已有分组</option>${options(targets.map((id) => ({ id, name: id })))}
    </select><p id="groupHint" class="quiet"></p>`,
    button('organizeGroup', '移动网址') + button('saveGroup', '确认改名', 'btn-primary'));
  const preview = () => {
    const next = $('groupName').value.trim();
    const merging = targets.includes(next);
    $('groupHint').textContent = merging ? '将全部并入「' + next + '」，原分组会消失。' : '改名会同步更新组内网址。';
    $('saveGroup').textContent = merging ? '确认合并' : '确认改名';
    $('saveGroup').disabled = !next || next === name;
  };
  $('groupName').oninput = preview;
  $('mergeGroup').onchange = (e) => {
    if (e.target.value) $('groupName').value = e.target.value;
    preview();
  };
  preview();
  $('saveGroup').onclick = async () => {
    if (!(await changeGroup(new Set(members.map((l) => l.id)), $('groupName').value, name))) return;
    dialog.close();
    done();
  };
  $('organizeGroup').onclick = () => {
    dialog.close();
    openOrganizer(name, done);
  };
}

export function openGroups() {
  const dialog = sheet('groupPicker', '网址分组',
    `<div class="desk-tabs" id="linkViews">
    <button data-view-key="all">全部网址</button><button data-view-key="pin">置顶</button>
    <button data-view-key="recent">最近访问</button></div>
    <input type="search" id="groupSearch" placeholder="搜索分组" aria-label="搜索分组">
    <div id="groupChoices"></div>`,
    button('sortLinks', '排序和移动') + button('manageGroups', '管理分组', 'btn-primary'));
  let managing = false;
  function draw() {
    const groups = orderedGroups();
    const q = $('groupSearch').value.trim().toLowerCase();
    const counts = new Map();
    for (const l of data.links) counts.set(groupOf(l), (counts.get(groupOf(l)) || 0) + 1);
    $('groupChoices').innerHTML = groups.map((group, i) =>
      !group.toLowerCase().includes(q) ? '' : `<div class="desk-row">
        <button class="group-name" data-name="${esc(group)}" aria-pressed="${state.activeGroup === group}">
        ${esc(group)} <small>${counts.get(group)}</small>${managing ? '　编辑' : ''}</button>
        ${managing ? `<button aria-label="上移" data-index="${i}" data-step="-1" ${!i ? 'disabled' : ''}>↑</button>
        <button aria-label="下移" data-index="${i}" data-step="1" ${i === groups.length - 1 ? 'disabled' : ''}>↓</button>` : ''}
      </div>`).join('') || '<p class="quiet">没有符合的分组</p>';
  }
  for (const b of $('linkViews').children) {
    b.setAttribute('aria-pressed', state.activeGroup === 'ALL' && b.dataset.viewKey === state.linkView);
    b.onclick = () => {
      state.linkView = b.dataset.viewKey;
      state.activeGroup = 'ALL';
      dialog.close();
      refresh();
    };
  }
  $('manageGroups').onclick = (e) => {
    managing = !managing;
    e.target.textContent = managing ? '完成' : '管理分组';
    draw();
  };
  $('groupSearch').oninput = draw;
  $('sortLinks').onclick = () => {
    dialog.close();
    openOrganizer();
  };
  $('groupChoices').onclick = async (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;
    const { name, index, step } = btn.dataset;
    if (step) {
      const groupOrder = orderedGroups();
      groupOrder.splice(+index + +step, 0, groupOrder.splice(+index, 1)[0]);
      if (await commitData({ groupOrder }, '已调整分组顺序')) {
        refresh();
        draw();
      }
    } else if (managing) groupEditor(name, draw);
    else {
      state.activeGroup = name;
      state.linkView = 'all';
      dialog.close();
      refresh();
      $('groupTabs').querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  };
  draw();
}

// The handle owns pointer capture. Scrolling elsewhere in the list stays native.
export function openOrganizer(group = '', done = () => {}, selectedId = '') {
  const dialog = sheet('organizer', '排序和移动',
    `<p class="quiet">拖动左侧手柄排序。勾选网址后，可移入已有分组或输入新分组。置顶网址优先显示。</p>
    <div id="sortRows"></div>`,
    `<div class="move-target"><select id="moveSelect" aria-label="选择目标分组">
      <option value="">选择分组</option>${options(orderedGroups().map((id) => ({ id, name: id })))}</select>
      <input placeholder="或新分组" maxlength="24" id="moveName"></div>` + button('moveLinks', '移动', 'btn-primary'));
  const rows = $('sortRows');
  const checked = new Set(selectedId ? [selectedId] : []);
  function draw() {
    rows.innerHTML = data.links.filter((l) => !group || groupOf(l) === group).map((link) =>
      `<div class="desk-row" data-id="${esc(link.id)}">
        <button class="sort-handle" aria-label="拖动或用方向键排序"><i class="fa-solid fa-grip-vertical"></i></button>
        <label>${esc(link.title)}<small>${esc(groupOf(link))}</small>
        <input type="checkbox" ${checked.has(link.id) ? 'checked' : ''}></label></div>`,
    ).join('');
    $('moveLinks').disabled = !checked.size;
    $('moveLinks').textContent = checked.size ? '移动 ' + checked.size : '移动';
  }
  rows.onchange = (e) => {
    const id = e.target.closest('[data-id]').dataset.id;
    if (e.target.checked) checked.add(id);
    else checked.delete(id);
    $('moveLinks').disabled = !checked.size;
    $('moveLinks').textContent = checked.size ? '移动 ' + checked.size : '移动';
  };
  $('moveSelect').onchange = () => { $('moveName').value = ''; };
  $('moveLinks').onclick = async () => {
    if (!(await changeGroup(checked, $('moveName').value.trim() || $('moveSelect').value))) return;
    dialog.close();
    done();
    showToast('已移动 ' + checked.size + ' 个网址');
  };
  async function move(from, to) {
    if (from === to || to < 0 || to >= rows.children.length) return;
    const subset = data.links.filter((l) => !group || groupOf(l) === group);
    subset.splice(to, 0, subset.splice(from, 1)[0]);
    let i = 0;
    const links = data.links.map((l) => !group || groupOf(l) === group ? subset[i++] : l);
    if (!(await commitData({ links }, '已排序'))) return;
    refresh();
    draw();
    rows.children[to]?.querySelector('button')?.focus({ preventScroll: true });
  }
  let drag;
  rows.onpointerdown = (e) => {
    const handle = e.target.closest('.sort-handle');
    if (!handle || e.button !== 0) return;
    const from = [...rows.children].indexOf(handle.parentNode);
    rows.setPointerCapture(e.pointerId);
    drag = { from, to: from };
    handle.parentNode.classList.add('moving');
  };
  rows.onpointermove = (e) => {
    if (!drag) return;
    const body = rows.parentNode;
    const box = body.getBoundingClientRect();
    if (e.clientY < box.top + 35) body.scrollTop -= 14;
    if (e.clientY > box.bottom - 35) body.scrollTop += 14;
    rows.children[drag.to].classList.remove('drop-target');
    const index = [...rows.children].findIndex((r) => r.getBoundingClientRect().bottom > e.clientY);
    drag.to = index < 0 ? rows.children.length - 1 : index;
    rows.children[drag.to].classList.add('drop-target');
  };
  rows.onpointerup = (e) => {
    if (drag) {
      rows.releasePointerCapture(e.pointerId);
      rows.children[drag.from].classList.remove('moving');
      rows.children[drag.to].classList.remove('drop-target');
      move(drag.from, drag.to);
      drag = null;
    }
  };
  rows.onpointercancel = () => { drag = null; draw(); };
  rows.onkeydown = (e) => {
    if (!e.target.matches('.sort-handle') || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const from = [...rows.children].indexOf(e.target.parentNode);
    move(from, from + (e.key === 'ArrowUp' ? -1 : 1));
  };
  draw();
}

// In edit mode an ordinary tap selects a tile. Start dragging only after movement.
export function bindTileDrag(grid) {
  let gesture, suppressClick = false;
  const clear = () => {
    gesture?.tile.classList.remove('moving');
    gesture?.tile.style.removeProperty('transform');
    gesture?.target?.classList.remove('drop-target');
    gesture = null;
  };
  grid.addEventListener('pointerdown', (e) => {
    suppressClick = false;
    const tile = e.target.closest('.url-tile');
    if (e.pointerType === 'touch' && !e.target.closest('.drag-zone')) return;
    if (!tile || $('appRoot').dataset.editing !== 'nav' || e.button || !e.isPrimary) return;
    gesture = { tile, x: e.clientX, y: e.clientY, pointer: e.pointerId };
  });
  grid.addEventListener('pointermove', (e) => {
    if (gesture?.pointer !== e.pointerId) return;
    const { tile, x, y } = gesture;
    if (!gesture.dragging && Math.hypot(e.clientX - x, e.clientY - y) < 9) return;
    if (!gesture.dragging) {
      gesture.dragging = true;
      grid.setPointerCapture(e.pointerId);
      tile.classList.add('moving');
    }
    tile.style.transform = `translate(${e.clientX - x}px, ${e.clientY - y}px) rotate(-3deg)`;
    gesture.target?.classList.remove('drop-target');
    gesture.target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.url-tile,.group-tab');
    if (gesture.target !== tile) gesture.target?.classList.add('drop-target');
  });
  grid.addEventListener('pointerup', async (e) => {
    if (gesture?.pointer !== e.pointerId) return;
    const { tile, target, dragging } = gesture;
    clear();
    if (!dragging) return;
    suppressClick = true;
    if (!target || target === tile) return;
    const id = tile.dataset.linkId;
    if (target.dataset.group) {
      if (target.dataset.group !== 'ALL' && await changeGroup(new Set([id]), target.dataset.group))
        showToast('已移至「' + target.dataset.group + '」');
      return;
    }
    if (state.linkView === 'recent') return showToast('最近访问按时间排列');
    const links = [...data.links];
    const from = links.findIndex((l) => l.id === id);
    const to = links.findIndex((l) => l.id === target.dataset.linkId);
    if (from < 0 || to < 0) return;
    if (!!links[from].pinned !== !!links[to].pinned) return showToast('置顶网址和普通网址分别排序');
    links.splice(to, 0, links.splice(from, 1)[0]);
    if (await commitData({ links }, '网址已排序')) refresh();
  });
  grid.addEventListener('pointercancel', clear);
  grid.addEventListener('lostpointercapture', (e) => { if (e.target === grid) clear(); });
  grid.addEventListener('click', (e) => {
    if (!suppressClick || !e.detail) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    suppressClick = false;
  }, true);
}
