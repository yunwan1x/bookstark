import { $, esc } from '../../ui/dom.js';
import { data, state } from '../../app/store.js';

export function renderGroupTabs() {
  const groups = [];
  const seen = new Set();
  for (const l of data.links) {
    const g = (l.group || '常用').trim() || '常用';
    if (!seen.has(g)) {
      seen.add(g);
      groups.push(g);
    }
  }
  if (state.activeGroup !== 'ALL' && !seen.has(state.activeGroup)) state.activeGroup = 'ALL';
  const host = $('groupTabs');
  host.hidden = data.links.length === 0;
  host.replaceChildren(
    ...['ALL', ...groups].map((group, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'group-tab';
      button.dataset.group = group;
      button.textContent = i ? group : '全部 (' + data.links.length + ')';
      button.title = button.textContent;
      return button;
    }),
  );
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
  for (const button of $('groupTabs').children) {
    const active = button.dataset.group === state.activeGroup;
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
  if (!tab) return;
  const tabs = $('groupTabs');
  const delta = tab.getBoundingClientRect().left - tabs.getBoundingClientRect().left;
  tabs.scrollBy({
    left: delta + (tab.offsetWidth - tabs.clientWidth) / 2,
    behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant',
  });
}

function measureGroups() {
  const tabs = $('groupTabs');
  const controls = [$('groupPrev'), $('groupNext'), $('groupMore')];
  // Measure the full strip before reserving room for overflow controls.
  for (const button of controls) button.hidden = true;
  const overflow = tabs.clientWidth && tabs.scrollWidth > tabs.clientWidth + 1;
  for (const button of controls) button.hidden = !overflow;
  if (overflow) centerTab(tabs.querySelector('.active'), false);
  updateEdges();
}

export function bindGroups(renderGrid) {
  const tabs = $('groupTabs');
  const picker = $('groupPicker');
  const more = $('groupMore');
  const choices = $('groupChoices');
  new ResizeObserver(measureGroups).observe(tabs.parentElement);
  document.fonts.ready.then(measureGroups);
  tabs.onscroll = updateEdges;
  function select(tab) {
    state.activeGroup = tab.dataset.group;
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
    if (e.pointerType === 'mouse' && e.button === 0 && !more.hidden)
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
  tabs.onclick = (e) => {
    const tab = e.target.closest('[data-group]');
    if (tab && !(moved && e.detail)) select(tab);
  };

  function closePicker() {
    if (picker.matches(':popover-open')) picker.hidePopover();
  }
  picker.ontoggle = (event) => {
    more.setAttribute('aria-expanded', String(event.newState === 'open'));
    if (event.newState === 'open') picker.scrollTop = 0;
  };
  more.popoverTargetElement = picker;
  picker.onbeforetoggle = (e) => {
    if (e.newState !== 'open') return;
    const groups = [...tabs.children].slice(1);
    $('groupCount').textContent = groups.length + ' 个分组';
    choices.replaceChildren(
      ...groups.map((tab) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = tab.textContent;
        button.setAttribute('aria-pressed', tab.getAttribute('aria-pressed'));
        button.onclick = () => {
          closePicker();
          tab.focus({ preventScroll: true });
          select(tab);
        };
        return button;
      }),
    );
    const rect = more.getBoundingClientRect();
    const top = document.querySelector('.topbar').getBoundingClientRect().bottom + 10;
    const below = innerHeight - rect.bottom - 26;
    const above = rect.top - top - 12;
    const up = below < 310 && above > below;
    const width = document.documentElement.clientWidth;
    const maxRight = Math.max(12, width - 690 - 12);
    picker.style.right = Math.min(maxRight, Math.max(12, width - rect.right)) + 'px';
    picker.style.top = up ? 'auto' : rect.bottom + 12 + 'px';
    picker.style.bottom = up ? innerHeight - rect.top + 12 + 'px' : 'auto';
    picker.style.maxHeight = Math.max(100, up ? above : below) + 'px';
  };
  window.addEventListener('resize', closePicker);
  window.addEventListener('scroll', closePicker);
}
