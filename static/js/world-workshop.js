import {el, icon, tr, button, link, read, notify, isStandalone} from './world-ui.js';

const builtins = [
    {key:'radio', name:tr('收音机','Radio'), keywords:'收音机 广播 电台 radio fm'},
    {key:'vault', name:tr('2FA 密码箱','2FA Vault'), keywords:'2fa 密码箱 密码库 验证码 vault password totp'},
    {key:'tv', name:tr('直播电视','Live TV'), keywords:'直播电视 电视直播 live tv television'}
];
const opening = new Set();

function matches(tool, query) {
    return tool.keywords.includes(query) || tool.name.toLowerCase().includes(query);
}

async function openBuiltin(tool) {
    if (opening.has(tool.key)) return;
    opening.add(tool.key);
    const controls = document.querySelectorAll(`[data-builtin="${tool.key}"]`);
    for (const control of controls) {
        control.disabled = true;
        control.setAttribute('aria-busy','true');
    }
    const status = document.querySelector('.drawer[open] .launch-status');
    if (status) status.textContent = '';
    try {
        // Provision only on an explicit click. Offline requests must never be
        // replayed in the background or under another signed-in member.
        const res = await window.csrfFetch('/api/tool-builtins/'+tool.key,{
            method:'POST', offlinePolicy:'reject',
            headers:{'X-BookStark-Offline-Member':document.body.dataset.member}
        });
        if (!res.ok || res.headers.get('X-Offline-Queued') === 'true') throw new Error('Unavailable');
        const {id} = await res.json();
        if (!Number.isSafeInteger(id) || !id) throw new Error('Invalid tool ID');
        const url = `/tools/run/${id}?view=voxel`;
        if (window.BookStarkOpenNativeURL?.(url)) return;
        // In installed PWA standalone mode, _blank pops an in-app Custom Tab bar.
        // Navigate in the same standalone window so 3D tools stay full-bleed.
        if (isStandalone()) {
            if (window.BookStarkHost) await window.BookStarkHost.navigate(()=>location.assign(url));
            else location.assign(url);
            return;
        }
        // Open the actual destination, never a blank tab left behind by a
        // failed request. Preserve the draft guard if popups are blocked.
        let tab;
        try { tab = window.open(url,'_blank'); }
        catch { /* Some embedded browsers throw when popups are blocked. */ }
        if (tab) tab.opener = null;
        else if (window.BookStarkHost) await window.BookStarkHost.navigate(()=>location.assign(url));
        else location.assign(url);
    } catch {
        const message = tr(`无法打开${tool.name}，请重试。`,`Could not open ${tool.name}. Please retry.`);
        if (status?.closest('dialog[open]')) status.textContent = message;
        else notify(message);
    } finally {
        opening.delete(tool.key);
        for (const control of controls) {
            control.disabled = false;
            control.removeAttribute('aria-busy');
        }
    }
}

function builtinButton(tool, className = 'builtin') {
    const b = button('',()=>openBuiltin(tool),className);
    b.dataset.builtin = tool.key;
    return b;
}

export function builtinHits(query) {
    return builtins.filter(tool=>matches(tool,query.toLowerCase())).map(tool=>{
        const b = builtinButton(tool,'hit');
        b.append(el('small','',tr('内置工具','Built in')),el('span','',tool.name),icon('arrow-up-right-from-square'));
        return b;
    });
}

function shelf(className) {
    const group = el('div',className);
    for (const tool of builtins) {
        const b = builtinButton(tool);
        b.append(el('span','builtin-art'),el('span','nameplate',tool.name));
        group.append(b);
    }
    return group;
}

