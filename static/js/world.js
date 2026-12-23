import {createCourier} from './world-courier.js';
import {createStudy,shelves,personalShelves,hallShelves,desks} from './world-study.js';
import {createInstruments} from './world-instruments.js';
import {byId, tr, el, icon, button, link, read, webLink, isStandalone} from './world-ui.js';
import {mountWorkshop, builtinHits} from './world-workshop.js';

const places = {
    books: [tr('图书馆','Library'), tr('书籍','Books'), '/books'],
    articles: [tr('文章架','Newspaper rack'),tr('文章','Articles'),'/notes?tab=articles'],
    bookmarks: [tr('书签路牌','Signpost'),tr('书签','Links'),'/bookmarks'],
    notes: [tr('笔记本','Notebook'),tr('笔记','Notes'),'/notes'],
    tasks: [tr('任务板','Task board'),tr('任务','Tasks'),'/notes?tab=tasks'],
    files: [tr('文件仓库','File vault'),tr('文件','Files'),'/webdav'],
    tools: [tr('工具坊','Workshop'),tr('工具','Tools'),'/market'],
    topics: [tr('专题案卷','Topics'),tr('专题','Topics'),'/topics'],
    labels: [tr('标签索引','Labels'),tr('标签','Labels'),'/labels'],
    home: [tr('书房概览','Overview'),tr('书房概览','Overview'),'/home'],
    search: [tr('全文搜索','Search'),tr('全文搜索','Search'),'/search'],
    images: [tr('图库管理','Images'),tr('图库管理','Images'),'/images'],
    trash: [tr('回收站','Trash'),tr('回收站','Trash'),'/trash'],
    profile: [tr('个人设置','Settings'),tr('个人设置','Settings'),'/profile'],
    'admin-system': [tr('市政厅 · 系统管理','System Admin'),tr('系统管理','System'),'/admin/system'],
    'admin-dashboard': [tr('市政厅 · 数据看板','Analytics'),tr('数据看板','Dashboard'),'/admin/dashboard'],
    'admin-market': [tr('市政厅 · 工具市场管理','Market Admin'),tr('工具市场管理','Market'),'/admin/tool-market']
};
// Preserve the original 1–6 keyboard shortcuts and the six-column icon atlas.
const keys = ['books','bookmarks','notes','tasks','files','tools','articles'];
const isAdmin = document.body.dataset.roomAdmin === 'true';
const destinations=[...Object.keys(places).filter(k => isAdmin || !hallShelves.includes(k)),'study'];
if(byId('courier'))destinations.push('ai');
places.study=[tr('湖畔书房','Lakeside study'),tr('书房','Study')];
places.ai=[tr('✦ AI 助手','✦ AI assistant'),tr('✦ AI 助手','✦ AI')];
const pins = new Map(), dock = byId('dock');
const workshop = byId('workshop'), status = byId('sceneStatus');
const camera = byId('camera'), back = byId('back'), guide = byId('guide');
const account = byId('worldAccount');
document.addEventListener('pointerdown', event => {
    if (!account.contains(event.target)) account.open = false;
});
document.addEventListener('focusin', event => {
    if (!account.contains(event.target)) account.open = false;
});
account.addEventListener('click', event => {
    const a = event.target.closest('a');
    if (!a) return;
    account.open = false;
    const href = a.getAttribute('href') || '';
    if (['#topics','#labels','#home','#search','#images','#trash','#profile','#admin-system','#admin-dashboard','#admin-market'].includes(href)) {
        event.preventDefault();
        enter(href.slice(1));
    }
});
if (isStandalone()) {
    for (const node of [byId('viewAll'), byId('searchForm')]) {
        node?.removeAttribute('target');
        node?.removeAttribute('rel');
    }
}
let scene, place, loadingScene;
const instruments=createInstruments();
const study=createStudy(places,enter,goBack,expandSearch);
for (const [key,entry] of Object.entries(places)) {
    const index=keys.indexOf(key);
    const [name,short] = entry;
    if (!['topics','labels',...personalShelves,...hallShelves].includes(key)) {
        const pin = button(['study','bookmarks'].includes(key)?short:name,()=>enter(key),'pin');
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
        if (index>=0) dock.append(shortcut);
        else {
            shortcut.title=name;
            shortcut.replaceChildren(document.createTextNode(short));
            if (key==='ai') {
                for (const target of [pin,shortcut]) target.append(el('span','mailDot'));
            }
            byId('extraPlaces').append(shortcut);
        }
        for (const b of [pin,shortcut]) {
            b.onpointerenter = () => scene?.highlight(key);
            b.onpointerleave = () => scene?.highlight('');
            b.onfocus = () => scene?.highlight(key);
            b.onblur = () => scene?.highlight('');
        }
    }
}
places.plaza=[tr('广场','Plaza')];
destinations.push('plaza');
for(const [key,name] of [['plaza',places.plaza[0]],['topics',tr('专题','Topics')]]) {
    const pin=button(name,()=>enter(key),'pin wayfinding');
    pin.dataset.waypoint=key;
    pin.hidden=true;
    pin.onpointerenter = () => scene?.highlight(key);
    pin.onpointerleave = () => scene?.highlight('');
    pin.onfocus = () => scene?.highlight(key);
    pin.onblur = () => scene?.highlight('');
    byId('village').append(pin);
    pins.set(key,pin);
}
const cameraToggle = button('',()=>{
    cameraToggle.setAttribute('aria-expanded',String(camera.classList.toggle('expanded')));
},'round','camera');
cameraToggle.id='cameraToggle';
cameraToggle.setAttribute('aria-expanded','false');
cameraToggle.setAttribute('aria-label',tr('视角控制','Camera controls'));
camera.append(cameraToggle);
function foldCamera(){
    camera.classList.remove('expanded');
    cameraToggle.setAttribute('aria-expanded','false');
}
document.addEventListener('pointerdown',event=>{
    if(!camera.contains(event.target))foldCamera();
});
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
    tr('点图书馆二楼的「书房」上楼，也可以从广场直接打开四个物件。','Use the Study window upstairs or open a desk directly from the square.'),
    tr('小鸟是 AI 助手。点车上的按键听广播，点灯笼看世界时间，点喷泉看访问趋势。','Tap the bird for AI, the van for radio, the lanterns for time, and the fountain for traffic.'),
    tr('拖动旋转视角，滚轮或双指缩放。准星键回到村口。','Drag to orbit. Pinch or scroll to zoom. Use the crosshair to reset.'),
    tr('点花门上的「广场」走进集市，点击返回村庄或按 Esc 退出。','Select Plaza on the arch to visit the market. Return with Village or Esc.'),
    tr('按 / 搜索，按 1–7 快速前往，Esc 返回。','Press / to search, 1–7 to jump, Esc to return.'),
    tr('点工具坊桌上的物件打开内置工具。抽屉里可以查找更多已安装工具。','Choose an object in the workshop or open the drawer to browse installed tools.'),
    tr('请在离开前确认笔记已经保存。','Check your notes are saved before leaving.')
]) guide.append(el('p','',line));

