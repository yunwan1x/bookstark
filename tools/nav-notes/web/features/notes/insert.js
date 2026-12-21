import { mountEditor } from './live-markdown.js';
import { outline } from '../../ui/outline.js';
import { format, continueList } from './format.js';
import { renderNoteBody } from './commands.js';
import { tagPrefix } from './syntax.js';

const actions = [
  ['h2', '二级标题', 'heading', 'Alt+2'],
  ['bold', '加粗', 'bold', 'B'], ['italic', '斜体', 'italic', 'I'],
  ['strike', '删除线', 'strikethrough', 'Shift+X'],
  ['task', '插入待办', 'list-check', 'Shift+9'],
  ['bullet', '无序列表', 'list-ul', 'Shift+8'], ['numbered', '有序列表', 'list-ol', 'Shift+7'],
  ['quote', '引用', 'quote-left'], ['code', '行内代码', 'code', 'E'],
  ['link', '插入链接', 'link', 'K'], ['undo', '撤销', 'rotate-left', 'Z'],
  ['redo', '重做', 'rotate-right', 'Shift+Z'],
  ['h1', '一级标题', 'heading', 'Alt+1'], ['h3', '三级标题', 'heading', 'Alt+3'],
  ['block', '代码块', 'terminal'], ['highlight', '高亮', 'highlighter'],
  ['table', '表格', 'table'], ['rule', '分割线', 'minus'], ['clear', '清除格式', 'eraser'],
];
const strokes = {task:'check', bullet:'list', link:'link', undo:'undo', redo:'redo', code:'code'};
function tool([key, title, icon, shortcut], label = false) {
  const hint = shortcut ? ' · ' + (/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+') + shortcut : '';
  return `<button type="button" data-insert="${key}" title="${title}${hint}" aria-label="${title}">
    ${key.startsWith('h') && key.length === 2 ? key.toUpperCase() : strokes[key] ? outline(strokes[key]) : '<i aria-hidden="true" class="fa-solid fa-' + icon + '"></i>'}
    ${label ? title : ''}</button>`;
}
export const insertTools = `<div class="format-bar">
  <div class="insert-tools" role="group" aria-label="Markdown 格式">
    ${actions.slice(0,12).map(a => tool(a)).join('')}
    <button type="button" data-preview aria-label="预览" title="预览" aria-pressed="false">${outline("eye")}</button>
    <button type="button" data-source aria-pressed="false" aria-label="Markdown 源码" title="查看 Markdown 源码">MD</button>
    <button type="button" data-more-tools aria-label="更多格式" aria-expanded="false" title="更多格式"><i class="fa-solid fa-ellipsis"></i></button>
  </div>
  <div class="format-menu" hidden>${actions.map(a => tool(a,true)).join('')}</div>
</div>`;

export function bindInsertTools(input) {
  const form = input.form;
  const bar = form.querySelector('.format-bar');
  const menu = bar.querySelector('.format-menu');
  const more = bar.querySelector('[data-more-tools]');
  const eye = bar.querySelector('[data-preview]');
  const preview = document.createElement('div');
  preview.className = 'memo-body md-preview';
  preview.hidden = true;
  preview.inert = true;
  input.after(preview);
  let slash = false;
  function showMenu(on, fromSlash = false) {
    slash = fromSlash;
    menu.hidden = !on;
    more.setAttribute('aria-expanded', String(on));
    menu.classList.toggle('slash-menu', slash);
    if (on) menu.scrollTop = 0;
    if (on && getComputedStyle(bar).position !== 'fixed') {
      menu.classList.toggle('above', bar.getBoundingClientRect().bottom + menu.offsetHeight > innerHeight &&
        bar.getBoundingClientRect().top > menu.offsetHeight);
    }
  }
  function togglePreview(on) {
    preview.hidden = !on;
    eye.setAttribute('aria-pressed', String(on));
    if (on) preview.innerHTML = renderNoteBody(input.value.slice(tagPrefix(input.value).length).trimStart());
  }
  form.addEventListener('editor-reset', () => {
    showMenu(false);
    togglePreview(false);
    bar.querySelector('.insert-tools').scrollLeft = 0;
  });
  bar.onmousedown = e => e.preventDefault();
  // Keep the soft keyboard and text selection when tapping a formatting tool.
  bar.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && e.target.closest('button')) e.preventDefault();
  });
  bar.onclick = e => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.hasAttribute("data-source")) return;
    if (button === more) return showMenu(menu.hidden);
    const removeSlash = slash && input.value[input.selectionStart - 1] === '/';
    showMenu(false);
    if (button === eye) return togglePreview(preview.hidden);
    format(input, button.dataset.insert, removeSlash);
  };
  document.addEventListener('pointerdown', e => {
    if (!menu.hidden && !bar.contains(e.target)) showMenu(false);
  });
  input.addEventListener('input', e => {
    if (!preview.hidden) togglePreview(true);
    const prefix = input.value.slice(0, input.selectionStart);
    const open = !e.isComposing && e.data === '/' && /(^|\n)\/$/.test(prefix);
    showMenu(open, open);
  });
  const content = mountEditor(input, e => {
    if (e.isComposing) return;
    if (e.key === 'Escape' && !menu.hidden) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return showMenu(false);
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      form.requestSubmit();
      return;
    }
    if (!e.metaKey && !e.ctrlKey) {
      if (e.key === 'Enter' && !e.shiftKey && !e.altKey && continueList(input)) e.preventDefault();
      return;
    }
    const key = /^(Digit|Key)/.test(e.code) ? e.code.replace(/^(Digit|Key)/, '') : e.key.toUpperCase();
    const combo = (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + key;
    const action = actions.find(a => a[3] === combo);
    if (!action) return;
    e.preventDefault();
    e.stopPropagation();
    showMenu(false);
    format(input, action[0]);
  });
  function dock() {
    const vv = window.visualViewport;
    const lift = vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0;
    bar.style.setProperty('--keyboard', lift + 'px');
  }
  content.addEventListener('focus', dock);
  window.visualViewport?.addEventListener('resize', dock);
  window.visualViewport?.addEventListener('scroll', dock);
}
