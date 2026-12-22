import { editorFor, focusText } from './live-markdown.js';
import { fenceAt } from './blocks.js';
import { tagPrefix } from './syntax.js';

const marks = { bold: '**', italic: '*', strike: '~~', highlight: '==', code: '`' };
const prefixes = { h1: '# ', h2: '## ', h3: '### ', task: '- [ ] ', bullet: '- ', numbered: '1. ', quote: '> ' };
const prefixPattern = /^(?:#{1,3} |[-*] (?:\[[ xX]\] )?|\d+\. |> )/;

function clearFormat(text) {
  return text.split('\n').map(line => line.replace(prefixPattern, '')
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, '$1')
    .replace(/(\*\*|~~|==|`|\*)(.+?)\1/g, '$2')).join('\n');
}

// One transaction per toolbar action keeps Markdown offsets and undo in sync.
function replace(input, start, end, value, left = value.length, right = left) {
  editorFor(input).replace(start, end, value, left, right);
}

export function format(input, type, slash = false) {
  focusText(input);
  if (type === 'undo' || type === 'redo') return editorFor(input).history(type);
  const { value, selectionEnd: end } = input;
  const start = input.selectionStart - (slash ? 1 : 0);
  const selected = slash ? '' : value.slice(start, end);
  const put = (...args) => replace(input, start, end, ...args);
  const mark = marks[type];
  if (mark) {
    if (selected.startsWith(mark) && selected.endsWith(mark) && selected.length > 2 * mark.length) {
      const clean = selected.slice(mark.length, -mark.length);
      return put(clean, 0, clean.length);
    }
    if (value.slice(Math.max(0, start - mark.length), start) === mark && value.startsWith(mark, end))
      return replace(input, start - mark.length, end + mark.length, selected, 0, selected.length);
    return put(mark + selected + mark, mark.length, mark.length + selected.length);
  }
  if (type === 'link') {
    const isUrl = /^https?:\/\//i.test(selected);
    const name = isUrl || !selected ? '链接文字' : selected;
    const target = isUrl ? selected : 'https://';
    const left = isUrl ? 1 : name.length + 3;
    return put('[' + name + '](' + target + ')', left, left + (isUrl ? name.length : target.length));
  }
  const before = start && value[start - 1] !== '\n' ? '\n' : '';
  const after = end < value.length && value[end] !== '\n' ? '\n' : '';
  if (type === 'block') {
    const open = before + '```\n';
    return put(open + selected + '\n```' + after, open.length, open.length + selected.length);
  }
  if (type === 'rule') return put(before + '---\n');
  if (type === 'table') return put(before + '| 列一 | 列二 |\n| --- | --- |\n| 内容 | 内容 |' + after,
    before.length + 2, before.length + 4);
  const lineStart = value.slice(0, start).lastIndexOf('\n') + 1;
  // Keep leading #tags outside block markers so filters and headings still work.
  const first = lineStart || Math.min(start, tagPrefix(value).length);
  const next = value.indexOf('\n', Math.max(start, end - 1));
  const last = next < 0 ? value.length : next;
  const line = value.slice(first, start) + selected + value.slice(end, last);
  if (type === 'clear') {
    const clean = clearFormat(selected || line);
    return replace(input, selected ? start : first, selected ? end : last, clean, 0, clean.length);
  }
  if (!prefixes[type]) return;
  const rows = line.split('\n');
  const strip = rows.every(row => type === 'numbered' ? /^\d+\. /.test(row)
    : row.match(prefixPattern)?.[0] === prefixes[type]);
  const result = rows.map((row, index) => {
    const prefix = type === 'numbered' ? (index + 1) + '. ' : prefixes[type];
    return (strip ? '' : prefix) + row.replace(prefixPattern, '');
  }).join('\n');
  const cursor = Math.max(0, start - first + result.length - line.length);
  replace(input, first, last, result, selected ? 0 : cursor, selected ? result.length : cursor);
}

export function continueList(input) {
  const { value, selectionStart: pos, selectionEnd } = input;
  if (pos !== selectionEnd) return false;
  const text = value.slice(0, pos);
  const row = text.slice(Math.max(text.lastIndexOf('\n')+1,tagPrefix(text).length));
  const prefix = row.match(/^(- \[[ xX]\] |[-*] |(\d+)\. )/);
  if (!prefix) return false;
  // Match the renderer's tagged, single-line and unfinished fences in source mode.
  if (text.includes('```')) {
    const lines = text.slice(tagPrefix(text).length).split('\n');
    for (let i=0; i<lines.length-1; i++) {
      const block = fenceAt(lines[i],n => lines[i+n]);
      if (!block) continue;
      if (!block.inline && !block.closed) return false;
      i += block.size-1;
    }
  }
  if (row === prefix[0]) replace(input, pos - row.length, pos, '');
  else replace(input, pos, pos, '\n' + (prefix[2] ? Number(prefix[2]) + 1 + '. ' : prefix[0].replace(/[xX]/, ' ')));
  return true;
}