const radioPause=button('',()=>instruments.pause(),'round','pause');
radioPause.hidden=true;
radioPause.id='stopListening';
byId('bar').insertBefore(radioPause,back);
window.addEventListener('world:radio',({detail})=>{
    radioPause.hidden=!detail.playing;
    radioPause.title=tr('暂停广播 ','Pause radio ')+detail.name;
    radioPause.setAttribute('aria-label',radioPause.title);
});
const courier=byId('courier') && createCourier({
    back:goBack,
    pause:()=>instruments.pause(),
    mail(state) {
        for (const target of [pins.get('ai'),document.querySelector('[data-key=ai]')]) {
            if(state)target.dataset.mail=state;
            else delete target.dataset.mail;
            const label=places.ai[0]+(state==='unread'?tr(' · 有新回信',' · New reply'):state?tr(' · 处理中',' · Working'):'');
            target.setAttribute('aria-label',label);
            target.title=label;
        }
    }
});
function fallback() {
    scene = null;
    document.body.classList.add('flat');
    byId('extraPlaces').hidden=false;
    instruments.show(!place,true);
    status.textContent = tr('3D 暂不可用，仍可用下方物件进入各处。','3D unavailable. Select a shortcut to continue.');
    status.hidden = false;
}
function restore(village) {
    scene = village;
    document.body.classList.remove('flat');
    byId('extraPlaces').hidden=true;
    instruments.show(!place,false);
    status.hidden = true;
    scene.visit(place);
}
async function startScene() {
    if (loadingScene) return;
    loadingScene = true;
    try {
        const {initScene} = await import(document.body.dataset.scene);
        scene = initScene({canvas:byId('landscape'),pins,enter,instruments,onLoss:fallback,onRestore:restore});
        if (place) scene.visit(place);
        status.hidden = true;
    } catch (error) { console.warn('Village',error); fallback(); }
}
function enter(key,detail) {
    if(key==='hall' && isAdmin){enter('admin-system');return;}
    if(key==='ai'&&!courier){
        const hint=byId('aiDisabled');
        if(!hint.open)hint.showModal();
        return;
    }
    if(!destinations.includes(key))return instruments.enter(key);
    if(key===place && !detail)return;
    const fromStudy=desks.includes(key) && (place==='study' || history.state?.study);
    // The room is an optional intermediate stop. Switching tabs in a workspace
    // replaces the current entry so Back never walks through the entire dock.
    const op=(!place || (place==='study' && fromStudy))?'pushState':'replaceState';
    history[op]({world:true,study:!!fromStudy},'','#'+key);
    showPlace(detail);
}
function goBack() {
    if(history.state?.world)return history.back();
    history.replaceState(null,'',location.pathname);
    showPlace();
}
function showPlace(detail) {
    const requested=location.hash.slice(1);
    const key=destinations.includes(requested)?requested:'';
    if(key===place && !detail)return;
    const previous=place;
    place=key;
    account.open=false;
    account.hidden=!!key && !['plaza','study'].includes(key);
    foldCamera();
    collapseSearch();
    document.querySelector('dialog[open]')?.close();
    const workspace=desks.includes(key),inside=key==='study';
    document.body.dataset.place=key;
    document.body.classList.toggle('at-desk',workspace);
    byId('village').hidden=key==='tools';
    byId('village').inert=inside||workspace||key==='ai';
    byId('bar').hidden=key==='ai';
    workshop.hidden=key!=='tools';
    byId('searchBox').hidden=!!key&&!inside;
    byId('exit').hidden=!!key;
    back.hidden=!key;
    back.childNodes[1].textContent=workspace&&history.state?.study ? tr('返回书房','Study') : tr('返回村庄','Village');
    byId('placeName').textContent=key&&!inside?places[key][0]:'';
    if(key){
        if(places[key][2])byId('viewAll').href=places[key][2];
        if(key!=='ai')back.focus({preventScroll:true});
    }else if(previous){
        const target=previous==='ai'&&!document.body.classList.contains('flat')?pins.get('ai'):document.querySelector(`[data-key="${previous}"]`);
        target?.focus({preventScroll:true});
    }
    instruments.show(!key,document.body.classList.contains('flat'));
    if(scene)scene.visit(key);
    else if(key!=='tools' && key!=='ai')startScene();
    study.show(key,detail,inside&&!previous&&!!scene);
    courier?.show(key==='ai',!previous&&!!scene);
    if(key==='tools'&&!workshop.querySelector('.workbench'))mountWorkshop(workshop);
}
back.onclick=goBack;
window.addEventListener('hashchange',()=>showPlace());
window.addEventListener('popstate',()=>showPlace());
window.BookStarkNativeGuards?.add(()=>!study.dirty());
window.addEventListener('beforeunload',event=>{
    if (study.dirty() && !window.BookStarkHost?.isLeaving) {
        event.preventDefault();
        event.returnValue = '';
    }
});

