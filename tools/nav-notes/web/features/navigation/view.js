import { outline } from '../../ui/outline.js';
export const board = `
<section class="board-card" id="urlBoardSection" aria-label="网址大盘">

    <div class="board-left">
      <button type="button" class="group-control group-arrow" id="groupPrev" aria-label="向左滚动分组" hidden><i class="fa-solid fa-chevron-left"></i></button>
      <div class="group-tabs" id="groupTabs" role="group" aria-label="网址分组"></div>
      <button type="button" class="group-control group-arrow" id="groupNext" aria-label="向右滚动分组" hidden><i class="fa-solid fa-chevron-right"></i></button>
      <button type="button" class="group-control" id="groupMore" aria-label="全部分组" aria-controls="groupPicker" aria-haspopup="dialog" hidden><i class="fa-solid fa-chevron-down"></i></button>
    </div>
    <main class="links-main">
    <div class="board-right">
      <h2 id="linkHeading"></h2><button id="selectLinks" hidden>全选</button>
      <strong id="selectedCount" aria-live="polite" hidden></strong>
      <div id="linkBatch" hidden>
        <label>${outline('folder')}移动<select id="batchGroup" aria-label="移动到分组"></select></label>
        <button id="batchDelete">${outline('trash')}删除</button>
      </div>
      <div class="env-bar" id="envBar"></div>
      <button id="linkLayout"></button>
      <div class="edit-controls">
      <button type="button" class="mode-switch" role="switch" data-edit-mode="nav" aria-checked="false">
        ${outline("sort")}<span id="linkMode">整理</span>
      </button>
      <button type="button" id="addLinkBtn" aria-label="添加网址">
        ${outline("plus")}
        <span>新建</span>
      </button></div>
    </div>
  <div class="board-body" id="urlBoardBody">
    <div class="url-grid" id="urlGrid"></div>
  </div>
  </main>
</section>
`;
