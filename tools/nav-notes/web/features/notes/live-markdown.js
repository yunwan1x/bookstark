import { Picture, picture, bindPictures } from './images.js';
import { tableTools, breakCell } from './table-tools.js';
import { tableAt, fenceAt, cellBreak } from './blocks.js';
import { highlight } from './highlight.js';
import {
  EditorState, EditorView, StateField, Decoration, WidgetType, Compartment,
  keymap, defaultKeymap, history, historyKeymap, undo, redo, placeholder,
} from '../../vendor/codemirror.js';
import { tagPrefix, looksLikeCommandOrPath } from './syntax.js';
import { inlineSpans } from './inline-spans.js';

class TaskBox extends WidgetType {
  constructor(checked) { super(); this.checked = checked; }
  eq(other) { return this.checked === other.checked; }
  toDOM(view) {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'live-task';
    box.checked = this.checked;
    box.setAttribute('aria-label', '切换待办状态');
    box.addEventListener('mousedown', e => e.preventDefault());
    box.addEventListener('change', () => {
      const at = view.posAtDOM(box) + 3;
      view.dispatch({changes:{from:at, to:at + 1, insert:box.checked ? 'x' : ' '}, userEvent:'input.task'});
      view.focus();
    });
    return box;
  }
}

function selectCell(view,a,b) {
  // Adjacent hidden pipes have no DOM text node for a native caret.
  if (a === b) {
    view.dispatch({changes:{from:a,insert:'  '},selection:{anchor:a+1},scrollIntoView:true});
    return;
  }
  const text = view.state.sliceDoc(a,b);
  const anchor = a + text.length - text.trimStart().length;
  view.dispatch({selection:{anchor,head:anchor+text.trim().length},scrollIntoView:true});
}

class CellBreak extends WidgetType {
  toDOM() {
    const span = document.createElement('span');
    span.className = 'live-break';
    span.textContent = '\n';
    return span;
  }
}

class EmptyCell extends WidgetType {
  constructor(at) { super(); this.at = at; }
  toDOM(view) {
    const cell = document.createElement('span');
    cell.className = 'live-cell';
    cell.addEventListener('pointerdown', e => {
      e.preventDefault();
      selectCell(view,this.at,this.at);
      view.focus();
    });
    return cell;
  }
}

const styles = {'***':'bold live-italic','**':'bold', '*':'italic', '~~':'strike', '==':'highlight', '`':'code'};

