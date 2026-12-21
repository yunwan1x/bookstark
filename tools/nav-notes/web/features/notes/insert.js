// Insert the same plain-text notation that commands.js renders in saved notes.
export const insertTools = `
  <div class="insert-tools" role="group" aria-label="插入内容">
    <button type="button" data-insert="task" aria-label="插入待办" title="插入待办"><i class="fa-solid fa-list-check"></i></button>
    <button type="button" data-insert="code" aria-label="插入代码" title="插入代码"><i class="fa-solid fa-code"></i></button>
    <button type="button" data-insert="link" aria-label="插入链接" title="插入链接"><i class="fa-solid fa-link"></i></button>
  </div>`;

export function bindInsertTools(input) {
  const tools = input.form.querySelector('.insert-tools');
  tools.onclick = (event) => {
    const type = event.target.closest('button')?.dataset.insert;
    if (!type) return;
    const { value, selectionStart: start, selectionEnd: end } = input;
    const selected = value.slice(start, end);
    const space = start && !/\s/.test(value[start - 1]) ? ' ' : '';
    let before, after = '';
    if (type === 'task') {
      before = (start && value[start - 1] !== '\n' ? '\n' : '') + '- [ ] ';
    } else if (type === 'code') {
      const tick = '`';
      before = after = tick;
      if (selected.includes('\n')) {
        before = '\n' + tick.repeat(3) + '\n';
        after = before;
      }
    } else {
      before = space + (/^https?:\/\//i.test(selected) ? '' : 'https://');
    }
    input.focus();
    input.setRangeText(before + selected + after, start, end, 'end');
    input.setSelectionRange(start + before.length, end + before.length);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
}
