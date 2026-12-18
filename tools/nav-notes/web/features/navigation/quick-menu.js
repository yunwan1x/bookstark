import { $, esc } from '../../ui/dom.js';
import { data, state } from '../../app/store.js';
import { shortcutMark } from '../../platform/brands.js';
import { displayHost, listLinkEndpoints } from './links.js';

export function closeEnvPopover() {
  document.querySelector('.url-tile.menu-anchor')?.classList.remove('menu-anchor');
  $('envPopover').hidden = true;
}

export function openEnvPopover(linkId, anchor) {
  const link = data.links.find((l) => l.id === linkId);
  if (!link) return;
  closeEnvPopover();
  const tile = anchor.closest('.url-tile') || anchor;
  tile.classList.add('menu-anchor');
  const pop = $('envPopover');
  const endpoints = listLinkEndpoints(link, data.envs, state.activeEnv);

  pop.innerHTML = `<div class="env-pop-head">${shortcutMark(link)}${esc(link.title)}</div>
    <div class="env-list">${endpoints
      .map(
        (
          ep,
        ) => `<a class="env-pop-item ${ep.current ? 'current' : ''}" href="${esc(ep.url)}" title="${esc(ep.url)}" target="_blank" rel="noopener noreferrer">
      <i class="tag-dot dot-${esc(ep.color)}"></i><strong>${esc(ep.name)}</strong>
      <span>${esc(displayHost(ep.url))}</span><i class="fa-solid fa-arrow-up-right-from-square"></i></a>`,
      )
      .join('')}</div>
    <button id="quickEdit"><i class="fa-solid fa-pencil"></i> 编辑网址</button>`;
  $('quickEdit').onclick = () => {
    closeEnvPopover();
    const tile = [...document.querySelectorAll('.url-tile')].find((el) => el.dataset.linkId === linkId);
    tile?.querySelector('[data-edit-link]').click();
  };
  pop.hidden = false;
  const rect = tile.getBoundingClientRect();
  const popRect = pop.getBoundingClientRect();
  const left = Math.min(
    window.innerWidth - popRect.width - 12,
    Math.max(12, rect.left + (rect.width - popRect.width) / 2),
  );
  const above = rect.bottom + popRect.height + 24 > innerHeight && rect.top > popRect.height + 24;
  pop.classList.toggle('above', above);
  pop.style.setProperty('--pointer', rect.left + rect.width / 2 - left + 'px');
  const top = above
    ? rect.top - popRect.height - 12
    : Math.min(innerHeight - popRect.height - 12, rect.bottom + 12);
  pop.style.left = left + 'px';
  pop.style.top = top + 'px';
}
