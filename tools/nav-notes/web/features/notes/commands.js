import { picture, renderImage } from './images.js';
import { tableAt, fenceAt, cellBreak } from './blocks.js';
import { highlight, codeHTML } from './highlight.js';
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

function codeRow(text, hint) {
  const {lang,tokens} = highlight(text,hint);
  const label = hint !== undefined && lang ? '<small>' + esc(lang) + '</small>' : '';
  return '<div class="code-chip-row">' + label + '<code>' + codeHTML(text,tokens) +
    '</code><button type="button" class="copy-btn" data-copy="' + esc(text) + '">复制</button></div>';
}

const styles = { '**': 'strong', '*': 'em', '~~': 's', '==': 'mark' };
const linkScheme = /^https?:\/\//i;
const stopURL = /[\s<>"]/;
const sentenceBreak = /[。！？、；：，…“”‘’「」『』《》〈〉【】〔〕（）]/;
const trailingProse = /[.,;:!?'\u2026]+$/;
const pairs = { '(': ')', '[': ']', '{': '}' };

function bareLink(line, start) {
  const stack = [];
  let at = start;
  for (; at < line.length; at++) {
    const ch = line[at];
    if (stopURL.test(ch) || sentenceBreak.test(ch)) break;
    if (pairs[ch]) stack.push(pairs[ch]);
    else if (ch === ')' || ch === ']' || ch === '}') {
      if (stack.at(-1) !== ch) break;
      stack.pop();
    }
  }
  // Interior dots, commas, colons and other query punctuation are significant.
  // At a bare token's prose boundary a literal trailing mark is ambiguous;
  // keep it via an explicit Markdown destination or percent-encoding.
  const address = line.slice(start, at).replace(trailingProse, '');
  return { address, end: start + address.length };
}

function namedLink(line, start) {
  if (line[start] === '<') {
    const close = line.indexOf('>', start + 1);
    if (close < 0 || line[close + 1] !== ')') return null;
    const address = line.slice(start + 1, close);
    return linkScheme.test(address) && !stopURL.test(address) ? { address, end: close + 2 } : null;
  }
  let depth = 0, address = '';
  for (let at = start; at < line.length; at++) {
    const ch = line[at];
    if (stopURL.test(ch)) return null;
    if (ch === '\\' && /[()]/.test(line[at + 1] || '')) {
      address += line[++at];
      continue;
    }
    if (ch === ')' && depth === 0) return { address, end: at + 1 };
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    address += ch;
  }
  return null;
}

function inline(line, depth = 0) {
  if (depth > 4) return plain(line);
  const patterns = /`([^`]+)`|\[([^\[\]]+)\]\(<?https?:\/\/|https?:\/\/|(\*\*|~~|==|\*)([^\s].*?)\3/gi;
  let html = '', offset = 0;
  for (let match; (match = patterns.exec(line));) {
    const [lead, code, label, marker, inner] = match;
    const start = match.index;
    const link = code || marker ? null : label
      ? namedLink(line, start + label.length + 3) : bareLink(line, start);
    if ((!code && !marker && !link) || (link && link.end < start + lead.length)) {
      // A malformed explicit link may still contain a normal bare URL.
      patterns.lastIndex = label ? start + label.length + 3 : start + lead.length;
      continue;
    }
    html += plain(line.slice(offset, start));
    if (code) {
      html += '<code>' + codeHTML(code, highlight(code).tokens) + '</code>';
    } else if (marker) {
      const tag = styles[marker];
      html += '<' + tag + '>' + inline(inner, depth + 1) + '</' + tag + '>';
    } else {
      const raw = line.slice(start, link.end);
      const href = safeUrl(link.address);
      html += href ? '<a class="memo-ext-link" target="_blank" rel="noopener noreferrer" href="' +
        esc(href) + '">' + esc(label || raw) + '</a>' : esc(raw);
      patterns.lastIndex = link.end;
    }
    offset = patterns.lastIndex;
  }
  return html + plain(line.slice(offset));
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
