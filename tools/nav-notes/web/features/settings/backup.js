import { refreshSnapshots } from './history.js';
import { $, showToast } from '../../ui/dom.js';

import { data, state, saveData, restoreData } from '../../app/store.js';
import { renderAll } from '../../app/layout.js';
import { closeSettingsMenu } from './drawer.js';
import { saveWorkspaceSnapshot, readSnapshot } from '../../platform/snapshots.js';

function restore(parsed) {
  if (!restoreData(parsed)) return;
  $('globalSearch').value = state.searchQuery = '';
  renderAll();
  showToast('已恢复 ' + data.links.length + ' 个网址，' + data.notes.length + ' 条随记');
}

async function snapshot(save, slot = 0) {
  closeSettingsMenu();
  if (!window.BookStark?.files) return showToast('预览模式未连接工作区文件系统');
  try {
    if (save) {
      $('saveSnapshotBtn').disabled = true;
      await saveWorkspaceSnapshot(data);
      showToast('工作区快照已保存');
    } else restore((await readSnapshot(slot)).data);
  } catch {
    showToast(save ? '工作区快照保存失败' : '快照不存在或内容无效');
  } finally {
    if (save) {
      $('saveSnapshotBtn').disabled = false;
      if (!$('settingsMenu').hidden && !$('backup').hidden) refreshSnapshots();
    }
  }
}

export function bindBackup() {
  $('exportJsonBtn').onclick = () => {
    closeSettingsMenu();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'bookstark-stardeck-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    showToast('已导出 JSON 备份');
  };
  $('importJsonBtn').onclick = () => {
    closeSettingsMenu();
    $('importFileInput').click();
  };
  $('importFileInput').onchange = (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        restore(parsed);
      } catch (_) {
        showToast('导入失败：JSON 格式无效');
      }
    };
    reader.readAsText(file);
  };
  $('saveSnapshotBtn').onclick = () => snapshot(true);
  $('loadSnapshotBtn').onclick = () => snapshot(false);
  $('loadPreviousBtn').onclick = () => snapshot(false, 1);
  $('clearSamplesBtn').onclick = () => {
    closeSettingsMenu();
    if (!confirm('确定清空全部网址和随手记吗？建议先导出 JSON 备份。')) return;
    data.links = [];
    data.notes = [];
    state.activeGroup = 'ALL';
    state.activeTag = 'ALL';
    saveData('已清空');
    renderAll();
    showToast('已清空全部数据');
  };
}
