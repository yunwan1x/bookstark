import { showToast } from '../../ui/dom.js';

// Drafts are private to the installation and never enter exports or snapshots.
const prefix = 'bookstark_nav_notes_draft_';
export function readDraft(key) {
  try { return JSON.parse(localStorage.getItem(prefix + key)) || null; }
  catch { return null; }
}

export function writeDraft(key, draft) {
  try {
    if (draft?.text || draft?.base !== undefined) localStorage.setItem(prefix + key, JSON.stringify(draft));
    else localStorage.removeItem(prefix + key);
    return true;
  } catch {
    showToast('草稿暂未保存，请保留当前页面');
    return false;
  }
}
