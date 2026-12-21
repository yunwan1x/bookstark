import Prism from '../../vendor/prism.js';
import { esc } from '../../ui/dom.js';

const aliases = { shell:'bash', sh:'bash', zsh:'bash', console:'bash', dockerfile:'docker',
  yml:'yaml', golang:'go', 'c++':'cpp', 'c#':'csharp', cs:'csharp', py:'python',
  js:'javascript', ts:'typescript', rs:'rust', ps1:'powershell', rb:'ruby' };

function infer(text) {
  const first = text.trimStart();
  if (/^(?:#!.*\bpython|def |from \S+ import |import \w+\s*$|print\()/m.test(first)) return 'python';
  if (/^(?:#!.*sh|\$ |docker |ssh |git |curl |npm |sudo |export \w+=|echo )/m.test(first)) return 'bash';
  if (/^(?:package \w+|func \w+\()/m.test(first)) return 'go';
  if (/^(?:const |let |var |function |console\.|import .* from |export (?:default|function|const) )/m.test(first)) return 'javascript';
  if (/^(?:select|insert into|update|create table|delete from)\s/i.test(first)) return 'sql';
  if (/^[{[]\s*["{\d]/.test(first)) return 'json';
  if (/^<[/!a-z]/i.test(first)) return 'html';
  return '';
}

const types = new Map();
for (const [color, names] of Object.entries({
  muted:'comment prolog doctype', keyword:'keyword atrule boolean important builtin',
  text:'string char attr-value regex template-string', name:'function class-name tag selector',
  value:'number constant symbol variable parameter', key:'attr-name property key', op:'operator punctuation',
})) for (const name of names.split(' ')) types.set(name, color);

// Return offsets for CodeMirror and HTML rendering without interpreting user HTML.
export function highlight(text, hint = '') {
  const key = hint.trim().split(/\s+/)[0].toLowerCase() || infer(text);
  const lang = Object.hasOwn(aliases,key) ? aliases[key] : key;
  const grammar = Object.hasOwn(Prism.languages,lang) && Prism.languages[lang];
  const tokens = [];
  if (!grammar || typeof grammar !== 'object' || text.length > 50000) return {lang, tokens};
  let offset = 0;
  function walk(token, color) {
    if (typeof token === 'string') {
      if (color && token) tokens.push({from:offset, to:offset+token.length, color});
      offset += token.length;
    } else if (Array.isArray(token)) {
      for (const part of token) walk(part, color);
    } else walk(token.content, types.get(token.type) || color);
  }
  try { walk(Prism.tokenize(text, grammar)); }
  catch { tokens.length = 0; }
  return {lang,tokens};
}

export function codeHTML(text, tokens) {
  let html = '', pos = 0;
  for (const {from,to,color} of tokens) {
    html += esc(text.slice(pos,from)) + '<span class="syntax-' + color + '">' + esc(text.slice(from,to)) + '</span>';
    pos = to;
  }
  return html + esc(text.slice(pos));
}
