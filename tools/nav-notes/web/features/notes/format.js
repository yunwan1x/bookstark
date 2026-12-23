import { editorFor, focusText } from './live-markdown.js';
import { fenceAt, tableAt } from './blocks.js';
import { picture } from './images.js';
import { tagPrefix } from './syntax.js';
import { inlineSpans } from './inline-spans.js';

const marks = { bold: '**', italic: '*', strike: '~~', highlight: '==', code: '`' };
const prefixes = { h1: '# ', h2: '## ', h3: '### ', task: '- [ ] ', bullet: '- ', numbered: '1. ', quote: '> ' };
const prefixPattern = /^(?:#{1,3} |[-*] (?:\[[ xX]\] )?|\d+\. |> )/;

function clearFormat(text) {
  return text.split('\n').map(line => line.replace(prefixPattern, '')
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, '$1')
    .replace(/(\*\*\*|\*\*|~~|==|`|\*)(.+?)\1/g, '$2')).join('\n');
}

// One transaction per toolbar action keeps Markdown offsets and undo in sync.
function replace(input, start, end, value, left = value.length, right = left) {
  editorFor(input).replace(start, end, value, left, right);
}

function replaceStyle(input, start, end, value, left, right) {
  const original = input.value.slice(start,end);
  // Inserting/removing style wrappers must not replace every selected letter:
  // CM can then map normal, reverse, undo and redo selections through the marks.
  let changes;
  const wrapped = original ? value.indexOf(original) : -1;
  const unwrapped = value ? original.indexOf(value) : -1;
  if (wrapped !== -1) {
    changes = [];
    if (wrapped) changes.push({from:start,insert:value.slice(0,wrapped)});
    if (wrapped + original.length < value.length) changes.push({from:end,insert:value.slice(wrapped + original.length)});
  } else if (unwrapped !== -1) {
    changes = [];
    if (unwrapped) changes.push({from:start,to:start + unwrapped});
    if (unwrapped + value.length < original.length) changes.push({from:start + unwrapped + value.length,to:end});
  }
  editorFor(input).replace(start, end, value, left, right, changes);
}

// The editor and saved cards parse inline styles one physical line at a time.
// Keep list/heading prefixes, attachment rows and literal blocks as Markdown,
// rather than putting their syntax inside a pair of formatting marks.
function multilineMark(input, start, end, mark) {
  const value = input.value, lines = value.split('\n'), add = [], strip = [];
  function wrap(text, marker = mark) {
    const inner = text.trim();
    if (!inner) return text;
    const i = text.indexOf(inner);
    return text.slice(0, i) + marker + inner + marker + text.slice(i + inner.length);
  }
  const gap = (a, b) => {
    if (a < b) {
      const t = value.slice(a, b), changed = wrap(t);
      if (t !== changed) add.push({a, b, t: changed});
    }
  };
  for (let i = 0, at = 0; i < lines.length && at < end;) {
    const line = lines[i], tag = i === 0 ? tagPrefix(line).length : 0;
    const body = line.slice(tag).replace(/\r$/, ''), next = n => lines[i + n]?.replace(/\r$/, '');
    const fence = fenceAt(body, next), table = !fence && tableAt(body, next);
    const size = fence?.size || (table ? table.rows.length + 1 : 1);
    if (!fence && !table && body !== '---' && !picture.test(body)) {
      const base = at + tag + (body.match(prefixPattern)?.[0].length || 0);
      const from = Math.max(start, base), to = Math.min(end, at + line.length);
      let pos = from;
      // Treat already styled runs separately, including runs only partly inside
      // the selection. Live selections can start/end inside their hidden marks.
      for (const part of inlineSpans(value.slice(base, at + line.length))) {
        if (part.kind !== 'mark') continue;
        const old = part.marker, stars = mark[0] === '*' && old[0] === '*';
        if (old !== mark && !stars) continue;
        const a = base + part.start, b = base + part.end;
        if (b <= from || a >= to) continue;
        gap(pos, Math.min(to, a));
        const lo = Math.max(from, a + old.length), hi = Math.min(to, b - old.length);
        if (lo < hi) {
          // * and ** are independent styles. *** carries both, so toggling
          // one preserves the other instead of peeling an arbitrary asterisk.
          const present = !stars || (old.length & mark.length);
          const nextMark = stars ? '*'.repeat(old.length ^ mark.length) : '';
          const left = wrap(value.slice(a + old.length, lo), old);
          const right = wrap(value.slice(hi, b - old.length), old);
          const middle = wrap(value.slice(lo, hi), nextMark);
          (present ? strip : add).push({a, b, t:left + middle + right,
            left:left.length + nextMark.length, right:right.length + nextMark.length});
        }
        pos = b;
      }
      gap(pos, to);
    }
    for (let n = 0; n < size; n++) at += lines[i++].length + 1;
  }
  // Style just the gaps in a mixed selection. Toggle off only if every chosen
  // nonblank piece was styled; keep both sides of partially selected runs.
  const edits = add.length ? add : strip;
  if (!edits.length) return;
  const first = edits[0], last = edits.at(-1);
  const left = Math.min(start, first.a), right = Math.max(end, last.b);
  let output = '', pos = left;
  for (const e of edits) { output += value.slice(pos, e.a) + e.t; pos = e.b; }
  output += value.slice(pos, right);
  return replaceStyle(input, left, right, output, first.a < start ? first.left : 0,
    output.length - (last.b > end ? last.right : 0));
}

export function format(input, type, slash = false) {
  focusText(input);
  if (type === 'undo' || type === 'redo') return editorFor(input).history(type);
  const value = input.value;
  const end = Math.max(input.selectionStart,input.selectionEnd);
  const start = Math.min(input.selectionStart,input.selectionEnd) - (slash ? 1 : 0);
  const selected = slash ? '' : value.slice(start, end);
  const put = (...args) => replace(input, start, end, ...args);
  const mark = marks[type];
  if (mark) {
    const eol = value.indexOf('\n',end);
    if (type !== 'code' && (selected.includes('\n') ||
        selected && mark[0] === '*' && value.slice(value.lastIndexOf('\n', start - 1) + 1,
          eol === -1 ? value.length : eol).includes('*')))
      return multilineMark(input, start, end, mark);
    if (selected.startsWith(mark) && selected.endsWith(mark) && selected.length > 2 * mark.length) {
      const clean = selected.slice(mark.length, -mark.length);
      return replaceStyle(input, start, end, clean, 0, clean.length);
    }
    if (value.slice(Math.max(0, start - mark.length), start) === mark && value.startsWith(mark, end))
      return replaceStyle(input, start - mark.length, end + mark.length, selected, 0, selected.length);
    return replaceStyle(input, start, end, mark + selected + mark, mark.length, mark.length + selected.length);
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
    : type === 'task' ? /^[-*] \[[ xX]\] /.test(row) : row.match(prefixPattern)?.[0] === prefixes[type]);
  const result = rows.map((row, index) => {
    if (!strip && type === 'task' && /^[-*] \[[ xX]\] /.test(row)) return '-' + row.slice(1);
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
