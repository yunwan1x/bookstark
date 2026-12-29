import { bindSync } from './sync.js';
import { pack, unpack } from './archive.js';
import * as records from '../../platform/records.js';
import { scheduleSnapshot, resumeSnapshots, refreshSnapshots } from './history.js';
import { $, showToast } from '../../ui/dom.js';

import { data, state, viewPrefs, saveViewPrefs, commitData, restoreData, acceptRestoredData, validateData, ensureNotes, readLocalBackupView } from '../../app/store.js';
import { ensureNetworks } from '../../app/defaults.js';
import { renderAll } from '../../app/layout.js';
import { closeSettingsMenu } from './drawer.js';
import { saveWorkspaceSnapshot, readSnapshot } from '../../platform/snapshots.js';

import { mergeData } from './merge.js';
import { sheet, button } from '../../ui/sheet.js';
import { setEditing } from '../../ui/edit-mode.js';

async function currentView() {
  if (window.BookStark?.db) return records.readBackupView(validateData);
  if (records.needsNotes() && !(await ensureNotes())) throw Error('无法读取完整速记');
  return { data: validateData(data), local: data };
}

const counts = d => d.links.length + ' 个网址、' + d.notes.length + ' 条速记、回收站 ' + (d.trash?.length || 0) + ' 项';

async function restore(source, images = new Map()) {
  const parsed = validateData(source);
  const view = await currentView();
  const merged = mergeData(view.data, parsed);
  const summary = (d) => d.links.length + ' 个网址 · ' + d.notes.length + ' 条速记 · ' +
    '回收站 ' + (d.trash?.length || 0) + ' 项';
  const dialog = sheet('restoreDialog', '恢复前预览',
    '<p>当前数据</p><strong>' + summary(view.data) + '</strong><p>备份内容</p><strong>' +
    summary(parsed) + (images.size ? ' · ' + images.size + ' 张原图' : '') + '</strong><p>合并去重后</p><strong>' + summary(merged) +
    '</strong><p class="quiet">合并保留当前记录。覆盖会替换当前网址、速记和回收站。</p>',
    button('replaceData', '覆盖恢复', 'btn-danger-ghost') + button('mergeData', '合并去重', 'btn-primary'));
  let applying = false;
  dialog.oncancel = (e) => { if (applying) e.preventDefault(); };
  dialog.addEventListener('click', (e) => {
    if (applying && e.target === dialog) e.stopImmediatePropagation();
  }, true);
  async function apply(next) {
    if (applying) return;
    applying = true;
    const controls = dialog.querySelectorAll('button');
    controls.forEach(b => b.disabled = true);
    let result;
    try {
      const active = () => {
        if (!dialog.open) return false;
        if (window.BookStark?.db && (document.querySelector('#editNoteForm[data-inline],#noteDialog[open],#linkDialog[open]') ||
            $('noteInput')?.value?.trim())) throw Error('请先保存或收起正在编辑的内容，然后再恢复');
        return true;
      };
      if (!active()) return;
      if (images.size && !window.BookStark?.images) throw Error('未连接工作区，无法写入图片');
      if (images.size && view.index) await records.checkBackupView(view, validateData);
      for (const [id, bytes] of images) {
        if (!dialog.open) return;
        if ((await window.BookStark.images.write(id, bytes))?.offlineQueued)
          throw Error('图片尚未同步，请联网后重试');
      }
      if (view.index) {
        // restoreData also ensures the built-in environments. Do so before CAS,
        // so the data visible after success is exactly the data stored remotely.
        ensureNetworks(next);
        result = await records.restoreBackupView(view, next, validateData, acceptRestoredData, active);
        if (!result) return;
      } else {
        if (!dialog.open) return;
        if (data !== view.local) throw Error('工作区已变化，请重新预览');
        if (!(await restoreData(next))) return;
        await records.settled();
      }
    } catch (err) {
      showToast('恢复未完成：' + err.message);
      return;
    } finally {
      applying = false;
      controls.forEach(b => b.disabled = false);
    }
    dialog.close();
    setEditing('');
    $('globalSearch').value = state.searchQuery = '';
    renderAll();
    if (result === 'concurrent') showToast('恢复时其他窗口也更新了数据，已保留最新内容，请重新预览核对');
    else showToast('已恢复 ' + data.links.length + ' 个网址，' + data.notes.length + ' 条速记');
  }
  $('mergeData').onclick = () => apply(merged);
  $('replaceData').onclick = () => {
    const confirmDialog = sheet('confirmRestore', '确认覆盖当前数据？',
      '<p>当前网址、速记和回收站将由备份内容替换。</p>',
      button('confirmReplace', '确认覆盖', 'btn-danger-ghost'));
    $('confirmReplace').onclick = () => {
      confirmDialog.close();
      return apply(parsed);
    };
  };
}

