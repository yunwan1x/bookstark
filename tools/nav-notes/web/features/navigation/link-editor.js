import { setEditing } from '../../ui/edit-mode.js';
import { confirmDelete } from '../../ui/confirm-delete.js';
import { iconPicker } from './icon-picker.js';
import { bundledMark, brandNames } from '../../platform/brands.js';
import { $, genId, esc, showToast } from '../../ui/dom.js';
import { TONES, SWATCH_HEX, faMarkup, FA_ICON_SET, hashFaIcon } from '../../platform/icons.js';
import { data, networks, state, commitData } from '../../app/store.js';
import { networkUrls, safeUrl } from './links.js';
import { recycle } from '../settings/trash.js';
import { refresh } from '../../ui/sheet.js';

function addressInputs() {
  return [...$('linkForm').querySelectorAll('.address-fields input')];
}

function previewUrl() {
  return addressInputs().map((input) => input.value.trim()).find(Boolean) || '';
}

let selectedLinkColor = 'blue';
let picker;
let selectedIconMode = 'auto';
let selectedLinkIcon = ''; // '' = deterministic hash by domain/title

function currentPreviewFaIcon() {
  if (selectedLinkIcon && FA_ICON_SET.has(selectedLinkIcon)) return selectedLinkIcon;
  if (!previewUrl() && !$('linkTitleInput').value) return 'globe';
  let hostSeed = '';
  try {
    hostSeed = new URL(previewUrl()).hostname;
  } catch (_) {}
  return hashFaIcon(hostSeed || $('linkTitleInput').value.trim() || 'site');
}

function renderIconPicker() {
  const modeBtns = $('iconModeTabs').querySelectorAll('[data-icon-mode]');
  modeBtns.forEach((b) => b.classList.toggle('active', b.dataset.iconMode === selectedIconMode));
  $('customFaviconField').hidden = selectedIconMode === 'icon';

  const brand = bundledMark(
    { iconMode: selectedIconMode, icon: selectedLinkIcon, faviconUrl: $('linkFaviconUrlInput').value },
    previewUrl(),
  );
  $('linkIconHint').textContent = brand
    ? '内置网站图标'
    : selectedIconMode === 'auto'
      ? '网站图标不可用时显示下方图标'
      : '使用所选图标';
  const prev = $('linkIconPreview');
  prev.className = 'u-ico tone-' + selectedLinkColor;
  const icon = brand || faMarkup(currentPreviewFaIcon());
  const title = $('linkTitleInput').value.trim() || '网站名称';
  prev.innerHTML = icon + '<strong>' + esc(title) + '</strong>';
  $('padIcon').className = prev.className;
  $('padIcon').innerHTML = icon;
  $('padTitle').textContent = title;
  picker.update(selectedLinkIcon,selectedIconMode === 'auto' ? brand : '');
}

function renderLinkSwatches() {
  $('linkColorSwatches').innerHTML = TONES.map(
    (c) =>
      '<button type="button" class="swatch' +
      (selectedLinkColor === c ? ' active' : '') +
      '" data-swatch="' +
      c +
      '" style="background:' +
      SWATCH_HEX[c] +
      '" aria-label="' +
      c +
      '"></button>',
  ).join('');
}

function showAddresses(link, preset) {
  const fields = $('linkForm').querySelector('.address-fields');
  fields.querySelectorAll('.custom-address').forEach(field => field.remove());
  fields.querySelector('small').insertAdjacentHTML('beforebegin',networks.slice(2).map(env =>
    `<label class="field custom-address"><span>${esc(env.name)}网址</span>
      <input type="url" autocomplete="off" placeholder="https://example.com"></label>`).join(''));
  const urls = link ? networkUrls(link, networks) : [preset.url || '', ''];
  addressInputs().forEach((input, i) => { input.value = urls[i] || ''; });
}

function addressChanges(link, urls) {
  const previous = link && networkUrls(link, networks);
  if (previous && previous.every((url, i) => url === urls[i])) return {};
  const envUrls = Object.assign(Object.create(null), link?.envUrls);
  networks.forEach(({ id }, i) => {
    if (previous?.[i] === urls[i] && envUrls[id]) return;
    if (urls[i]) envUrls[id] = urls[i];
    else delete envUrls[id];
  });
  return { defaultUrl: urls.find(Boolean), envUrls };
}

