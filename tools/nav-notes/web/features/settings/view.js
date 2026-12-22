import { brandMarkup } from '../../platform/brands.js';
import { outline } from '../../ui/outline.js';
function sample(theme) {
  const marks = ['github','figma','notion','docker','youtube','linear','vercel','slack','gmail','drive'];
  return '<span aria-hidden="true" class="theme-sample ' + theme + '">' +
    '<span><b>BookStark</b><em>网址</em> 速记</span>' +
    marks.map(name => '<span>' + brandMarkup(name) + '</span>').join('') + '</span>';
}

export const settings = `
<div class="top-actions">
  <div class="dropdown" id="settingsDropdown">
    <button type="button" class="btn btn-ghost" id="settingsMenuBtn" aria-haspopup="dialog" aria-expanded="false" title="设置（视图、主题与数据）" aria-label="设置">
      ${outline("settings")}
      <span class="btn-label">设置</span>
      <i class="fa-solid fa-chevron-down fa-xs btn-label" aria-hidden="true"></i>
    </button>
    <dialog id="settingsMenu" aria-label="设置" hidden>
<div class="settings-title">设置<button id="closeSettings" aria-label="关闭">×</button></div>
<nav id="settingsTabs"><button class="active">通用</button><button>数据与备份</button><button type="button" id="trashBtn">回收站</button></nav>
<div id="general">
<div class="menu-sec-title">外观主题</div>
<div class="theme-pills" id="themePills" role="radiogroup" aria-label="外观主题">
  <button type="button" class="dv-pill" id="themeLightBtn" data-theme-choice="light">${sample('day')}浅色</button>
  <button type="button" class="dv-pill" id="themeDarkBtn" data-theme-choice="dark">${sample('night')}深色</button>
  <button type="button" class="dv-pill" data-theme-choice="system">${sample('day')}${sample('night')}跟随系统</button>
</div>
<hr>
<div class="menu-sec-title">启用模块</div>
<label class="menu-check-row" for="modNavCheck">
  <span>${outline("link")} 网址导航</span>
  <input type="checkbox" id="modNavCheck" checked>
</label>
<label class="menu-check-row" for="modNotesCheck">
  <span>${outline("note")} 标签速记</span>
  <input type="checkbox" id="modNotesCheck" checked>
</label>
<hr>
<div class="menu-sec-title">启动默认页</div>
<div class="default-view-pills" id="defaultViewPills" role="radiogroup" aria-label="启动默认页">
  <button type="button" class="dv-pill active" data-default-view="last">记住上次</button>
  <button type="button" class="dv-pill" data-default-view="nav">网址</button>
  <button type="button" class="dv-pill" data-default-view="notes">速记</button>
</div>
<hr>
<label class="menu-check-row">紧凑排列<input type="checkbox" id="compactMode"></label>
<label class="menu-check-row">轻量模式 · 减少阴影和动效<input type="checkbox" id="lightMode"></label>
</div><div id="backup" hidden>
<div id="crossSite" hidden><div class="snapshot-title">跨站双向同步
<button type="button" id="syncNotesBtn">连接站点</button></div>
<p class="quiet">仅速记与图片 · 两端确认后合并</p></div>
<div id="workspaceStatus"></div>
<div id="zipBackup" hidden>
<div class="file-actions">
<button type="button" id="exportZipBtn"><i class="fa-solid fa-download"></i> 导出 ZIP</button>
<button type="button" id="importZipBtn"><i class="fa-solid fa-upload"></i> 导入 ZIP</button>
</div>
<input type="file" hidden id="zipInput" accept=".zip,application/zip">
<p class="quiet">ZIP 包含网址、速记、回收站和原图，最大 256 MiB。JSON 仅保留图片引用。</p>
</div><div class="file-actions">
<button type="button" id="exportJsonBtn"><i class="fa-solid fa-download"></i> 导出 JSON</button>
<button type="button" id="importJsonBtn"><i class="fa-solid fa-upload"></i> 导入 JSON</button>
</div><hr><div class="snapshot-title">工作区快照
<button type="button" id="saveSnapshotBtn">${outline("plus")} 保存快照</button>
</div>
<label class="menu-check-row">自动快照<input type="checkbox" id="autoSnapshot"></label>
<p class="quiet">有更改时每 30 分钟最多自动保存一次，保留最近 5 份，另保留 2 份手动快照。</p>
<div id="snapshotHint" role="status"></div>
<div id="snapshotRows"></div>

<hr>
<button type="button" id="clearSamplesBtn" class="danger-item"><i class="fa-solid fa-trash-can"></i> 清空网址、速记和回收站</button>
</div>
    </dialog>
  </div>
  <input type="file" id="importFileInput" accept="application/json,.json" hidden>
</div>
`;
