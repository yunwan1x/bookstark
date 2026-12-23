import { picture, renderImage } from './images.js';
import { tableAt, fenceAt, cellBreak } from './blocks.js';
import { highlight, codeHTML } from './highlight.js';
import { esc } from '../../ui/dom.js';
import { safeUrl } from '../navigation/links.js';
import { filterKey, looksLikeCommandOrPath, plainTags } from './syntax.js';
import { inlineSpans, linkScheme } from './inline-spans.js';

// Parse a small, explicit Markdown subset. Only our own tags can become HTML.
function plain(text) {
  let html = '', offset = 0;
  for (const { name, start, end } of plainTags(text)) {
    html += esc(text.slice(offset, start)) +
      '<button type="button" class="memo-inline-tag" data-filter-tag="' +
      esc(filterKey(name)) + '">#' + esc(name) + '</button>';
    offset = end;
  }
  return html + esc(text.slice(offset));
}

function codeRow(text, hint) {
  const {lang,tokens} = highlight(text,hint);
  const label = hint !== undefined && lang ? '<small>' + esc(lang) + '</small>' : '';
  return '<div class="code-chip-row">' + label + '<code>' + codeHTML(text,tokens) +
    '</code><button type="button" class="copy-btn" data-copy="' + esc(text) + '">复制</button></div>';
}

const styles = { '**': 'strong', '*': 'em', '~~': 's', '==': 'mark' };
function inline(line, depth = 0) {
  if (depth > 4) return plain(line);
  let html = '';
  for (const part of inlineSpans(line)) {
    if (part.kind === 'text') html += plain(line.slice(part.start,part.end));
    else if (part.kind === 'code') html += '<code>' + codeHTML(part.inner, highlight(part.inner).tokens) + '</code>';
    else if (part.kind === 'mark') {
      const decorated = inline(part.inner, depth + 1);
      if (part.marker === '***') html += '<strong><em>' + decorated + '</em></strong>';
      else {
        const tag = styles[part.marker];
        html += '<' + tag + '>' + decorated + '</' + tag + '>';
      }
    } else {
      const raw = line.slice(part.start,part.end), href = safeUrl(part.address);
      html += href ? '<a class="memo-ext-link" target="_blank" rel="noopener noreferrer" href="' +
        esc(href) + '">' + esc(part.label || raw) + '</a>' : esc(raw);
    }
  }
  return html;
}

function table({rows,align}) {
  return '<div class="table-scroll"><table>' + rows.map((row,i) => {
    const tag = i ? 'td' : 'th';
    return '<tr>' + row.map(({text},j) => '<' + tag + ' class="cell-' + align[j] + '">' +
      text.replace(/\\\|/g,'|').split(cellBreak).map(part => inline(part)).join('<br>') + '</' + tag + '>').join('') + '</tr>';
  }).join('') + '</table></div>';
}

export function renderNoteBody(content, tasksOnly = false) {
  const lines = String(content || '').split('\n');
  let offset = 0, html = '';
  for (let i = 0; i < lines.length; i++) {
    const start = offset;
    offset += lines[i].length + 1;
    const line = lines[i].replace(/\r$/, '');
    const next = n => lines[i+n]?.replace(/\r$/, '');
    const fence = fenceAt(line,next);
    const grid = !fence && tableAt(line,next);
    if (fence || grid) {
      if (!tasksOnly) html += fence ? codeRow(fence.text,fence.hint) : table(grid);
      const skip = fence ? fence.size - 1 : grid.rows.length;
      for (let j = 0; j < skip; j++) offset += lines[++i].length + 1;
      continue;
    }
    if (!line.trim()) continue;
    const image=line.match(picture);
    if (image) { if(!tasksOnly)html+=renderImage(image); continue; }
    const task = line.match(/^- \[([ xX])\] (.+)$/);
    if (tasksOnly && task?.[1] !== ' ') continue;
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    const list = line.match(/^([-*]|\d+\.)\s+(.+)$/);
    if (task) {
      html += '<label class="task"><input type="checkbox" data-task-line="' + (start + 3) + '" ' +
        (task[1] === ' ' ? '' : 'checked') + '><span>' + inline(task[2]) + '</span></label>';
    } else if (heading) {
      const tag = 'h' + (1 + heading[1].length);
      html += '<' + tag + '>' + inline(heading[2]) + '</' + tag + '>';
    } else if (line === '---') {
      html += '<hr>';
    } else if (line.startsWith('> ')) {
      html += '<blockquote>' + inline(line.slice(2)) + '</blockquote>';
    } else if ((!linkScheme.test(line.trimStart()) && looksLikeCommandOrPath(line)) || /^`[^`]+`$/.test(line)) {
      html += codeRow(line.startsWith('`') ? line.slice(1,-1) : line.trim());
    } else if (list) {
      const bullet = /\d/.test(list[1]) ? list[1] : '•';
      html += '<div class="md-item"><span>' + bullet + '</span><div>' + inline(list[2]) + '</div></div>';
    } else {
      html += '<div class="memo-line">' + inline(line) + '</div>';
    }
  }
  return html || (tasksOnly ? '' : '<div class="memo-line">（空记录）</div>');
}
