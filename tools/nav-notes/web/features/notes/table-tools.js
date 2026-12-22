import { tableAt } from './blocks.js';

const actions = [
  ['break','换行'],
  ['above','上方插行'], ['below','下方插行'], ['dropRow','删除行'],
  ['left','左侧插列'], ['right','右侧插列'], ['dropCol','删除列'],
];

function disabled(action, cell) {
  return (!cell.row && (action === 'above' || action === 'dropRow')) ||
    (action === 'dropCol' && cell.columns === 1);
}

// One transaction keeps the separator, alignment and undo history in sync.
function changeTable(view, cell, action) {
  const {start,exit,columns} = cell;
  const lines = view.state.sliceDoc(start,exit).split('\n');
  const {rows,separators} = tableAt(lines[0],n => lines[n]);
  const matrix = [rows[0],separators,...rows.slice(1)].map((cells,i) =>
    cells.map(({from,to}) => lines[i].slice(from,to)));
  let r = cell.row ? cell.row+1 : 0, c = cell.col;
  if (action === 'above' || action === 'below') {
    r = r === 0 ? 2 : r + Number(action === 'below');
    matrix.splice(r,0,Array(columns).fill('  '));
  } else if (action === 'dropRow') {
    matrix.splice(r,1);
    if (r === matrix.length) r = r === 2 ? 0 : r-1;
  } else if (action === 'dropCol') {
    matrix.forEach(row => row.splice(c,1));
    c = Math.min(c,columns-2);
  } else {
    if (action === 'right') c++;
    matrix.forEach((row,i) => row.splice(c,0,i === 1 ? ' --- ' : '  '));
  }
  const result = matrix.map(row => '|' + row.join('|') + '|');
  const before = result.slice(0,r).reduce((sum,line) => sum+line.length+1,0);
  const left = matrix[r].slice(0,c).reduce((sum,value) => sum+value.length+1,0);
  const anchor = start + before + left + 1 + Number(matrix[r][c].startsWith(' '));
  view.dispatch({changes:{from:start,to:exit,insert:result.join('\n')},
    selection:{anchor},scrollIntoView:true,userEvent:'table.'+action});
  view.focus();
}

export function breakCell(view,cell) {
  const {from,to} = view.state.selection.main;
  const pos = Math.min(cell.b,Math.max(cell.a,from));
  const end = Math.max(pos,Math.min(to,cell.b));
  // Keep a native text node between the break widget and either hidden pipe.
  const left = pos === cell.a ? ' ' : '';
  const right = end === cell.b ? ' ' : '';
  view.dispatch({changes:{from:pos,to:end,insert:left+'<br>'+right},
    selection:{anchor:pos+left.length+4},scrollIntoView:true,userEvent:'table.break'});
  view.focus();
}

export function tableTools(host, active) {
  const bar = document.createElement('div');
  bar.className = 'table-tools';
  bar.role = 'group';
  bar.setAttribute('aria-label','表格行列操作');
  bar.hidden = true;

  for (const [action,label] of actions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.tableAction = action;
    button.textContent = label;
    bar.append(button);
  }
  bar.onpointerdown = e => e.preventDefault();
  bar.onclick = e => {
    const action = e.target.dataset.tableAction;
    const cell = active(view.state);
    if (!cell || !action || disabled(action,cell)) return;
    if (action === 'break') breakCell(view,cell);
    else changeTable(view,cell,action);
  };
  let view;
  return editor => {
    if (!view) host.append(bar);
    view = editor;
    const cell = active(view.state);
    bar.hidden = !cell;
    if (!cell) return;
    for (const button of bar.children) {
      button.disabled = disabled(button.dataset.tableAction,cell);
      button.title = button.textContent + ' · ' + (cell.row ? '第 ' + cell.row + ' 行' : '表头') + '，第 ' + (cell.col+1) + ' 列';
    }
  };
}
