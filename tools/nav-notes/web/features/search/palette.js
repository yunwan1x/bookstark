import { shortcutMark } from '../../platform/brands.js';
import { parseTags } from '../notes/tags.js';
import { $, esc } from '../../ui/dom.js';
import { data, state, viewPrefs } from '../../app/store.js';
import { resolveLink, listLinkEndpoints } from '../navigation/links.js';
import { copyText } from '../../platform/clipboard.js';
import { looksLikeCommandOrPath } from '../notes/commands.js';

function results(q) {
  const includes = (text) => text.toLowerCase().includes(q);
  const links = viewPrefs.showNav
    ? data.links
        .filter((link) =>
          [link.title, link.group || '', link.defaultUrl, ...Object.values(link.envUrls || {})].some(
            (s) => includes(String(s)),
          ),
        )
        .slice(0, 8)
    : [];
  const notes = viewPrefs.showNotes
    ? data.notes.filter((note) => !note.archived && includes(note.content)).slice(0, 8)
    : [];
  return { links, notes };
}

function linkRow(link) {
  const current = resolveLink(link, data.envs, state.activeEnv);
  const targets = listLinkEndpoints(link, data.envs, state.activeEnv);
  const choices = targets
    .map(
      (ep) =>
        `<a class="destination ${ep.current ? 'selected' : ''}" target="_blank" rel="noopener noreferrer" href="${esc(ep.url)}">${esc(ep.name)}</a>`,
    )
    .join('');
  if (!targets.length) return '';
  return `<div class="result"><a class="primary" href="${esc(current.url)}" target="_blank" rel="noopener noreferrer">${shortcutMark(link)}${esc(link.title)}</a>${choices}</div>`;
}

function noteRow(note, index, notes) {
  const lines = note.content.split(/\r?\n/);
  const snippet =
    note.content.match(/\x60\x60\x60[\w-]*\n([\s\S]+?)\x60\x60\x60/)?.[1] ||
    note.content.match(/\x60([^\x60\n]+)\x60/)?.[1] ||
    lines.find(looksLikeCommandOrPath);
  const text = snippet?.trim() || note.content;

  const tag = parseTags(note.content)[0];
  const title = lines[0].replace(tag ? '#' + tag : '', '').trim();
  const grouped =
    !!tag && index > 0 && parseTags(notes[index - 1].content)[0] === tag && title && snippet;
  const badge = grouped
    ? '<i class="fa-solid fa-layer-group"></i> '
    : tag
      ? '<mark># ' + esc(tag) + '</mark>'
      : '';
  return `<div class="result note-result ${grouped ? 'related' : ''}">
    <div>${badge}${esc(title)}</div>
    <div class="excerpt">${snippet ? '<code>' + esc(text) + '</code>' : ''}
    <button class="primary" aria-label="复制" data-copy="${esc(text)}">复制</button></div></div>`;
}

export function bindPalette() {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal palette';
  dialog.innerHTML = `<div class="modal-box">
    <div class="query"><i class="fa-solid fa-magnifying-glass"></i>
      <input type="search" aria-label="全局搜索" placeholder="搜索网址、随记或命令">
      <button aria-label="关闭"><kbd>Esc</kbd></button>
    </div><div id="matches"></div>
    <footer><span><kbd>↑</kbd> <kbd>↓</kbd> 选择</span><span><kbd>↵</kbd> 打开或复制</span><span><kbd>${navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'} C</kbd> 复制</span></footer></div>`;
  $('overlays').append(dialog);
  const input = dialog.querySelector('input');
  let index, rows;
  function select(i) {
    if (!rows.length) return;
    index = (i + rows.length) % rows.length;
    rows.forEach((row, n) => row.classList.toggle('highlight', n === index));
    rows[index].scrollIntoView({ block: 'nearest' });
  }
  function render() {
    const { links, notes } = results(input.value.trim().toLowerCase());
    $('matches').innerHTML =
      (links.length
        ? '<h3><i class="fa-solid fa-link"></i>网址</h3>' + links.map(linkRow).join('')
        : '') +
        (notes.length
          ? '<h3><i class="fa-solid fa-note-sticky"></i>随记</h3>' + notes.map(noteRow).join('')
          : '') || '没有找到匹配项';
    rows = [...dialog.querySelectorAll('.result')];
    select(0);
  }
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.onclick = (e) => {
    const btn = e.target.closest('[data-copy]');
    if (btn) copyText(btn.dataset.copy, btn);
    if (e.target === dialog || e.target.closest('a')) dialog.close();
  };
  input.oninput = render;
  input.onkeydown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      dialog.close();
      return;
    }
    if (e.isComposing || !rows.length) return;
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      select(index + (e.key === 'ArrowDown' ? 1 : -1));
    }
    const action = rows[index].querySelector('.primary');
    if (e.key === 'Enter') {
      e.preventDefault();
      action.click();
    }
    if (
      (e.ctrlKey || e.metaKey) &&
      e.key.toLowerCase() === 'c' &&
      input.selectionStart === input.selectionEnd
    ) {
      e.preventDefault();
      if (action.dataset.copy) action.click();
      else copyText(action.href);
    }
  };
  const open = () => {
    input.value = $('globalSearch').value;
    dialog.showModal();
    render();
    input.select();
  };
  $('searchShortcut').onclick = (e) => {
    e.preventDefault();
    open();
  };
  $('globalSearch').onkeydown = (e) => {
    if (!e.isComposing && e.key === 'Enter') open();
  };
  return open;
}
