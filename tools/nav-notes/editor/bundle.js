// Only the runtime libraries are bundled. Application code stays in web/features/notes.
import {build} from 'esbuild';
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
const dir = '../web/vendor';
mkdirSync(dir, {recursive:true});
const {metafile} = await build({
  stdin: {resolveDir:process.cwd(),contents:`
    export {EditorState, StateField, Compartment, Transaction} from '@codemirror/state';
    export {EditorView, Decoration, WidgetType, placeholder, keymap} from '@codemirror/view';
    export {history, historyKeymap, undo, redo, defaultKeymap} from '@codemirror/commands';
  `},
  outfile: dir + '/codemirror.js', format:'esm', minify:true, bundle:true, metafile:true
});
const packages = new Set(Object.keys(metafile.inputs).map(file =>
  file.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean));
const notices = [...packages].sort().map(name => {
  const root = 'node_modules/' + name;
  const license = readFileSync(root + '/LICENSE','utf8');
  return name + '\n' + license;
});
writeFileSync(dir + '/LICENSE-codemirror.txt', notices.join('\n'));

// Run only Prism's tokenizer. Keep it isolated from the host page and its DOM.
const prism = 'node_modules/prismjs';
const grammars = ['core','markup','css','clike','javascript','typescript','jsx','tsx',
  'python','bash','go','java','c','cpp','csharp','rust','sql','json','yaml','docker',
  'ruby','kotlin','swift','powershell','diff','ini','toml','lua','markup-templating','php'];
const source = grammars.map(name => readFileSync(prism + '/components/prism-' + name + '.js','utf8'));
await build({
  stdin:{contents:source.join('\n;\n') + '\nexport default Prism;'},
  define:{window:'undefined',document:'undefined',global:'undefined',module:'undefined',WorkerGlobalScope:'undefined'},
  outfile:dir + '/prism.js', format:'esm', minify:true
});
writeFileSync(dir + '/LICENSE-prism.txt', readFileSync(prism + '/LICENSE'));
