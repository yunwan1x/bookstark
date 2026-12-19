import { esc } from '../../ui/dom.js';
import { filterKey, looksLikeCommandOrPath, tagTokens } from './syntax.js';

function renderRichTextLine(line) {
  // Handle inline backticks, URLs, and #tags safely
  const parts = line.split(/(`[^`\n]+`)/g);
  let out = '';
  for (const part of parts) {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      const inner = part.slice(1, -1);
      out +=
        '<span class="code-chip-row" style="margin:4px 0;"><code>' +
        esc(inner) +
        '</code><button type="button" class="copy-btn" data-copy="' +
        esc(inner) +
        '">复制</button></span>';
    } else {
      let safe = '';
      let offset = 0;
      const linkify = (s) => esc(s).replace(
        /(https?:\/\/[^\s<>"]+)/g,
        '<a class="memo-ext-link" href="$1" target="_blank" rel="noopener noreferrer">$1</a>',
      );
      for (const { name, start, end } of tagTokens(part)) {
        safe += linkify(part.slice(offset, start)) +
          '<button type="button" class="memo-inline-tag" data-filter-tag="' +
          esc(filterKey(name)) + '">#' + esc(name) + '</button>';
        offset = end;
      }
      safe += linkify(part.slice(offset));
      out += '<div class="memo-line">' + safe + '</div>';
    }
  }
  return out;
}

export function renderNoteBody(content, tasksOnly = false) {
  const raw = String(content || '');
  // Split fenced code blocks ```...```
  const blocks = raw.split(/(```[\s\S]*?```)/g);
  let html = '';
  let offset = 0;
  for (const blk of blocks) {
    let lineStart = offset;
    offset += blk.length;
    if (blk.startsWith('```') && blk.endsWith('```') && blk.length >= 6) {
      if (tasksOnly) continue;
      const code = blk
        .slice(3, -3)
        .replace(/^[a-zA-Z0-9_-]*\n/, '')
        .trim();
      if (code) {
        html +=
          '<div class="code-chip-row"><code>' +
          esc(code) +
          '</code><button type="button" class="copy-btn" data-copy="' +
          esc(code) +
          '">复制</button></div>';
      }
      continue;
    }
    for (const rawLine of blk.split('\n')) {
      const start = lineStart;
      lineStart += rawLine.length + 1;
      const line = rawLine.replace(/\r$/, '');
      if (!line.trim()) continue;
      const task = line.match(/^- \[([ xX])\] (.+)$/);
      if (tasksOnly && task?.[1] !== ' ') continue;
      if (task) {
        html +=
          '<label class="task"><input type="checkbox" data-task-line="' + (start + 3) + '" ' +
          (task[1] === ' ' ? '' : 'checked') +
          '><span>' +
          esc(task[2]) +
          '</span></label>';
      } else if (looksLikeCommandOrPath(line)) {
        const clean = line.trim();
        html +=
          '<div class="code-chip-row"><code>' +
          esc(clean) +
          '</code><button type="button" class="copy-btn" data-copy="' +
          esc(clean) +
          '">复制</button></div>';
      } else {
        html += renderRichTextLine(line);
      }
    }
  }
  return html || (tasksOnly ? '' : '<div class="memo-line" style="color:var(--text-3)">（空记录）</div>');
}
