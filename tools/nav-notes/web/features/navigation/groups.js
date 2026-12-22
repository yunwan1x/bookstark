import { outline } from '../../ui/outline.js';
import { setEditing } from '../../ui/edit-mode.js';
import { $, esc } from '../../ui/dom.js';
import { openGroups, orderedGroups, groupOf, changeGroup, groupEditor } from './organize.js';
import { data, state, commitData } from '../../app/store.js';

const wide = matchMedia('(min-width: 851px)');

export function renderGroupTabs() {
  const groups = orderedGroups();
  const seen = new Set(groups);
  if (state.activeGroup !== 'ALL' && !seen.has(state.activeGroup)) state.activeGroup = 'ALL';
  const host = $('groupTabs');
  host.hidden = data.links.length === 0;
  const counts = new Map();
  for (const link of data.links) counts.set(groupOf(link), (counts.get(groupOf(link)) || 0) + 1);
  host.innerHTML = `
    <button class="group-tab" data-group="ALL">${outline("link")}<span>全部<span class="desktop">网址</span></span></button>
    <button class="group-tab desktop" data-kind="pin">${outline("pin")}置顶</button>
    <button class="group-tab desktop" data-kind="recent">${outline("history")}最近访问</button>
    <div class="rail-label desktop">分组<button id="newGroup" aria-label="新建分组">＋</button></div>
    ${groups.map((group,i) => `<div class="group-row" draggable="${wide.matches && $('appRoot').dataset.editing === 'nav'}">
      <button class="group-tab" data-group="${esc(group)}">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="var(--${['green','purple','pink','primary','amber','cyan'][i%6]})" stroke-width="2"><path d="M2 6q0-2 2-2h6l3 3h7q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Z"/></svg>
        <span>${esc(group)}</span><small>${counts.get(group)}</small></button>
      <button class="rename desktop" aria-label="编辑分组 ${esc(group)}">⋯</button>
    </div>`).join('')}`;
  updateSelection();
  measureGroups();
  const dl = $('groupSuggestions');
  if (dl) {
    const defaults = ['常用', '自托管', 'AI / 模型', '开发', '金融', '下载'];
    const merged = Array.from(new Set([...defaults, ...groups]));
    dl.innerHTML = merged.map((g) => '<option value="' + esc(g) + '"></option>').join('');
  }
}