// Use the same owner-scoped index as /search. A hit opens without waiting for
// the avatar. Highlight only landmarks that actually matched this query.
const query = byId('query'), hits = byId('hits');
let timer, request;
const searchBox=byId('searchBox'), searchOpen=byId('searchOpen');
function expandSearch(){
    searchBox.hidden=false;
    searchBox.classList.add('expanded');
    searchOpen.setAttribute('aria-expanded','true');
    query.focus({preventScroll:true});
}
function collapseSearch(){
    if(document.activeElement===query)query.blur();
    searchBox.classList.remove('expanded');
    searchOpen.setAttribute('aria-expanded','false');
    closeSearch();
}
searchOpen.onclick=expandSearch;
byId('searchClose').onclick=()=>{collapseSearch();searchOpen.focus({preventScroll:true});};

function closeSearch() {
    clearTimeout(timer);
    request?.abort();
    for (const pin of pins.values()) pin.classList.remove('match');
    scene?.setMatches([]);
    hits.hidden = true;
    hits.replaceChildren();
    query.setAttribute('aria-expanded','false');
    if(desks.includes(place) && document.activeElement!==query)byId('searchBox').hidden=true;
}
function search() {
    closeSearch();
    const word = query.value.trim();
    if (!word) return;
    query.setAttribute('aria-expanded','true');
    hits.hidden = false;
    const builtins = builtinHits(word);
    const matchedKeys = new Set();
    if (builtins.length) { pins.get('tools').classList.add('match'); matchedKeys.add('tools'); scene?.setMatches(matchedKeys); }
    const pending = el('span','hit',tr('正在查找…','Searching…'));
    hits.replaceChildren(...builtins,pending);
    const {signal} = request = new AbortController();
    timer = setTimeout(async()=>{
        const q = encodeURIComponent(word);
        try {
            const {data} = await read('/api/search?q='+q,signal);
            if (signal.aborted) return;
            pending.remove();
            function add(key, title, url, id) {
                pins.get(key)?.classList.add('match');
                matchedKeys.add(key);
                const a = link('',url,'hit');
                a.append(el('small','',places[key][1]),el('span','',title),icon('arrow-up-right-from-square'));
                if(id)a.onclick=event=>{
                    if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
                    event.preventDefault();
                    enter(key,{id});
                };
                hits.append(a);
            }
            for (const b of (data.bookmarks || []).slice(0,3)) {
                const url = webLink(b.url);
                if (url) add('bookmarks',b.title || url.hostname,url.href);
            }
            for (const b of (data.blogs || []).slice(0,3)) add(b.blog_type==='note'?'notes':'articles',b.title||b.snippet,`/notes?id=${b.id}`,b.id);
            for (const b of (data.books || []).slice(0,2)) add('books',b.name,`/books/${encodeURIComponent(b.identify)}/edit`);
            for (const d of (data.documents || []).slice(0,2)) add('books',d.name,`/books/${encodeURIComponent(d.book_identify)}/edit?doc=${d.id}`);
            for (const t of (data.tasks || []).slice(0,3)) add('tasks',t.content,`/notes?tab=tasks&task_id=${t.id}`,t.id);
            for (const t of (data.topics||[]).slice(0,3)) {
                pins.get('topics')?.classList.add('match');
                matchedKeys.add('topics');
                const topic = el('a','hit',tr('专题 · ','Topic · ')+t.title);
                topic.href = '#topics';
                topic.onclick = event => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    event.preventDefault();
                    enter('topics', { id: t.id });
                };
                hits.append(topic);
            }
            scene?.setMatches(matchedKeys);
            if (!hits.childElementCount) hits.textContent = tr('村庄里没有匹配的物件。','No matching items in this village.');
        } catch {
            if (signal.aborted) return;
            pending.textContent = tr('查询失败，请重试。','Could not search. Please retry.');
        }
        const all = el('a','hit all',tr('查看全部搜索结果','See all results'));
        all.href = '#search';
        all.onclick = event => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            collapseSearch();
            enter('search', { q: word });
        };
        hits.append(all);
    },220);
}
query.addEventListener('input',search);
query.addEventListener('focus',()=>{if (hits.hidden) search();});
byId('searchForm').onsubmit = event => {
    event.preventDefault();
    const word = query.value.trim();
    if (!word) return;
    // Submitting a search must not provision a tool on a partial match.
    const first = hits.querySelector('a:not(.all)');
    if (first) { first.click(); return; }
    collapseSearch();
    enter('search', { q: word });
};
byId('searchBox').addEventListener('keydown',event=>{
    if (!['ArrowUp','ArrowDown'].includes(event.key)) return;
    const links = [query,...hits.querySelectorAll('a,button')];
    if (links.length === 1) return;
    event.preventDefault();
    const index = links.indexOf(document.activeElement);
    links[(index+(event.key==='ArrowUp'?-1:1)+links.length)%links.length].focus();
});
document.addEventListener('pointerdown',event=>{if (!event.target.closest('#searchBox')) collapseSearch();});
document.addEventListener('keydown',event=>{
    if (place==='ai' || event.isComposing || event.altKey || event.metaKey || event.ctrlKey || document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape') {
        if(account.open){account.open=false;account.querySelector('summary').focus();}
        else if(camera.classList.contains('expanded')){foldCamera();cameraToggle.focus();}
        else if (!hits.hidden || event.target === query || searchBox.classList.contains('expanded')) {event.preventDefault(); document.activeElement.blur(); collapseSearch();}
        else if (place && !study.escape()) goBack();
        else scene?.reset();
        return;
    }
    if (event.target.closest('input,textarea,select')) return;
    if (event.key === '/' && (!place || place==='study' || desks.includes(place))) {event.preventDefault(); expandSearch();}
    else if (/^[1-7]$/.test(event.key)) enter(keys[Number(event.key)-1]);
});
// A result from the full search or personal desk can target an existing record.
// Consume the one-time parameter so changing shelves cannot reopen it elsewhere.
const arrival = new URL(location.href);
const record = arrival.searchParams.get('item');
const searchQ = arrival.searchParams.get('q');
let initial;
if (record && /^\d+$/.test(record) && ['#notes','#articles','#tasks','#topics','#labels'].includes(arrival.hash)) {
    initial = {id:Number(record)};
    arrival.searchParams.delete('item');
    history.replaceState(history.state,'',arrival);
} else if (searchQ && arrival.hash === '#search') {
    initial = {q: searchQ};
    arrival.searchParams.delete('q');
    history.replaceState(history.state,'',arrival);
}
showPlace(initial);
