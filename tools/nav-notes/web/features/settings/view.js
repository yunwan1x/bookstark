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
  <span><i class="fa-solid fa-note-sticky menu-ico-notes" aria-hidden="true"></i>标签随记</span>
  <input type="checkbox" id="modNotesCheck" checked>
</label>
<hr>
<div class="menu-sec-title">启动默认页</div>
<div class="default-view-pills" id="defaultViewPills" role="radiogroup" aria-label="启动默认页">
  <button type="button" class="dv-pill active" data-default-view="last">记住上次</button>
  <button type="button" class="dv-pill" data-default-view="all">全部</button>
  <button type="button" class="dv-pill" data-default-view="nav">导航</button>
  <button type="button" class="dv-pill" data-default-view="notes">随记</button>
</div>
<hr>
<div class="menu-sec-title">外观主题</div>
<div class="theme-pills" id="themePills" role="radiogroup" aria-label="外观主题">
  <button type="button" class="dv-pill" id="themeLightBtn" data-theme-choice="light"><i class="fa-solid fa-sun" aria-hidden="true"></i> 浅色</button>
  <button type="button" class="dv-pill" id="themeDarkBtn" data-theme-choice="dark"><i class="fa-solid fa-moon" aria-hidden="true"></i> 暗色</button>
</div>
</div><div id="backup" hidden>
<div id="workspaceStatus"></div><div class="file-actions">
<button type="button" role="menuitem" id="exportJsonBtn"><i class="fa-solid fa-download"></i> 导出 JSON</button>
<button type="button" role="menuitem" id="importJsonBtn"><i class="fa-solid fa-upload"></i> 导入 JSON</button>
</div><hr><div class="snapshot-title">工作区快照
<button type="button" role="menuitem" id="saveSnapshotBtn"><i class="fa-solid fa-plus"></i> 保存快照</button>
</div>
<div id="snapshotHint" role="status"></div>
<div id="snapshotRows">
  <div hidden><i class="fa-solid fa-file-lines"></i><time></time><button id="loadSnapshotBtn" aria-label="恢复最近快照">恢复</button></div>
  <div hidden><i class="fa-solid fa-file-lines"></i><time></time><button id="loadPreviousBtn" aria-label="恢复上一份快照">恢复</button></div>
</div>
<hr>
<button type="button" role="menuitem" id="clearSamplesBtn" class="danger-item"><i class="fa-solid fa-trash-can"></i> 清空全部数据</button>
</div>
    </div>
  </div>
  <input type="file" id="importFileInput" accept="application/json,.json" hidden>
</div>
`;
