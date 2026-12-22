import { pack, unpack } from './archive.js';
import { settled } from '../../platform/records.js';
import { scheduleSnapshot, resumeSnapshots, refreshSnapshots } from './history.js';
import { $, showToast } from '../../ui/dom.js';

import { data, state, viewPrefs, saveViewPrefs, commitData, restoreData, validateData } from '../../app/store.js';
import { renderAll } from '../../app/layout.js';
import { closeSettingsMenu } from './drawer.js';
import { saveWorkspaceSnapshot, readSnapshot } from '../../platform/snapshots.js';

import { mergeData } from './merge.js';
import { openTrash } from './trash.js';
import { sheet, button } from '../../ui/sheet.js';
import { setEditing } from '../../ui/edit-mode.js';

function restore(source, images = new Map()) {
  const parsed = validateData(source);
  const merged = mergeData(data, parsed);
  const summary = (d) => d.links.length + ' 个网址 · ' + d.notes.length + ' 条速记 · ' +
    '回收站 ' + (d.trash?.length || 0) + ' 项';
  const dialog = sheet('restoreDialog', '恢复前预览',
    '<p>当前数据</p><strong>' + summary(data) + '</strong><p>备份内容</p><strong>' +
    summary(parsed) + (images.size ? ' · ' + images.size + ' 张原图' : '') + '</strong><p>合并去重后</p><strong>' + summary(merged) +
    '</strong><p class="quiet">合并保留当前记录。覆盖会替换当前网址、速记和回收站。</p>',
    button('replaceData', '覆盖恢复', 'btn-danger-ghost') + button('mergeData', '合并去重', 'btn-primary'));
  async function apply(next) {
    const controls = dialog.querySelectorAll('button');
    controls.forEach(b => b.disabled = true);
    try {
      for (const [id, bytes] of images) {
        if (!dialog.open) return;
        await window.BookStark.images.write(id, bytes);
      }
      if (!dialog.open || !restoreData(next)) return;
      await settled();
    } catch {
      showToast('恢复失败，请检查图片和剩余空间');
      return;
    } finally {
      controls.forEach(b => b.disabled = false);
    }
    dialog.close();
    setEditing('');
    $('globalSearch').value = state.searchQuery = '';
    renderAll();
    showToast('已恢复 ' + data.links.length + ' 个网址，' + data.notes.length + ' 条速记');
  }
  $('mergeData').onclick = () => apply(merged);
  $('replaceData').onclick = () => {
    const confirmDialog = sheet('confirmRestore', '确认覆盖当前数据？',
      '<p>当前网址、速记和回收站将由备份内容替换。</p>',
      button('confirmReplace', '确认覆盖', 'btn-danger-ghost'));
    $('confirmReplace').onclick = () => {
      confirmDialog.close();
      apply(parsed);
    };
  };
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
  if(window.BookStark?.syncNotes){
    $('crossSite').hidden=false;
    $('syncNotesBtn').onclick=()=>{
      closeSettingsMenu();
      const dlg=sheet('connectSite','跨站双向同步',
        '<label>另一站的 HTTPS 地址或速记工具运行地址<input type="url" placeholder="https://notes.example.com"></label><p>请先登录对方站点。若两站工具编号不同，请填完整运行地址。同步时请勿编辑。</p><p role="status"></p>',
        button('doSync','对比速记','btn-primary'));
      const field=dlg.querySelector('input'),status=dlg.querySelector('[role=status]');
      field.value=localStorage.getItem('sync_address')||'';
      $('doSync').onclick=async event=>{
        const b=event.currentTarget;
        b.disabled=true;
        try{
          await settled();
          status.textContent='请在两个站点确认同步';
          const result=await window.BookStark.syncNotes(field.value.trim());
          status.textContent=result||'已取消';
          if(result)localStorage.setItem('sync_address',field.value.trim());

        }catch(e){status.textContent='同步未完成，请核对两端后重试。'+e.message}
        finally{b.disabled=false}
      };
    };
  }
  function download(blob, ext) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'bookstark-stardeck-' + new Date().toISOString().slice(0, 10) + '.' + ext;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    showToast('已导出 ' + ext.toUpperCase() + ' 备份');
  }
  if (window.BookStark?.images) {
    $('zipBackup').hidden = false;
    $('exportZipBtn').onclick = async () => {
      $('exportZipBtn').disabled = true;
      try {
        await settled();
        download(await pack(data), 'zip');
      } catch (error) {
        showToast('导出失败，请检查图片和备份大小。' + error.message);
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
        const backup = await unpack(file);
        closeSettingsMenu();
        restore(backup.data, backup.images);
      } catch {
        showToast('ZIP 校验失败，请选择完整的速记备份（最大 256 MiB）');
      } finally {
        $('importZipBtn').disabled = false;
      }
    };
  }
  $('exportJsonBtn').onclick = () => {
    closeSettingsMenu();
    download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'json');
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
    reader.onerror = () => showToast('读取文件失败，请重新选择备份');
    reader.readAsText(file);
  };
  $('saveSnapshotBtn').onclick = () => snapshot(true);
  $('snapshotRows').onclick = (event) => {
    const target = event.target.closest('[data-slot]');
    if (target) snapshot(false, Number(target.dataset.slot));
  };
  $('trashBtn').onclick = () => { closeSettingsMenu(); openTrash(); };
  document.addEventListener('desk-saved', scheduleSnapshot);
  resumeSnapshots();
  $('autoSnapshot').onchange = (event) => {
    viewPrefs.autoSnapshot = event.target.checked;
    if (!saveViewPrefs()) event.target.checked = viewPrefs.autoSnapshot = !event.target.checked;
    if (viewPrefs.autoSnapshot) scheduleSnapshot();
  };
  $('clearSamplesBtn').onclick = () => {
    closeSettingsMenu();
    if (!confirm('确定永久清空全部网址、速记和回收站吗？建议先导出备份。')) return;
    if (!commitData({ links: [], notes: [], trash: [], groupOrder: [] }, '已清空')) return;
    $('globalSearch').value = state.searchQuery = '';
    state.linkView = 'all';
    state.selecting = state.todoOnly = false;
    state.selection.clear();
    setEditing('');
    state.activeGroup = 'ALL';
    state.activeTag = 'ALL';
    renderAll();
    showToast('已清空网址、速记和回收站');
  };
}
