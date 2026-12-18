import { editControls } from '../../ui/edit-mode.js';

export const notebook = `
<section class="notes-layout" id="notesSection" hidden aria-label="标签随手记">
  <div class="rings" aria-hidden="true">${'<i></i>'.repeat(11)}</div>
  <!-- Left Tag Rail -->
  <aside class="tag-rail" id="tagRail" aria-label="标签筛选"></aside>

  <!-- Right Composer + Feed -->
  <main class="feed-col">
<div class="paper-head"><h2>速记</h2><h2 id="filterHeading"></h2>${editControls('notes', '<button id="write" title="新建速记"><i class="fa-solid fa-plus"></i> 新建</button>')}</div>
<form class="composer" id="noteComposer">
<textarea id="noteInput" aria-label="新建速记" rows="2" placeholder="✎  写点什么..."></textarea>
      <div class="composer-foot">
        <div class="quick-tags" id="quickTagChips" aria-label="快捷标签"></div>
        <div class="composer-right">
          <span class="sync-badge" id="syncStatus"><i class="fa-solid fa-circle-check"></i> 已保存</span>
          <button type="submit" class="btn btn-dark" id="submitNoteBtn">记下来 <span class="btn-hint">⌘↵</span></button>
        </div>
      </div>
    </form>

    <div class="active-filter-bar" id="activeFilterBar" hidden></div>
    <div class="memo-grid" id="memoGrid"></div>
  </main>
</section>
`;
