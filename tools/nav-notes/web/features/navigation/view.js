export const board = `
<section class="board-card" id="urlBoardSection" aria-label="网址大盘">
  <div class="board-head">
    <div class="board-left">
<button type="button" class="collapse-btn" id="toggleBoardBtn" aria-expanded="true" title="折叠 / 展开导航">
  <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
</button>
  <button type="button" class="group-control group-arrow" id="groupPrev" aria-label="向左滚动分组" hidden><i class="fa-solid fa-chevron-left"></i></button>
  <div class="group-tabs" id="groupTabs" role="group" aria-label="网址分组"></div>
  <button type="button" class="group-control group-arrow" id="groupNext" aria-label="向右滚动分组" hidden><i class="fa-solid fa-chevron-right"></i></button>
  <button type="button" class="group-control" id="groupMore" aria-label="全部分组" aria-controls="groupPicker" aria-expanded="false" hidden><i class="fa-solid fa-chevron-down"></i></button>
  <section id="groupPicker" aria-label="全部分组" popover>
    <h3><i class="fa-solid fa-folder-open"></i>全部分组<small id="groupCount"></small></h3>
    <div id="groupChoices"></div>
  </section>
</div>
<div class="board-right">
<button title="网址分组与工具" class="clock-face" aria-label="网址分组与工具" aria-expanded="false"><time id="clock"></time><i class="fa-solid fa-ellipsis"></i></button>
      <div class="env-bar" id="envBar" role="radiogroup" aria-label="当前环境"></div>
      <button type="button" class="btn btn-primary btn-sm" id="addLinkBtn" aria-label="添加网址">
        <i class="fa-solid fa-plus" aria-hidden="true"></i>
        <span>添加网址</span>
      </button>
    </div>
  </div>

  <div class="board-body" id="urlBoardBody">
    <div class="url-grid" id="urlGrid"></div>
  </div>
</section>
`;