export function openLinkDialog(linkId, preset = {}) {
  const dialog = $('linkDialog');
  if (dialog.open) {
    if ($('linkIdInput').value === (linkId || '') && !preset.url) {
      dialog.scrollIntoView({block:'center'});
      return;
    }
    if (!confirm('放弃当前网址的未保存修改？')) return;
    dialog.close();
    dialog.classList.remove('inline-link');
    $('overlays').append(dialog);
  }
  const link = linkId ? data.links.find((x) => x.id === linkId) : null;
  $('linkDialogTitle').textContent = link ? '编辑网址' : '添加网址';
  $('linkIdInput').value = link ? link.id : '';
  $('linkTitleInput').value = link ? link.title : preset.title || '';
  $('linkDescriptionInput').value = link?.description || '';
  $('linkDescriptionInput').dispatchEvent(new Event('input'));
  $('linkForm').dataset.note = preset.noteId || '';
  $('linkGroupInput').value = link
    ? link.group || '常用'
    : state.activeGroup !== 'ALL'
      ? state.activeGroup
      : '常用';
  showAddresses(link, preset);
  $('iconOptions').open = false;
  $('linkFaviconUrlInput').value = link ? link.faviconUrl || '' : '';
  picker.reset();
  selectedLinkColor = link && TONES.includes(link.color) ? link.color : 'blue';
  selectedIconMode = link && link.iconMode === 'icon' ? 'icon' : 'auto';
  selectedLinkIcon =
    link &&
    typeof link.icon === 'string' &&
    (FA_ICON_SET.has(link.icon) ||
      (link.icon.startsWith('brand-') && brandNames.includes(link.icon.slice(6))))
      ? link.icon
      : '';
  renderLinkSwatches();
  renderIconPicker();

  $('deleteLinkBtn').hidden = !link;
  if (state.activeView === 'nav' && matchMedia('(min-width:851px)').matches) {
    const tile = [...$('urlGrid').children].find(el => el.dataset.linkId === linkId);
    if (tile) tile.after(dialog);
    else $('urlGrid').prepend(dialog);
    dialog.classList.add('inline-link');
    dialog.show();
    dialog.scrollIntoView({block:'nearest'});
  } else dialog.showModal();
  if (link || preset.url) $('linkTitleInput').focus();
  else addressInputs()[networks.findIndex(env => env.id === state.activeEnv)].focus();
}

export function bindEditor() {
  const dialog = $('linkDialog');
  dialog.onclose = () => {
    if (dialog.open) return;
    dialog.classList.remove('inline-link');
    $('overlays').append(dialog);
  };
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && state.activeView === 'nav' && dialog.open && !document.querySelector('dialog:modal')) dialog.close();
  });
  const fields = dialog.querySelector('.address-fields');
  function suggestName(input) {
    const url = safeUrl(input.value);
    if (url && !$('linkTitleInput').value.trim()) {
      $('linkTitleInput').value = new URL(url).hostname.slice(0, 60);
      renderIconPicker();
    }
  }
  fields.addEventListener('change', e => suggestName(e.target));
  $('linkColorSwatches').onclick = (e) => {
    const sw = e.target.closest('[data-swatch]');
    if (!sw) return;
    selectedLinkColor = sw.dataset.swatch;
    renderLinkSwatches();
    renderIconPicker();
  };
  $('iconModeTabs').onclick = (e) => {
    const btn = e.target.closest('[data-icon-mode]');
    if (!btn) return;
    selectedIconMode = btn.dataset.iconMode;
    if (selectedIconMode === 'auto' && selectedLinkIcon.startsWith('brand-')) selectedLinkIcon = '';
    renderIconPicker();
  };
  picker = iconPicker(id => {
    selectedLinkIcon = id;
    selectedIconMode = 'icon';
    renderIconPicker();
  });
  $('linkDescriptionInput').oninput = (event) => {
    $('padIntro').textContent = event.target.value.trim();
    $('introCount').textContent = event.target.value.length + ' / 240';
  };
  $('linkTitleInput').oninput = renderIconPicker;
  fields.oninput = e => {
    if (e.inputType === 'insertFromPaste') suggestName(e.target);
    renderIconPicker();
  };
  $('linkFaviconUrlInput').oninput = renderIconPicker;
  $('linkForm').onsubmit = async (e) => {
    e.preventDefault();
    const id = $('linkIdInput').value;
    const title = $('linkTitleInput').value.trim();
    const group = $('linkGroupInput').value.trim() || '常用';
    const link = data.links.find((item) => item.id === id);
    if (id && !link) return showToast('该网址已移除，请关闭编辑器');
    const inputs = addressInputs();
    const urls = inputs.map((input) => safeUrl(input.value));
    const faviconUrl = safeUrl($('linkFaviconUrlInput').value);
    const invalid = inputs.find((input, i) => input.value.trim() && !urls[i]);
    if (invalid || !urls.some(Boolean)) {
      (invalid || inputs[0]).focus();
      return showToast('请填写有效的 http 或 https 网址');
    }
    if (!title) return showToast('请填写网站名称');
    const patch = {
      title,
      description: $('linkDescriptionInput').value.trim(),
      group,
      icon: selectedLinkIcon,
      iconMode: selectedIconMode,
      faviconUrl,
      color: selectedLinkColor,
      ...addressChanges(link, urls),
    };
    const linkId = id || genId();
    const links = id
      ? data.links.map((link) => link.id === id ? { ...link, ...patch } : link)
      : [...data.links, { id: linkId, ...patch }];
    const noteId = $('linkForm').dataset.note;
    const notes = noteId ? data.notes.map((note) =>
      note.id === noteId && !note.linkId ? { ...note, linkId } : note) : data.notes;
    if (!(await commitData({ links, notes }, '网址已保存'))) return;
    $('linkDialog').close();
    if (!id) state.linkView = 'all';
    refresh();
    showToast(id ? '网址已更新' : '已添加到网址大盘');
  };
  $('deleteLinkBtn').onclick = async () => {
    const id = $('linkIdInput').value;
    if (!id || !(await confirmDelete('网址'))) return;
    await recycle('links', new Set([id]), () => {
      $('linkDialog').close();
      if (!data.links.length) setEditing('');
    });
  };
}