// Only summary metadata is read here. The runner owns all tool content and storage.
function makeDrawer(root) {
    const dialog = el('dialog','drawer');
    const title = tr('工具抽屉','Tool drawer');
    dialog.setAttribute('aria-label',title);
    const close = button('×',()=>dialog.close(),'round');
    close.setAttribute('aria-label',tr('关闭','Close'));
    const search = el('input');
    search.type = 'search';
    search.placeholder = tr('查找工具…','Find a tool…');
    search.setAttribute('aria-label',search.placeholder);
    const local = el('section');
    const figures = shelf('builtin-list');
    const status = el('p','launch-status');
    status.setAttribute('role','status');
    local.append(el('h3','',tr('内置工具','Built-in tools')),figures);
    const rooms = el('section','rooms');
    const roomCards = el('div','room-cards');
    rooms.hidden = true;
    rooms.append(el('h3','',tr('已安装 · 3D 房间','Installed · 3D rooms')),roomCards);
    const installed = el('div','tapes');
    const shop = link(tr('工具市场','Tool market'),'/market','small');
    shop.append(icon('arrow-up-right-from-square'));
    dialog.append(close,el('h2','',title),search,local,status,rooms,
        el('h3','',tr('已安装 · 原工具窗口','Installed · Original window')),installed,shop);
    root.append(dialog);
    let items = [], request;
    function filter() {
        const q = search.value.trim().toLowerCase();
        builtins.forEach((tool,index)=>figures.children[index].hidden = !matches(tool,q));
        local.hidden = !figures.querySelector('button:not([hidden])');
        if (installed.getAttribute('aria-busy') === 'true' || !items) return;
        installed.replaceChildren();
        roomCards.replaceChildren();
        for (const row of items) {
            if (row.source_kind === 'builtin' || !Number.isSafeInteger(row.id) || !row.id || !row.title.toLowerCase().includes(q)) continue;
            const a = link('',`/tools/run/${row.id}`,'installed');
            a.title = row.title;
            const v = window.BookStarkToolAppearance.values(row);
            const mark = el('i',`fa-${v.style} fa-${v.icon}`);
            mark.style.color = v.color;
            mark.setAttribute('aria-hidden','true');
            a.append(mark,el('span','',row.title),icon('arrow-up-right-from-square'));
            installed.append(a);
            const room = row.spatial?.template;
            if (!room) continue;
            // Titles and template names are not identities. Keep market tools
            // visible even when their names match a built-in tool.
            const card = link('',a.href+'?view=voxel','room-card');
            card.dataset.room = room;
            const artwork = el('span','room-art');
            if (!['vault','tv','terminal','radio'].includes(room)) artwork.append(icon('cube'));
            card.append(artwork, el('strong','',row.title),
                el('small','',[row.author,'#'+row.id].filter(Boolean).join(' · ')));
            roomCards.append(card);
        }
        rooms.hidden = !roomCards.childElementCount;
        if (!installed.childElementCount) installed.textContent = q?tr('没有匹配的已安装工具','No installed matches'):tr('尚未安装市场工具。','No market tools installed yet.');
    }
    async function load() {
        request?.abort();
        request = new AbortController();
        const {signal} = request;
        rooms.hidden = true;
        installed.setAttribute('aria-busy','true');
        installed.textContent = tr('正在读取已安装工具…','Loading installed tools…');
        try {
            const data = await read('/api/tool-installs',signal);
            if (signal.aborted) return;
            items = data.tools || [];
            installed.removeAttribute('aria-busy');
            filter();
        } catch {
            if (signal.aborted) return;
            items = null;
            installed.removeAttribute('aria-busy');
            installed.textContent = tr('已安装工具读取失败。','Could not load installed tools.');
            installed.append(button(tr('重试','Retry'),load,'small'));
        }
    }
    dialog.onclose = ()=>request?.abort();
    search.oninput = filter;
    return () => {
        search.value = status.textContent = '';
        load();
        filter();
        dialog.showModal();
        dialog.scrollTop = 0;
        if (matchMedia('(pointer:fine)').matches) search.focus();
    };
}

export function mountWorkshop(root) {
    const openDrawer = makeDrawer(root);
    const drawer = button(tr('工具抽屉','Tool drawer'),openDrawer,'drawer-btn','box-open');
    drawer.setAttribute('aria-haspopup','dialog');
    root.prepend(shelf('workbench'),drawer);
    return openDrawer;
}
