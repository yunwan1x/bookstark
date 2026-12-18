import { mount } from './app/mount.js';
import { DEVICE_THEME_KEY, readDevicePref } from './platform/storage.js';
import { bindSwitch, renderEnvBar } from './features/environments/switch.js';
import { bindManager } from './features/environments/manager.js';
import { bindBoard, renderGroupTabs, renderUrlGrid } from './features/navigation/board.js';
import { bindEditor } from './features/navigation/link-editor.js';
import { bindTags } from './features/notes/tags.js';
import { bindNotebook, renderMemoGrid } from './features/notes/notebook.js';
import { bindComposer } from './features/notes/composer.js';
import { renderAll, bindLayout, updateSearchBadges } from './app/layout.js';
import { applyTheme, bindDrawer } from './features/settings/drawer.js';
import { bindBackup } from './features/settings/backup.js';
import { bindShell } from './app/shell.js';

mount();
const savedTheme = readDevicePref(DEVICE_THEME_KEY, '');
applyTheme(
  savedTheme ||
    (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'),
);

bindSwitch();
bindManager(renderEnvBar);
bindBoard();
bindEditor(renderGroupTabs, renderUrlGrid);
bindTags(renderMemoGrid, updateSearchBadges);
bindNotebook();
bindComposer();
bindLayout();
bindDrawer();
bindBackup();
bindShell();
renderAll();

import('./scene/stage.js')
  .then(({ startStage }) => startStage(document.getElementById('urlBoardSection')))
  .catch((error) => console.warn('使用基础桌面', error));
