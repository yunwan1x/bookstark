import { needsNotes } from '../../platform/records.js';
import { ensureNotes } from '../../app/store.js';
import { outline } from '../../ui/outline.js';
import { shortcutMark } from '../../platform/brands.js';
import { esc, showToast } from '../../ui/dom.js';
import { sheet, button, refresh } from '../../ui/sheet.js';
import { data, networks, state, viewPrefs, commitData } from '../../app/store.js';
import { focusMemo } from '../../app/layout.js';
import { confirmDelete } from '../../ui/confirm-delete.js';
import { setEditing } from '../../ui/edit-mode.js';
import { recycle } from '../settings/trash.js';
import { openNoteEditor } from '../notes/editor.js';
import { openLinkDialog } from './link-editor.js';
import { displayHost, resolveLink } from './links.js';
import { openOrganizer } from './organize.js';
import { copyText } from '../../platform/clipboard.js';

export function recentLinks() {
  try {
    const list = JSON.parse(sessionStorage.getItem('nav-recent'));
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}

export async function linkMenu(id) {
    if(needsNotes()&&!await ensureNotes())return;
  const link = data.links.find((l) => l.id === id);
  if (!link) return;
  const current = resolveLink(link, networks, state.activeEnv);
  const targets = current.endpoints;
  const notes = data.notes.filter((n) => n.linkId === id);
  const dialog = sheet('linkActions', link.title,
    `${link.description ? '<p class="link-intro">' + esc(link.description) + '</p>' : ''}
      <div class="destinations" data-link-id="${esc(id)}">${targets.map((ep) => `
      <a class="desk-row" href="${esc(ep.url)}" target="_blank" rel="noopener noreferrer">
      <div><strong>${esc(ep.name)}${ep.url === current.url ? ' · 当前' : ''}</strong>
      <small>${esc(displayHost(ep.url))}</small></div><i class="fa-solid fa-arrow-up-right-from-square"></i></a>`).join('')}</div>
      <div class="link-tools">
        ${button('copyLink', '复制地址')}${button('pinLink', link.pinned ? '取消置顶' : '置顶网址')}
        ${button('moveLink', '移动 / 排序')}${button('quickLinkEdit', '编辑网址')}
      </div>
      ${viewPrefs.showNotes ? `<div class="desk-row"><strong>相关速记 · ${notes.length}</strong>
      <button class="text-action" id="addRelated">＋ 写一条</button></div>
      ${notes.map((n) => `<button class="related-note" data-jump="${esc(n.id)}">${n.archived ? '归档 · ' : ''}${esc(n.content.slice(0, 76))}</button>`).join('')}` : ''}`,
    button('trashLink', '删除网址', 'btn-danger-ghost') + '<button class="btn" data-dismiss>关闭</button>');
  dialog.querySelector('h2').insertAdjacentHTML('afterbegin', shortcutMark(link));
  for (const [id, icon] of [['copyLink','copy'], ['pinLink','pin'], ['moveLink','move'], ['quickLinkEdit','edit']]) {
    dialog.querySelector('#' + id).insertAdjacentHTML('afterbegin', outline(icon));
  }
  if (matchMedia('(min-width:851px)').matches) {
    const tile = [...document.querySelectorAll('.url-tile')].find(t => t.dataset.linkId === id);
    if (tile) {
      const box = tile.getBoundingClientRect();
      dialog.style.left = Math.max(10, Math.min(innerWidth - dialog.offsetWidth - 12, box.right - dialog.offsetWidth)) + 'px';
      dialog.style.top = Math.max(10, Math.min(innerHeight - dialog.offsetHeight - 12, box.bottom + 4)) + 'px';
    }
  }
  dialog.onclick = async (e) => {
    const jump = e.target.closest('[data-jump]');
    if (jump) {
      dialog.close();
      focusMemo(jump.dataset.jump);
    } else if (e.target.closest('a')) {
      dialog.close();
    } else if (e.target.id === "copyLink") {
      copyText(current.url, e.target);
    } else if (e.target.id === 'addRelated') {
      dialog.close();
      openNoteEditor(null, link);
    } else if (e.target.id === 'quickLinkEdit') {
      dialog.close();
      openLinkDialog(id);
    } else if (e.target.id === 'moveLink') {
      dialog.close();
      openOrganizer('', undefined, id);
    } else if (e.target.id === 'pinLink') {
      const links = data.links.map((l) => l === link ? { ...l, pinned: !l.pinned } : l);
      if (!(await commitData({ links }, '已更新置顶'))) return;
      dialog.close();
      refresh();
      showToast(link.pinned ? '已取消置顶' : '网址已置顶');
    } else if (e.target.id === 'trashLink' && await confirmDelete('网址')) {
      await recycle('links', new Set([id]), () => { dialog.close(); setEditing(''); });
    }
  };
}