function updateSelection() {
  for (const button of $('groupTabs').querySelectorAll('.group-tab')) {
    const active = button.dataset.kind ? button.dataset.kind === state.linkView :
      state.linkView === 'all' && button.dataset.group === state.activeGroup;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
}

function updateEdges() {
  const tabs = $('groupTabs');
  const left = tabs.scrollLeft > 1;
  const right = tabs.scrollLeft + tabs.clientWidth < tabs.scrollWidth - 1;
  $('groupPrev').disabled = !left;
  $('groupNext').disabled = !right;
  tabs.classList.toggle('fade-left', left);
  tabs.classList.toggle('fade-right', right);
}

function centerTab(tab, smooth) {
  if (!tab || wide.matches) return;
  const tabs = $('groupTabs');
  const delta = tab.getBoundingClientRect().left - tabs.getBoundingClientRect().left;
  tabs.scrollBy({
    left: delta + (tab.offsetWidth - tabs.clientWidth) / 2,
    behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant',
  });
}

function measureGroups() {
  const tabs = $('groupTabs');
  const controls = [$('groupPrev'), $('groupNext')];
  $('groupMore').hidden = !data.links.length;
  // Measure the full strip before reserving room for overflow controls.
  for (const button of controls) button.hidden = true;
  const overflow = tabs.clientWidth && tabs.scrollWidth > tabs.clientWidth + 1;
  for (const button of controls) button.hidden = !overflow;
  if (overflow) centerTab(tabs.querySelector('.active'), false);
  updateEdges();
}

export function bindGroups(renderGrid) {
  const tabs = $('groupTabs');
  const more = $('groupMore');
  more.onclick = openGroups;
  new ResizeObserver(measureGroups).observe(tabs.parentElement);
  document.fonts.ready.then(measureGroups);
  tabs.onscroll = updateEdges;
  function select(tab) {
    state.activeGroup = tab.dataset.group || 'ALL';
    state.linkView = tab.dataset.kind || 'all';
    updateSelection();
    centerTab(tab, true);
    renderGrid();
  }
  for (const [id, direction] of [
    ['groupPrev', -1],
    ['groupNext', 1],
  ]) {
    $(id).onclick = () =>
      tabs.scrollBy({
        left: direction * tabs.clientWidth * 0.68,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
  }
  tabs.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      if (e.deltaY < 0 ? $('groupPrev').disabled : $('groupNext').disabled) return;
      e.preventDefault();
      const scale = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? tabs.clientWidth : 1;
      tabs.scrollLeft += e.deltaY * scale;
    },
    { passive: false },
  );

  // Leave touch panning to the browser. Capture a mouse only after a real drag.
  let drag,
    moved = false;
  tabs.onpointerdown = (e) => {
    moved = false;
    if (!wide.matches && e.pointerType === 'mouse' && e.button === 0 && !more.hidden)
      drag = { x: e.clientX, left: tabs.scrollLeft };
  };
  tabs.onpointermove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!moved && Math.abs(dx) < 5) return;
    moved = true;
    tabs.setPointerCapture(e.pointerId);
    tabs.classList.add('dragging');
    tabs.scrollLeft = drag.left - dx;
  };
  tabs.onpointerup =
    tabs.onpointercancel =
    tabs.onlostpointercapture =
      () => {
        drag = null;
        tabs.classList.remove('dragging');
      };
  tabs.onpointerleave = () => {
    if (!moved) drag = null;
  };
  function enableDrag() {
    for (const row of tabs.querySelectorAll('.group-row')) row.draggable = wide.matches && $('appRoot').dataset.editing === 'nav';
  }
  wide.addEventListener('change', enableDrag);
  document.addEventListener('edit-mode-change', renderGroupTabs);
  const groupAt = e => e.target.closest('.group-row')?.querySelector('[data-group]')?.dataset.group;
  tabs.ondragstart = e => {
    if (groupAt(e)) e.dataTransfer.setData('application/x-bookstark-group', groupAt(e));
  };
  tabs.ondragover = e => { if (groupAt(e)) e.preventDefault(); };
  tabs.ondrop = async e => {
    e.preventDefault();
    const groupOrder = orderedGroups();
    const from = groupOrder.indexOf(e.dataTransfer.getData('application/x-bookstark-group'));
    const to = groupOrder.indexOf(groupAt(e));
    if (from < 0 || to < 0 || from === to) return;
    groupOrder.splice(to, 0, groupOrder.splice(from, 1)[0]);
    if (await commitData({ groupOrder }, '已调整分组顺序')) renderGroupTabs();
  };
  tabs.onclick = (e) => {
    if (e.target.id === 'newGroup') {
      if ($('appRoot').dataset.editing) setEditing('');
      if ($('linkDialog').open) return $('linkGroupInput').focus();
      $('addLinkBtn').click();
      $('linkGroupInput').value = '';
      $('linkGroupInput').focus();
      return;
    }
    if (e.target.matches('.rename')) {
      const row = e.target.parentElement;
      const group = row.firstElementChild.dataset.group;
      if (!$('appRoot').dataset.editing) return groupEditor(group, renderGroupTabs);
      const input = document.createElement('input');
      input.value = group;
      input.maxLength = 24;
      input.setAttribute('aria-label', '分组名称');
      const save = document.createElement('button');
      save.textContent = '✓';
      save.onclick = () => {
        const next = input.value.trim();
        if (next !== group && orderedGroups().includes(next) && !confirm('合并到「' + next + '」？')) return;
        changeGroup(new Set(data.links.filter(l => groupOf(l) === group).map(l => l.id)), next, group);
      };
      input.onkeydown = event => {
        if (event.isComposing) return;
        if (event.key === 'Enter') save.click();
        if (event.key === 'Escape') { event.stopPropagation(); renderGroupTabs(); }
      };
      row.replaceChildren(input, save);
      input.select();
      return;
    }
    const tab = e.target.closest('.group-tab');
    if (tab && !(moved && e.detail)) select(tab);
  };
}
