export const header = `
<header class="topbar">
  <div class="brand">
    <div class="brand-logo" aria-hidden="true"><i class="fa-solid fa-book-open"></i></div>
    <div class="brand-text">
      <h1>极简导航 &amp; 随记</h1><strong>BookStark</strong>
    </div>
  </div>

  <div class="view-seg" id="viewSeg" role="tablist" aria-label="视图切换">
<button type="button" class="view-seg-btn" role="tab" aria-selected="false" data-view-tab="all">
  <i class="fa-solid fa-table-columns" aria-hidden="true"></i>
  <span>全部</span>
</button>
<button type="button" class="view-seg-btn active" role="tab" aria-selected="true" data-view-tab="nav">
  <i class="fa-solid fa-compass" aria-hidden="true"></i>
  <span>导航</span>
  <span class="view-seg-badge" id="navSearchBadge" hidden>0</span>
</button>
<button type="button" class="view-seg-btn" role="tab" aria-selected="false" data-view-tab="notes">
  <i class="fa-solid fa-note-sticky" aria-hidden="true"></i>
  <span>随记</span>
  <span class="view-seg-badge" id="notesSearchBadge" hidden>0</span>
</button>
</div>

<label class="search-wrap" for="globalSearch">
  <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
  <input id="globalSearch" aria-label="搜索网址或随记" type="search" autocomplete="off" placeholder="搜索网址或随记">
  <kbd class="kbd" id="searchShortcut">⌘K</kbd>
</label>
`;
