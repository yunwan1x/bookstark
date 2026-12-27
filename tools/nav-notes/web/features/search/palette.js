import { needsNotes } from '../../platform/records.js';
import { ensureNotes } from '../../app/store.js';
import { outline } from '../../ui/outline.js';
import { shortcutMark } from '../../platform/brands.js';
import { looksLikeCommandOrPath, tagPrefix, parseTags } from '../notes/syntax.js';
import { $, esc } from '../../ui/dom.js';
import { data, networks, state, viewPrefs } from '../../app/store.js';
import { focusMemo } from '../../app/layout.js';
import { resolveLink, displayHost } from '../navigation/links.js';
import { copyText } from '../../platform/clipboard.js';

const historyKey = 'nav-notes-searches';
function recent() {
  try {
    const history = JSON.parse(sessionStorage.getItem(historyKey));
    return Array.isArray(history)
      ? history.filter(value => typeof value === 'string' && value.trim()).slice(0, 6)
      : [];
  }
  catch { return []; }
}
function remember(value) {
  if (!value) return;
  try {
    sessionStorage.setItem(historyKey, JSON.stringify([value, ...recent().filter((s) => s !== value)].slice(0, 6)));
  } catch { /* Search history is optional. */ }
}

function marked(text, q) {
  const pos = q ? text.toLowerCase().indexOf(q) : -1;
  if (pos < 0) return esc(text.slice(0, 100)) + (text.length > 100 ? '…' : '');
  const start = Math.max(0, pos - 32);
  const end = pos + q.length;
  return (start ? '…' : '') + esc(text.slice(start, pos)) + '<mark>' +
    esc(text.slice(pos, end)) + '</mark>' + esc(text.slice(end, end + 60)) +
    (end + 60 < text.length ? '…' : '');
}

function commands(note) {
  const body = note.content.slice(tagPrefix(note.content).length);
  return body.split(/(```[\s\S]*?```|`[^`\n]+`)/).flatMap((part, i) => {
    if (i % 2) return [part.startsWith('```')
      ? part.slice(3, -3).replace(/^[\w-]*\n/, '').trim() : part.slice(1, -1)];
    return part.split(/\r?\n/).filter(looksLikeCommandOrPath);
  }).filter(Boolean);
}

function results(q, scope) {
  const includes = (text) => String(text || '').toLowerCase().includes(q);
  const links = viewPrefs.showNav && ['all', 'links'].includes(scope)
    ? data.links.filter((l) => [l.title, l.description, l.group, l.defaultUrl, ...Object.values(l.envUrls || {})].some(includes))
    : [];
  const notes = [];
  if (viewPrefs.showNotes && scope !== 'links') {
    for (const note of data.notes) {
      if (!!note.archived !== (scope === 'archive') || !includes(note.content)) continue;
      if (scope === 'commands') {
        for (const part of commands(note).filter(includes)) notes.push({ note, snippet: part });
      } else notes.push({ note });
    }
  }
  const snippets = scope === 'all' ? notes.flatMap(({note}) =>
    commands(note).filter(includes).map(snippet => ({note, snippet}))) : [];
  return { links, notes, snippets };
}

function linkRow(link, q) {
  const current = resolveLink(link, networks, state.activeEnv);
  const targets = current.endpoints;
  const hit = [link.description, link.group, link.defaultUrl, ...Object.values(link.envUrls || {})]
    .find((value) => q && value?.toLowerCase().includes(q));
  const subtitle = hit || displayHost(current.url);
  const choices = targets.map((ep) =>
    `<a class="destination ${ep.current ? 'selected' : ''}" target="_blank" rel="noopener noreferrer" href="${esc(ep.url)}">${esc(ep.name)}</a>`,
  ).join('');
  if (!targets.length) return '';
  return `<div class="result" data-link-id="${esc(link.id)}">
    <a class="primary" href="${esc(current.url)}" target="_blank" rel="noopener noreferrer">
    ${shortcutMark(link)}<span>${marked(link.title, q)}${subtitle ? '<small>' + marked(subtitle, q) + '</small>' : ''}</span></a>${choices}</div>`;
}