// Decorations only affect presentation. Document offsets always refer to Markdown.
function decorate(doc) {
  const ranges = [], hidden = [];
  const hide = (from, to, widget) => {
    const range = Decoration.replace({widget}).range(from, to);
    ranges.push(range);
    hidden.push(range);
  };
  const mark = (from, to, name) => {
    if (to > from) ranges.push(Decoration.mark({class:'live-' + name}).range(from, to));
  };
  const cells = [], code = [], endings = new Map();
  const paint = (start,text,hint) => {
    const {lang,tokens} = highlight(text,hint);
    for (const {from,to,color} of tokens) {
      ranges.push(Decoration.mark({class:'syntax-' + color}).range(start+from,start+to));
    }
    return lang;
  };
  for (let i = 1; i <= doc.lines; i++) {
    const row = doc.line(i);
    const tags = i === 1 ? tagPrefix(row.text) : '';
    let from = row.from + tags.length;
    let body = row.text.slice(tags.length);
    const line = name => ranges.push(Decoration.line({class:'live-' + name}).range(row.from));
    if (tags) {
      if (body) hide(row.from, from);
      else mark(row.from, from, 'tag');
    }
    const next = n => i+n <= doc.lines ? doc.line(i+n).text : undefined;
    const image=body.match(picture);
    if(image){hide(from,row.to,new Picture(image));continue;}
    const block = fenceAt(body,next);
    if (block) {
      if (block.inline) {
        line('code');
        hide(from,from+3);
        hide(row.to-3,row.to);
        paint(from+3,block.text);
      } else {
        const lang = paint(row.to+1,block.text,block.hint);
        ranges.push(Decoration.line({class:'live-fence',
          attributes:{'data-lang':block.hint ? '' : lang || '代码'}}).range(row.from));
        hide(from,from+3);
        for (let j = 1; j < block.size; j++) {
          const end = block.closed && j === block.size-1;
          if (end) hide(doc.line(i+j).from,doc.line(i+j).to);
          ranges.push(Decoration.line({class:end ? 'live-end' : 'live-block'}).range(doc.line(i+j).from));
        }
      }
      i += block.size-1;
      const exit = doc.line(i).to;
      const closed = Boolean(block.closed || block.inline);
      code.push({start:from,exit,closed,last:block.closed ? doc.line(i-1).to : exit});
      continue;
    }
    const grid = tableAt(body,next);
    if (grid) {
      const exit = doc.line(i+grid.rows.length).to;
      grid.rows.forEach((columns,r) => {
        const cur = r ? doc.line(i+r+1) : row;
        const base = r ? cur.from : from;
        ranges.push(Decoration.line({class:'live-row' + (r ? '' : ' live-head') + (r === grid.rows.length-1 ? ' live-bottom' : ''),
          attributes:{style:'--cols:'+columns.length,'data-table-end':String(exit)}}).range(cur.from));
        let pos = base;
        columns.forEach((cell,j) => {
          const a = base+cell.from, b = base+cell.to;
          if (a > pos) hide(pos,a);
          if (a === b) ranges.push(Decoration.widget({widget:new EmptyCell(a)}).range(a));
          else {
            mark(a,b,'cell cell-'+grid.align[j]+(j===columns.length-1 ? ' cell-last' : ''));
            for (const m of doc.sliceString(a,b).matchAll(cellBreak))
              hide(a+m.index,a+m.index+m[0].length,new CellBreak());
          }
          cells.push({a,b,row:r,col:j,start:from,columns:columns.length,table:i,
            left:j ? a : base, right:j < columns.length-1 ? b : r ? cur.to : doc.line(i+1).to,
            exit});
          pos = b;
        });
        if (pos < cur.to) hide(pos,cur.to);
      });
      hide(row.to,doc.line(i+1).to);
      i += grid.rows.length;
      continue;
    }
    if (looksLikeCommandOrPath(body)) {
      line('code');
      paint(from,body);
      continue;
    }
    const prefix = body.match(/^(#{1,3} |-[ ]\[[ xX]\] |[-*] |\d+\. |> )/);
    if (prefix) {
      const token = prefix[0];
      const end = from + token.length;
      if (token[0] === '#') {
        line('h' + (token.length - 1));
        hide(from, end);
      } else if (token.startsWith('- [')) {
        const checked = token[3] !== ' ';
        hide(from, end, new TaskBox(checked));
        if (checked) mark(end, row.to, 'done');
      } else if (token === '> ') {
        line('quote');
        hide(from, end);
      } else if (/^[-*]/.test(token)) {
        line('bullet');
        hide(from, end);
      } else mark(from, end, 'number');
      from = end;
      body = body.slice(token.length);
    }
    function styleRuns(text, base, depth = 0) {
      if (depth > 4) return;
      for (const part of inlineSpans(text)) {
        if (part.kind !== 'code' && part.kind !== 'mark') continue;
        const token = part.marker || '`', start = base + part.start, end = base + part.end;
        hide(start, start + token.length);
        mark(start + token.length, end - token.length, styles[token]);
        if (part.kind === 'code') paint(start + 1, part.inner);
        else styleRuns(part.inner, start + token.length, depth + 1);
        hide(end - token.length, end);
        endings.set(end - token.length, end);
      }
    }
    styleRuns(body, from);
  }
  return {cells,code,endings,visible:Decoration.set(ranges,true), atomic:Decoration.set(hidden,true)};
}

function activeCell(state) {
  const {from,to} = state.selection.main;
  // Include hidden outer pipes and the separator row when tapping a cell edge.
  return state.field(live,false)?.cells.find(({left,right}) => from >= left && to <= right);
}

function activeBlock(state) {
  const {from,to} = state.selection.main;
  return state.field(live,false)?.code.find(c => from >= c.start && to <= c.exit) || activeCell(state);
}

function continueText(view, block) {
  const {doc} = view.state;
  const {exit} = block;
  // Reuse an empty paragraph if present, and never insert into the next line's text.
  const reuse = exit < doc.length && !doc.lineAt(exit+1).length;
  const close = block.closed === false ? (doc.lineAt(exit).length ? '\n```' : '```') : '';
  const insert = close + (reuse ? '' : '\n');
  view.dispatch({
    changes:insert ? {from:exit,insert} : undefined,
    selection:{anchor:exit+close.length+1},scrollIntoView:true,userEvent:'exit.block',
  });
  view.focus();
}

const live = StateField.define({
  create: state => decorate(state.doc),
  update: (value, tr) => tr.docChanged ? decorate(tr.newDoc) : value,
  provide: field => [
    EditorView.decorations.from(field, value => value.visible),
    EditorView.decorations.compute(['selection',field], state => {
      const cell = activeCell(state);
      if (!cell) return Decoration.none;
      const active = Decoration.line({class:'live-current',attributes:{style:'--col:'+cell.col}});
      return Decoration.set([active.range(state.doc.lineAt(cell.a).from)]);
    }),
    EditorView.atomicRanges.of(view => view.state.field(field).atomic),
  ],
});

const editors = new WeakMap();
export const editorFor = input => editors.get(input);
export function focusText(input) {
  const editor = editors.get(input);
  if (editor) editor.focus();
  else input.focus({preventScroll:true});
}

export function mountEditor(input, keydown) {
  const form = input.form;
  const mode = new Compartment();
  const source = form.querySelector('[data-source]');
  const host = document.createElement('div');
  host.className = 'live-editor';
  input.before(host);
  input.hidden = true;
  input.required = false;
  input.autofocus = false;
  let syncing = false;
  const refreshTable = tableTools(host,activeCell);
  const exitButton = document.createElement('button');
  exitButton.type = 'button';
  exitButton.className = 'continue-text';
  exitButton.hidden = true;
  exitButton.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4v9a3 3 0 0 0 3 3h12m-5-5 5 5-5 5"/></svg>';
  exitButton.onpointerdown = e => e.preventDefault();
  exitButton.onclick = () => {
    const block = activeBlock(view.state);
    if (block) continueText(view,block);
  };
  // Measure in editor coordinates so the button follows its block during scroll.
  function positionExit(editor) {
    const block = activeBlock(editor.state);
    exitButton.hidden = !block;
    if (!block) return;
    const code = 'closed' in block;
    exitButton.title = code ? '退出代码块 · Shift+Enter' : '退出表格';
    exitButton.setAttribute('aria-label',code ? '退出代码块' : '退出表格');
    editor.requestMeasure({
      key:exitButton,
      read(v) {
        const active = activeBlock(v.state);
        if (!active) return null;
        const hostBox = host.getBoundingClientRect();
        const scroller = v.scrollDOM.getBoundingClientRect();
        const top = v.documentTop + v.lineBlockAt(active.start).top;
        const bottom = v.documentTop + v.lineBlockAt(active.exit).bottom;
        const y = Math.max(top,scroller.top);
        if (y+30 > Math.min(bottom,scroller.bottom)) return null;
        return {top:y-hostBox.top+1,right:hostBox.right-scroller.left-v.scrollDOM.clientWidth+2};
      },
      write(pos) {
        exitButton.hidden = !pos;
        if (pos) {
          exitButton.style.top = pos.top+'px';
          exitButton.style.right = pos.right+'px';
        }
      }
    });
  }
  function refreshTools(editor) {
    refreshTable(editor);
    positionExit(editor);
  }
  function sync(update) {
    if (update.docChanged || update.selectionSet || update.startState.field(live,false) !== update.state.field(live,false)) refreshTools(update.view);
    else if (update.geometryChanged || update.viewportChanged) positionExit(update.view);
    if (!update.docChanged && !update.selectionSet) return;
    const {from, to} = update.state.selection.main;
    if (update.docChanged) input.value = update.state.doc.toString();
    input.setSelectionRange(Math.min(from,to), Math.max(from,to));
    if (!update.docChanged) return;
    syncing = true;
    try {
      input.dispatchEvent(new InputEvent('input', {
        bubbles:true, data: input.value.charAt(from - 1), isComposing:update.view.composing,
      }));
    } finally { syncing = false; }
  }
  function state() {
    const doc = input.value;
    return EditorState.create({
      doc, selection:{anchor:doc.length},
      extensions:[
        mode.of(source.getAttribute('aria-pressed') === 'true' ? [] : live),
        history(), keymap.of([...historyKeymap, ...defaultKeymap]),
        EditorView.lineWrapping, EditorView.updateListener.of(sync),
        EditorView.contentAttributes.of({'aria-label':input.getAttribute('aria-label'), spellcheck:'false'}),
        placeholder(input.placeholder || '写点什么…'),
      ],
    });
  }
  const view = new EditorView({state:state(), parent:host});
  refreshTools(view);
  host.append(exitButton);
  view.scrollDOM.addEventListener('scroll', () => positionExit(view), {passive:true});
  view.contentDOM.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !view.state.field(live,false)) return;
    const row = e.target.closest('.live-bottom');
    if (row && e.clientY >= row.getBoundingClientRect().bottom-18) {
      e.preventDefault();
      e.stopImmediatePropagation();
      continueText(view,{exit:Number(row.dataset.tableEnd)});
    }
  },true);
  view.contentDOM.addEventListener('beforeinput', e => {
    if (!e.cancelable || e.isComposing || view.composing || e.inputType !== 'insertText' || e.data == null) return;
    const {doc,selection} = view.state;
    const range = selection.main;
    const layout = view.state.field(live,false);
    if (!layout) return;

    // Pair a typed opening fence before the parser can consume later paragraphs.
    // Keep the caret on the opening line so the user can still type a language.
    if (range.empty && e.data.startsWith('`') && !e.data.includes('\n')) {
      const row = doc.lineAt(range.from);
      const offset = range.from-row.from;
      const prefix = row.text.slice(0,offset);
      const tags = row.number === 1 ? tagPrefix(prefix) : '';
      const typed = prefix.slice(tags.length)+e.data;
      if (/^```[^\s`]*$/.test(typed) && !prefix.includes('```')) {
        const block = activeBlock(view.state);
        if (!block) {
          e.preventDefault();
          const suffix = range.from < row.to ? '\n' : '';
          view.dispatch({changes:{from:range.from,insert:e.data+'\n```'+suffix},
            selection:{anchor:range.from+e.data.length},scrollIntoView:true,userEvent:'input.fence'});
          return;
        }
        // Typing the closing fence immediately above an existing one reuses it.
        if (typed === '```' && block.closed && row.to === block.last && range.from === row.to) {
          e.preventDefault();
          const reuse = block.exit < doc.length && !doc.lineAt(block.exit+1).length;
          view.dispatch({changes:{from:row.from,to:block.exit,insert:reuse ? '```' : '```\n'},
            selection:{anchor:row.from+4},scrollIntoView:true,userEvent:'input.fence'});
          return;
        }
      }
    }
    // Replacing the rendered DOM can merge grid rows or keep a hidden delimiter.
    if (range.empty || range.from !== 0 || range.to !== doc.length) return;
    e.preventDefault();
    view.dispatch({...view.state.replaceSelection(e.data),scrollIntoView:true,userEvent:'input.replace'});
  }, true);
  view.contentDOM.addEventListener('keydown', e => {
    const layout = view.state.field(live,false);
    const {from,to} = view.state.selection.main;
    if (layout && !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const block = activeBlock(view.state);
      // Removing an empty opener must not leave its closing line as a new opener.
      if (e.key === 'Backspace' && from === to && block?.closed && from === block.start+3 &&
          block.last === from && block.exit === from+4) {
        e.preventDefault();
        e.stopImmediatePropagation();
        view.dispatch({changes:{from:block.start,to:block.exit},selection:{anchor:block.start},
          scrollIntoView:true,userEvent:'delete.backward'});
        return;
      }
      const enter = e.key === 'Enter';
      // End and touch can land just before the invisible closing Markdown.
      const after = layout.endings.get(from);
      if (enter && from === to && after !== undefined) {
        view.dispatch({selection:{anchor:after}});
      }
      if (block && (enter || e.key === 'Tab' || e.key === 'ArrowDown')) {
        const code = 'closed' in block;
        const down = e.key === 'ArrowDown' && !e.shiftKey && from === to;
        if (enter && e.shiftKey && !code) {
          e.preventDefault();
          e.stopImmediatePropagation();
          breakCell(view,block);
          return;
        }
        const step = enter || down ? block.columns : (e.shiftKey ? -1 : 1);
        const target = code ? null : layout.cells[layout.cells.indexOf(block)+step];
        const sameTable = target && target.table === block.table;
        const exitOnEnter = e.shiftKey || (code ? block.closed && from === block.exit : !sameTable);
        const exitOnDown = code ? from >= block.last : !sameTable &&
          !/<br\s*\/?>/i.test(view.state.sliceDoc(Math.min(from,block.b),block.b));
        if ((enter && exitOnEnter) || (down && exitOnDown)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          continueText(view,block);
          return;
        }
        if (code && enter) return;
        if (sameTable && (enter || e.key === 'Tab')) {
          e.preventDefault();
          e.stopImmediatePropagation();
          selectCell(view,target.a,target.b);
          return;
        }
      }
    }
    keydown(e);
  }, true);
  bindPictures(view,form);
  editors.set(input, {
    focus: () => view.focus(),
    history: type => (type === 'undo' ? undo : redo)(view),
    replace(from, to, insert, start, end, changes) {
      view.dispatch({changes:changes ?? {from,to,insert}, selection:{anchor:from+start,head:from+end},
        scrollIntoView:true, userEvent:'input.format'});
    },
  });
  // Tag picker and quick-tag buttons still operate on the form's plain text.
  input.addEventListener('input', () => {
    if (syncing || view.state.doc.toString() === input.value) return;
    view.dispatch({changes:{from:0,to:view.state.doc.length,insert:input.value},
      selection:{anchor:input.selectionStart,head:input.selectionEnd},userEvent:'input.tags'});
  });
  form.addEventListener('editor-reset', () => {
    view.setState(state());
    refreshTools(view);
    input.setSelectionRange(input.value.length, input.value.length);
    view.requestMeasure();
  });
  source.onclick = () => {
    const raw = source.getAttribute('aria-pressed') !== 'true';
    source.setAttribute('aria-pressed', raw);
    source.title = raw ? '返回排版编辑' : '查看 Markdown 源码';
    host.classList.toggle('raw', raw);
    view.dispatch({effects:mode.reconfigure(raw ? [] : live)});
    view.focus();
  };
  return view.contentDOM;
}