async function snapshot(save, slot = 0) {
  closeSettingsMenu();
  if (!window.BookStark?.files) return showToast('预览模式未连接工作区文件系统');
  try {
    if (save) {
      $('saveSnapshotBtn').disabled = true;
      // Save confirmed workspace records, not this tab's stale list or its unsaved editor.
      const view = await currentView();
      await saveWorkspaceSnapshot(view.data, false,
        view.index ? () => records.checkBackupView(view, validateData) : undefined);
      showToast('工作区快照已保存');
    } else await restore((await readSnapshot(slot)).data);
  } catch (err) {
    showToast(save ? '工作区快照保存失败' : '无法预览快照：' + err.message);
  } finally {
    if (save) {
      $('saveSnapshotBtn').disabled = false;
      if (!$('settingsMenu').hidden && !$('backup').hidden) refreshSnapshots();
    }
  }
}

export function bindBackup() {
  bindSync();
  function download(blob, ext) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'bookstark-stardeck-' + new Date().toISOString().slice(0, 10) + '.' + ext;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    showToast('已导出 ' + ext.toUpperCase() + ' 备份');
  }
  $('exportZipBtn').onclick = async () => {
    $('exportZipBtn').disabled = true;
    try {
      const standalone = !window.BookStark?.db;
      const view = standalone ? readLocalBackupView() : await currentView();
      const blob = await pack(view.data);
      if (view.index) await records.checkBackupView(view, validateData);
      if (standalone) view.checkCurrent();
      closeSettingsMenu();
      download(blob, 'zip');
    } catch (error) {
      showToast('导出失败：' + error.message);
    } finally {
      $('exportZipBtn').disabled = false;
    }
  };
  $('importZipBtn').onclick = () => $('zipInput').click();
  $('zipInput').onchange = async ({target}) => {
    const file = target.files[0];
    target.value = '';
    if (!file) return;
    $('importZipBtn').disabled = true;
    try {
      let backup;
      try { backup = await unpack(file); }
      catch { throw Error('ZIP 校验失败，请选择完整的速记备份（最大 256 MiB）'); }
      closeSettingsMenu();
      await restore(backup.data, backup.images);
    } catch (err) {
      showToast(err.message);
    } finally {
      $('importZipBtn').disabled = false;
    }
  };
  $('saveSnapshotBtn').onclick = () => snapshot(true);
  $('snapshotRows').onclick = (event) => {
    const target = event.target.closest('[data-slot]');
    if (target) snapshot(false, Number(target.dataset.slot));
  };
  document.addEventListener('desk-saved', scheduleSnapshot);
  resumeSnapshots();
  $('autoSnapshot').onchange = (event) => {
    viewPrefs.autoSnapshot = event.target.checked;
    if (!saveViewPrefs()) event.target.checked = viewPrefs.autoSnapshot = !event.target.checked;
    if (viewPrefs.autoSnapshot) scheduleSnapshot();
  };
  let clearing = false;
  $('clearSamplesBtn').onclick = async () => {
    if (clearing) return;
    closeSettingsMenu();
    clearing = true;
    let result;
    try {
      if (window.BookStark?.db) {
        const view = await currentView();
        const active = () => {
          if (document.querySelector('#editNoteForm[data-inline],#noteDialog[open],#linkDialog[open]') ||
              $('noteInput')?.value?.trim()) throw Error('请先保存或收起正在编辑的内容，再重新确认清空');
          return true;
        };
        active();
        if (!confirm('确定永久清空当前工作区的' + counts(view.data) + '吗？建议先导出备份。')) return;
        // Never erase rows outside the confirmed view, nor rewrite the workspace settings.
        result = await records.restoreBackupView(view, { ...view.raw, links: [], notes: [], trash: [] },
          validateData, acceptRestoredData, active);
        if (!result) return;
      } else {
        if (!confirm('确定永久清空全部网址、速记和回收站吗？建议先导出备份。')) return;
        if (!(await commitData({ links: [], notes: [], trash: [], groupOrder: [] }, '已清空', false, { strict: true }))) return;
      }
    } catch (err) {
      const message = err.message || '';
      showToast(message.includes('工作区已变化') ? '工作区已有变化，请核对后重新确认清空'
        : message.includes('正在编辑') ? message : '未能确认清空结果，请检查连接与权限后重新核对');
      return;
    } finally {
      clearing = false;
    }
    $('globalSearch').value = state.searchQuery = '';
    state.linkView = 'all';
    state.selecting = state.todoOnly = false;
    state.selection.clear();
    setEditing('');
    state.activeGroup = 'ALL';
    state.activeTag = 'ALL';
    renderAll();
    showToast(result === 'concurrent'
      ? '清空期间工作区有新变化，已保留并重新读取：' + counts(data) + '。请核对'
      : '已清空网址、速记和回收站');
  };
}
