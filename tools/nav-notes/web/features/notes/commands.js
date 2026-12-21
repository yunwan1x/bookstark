import { esc } from '../../ui/dom.js';
import { safeUrl } from '../navigation/links.js';
import { filterKey, looksLikeCommandOrPath, tagTokens } from './syntax.js';

// Parse a small, explicit Markdown subset. Only our own tags can become HTML.
function plain(text) {
  let html = '', offset = 0;
  for (const { name, start, end } of tagTokens(text)) {
    html += esc(text.slice(offset, start)) +
      '<button type="button" class="memo-inline-tag" data-filter-tag="' +
      esc(filterKey(name)) + '">#' + esc(name) + '</button>';
    offset = end;
  }
  return html + esc(text.slice(offset));
}

function codeRow(text) {
  return '<div class="code-chip-row"><code>' + esc(text) +
    '</code><button type="button" class="copy-btn" data-copy="' + esc(text) + '">复制</button></div>';
}

const styles = { '**': 'strong', '*': 'em', '~~': 's', '==': 'mark' };
function inline(line, depth = 0) {
  if (depth > 4) return plain(line);
  const patterns = /`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s<>"]+?)\)|https?:\/\/[^\s<>"]+|(\*\*|~~|==|\*)([^\s].*?)\4/gi;
  let html = '', offset = 0;
  for (const match of line.matchAll(patterns)) {
    const [raw, code, label, address, marker, inner] = match;
    html += plain(line.slice(offset, match.index));
    if (code) {
      html += '<code>' + esc(code) + '</code>';
    } else if (marker) {
      const tag = styles[marker];
      html += '<' + tag + '>' + inline(inner, depth + 1) + '</' + tag + '>';
    } else {
      const href = safeUrl(address || raw);
      html += href ? '<a class="memo-ext-link" target="_blank" rel="noopener noreferrer" href="' +
        esc(href) + '">' + esc(label || raw) + '</a>' : esc(raw);
    }
    offset = match.index + raw.length;
  }
  return html + plain(line.slice(offset));
}

function cells(line) {
  return line.trim().slice(1, -1).split('|').map(s => s.trim());
}

function table(rows) {
  return '<div class="table-scroll"><table>' + rows.map((row, i) => {
    const cell = i ? 'td' : 'th';
    return '<tr>' + cells(row).map(s => '<' + cell + '>' + inline(s) + '</' + cell + '>').join('') + '</tr>';
  }).join('') + '</table></div>';
}

export function renderNoteBody(content, tasksOnly = false) {
  const lines = String(content || '').split('\n');
  let offset = 0, html = '', fence = null;
  for (let i = 0; i < lines.length; i++) {
    const start = offset;
    offset += lines[i].length + 1;
    const line = lines[i].replace(/\r$/, '');
    if (/^```.+```$/.test(line) && !fence) {
      if (!tasksOnly) html += codeRow(line.slice(3, -3));
      continue;
    }
    if (/^```/.test(line)) {
      if (fence && !tasksOnly) html += codeRow(fence.join('\n'));
      fence = fence ? null : [];
      continue;
    }
    if (fence) { fence.push(line); continue; }
    if (!line.trim()) continue;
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
    } else if (/^\|.*\|$/.test(line) && /^\|(?:\s*:?-{3,}:?\s*\|)+\s*$/.test(lines[i + 1])) {
      const rows = [line];
      offset += lines[++i].length + 1;
      while (/^\|.*\|\s*$/.test(lines[i + 1])) {
        rows.push(lines[++i]);
        offset += lines[i].length + 1;
      }
      html += table(rows);
    } else if (line === '---') {
      html += '<hr>';
    } else if (line.startsWith('> ')) {
      html += '<blockquote>' + inline(line.slice(2)) + '</blockquote>';
    } else if (looksLikeCommandOrPath(line) || /^`[^`]+`$/.test(line)) {
      html += codeRow(line.startsWith('`') ? line.slice(1,-1) : line.trim());
    } else if (list) {
      const bullet = /\d/.test(list[1]) ? list[1] : '•';
      html += '<div class="md-item"><span>' + bullet + '</span><div>' + inline(list[2]) + '</div></div>';
    } else {
      html += '<div class="memo-line">' + inline(line) + '</div>';
    }
  }
  if (fence && !tasksOnly) html += codeRow(fence.join('\n'));
  return html || (tasksOnly ? '' : '<div class="memo-line">（空记录）</div>');
}
