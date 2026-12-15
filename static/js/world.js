import {byId, tr, el, icon, button, link, read, webLink} from './world-ui.js';
import {createStations} from './world-stations.js';

const places = {
    books: [tr('图书馆','Library'), tr('书籍','Books'), '/books'],
    bookmarks: [tr('书签路牌','Signpost'),tr('书签','Links'),'/bookmarks'],
    notes: [tr('笔记桌','Notebook'),tr('笔记','Notes'),'/notes'],
    tasks: [tr('任务板','Task board'),tr('待办','Tasks'),'/notes?tab=tasks'],
    files: [tr('文件仓库','File vault'),tr('文件','Files'),'/webdav'],
    tools: [tr('工具坊','Workshop'),tr('工具','Tools'),'/market']
};
const keys = Object.keys(places), pins = new Map(), dock = byId('dock');
const panel = byId('station'), workshop = byId('workshop'), status = byId('sceneStatus');
const camera = byId('camera'), back = byId('back'), guide = byId('guide');
let scene, place, loadingScene, loadingPress;
let objects = [];
const stations = createStations(enter,items=>{
    objects = items;
    scene?.setItems(items);
});
for (const [index,key] of keys.entries()) {
    const [name,short] = places[key];
    const pin = button(name,()=>enter(key),'pin');
    pin.hidden = true;
    pin.dataset.pin = key;
    pin.dataset.short = short;
    pin.setAttribute('aria-label',name);
    byId('markers').append(pin);
    pins.set(key,pin);
    const shortcut = button('',()=>enter(key),'shortcut');
    shortcut.dataset.key = key;
    shortcut.style.setProperty('--item',index);
    shortcut.title = `${index+1} · ${name}`;
    shortcut.setAttribute('aria-label',name);
    shortcut.append(el('span','item'),el('span','caption',short));
    dock.append(shortcut);
    for (const b of [pin,shortcut]) {
        b.onpointerenter = () => scene?.highlight(key);
        b.onpointerleave = () => scene?.highlight('');
    }
}
const shelf = button(tr('工具卡带','Cartridges'),async()=>{
    enter('tools');
    const openDrawer = await loadingPress;
    if (place === 'tools') openDrawer?.();
},'glass','box-open');
shelf.id = 'shelf';
shelf.setAttribute('aria-haspopup','dialog');
byId('village').append(shelf);
for (const [label,symbol,action] of [
    [tr('放大','Zoom in'),'plus',()=>scene?.zoom(.82)],
    [tr('缩小','Zoom out'),'minus',()=>scene?.zoom(1.22)],
    [tr('回到初始视角','Reset view'),'crosshairs',()=>scene?.reset()],
    [tr('操作说明','Controls'),'question',()=>guide.showModal()]
]) {
    const control = button('',action,'round',symbol);
    control.title = label;
    control.setAttribute('aria-label',label);
    camera.append(control);
}
for (const line of [
    tr('点建筑或下方物件，直接使用。点空地让背包客走过去。','Choose a landmark or a shortcut. Click the ground to walk.'),
    tr('进入后，直接点书架上的书名、路牌、纸条或箱子标签。','Inside a station, tap book titles, signs, task slips or chest labels.'),
    tr('拖动旋转视角，滚轮或双指缩放。准星键回到村口。','Drag to orbit. Pinch or scroll to zoom. Use the crosshair to reset.'),
    tr('按 / 搜索，按 1–6 快速前往，Esc 返回。','Press / to search, 1–6 to jump, Esc to return.'),
    tr('草稿和出图机输入只保留在当前页面。关闭或刷新前请先保存。','Drafts and press inputs stay on this page only. Save before reloading or leaving.')
]) guide.append(el('p','',line));

