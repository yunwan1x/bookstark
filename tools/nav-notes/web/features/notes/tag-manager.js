import { $, showToast } from '../../ui/dom.js';
import { data, saveData, state } from '../../app/store.js';
import { changeTag, filterKey, parseTags, validTag } from './syntax.js';

export const tagDetails = `
<form id="tagDetails" hidden>
  <h3 id="tagName"></h3>
  <p id="tagUsage"></p>
  <div id="renameLabel">
    <div class="tag-name-tools">
      <label for="renameTag">新名称</label>
      <select id="mergeTag" aria-label="选择要合并到的已有标签"></select>
    </div>
    <input id="renameTag" autocomplete="off" placeholder="输入新名称或已有标签名" aria-describedby="tagHint">
  </div>
  <p id="tagHint" aria-live="polite"></p>
  <div class="tag-actions">
    <button type="button" class="btn btn-danger-ghost" id="removeTag">移除标签</button>
    <button type="submit" class="btn btn-primary" id="saveTag">确认改名</button>
  </div>
</form>`;

export function editTag(name, choices, done) {
  const field = $('renameTag');
  const target = $('mergeTag');
  const save = $('saveTag');
  const remove = $('removeTag');
  const affected = data.notes.filter((note) => parseTags(note.content).includes(name));
  const archived = affected.filter((note) => note.archived).length;
  const nextName = () => field.value.trim().replace(/^#/, '');
  let removing = false;
  $('tagName').textContent = '#' + name;
  $('tagUsage').textContent = '将修改 ' + affected.length + ' 条速记' +
    (archived ? '，含 ' + archived + ' 条已归档' : '');
  field.value = name;
  target.replaceChildren(new Option('合并到已有标签', ''));
  for (const [other, count] of choices) {
    if (other !== name) target.add(new Option('#' + other + '（' + count + '）', other));
  }
  target.hidden = target.options.length === 1;

  function preview() {
    const next = nextName();
    const merge = choices.has(next) && next !== name;
    $('renameLabel').hidden = removing;
    remove.textContent = removing ? '取消' : '移除标签';
    remove.classList.toggle('btn-danger-ghost', !removing);
    save.classList.toggle('remove-confirm', removing);
    save.textContent = removing ? '确认移除' : merge ? '确认合并' : '确认改名';
    save.disabled = !removing && (next === name || !validTag(next));
    let hint = '改名后，所有使用这个标签的速记都会更新。';
    if (removing) {
      hint = '移除开头的标签。正文中的标签和仅含该标签的速记会保留文字。不会删除速记。';
    } else if (next && !validTag(next)) {
      hint = '限 1–24 个中文、字母、数字或 _ . / -，不能以点结尾。';
    } else if (merge) {
      hint = '#' + next + ' 已有 ' + choices.get(next) + ' 条速记。确认后，#' + name + ' 将并入 #' + next + '。';
    }
    $('tagHint').textContent = hint;
  }

  field.oninput = preview;
  target.onchange = () => {
    if (!target.value) return;
    field.value = target.value;
    target.value = '';
    preview();
  };
  field.onkeydown = (event) => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      if (!save.disabled) save.focus();
    }
  };
  remove.onclick = () => {
    removing = !removing;
    preview();
  };
  $('tagDetails').onsubmit = (event) => {
    event.preventDefault();
    if (save.disabled) return;
    const next = removing ? '' : nextName();
    const previous = data.notes;
    const targets = new Set(affected);
    data.notes = previous.map((note) => targets.has(note)
      ? { ...note, content: changeTag(note.content, name, next) }
      : note);
    const message = removing ? '已移除标签' : choices.has(next) ? '标签已合并' : '标签已改名';
    if (!saveData(message)) {
      data.notes = previous;
      return;
    }
    if (state.activeTag === filterKey(name)) state.activeTag = next ? filterKey(next) : 'ALL';
    done();
    showToast(message);
  };
  preview();
  $('tagBack').focus();
}
