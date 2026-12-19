export const settings = `
<div class="top-actions">
  <div class="dropdown" id="settingsDropdown">
    <button type="button" class="btn btn-ghost" id="settingsMenuBtn" aria-haspopup="menu" aria-expanded="false" title="设置（视图、主题与数据）" aria-label="设置">
      <i class="fa-solid fa-gear" aria-hidden="true"></i>
      <span class="btn-label">设置</span>
      <i class="fa-solid fa-chevron-down fa-xs btn-label" aria-hidden="true"></i>
    </button>
    <div class="dropdown-menu view-settings-menu" id="settingsMenu" role="menu" hidden>
<div class="settings-title">设置<button id="closeSettings" aria-label="关闭">×</button></div>
<nav id="settingsTabs"><button class="active">通用</button><button>数据与备份</button></nav>
<div id="general">
<div class="menu-sec-title">启用模块</div>
<label class="menu-check-row" for="modNavCheck">
  <span><i class="fa-solid fa-compass menu-ico-nav" aria-hidden="true"></i>网址导航</span>
  <input type="checkbox" id="modNavCheck" checked>
</label>
<label class="menu-check-row" for="modNotesCheck">
  <span><i class="fa-solid fa-note-sticky menu-ico-notes" aria-hidden="true"></i>标签速记</span>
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
<div class="menu-sec-title">外观主题</div>
<div class="theme-pills" id="themePills" role="radiogroup" aria-label="外观主题">
  <button type="button" class="dv-pill" data-theme-choice="system">跟随系统</button>
  <button type="button" class="dv-pill" id="themeLightBtn" data-theme-choice="light"><i class="fa-solid fa-sun" aria-hidden="true"></i> 浅色</button>
  <button type="button" class="dv-pill" id="themeDarkBtn" data-theme-choice="dark"><i class="fa-solid fa-moon" aria-hidden="true"></i> 暗色</button>
</div>
<label class="menu-check-row">紧凑排列<input type="checkbox" id="compactMode"></label>
<label class="menu-check-row">轻量模式 · 关闭 3D 和动效<input type="checkbox" id="lightMode"></label>
</div><div id="backup" hidden>
<div id="workspaceStatus"></div><div class="file-actions">
<button type="button" role="menuitem" id="exportJsonBtn"><i class="fa-solid fa-download"></i> 导出 JSON</button>
<button type="button" role="menuitem" id="importJsonBtn"><i class="fa-solid fa-upload"></i> 导入 JSON</button>
</div><hr><div class="snapshot-title">工作区快照
<button type="button" role="menuitem" id="saveSnapshotBtn"><i class="fa-solid fa-plus"></i> 保存快照</button>
</div>
<label class="menu-check-row">自动快照<input type="checkbox" id="autoSnapshot"></label>
<p class="quiet">有更改时每 30 分钟最多自动保存一次，保留最近 5 份，另保留 2 份手动快照。</p>
<div id="snapshotHint" role="status"></div>
<div id="snapshotRows"></div>
<button type="button" id="trashBtn" class="btn">回收站</button>
<hr>
<button type="button" role="menuitem" id="clearSamplesBtn" class="danger-item"><i class="fa-solid fa-trash-can"></i> 清空网址、速记和回收站</button>
</div>
    </div>
  </div>
  <input type="file" id="importFileInput" accept="application/json,.json" hidden>
</div>
`;
