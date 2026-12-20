import { noteDialog } from '../features/notes/editor.js';
import { tagDialog } from '../features/notes/tag-picker.js';
import { deleteDialog } from '../ui/confirm-delete.js';
import { header } from './header.js';
import { settings } from '../features/settings/view.js';
import { board } from '../features/navigation/view.js';
import { notebook } from '../features/notes/view.js';
import { linkForm } from '../features/navigation/form.js';

export function mount() {
  document.querySelector('#appRoot').innerHTML =
    header + settings + '</header><div class="workspace">' + board + notebook + '</div>';
  document.querySelector('#overlays').innerHTML =
    linkForm + noteDialog + tagDialog + deleteDialog;
  // The sticky header changes height across breakpoints. Keep focused controls below it.
  new ResizeObserver(([entry]) => {
    document.documentElement.style.setProperty('--topbar-height', entry.target.offsetHeight + 'px');
  }).observe(document.querySelector('.topbar'));
}
