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
