import { noteDialog } from '../features/notes/editor.js';
import { deleteDialog } from '../ui/confirm-delete.js';
import { mountClock } from '../ui/clock.js';
import { header } from './header.js';
import { settings } from '../features/settings/view.js';
import { board } from '../features/navigation/view.js';
import { notebook } from '../features/notes/view.js';
import { linkForm } from '../features/navigation/form.js';
import { environmentForm } from '../features/environments/form.js';

export function mount() {
  document.querySelector('#appRoot').innerHTML =
    header + settings + '</header><div class="workspace">' + board + notebook + '</div>';
  document.querySelector('#overlays').innerHTML =
    linkForm + environmentForm + noteDialog + deleteDialog + '<div class="env-popover" id="envPopover" hidden role="menu"></div>';
  const compact = matchMedia('(max-width:850px)');
  const resize = () => document.querySelector('#appRoot').classList.toggle('compact', compact.matches);
  compact.addEventListener('change', resize);
  resize();
  // The sticky header changes height across breakpoints. Keep focused controls below it.
  new ResizeObserver(([entry]) => {
    document.documentElement.style.setProperty('--topbar-height', entry.target.offsetHeight + 'px');
  }).observe(document.querySelector('.topbar'));
  mountClock(document.querySelector('#clock'));
}
