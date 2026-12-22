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
<nav id="settingsTabs" aria-label="设置页面">
  <button class="active" aria-controls="general" aria-pressed="true">通用</button>
  <button aria-controls="backup" aria-pressed="false">数据与备份</button>
  <button id="trashBtn" aria-controls="trashPanel" aria-pressed="false">回收站<span id="trashCount" hidden></span></button>
</nav>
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
<section id="crossSite" hidden>
<div class="snapshot-title"><span>跨站同步</span>
<button type="button" id="syncNotesBtn">绑定远端</button></div>
<div id="peerName" hidden></div>
<p id="syncSummary" role="status" class="quiet">仅同步已保存的速记和图片，正文完全相同会合并。</p>
<button type="button" hidden id="syncConflicts"></button>
<label id="syncModeRow" hidden>同步方式
<select id="syncMode"><option value="manual">手动</option><option value="open">打开时</option><option value="15">每 15 分钟</option><option value="60">每小时</option></select></label>
<p id="syncHint" class="quiet" hidden>定时同步仅在工具打开时运行。</p>
<details id="syncManage"><summary>本站令牌与连接管理</summary>
<p class="quiet">在被连接的站点生成令牌，再到另一站绑定。只需绑定一端。</p>
<div class="file-actions"><button type="button" id="issueToken">生成本站令牌</button><button type="button" id="revokeToken" hidden>撤销令牌</button><button type="button" id="unbindSite" hidden>解除绑定</button></div>
</details></section><div id="workspaceStatus"></div>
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
<section id="trashPanel" aria-label="回收站" hidden>
  <div class="desk-tabs">
    <button data-type="">全部</button><button data-type="links">网址</button>
    <button data-type="notes">速记</button><button id="pickTrash">多选</button>
  </div>
  <div id="trashRows"></div>
  <div id="trashActions">
    <button id="emptyTrash" class="btn btn-danger-ghost">清空回收站</button>
    <button id="recoverAll" class="btn btn-primary">全部恢复</button>
  </div>
  <div id="trashConfirm" hidden>
    <p id="trashWarning" role="alert"></p>
    <button id="cancelPurge" class="btn">取消</button>
    <button id="confirmPurge" class="btn">永久删除</button>
  </div>
</section>
    </dialog>
  </div>
  <input type="file" id="importFileInput" accept="application/json,.json" hidden>
</div>
`;
