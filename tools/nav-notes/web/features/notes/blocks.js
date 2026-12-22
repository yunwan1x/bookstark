export const cellBreak = /<br\s*\/?>/gi;

// Keep source offsets so live cells can be edited without rebuilding Markdown.
function cells(line) {
  if (!line?.includes('|') || line.startsWith('```')) return null;
  const result = [];
  let from = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '\\') { i++; continue; }
    if (line[i] !== '|') continue;
    if (from || line.slice(0,i).trim()) result.push({from,to:i});
    from = i + 1;
  }
  if (!from) return null;
  if (line.slice(from).trim()) result.push({from,to:line.length});
  return result.map(cell => ({...cell, text:line.slice(cell.from,cell.to).trim()}));
}

export function tableAt(first, next) {
  const head = cells(first);
  if (!head?.length) return;
  const separators = cells(next(1));
  if (separators?.length !== head.length || !separators.every(c => /^:?-+:?$/.test(c.text))) return;
  const align = separators.map(({text}) => !text.endsWith(':') ? 'left' : text.startsWith(':') ? 'center' : 'right');
  const rows = [head];
  for (let n = 2; ; n++) {
    const row = cells(next(n));
    if (row?.length !== head.length) break;
    rows.push(row);
  }
  return {rows,align,separators};
}

export function fenceAt(first, next) {
  if (!first.startsWith('```')) return;
  if (/^```.+```$/.test(first)) return {hint:'',text:first.slice(3,-3),size:1,inline:true};
  const lines = [];
  let line;
  while ((line = next(lines.length+1)) != null && !/^```\s*$/.test(line)) lines.push(line);
  const closed = line != null;
  return {hint:first.slice(3).trim(),text:lines.join('\n'),size:1+lines.length+Number(closed),closed};
}
