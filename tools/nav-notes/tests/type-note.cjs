// Exercise the visible editing surface, then assert on the stored Markdown field.
module.exports = async function typeNote(page, field, value) {
  const selector = field === '#noteInput' ? '#noteComposer' : '#editNoteForm';
  const editor = page.locator(selector + ' .cm-content');
  await editor.focus();
  await editor.press('Control+a');
  if (value) await page.keyboard.insertText(value);
  else await editor.press('Backspace');
};
