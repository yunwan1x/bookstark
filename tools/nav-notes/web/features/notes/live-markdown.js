import {
  EditorState, EditorView, StateField, Decoration, WidgetType, Compartment,
  keymap, defaultKeymap, history, historyKeymap, undo, redo, placeholder,
} from '../../vendor/codemirror.js';
import { tagPrefix, looksLikeCommandOrPath } from './syntax.js';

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

const styles = {'**':'bold', '*':'italic', '~~':'strike', '==':'highlight', '`':'code'};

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
  let fenced = false;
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
    if (body.startsWith('```')) {
      if (!/^```.+```$/.test(body)) fenced = !fenced;
      line('fence');
      continue;
    }
    if (fenced || looksLikeCommandOrPath(body)) {
      line('code');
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
    for (const match of body.matchAll(/(`)([^`]+)\1|(\*\*|~~|==|\*)([^\s].*?)\3/g)) {
      const token = match[1] || match[3];
      const start = from + match.index, end = start + match[0].length;
      hide(start, start + token.length);
      mark(start + token.length, end - token.length, styles[token]);
      hide(end - token.length, end);
    }
  }
  return {visible:Decoration.set(ranges,true), atomic:Decoration.set(hidden,true)};
}

const live = StateField.define({
  create: state => decorate(state.doc),
  update: (value, tr) => tr.docChanged ? decorate(tr.newDoc) : value,
  provide: field => [
    EditorView.decorations.from(field, value => value.visible),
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
  function sync(update) {
    if (!update.docChanged && !update.selectionSet) return;
    const {from, to} = update.state.selection.main;
    if (update.docChanged) input.value = update.state.doc.toString();
    input.setSelectionRange(from, to);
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
  view.contentDOM.addEventListener('keydown', keydown, true);
  editors.set(input, {
    focus: () => view.focus(),
    history: type => (type === 'undo' ? undo : redo)(view),
    replace(from, to, insert, start, end) {
      view.dispatch({changes:{from,to,insert}, selection:{anchor:from+start,head:from+end},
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