function noteRow({ note, snippet }, q) {
  const text = snippet || note.content;
  const tag = parseTags(note.content)[0];
  const title = note.content.slice(tagPrefix(note.content).length).trimStart().replace(/^#{1,3} /, '');
  const summary = !q || title.toLowerCase().includes(q) ? title || note.content : note.content;
  const label = tag ? '<small>#' + esc(tag) + '</small>' : '';
  const noteTitle = outline('note') + '<span>' + marked(summary, q) + label + '</span>';
  return `<div class="result note-result">
    <button class="jump-note" data-note-jump="${esc(note.id)}">
      ${snippet ? '<code>' + marked(snippet, q) + '</code>' : noteTitle}
    </button><button class="primary" aria-label="复制" data-copy="${esc(text)}">复制</button></div>`;
}

export function bindPalette() {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal palette';
  dialog.setAttribute('aria-label', '全局搜索');
  dialog.innerHTML = `<div class="modal-box">
    <div class="query">${outline("search")}
      <input type="search" aria-label="全局搜索" placeholder="搜索网址、简介、速记或命令">
      <button aria-label="关闭"><kbd>关闭</kbd></button>
    </div>
    <div class="desk-tabs" id="scopes">
      <button data-scope="all">全部</button><button data-scope="links">网址</button>
      <button data-scope="notes">速记</button><button data-scope="commands">命令</button>
      <button data-scope="archive">归档</button>
    </div><div id="matches"></div>
    <footer><span>↑ ↓ 选择</span><span>↵ 打开或复制</span><span>Ctrl / ⌘ C 复制</span></footer></div>`;
  $('overlays').append(dialog);
  const input = dialog.querySelector('input');
  let index, rows, scope;
  let limits;
  function select(i) {
    if (!rows.length) return;
    index = (i + rows.length) % rows.length;
    rows.forEach((row, n) => row.classList.toggle('highlight', n === index));
    rows[index].scrollIntoView({ block: 'nearest' });
  }
  function render(append = false) {
    if (!append) limits = { links: 8, notes: 8, snippets: 8 };
    const q = input.value.trim().toLowerCase();
    const lists = results(q, scope);
    const searches = q ? [] : recent();
    const history = searches.length ? `<div class="recent-search">${searches.map(
      (s) => `<button data-recent="${esc(s)}">${esc(s)}</button>`).join('')}<button id="forget">清除历史</button></div>` : '';
    const body = ['links', 'notes', 'snippets'].map((type) => {
      const list = lists[type];
      if (!list.length) return '';
      const title = type === 'links' ? '网址' : scope === 'commands' || type === 'snippets' ? '命令' : scope === 'archive' ? '归档' : '速记';
      const row = type === 'links' ? linkRow : noteRow;
      return `<h3>${title} · ${list.length}</h3>` +
        list.slice(0, limits[type]).map((item) => row(item, q)).join('') +
        (limits[type] < list.length ? `<button class="text-action" data-more="${type}">查看更多（还有 ${list.length - limits[type]} 条）</button>` : '');
    }).join('');
    $('matches').innerHTML = history + (body || '没有找到匹配项');
    for (const btn of $('scopes').children) {
      const type = btn.dataset.scope;
      btn.hidden = type === 'links' ? !viewPrefs.showNav : type !== 'all' && !viewPrefs.showNotes;
      btn.setAttribute('aria-pressed', type === scope);
    }
    rows = [...dialog.querySelectorAll('.result')];
    index = 0;
    rows[0]?.classList.add('highlight');
    if (!append) $('matches').scrollTop = 0;
  }
  function showMore(button) {
    const next = rows.indexOf(button.previousElementSibling) + 1;
    limits[button.dataset.more] += 32;
    render(true);
    input.focus({ preventScroll: true });
    select(next);
  }
  dialog.querySelector('.query button').onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target === dialog) return dialog.close();
    const btn = e.target.closest('button,a');
    if (!btn) return;
    const { copy, noteJump, scope: tab, recent: query, more } = btn.dataset;
    if (tab) { scope = tab; render(); input.focus(); }
    else if (more) showMore(btn);
    else if (query) { input.value = query; render(); input.focus(); }
    else if (btn.id === 'forget') {
      try { sessionStorage.removeItem(historyKey); } catch {}
      render();
      input.focus();
    } else if (copy || noteJump || btn.matches('a')) {
      remember(input.value.trim());
      if (copy) copyText(copy, btn);
      else {
        dialog.close();
        if (noteJump) focusMemo(noteJump);
      }
    }
  };
  input.oninput = () => render();
  input.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      dialog.close();
      return;
    }
    if (!rows.length) return;
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      const next = rows[index].nextElementSibling;
      if (e.key === 'ArrowDown' && next?.dataset.more) showMore(next);
      else select(index + (e.key === 'ArrowDown' ? 1 : -1));
      return;
    }
    const action = rows[index].querySelector('.primary');
    if (e.altKey && ['1','2'].includes(e.key)) {
      e.preventDefault();
      rows[index].querySelectorAll('.destination')[Number(e.key) - 1]?.click();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      action.click();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' &&
        input.selectionStart === input.selectionEnd) {
      e.preventDefault();
      if (action.dataset.copy) action.click();
      else copyText(action.href);
    }
  };
  const open = async () => {
    if(needsNotes()&&!await ensureNotes())return;
    input.value = $('globalSearch').value;
    scope = 'all';
    dialog.showModal();
    render();
    input.select();
  };
  $('searchShortcut').onclick = (e) => { e.preventDefault(); open(); };
  $('globalSearch').onkeydown = (e) => { if (!e.isComposing && e.key === 'Enter') open(); };
  return open;
}
