export const notebook = `
<section class="notes-layout" id="notesSection" aria-label="标签随手记">
  <div class="rings" aria-hidden="true">${'<i></i>'.repeat(11)}</div>
  <div class="bookmarks">
    <button id="filterTab" title="标签筛选" aria-label="标签筛选">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M5.5 29V4a1 1 0 0 1 1-1h19a1 1 0 0 1 1 1v25L16 22Z" stroke-width="2.5"/>
      </svg>
    </button>
    <button id="writeTab" title="写随记" aria-label="写随记">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M14 28H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h24a1 1 0 0 1 1 1v14M9 11h13M9 18h9"/>
        <path fill="currentColor" stroke="none" d="m18 31 1-4 9-9 3 3-9 9z"/>
      </svg>
    </button>
  </div>
  <!-- Left Tag Rail -->
  <aside class="tag-rail" id="tagRail" aria-label="标签筛选"></aside>

  <!-- Right Composer + Feed -->
  <main class="feed-col">
<div class="paper-head"><h2>随记</h2><h2 id="filterHeading"></h2><button id="write" title="新建随记"><i class="fa-solid fa-plus"></i></button></div>
<form class="composer" id="noteComposer">
<div class="write-head"><strong><i class="fa-solid fa-pencil"></i> 新建随记</strong><button type="button" id="closeDraft" aria-label="收起草稿">×</button></div>
<div class="draft-field"><div id="draftLight" aria-hidden="true"></div><textarea id="noteInput" aria-label="新建随记" rows="2" placeholder="✎  写点什么..."></textarea></div>
      <div class="composer-foot">
        <div class="quick-tags" id="quickTagChips" aria-label="快捷标签"></div>
        <div class="composer-right">
          <span class="sync-badge" id="syncStatus"><i class="fa-solid fa-circle-check"></i> 已保存</span>
<button type="button" id="foldDraft">收起</button>
          <button type="submit" class="btn btn-dark" id="submitNoteBtn">记下来 <span class="btn-hint">⌘↵</span></button>
        </div>
      </div>
    </form>

    <div class="active-filter-bar" id="activeFilterBar" hidden></div>
    <div class="memo-grid" id="memoGrid"></div>
  </main>
</section>
`;