function fallback() {
    scene = null;
    document.body.classList.add('flat');
    status.textContent = tr('3D 暂不可用，仍可用下方物件进入各处。','3D unavailable. Select a shortcut to continue.');
    status.hidden = false;
}
function restore(village) {
    scene = village;
    document.body.classList.remove('flat');
    status.hidden = true;
    scene.visit(place);
    scene.setItems(objects);
}
async function startScene() {
    if (loadingScene) return;
    loadingScene = true;
    try {
        const {initScene} = await import(document.body.dataset.scene);
        scene = initScene({canvas:byId('landscape'),pins,panel,enter,onLoss:fallback,onRestore:restore});
        if (place) {scene.visit(place); scene.setItems(objects);}
        status.hidden = true;
    } catch { fallback(); }
}
async function startPress() {
    const message = el('p','glass wait',tr('正在装入卡带…','Inserting cartridge…'));
    workshop.replaceChildren(message);
    try {
        const {mountPress} = await import(document.body.dataset.press);
        return mountPress(workshop);
    } catch {
        loadingPress = false;
        message.textContent = tr('工具坊加载失败。','Could not load workshop.');
        message.append(button(tr('重试','Retry'),()=>{loadingPress = startPress();},'small'),link(tr('已安装工具','Installed tools'),'/market?status=installed','small'));
    }
}
function enter(key) {
    if (key === place) return;
    if (place) history.replaceState(history.state,'',`#${key}`);
    else history.pushState({world:true},'',`#${key}`);
    showPlace();
}
function goBack() {
    if (history.state?.world) return history.back();
    history.replaceState(null,'',location.pathname);
    showPlace();
}
function showPlace() {
    const requested = location.hash.slice(1);
    const key = keys.includes(requested) ? requested : '';
    if (key === place) return;
    const previous = place;
    place = key;
    closeSearch();
    document.querySelector('dialog[open]')?.close();
    document.body.dataset.place = key;
    panel.hidden = !key || key === 'tools';
    byId('village').hidden = key === 'tools';
    workshop.hidden = key !== 'tools';
    byId('searchBox').hidden = byId('exit').hidden = !!key;
    back.hidden = !key;
    byId('placeName').textContent = key ? places[key][0] : '';
    if (key) {
        byId('stationTitle').textContent = places[key][0];
        byId('viewAll').href = places[key][2];
        back.focus({preventScroll:true});
    } else if (previous) {
        dock.querySelector(`[data-key=${previous}]`).focus({preventScroll:true});
    }
    if (scene) scene.visit(key);
    else if (key !== 'tools') startScene();
    stations.show(key);
    if (key === 'tools' && !loadingPress) loadingPress = startPress();
}
back.onclick = goBack;
window.addEventListener('hashchange',showPlace);
window.addEventListener('popstate',showPlace);
window.BookStarkNativeGuards?.add(()=>!stations.dirty());
window.addEventListener('beforeunload',event=>{
    if (stations.dirty() && !window.BookStarkHost?.isLeaving) {
        event.preventDefault();
        event.returnValue = '';
    }
});

// Use the same owner-scoped index as /search. A hit opens without waiting for
// the avatar. Highlight only landmarks that actually matched this query.
const query = byId('query'), hits = byId('hits');
let timer, request;
function closeSearch() {
    clearTimeout(timer);
    request?.abort();
    for (const pin of pins.values()) pin.classList.remove('match');
    hits.hidden = true;
    hits.replaceChildren();
    query.setAttribute('aria-expanded','false');
}
function search() {
    closeSearch();
    const word = query.value.trim();
    if (!word) return;
    query.setAttribute('aria-expanded','true');
    hits.hidden = false;
    hits.textContent = tr('正在查找…','Searching…');
    const {signal} = request = new AbortController();
    timer = setTimeout(async()=>{
        const q = encodeURIComponent(word);
        try {
            const {data} = await read('/api/search?q='+q,signal);
            if (signal.aborted) return;
            hits.replaceChildren();
            function add(key, title, url) {
                pins.get(key).classList.add('match');
                const a = link('',url,'hit');
                a.append(el('small','',places[key][1]),el('span','',title),icon('arrow-up-right-from-square'));
                hits.append(a);
            }
            for (const b of (data.bookmarks || []).slice(0,3)) {
                const url = webLink(b.url);
                if (url) add('bookmarks',b.title || url.hostname,url.href);
            }
            for (const b of (data.blogs || []).slice(0,3)) add('notes',b.title,`/notes?id=${b.id}`);
            for (const b of (data.books || []).slice(0,2)) add('books',b.name,`/books/${encodeURIComponent(b.identify)}/edit`);
            for (const d of (data.documents || []).slice(0,2)) add('books',d.name,`/books/${encodeURIComponent(d.book_identify)}/edit?doc=${d.id}`);
            for (const t of (data.tasks || []).slice(0,3)) add('tasks',t.content,`/notes?tab=tasks&task_id=${t.id}`);
            if (!hits.childElementCount) hits.textContent = tr('村庄里没有匹配的物件。','No matching items in this village.');
        } catch {
            if (signal.aborted) return;
            hits.textContent = tr('查询失败，请重试。','Could not search. Please retry.');
        }
        hits.append(link(tr('查看全部搜索结果','See all results'),'/search?q='+q,'hit all'));
    },220);
}
query.addEventListener('input',search);
query.addEventListener('focus',()=>{if (hits.hidden) search();});
byId('searchForm').onsubmit = event => {
    if (!query.value.trim()) return event.preventDefault();
    const first = hits.querySelector('a');
    if (first) {event.preventDefault(); first.click();}
};
byId('searchBox').addEventListener('keydown',event=>{
    if (!['ArrowUp','ArrowDown'].includes(event.key)) return;
    const links = [query,...hits.querySelectorAll('a')];
    if (links.length === 1) return;
    event.preventDefault();
    const index = links.indexOf(document.activeElement);
    links[(index+(event.key==='ArrowUp'?-1:1)+links.length)%links.length].focus();
});
document.addEventListener('pointerdown',event=>{if (!event.target.closest('#searchBox')) closeSearch();});
document.addEventListener('keydown',event=>{
    if (event.isComposing || event.altKey || event.metaKey || event.ctrlKey || document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape') {
        if (!hits.hidden || event.target === query) {event.preventDefault(); closeSearch(); document.activeElement.blur();}
        else if (place) goBack();
        else scene?.reset();
        return;
    }
    if (event.target.closest('input,textarea,select')) return;
    if (event.key === '/' && !place) {event.preventDefault(); query.focus();}
    else if (/^[1-6]$/.test(event.key)) enter(keys[Number(event.key)-1]);
});
showPlace();
