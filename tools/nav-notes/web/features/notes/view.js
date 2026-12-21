import { insertTools } from './insert.js';
import { editControls } from '../../ui/edit-mode.js';

export const notebook = `
<section class="notes-layout" id="notesSection" hidden aria-label="标签随手记">
  <!-- Left Tag Rail -->
  <aside class="tag-rail" id="tagRail" aria-label="标签筛选">
    <button type="button" id="openTags" class="rail-section-label" aria-haspopup="dialog" aria-controls="tagDialog">
      <i class="fa-solid fa-tags"></i> 标签 <i class="fa-solid fa-chevron-down"></i>
    </button>
    <div class="tag-rail-list" id="tagRailList"></div>
  </aside>

  <!-- Right Composer + Feed -->
  <main class="feed-col">
<div class="paper-head"><h2>速记</h2><h2 id="filterHeading"></h2>
    <div class="note-tools">
      <button id="todoFilter" aria-pressed="false"><i class="fa-solid fa-list-check"></i> 待办 <span id="todoCount"></span></button>
      <button id="selectNotes" aria-pressed="false">多选</button>
    </div>
${editControls('notes', '<button id="write" title="新建速记"><i class="fa-solid fa-plus"></i> 新建</button>')}</div>
<form class="composer" id="noteComposer">
      ${insertTools}
<textarea id="noteInput" aria-label="新建速记" rows="2" placeholder="写点什么，输入 # 添加标签"></textarea>
      <div class="composer-foot">
        <button type="button" id="composeTags" class="tag-trigger" aria-haspopup="dialog">
          <i class="fa-solid fa-tags"></i> 标签<span></span>
        </button>
        <div class="quick-tags" id="quickTagChips" aria-label="快捷标签"></div>
        <div class="composer-right">
          <span class="sync-badge" id="syncStatus"><i class="fa-solid fa-circle-check"></i> 已保存</span>
          <button type="submit" class="btn btn-dark" id="submitNoteBtn">记下来 <span class="btn-hint">⌘↵</span></button>
        </div>
      </div>
    </form>

    <div class="bulk-tools" id="bulkBar" hidden>
      <button id="checkAll">全选</button><button id="bulkTags">加标签</button>
      <button id="bulkArchive">归档</button><button id="bulkTrash">删除</button>
    </div>
    <div class="active-filter-bar" id="activeFilterBar" hidden></div>
    <div class="memo-grid" id="memoGrid"></div>
  </main>
</section>
`;
