import {el, icon, tr, button, link, read, notify} from './world-ui.js';
import {cartridges} from './world-cartridges.js';

function cartridge(tool, action) {
    const b = button('',action,'cartridge');
    b.style.setProperty('--shell',tool.shell);
    b.dataset.cartridge = tool.id;
    b.title = tool.name;
    const label = el('span','badge');
    label.append(icon(tool.icon),el('span','',tool.name));
    b.append(label);
    return b;
}

// L1: use only summary metadata. No tool markup, storage or permission prompts
// are loaded into the village. ToolRuntimePage resolves the signed-in instance.
function makeDrawer(root, insert) {
    const dialog = el('dialog','drawer');
    dialog.setAttribute('aria-label',tr('卡带抽屉','Cartridge drawer'));
    const close = button('×',()=>dialog.close(),'round');
    close.setAttribute('aria-label',tr('关闭','Close'));
    const search = el('input');
    search.type = 'search';
    search.placeholder = tr('查找卡带…','Find a cartridge…');
    search.setAttribute('aria-label',search.placeholder);
    const local = el('div','tapes');
    const rooms = el('section','rooms');
    const roomCards = el('div','room-cards');
    rooms.hidden = true;
    rooms.append(el('h3','',tr('已安装 · 3D 房间','Installed · 3D rooms')),roomCards);
    const installed = el('div','tapes');
    const shop = link(tr('工具市场','Tool market'),'/market','small');
    shop.append(icon('arrow-up-right-from-square'));
    dialog.append(close,el('h2','',tr('卡带抽屉','Cartridge drawer')),search,rooms,
        el('h3','',tr('出图机 · 内置','Press · Built in')),local,
        el('h3','',tr('已安装 · 原工具窗口','Installed · Original window')),installed,shop);
    root.append(dialog);
    for (const tool of cartridges) local.append(cartridge(tool,()=>{dialog.close(); insert(tool);}));
    let items = [], request;
    function filter() {
        const q = search.value.trim().toLowerCase();
        for (const tape of local.children) tape.hidden = !tape.title.toLowerCase().includes(q);
        if (installed.getAttribute('aria-busy') === 'true' || !items) return;
        installed.replaceChildren();
        roomCards.replaceChildren();
        for (const row of items) {
            if (!Number.isSafeInteger(row.id) || !row.id || !row.title.toLowerCase().includes(q)) continue;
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
            // The artwork only indicates a declared appearance. Keep the real
            // title, author and ID visible, even when several tools share it.
            const card = link('',a.href+'?view=voxel','room-card');
            card.dataset.room = room;
            const artwork = el('span','room-art');
            if (!['vault','tv','terminal'].includes(room)) artwork.append(icon('cube'));
            card.append(artwork, el('strong','',row.title),
                el('small','',[row.author,'#'+row.id].filter(Boolean).join(' · ')));
            roomCards.append(card);
        }
        rooms.hidden = !roomCards.childElementCount;
        if (!installed.childElementCount) installed.textContent = q?tr('没有匹配的已安装工具','No installed matches'):tr('还没装过工具，去市场挑一张。','No installed tools yet. Visit the market.');
    }
    async function load() {
        request?.abort();
        request = new AbortController();
        const {signal} = request;
        rooms.hidden = true;
        installed.setAttribute('aria-busy','true');
        installed.textContent = tr('正在取出卡带…','Loading cartridges…');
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
        search.value = '';
        load();
        filter();
        dialog.showModal();
        search.focus();
    };
}

async function loadImage(file) {
    if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 20*1024*1024) {
        throw new Error(tr('请选择 20 MB 以内的 PNG、JPEG 或 WebP。','Use PNG, JPEG or WebP up to 20 MB.'));
    }
    const img = new Image();
    img.src = URL.createObjectURL(file);
    try {
        await img.decode();
        const canvas = el('canvas');
        const ratio = Math.min(1,1500/Math.max(img.width,img.height));
        canvas.width = Math.max(1,img.width*ratio);
        canvas.height = Math.max(1,img.height*ratio);
        canvas.getContext('2d',{willReadFrequently:true}).drawImage(img,0,0,canvas.width,canvas.height);
        return canvas;
    } catch {
        throw new Error(tr('无法读取这张图片。','Unreadable image.'));
    } finally {
        URL.revokeObjectURL(img.src);
    }
}
async function download(canvas,name) {
    const blob = await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if (!blob) throw new Error('PNG');
    if (window.BookStarkHost?.available) return window.BookStarkHost.saveBlob(blob,name);
    const a = el('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

export function mountPress(root) {
    const machine = el('div','machine');
    const slot = el('div','slot');
    const left = el('div','monitor');
    const canvas = el('canvas','proof');
    // Photo keying and PNG export read these pixels. Request a CPU-backed
    // context on first use so readbacks don't queue behind the WebGL village.
    canvas.getContext('2d',{willReadFrequently:true});
    canvas.setAttribute('role','img');
    const input = el('div','source');
    const details = el('div','metrics');
    const controls = el('div','keys');
    const variants = el('div','variants');
    const colors = el('div','colors');
    const print = button(tr('导出 PNG','Export PNG'),eject,'print','download');
    const paper = el('canvas','paper');
    paper.hidden = true;
    paper.setAttribute('aria-hidden','true');
    const error = el('p','print-error');
    error.setAttribute('role','status');
    const rack = el('div','rack');
    const openDrawer = makeDrawer(root,insert);
    const drawer = button(tr('全部卡带','All tools'),openDrawer,'drawer-btn','box-open');
    drawer.setAttribute('aria-haspopup','dialog');
    left.append(canvas,error,input,details);
    controls.append(variants,colors,print);
    machine.append(slot,left,controls,paper);
    root.querySelector('.wait')?.remove();
    root.append(machine,rack,drawer);
    const states = new Map();
    let current, state, rendering, generation = 0, exporting = false;
    for (const tool of cartridges) {
        states.set(tool.id,{value:tool.initial,variant:0,color:tool.colors[0][0]});
        const tape = cartridge(tool,()=>insert(tool));
        tape.draggable = true;
        tape.ondragstart = event=>event.dataTransfer.setData('application/x-bookstark-tape',tool.id);
        rack.append(tape);
    }
    slot.ondragover = event=>event.preventDefault();
    slot.ondrop = event=>{
        event.preventDefault();
        const tool = cartridges.find(t=>t.id === event.dataTransfer.getData('application/x-bookstark-tape'));
        if (tool) insert(tool);
    };
    function showError(message) {
        error.textContent = message;
        error.hidden = false;
        canvas.hidden = true;
        details.textContent = '';
        print.disabled = true;
    }
    function render() {
        generation++;
        clearTimeout(rendering);
        paper.hidden = true;
        for (const [i,b] of [...variants.children].entries()) b.setAttribute('aria-pressed',i === state.variant);
        for (const b of colors.children) b.setAttribute('aria-pressed',b.dataset.color === state.color);
        if (state.busy) return showError(tr('正在读取照片…','Loading photo…'));
        if (typeof state.value === 'string' && !state.value.trim()) return showError(current.hint);
        try {
            current.draw(canvas,state);
            canvas.hidden = false;
            error.hidden = true;
            print.disabled = exporting;
            const hint = current.input !== 'image' ? '' : !state.value ? tr('示例 · ','Demo · ') : tr('适合纯色背景 · ','Solid backgrounds · ');
            details.textContent = `${hint}${canvas.width} × ${canvas.height}`;
        } catch (e) {
            showError(e.message || tr('请检查输入内容。','Check your input.'));
        }
    }
    function insert(tool) {
        current = tool;
        state = states.get(tool.id);
        machine.dataset.tool = tool.id;
        canvas.setAttribute('aria-label',tool.name + tr('预览',' preview'));
        const loaded = cartridge(tool,openDrawer);
        loaded.setAttribute('aria-label',tool.name+tr('，点击换卡',', change cartridge'));
        loaded.setAttribute('aria-haspopup','dialog');
        slot.replaceChildren(loaded);
        for (const tape of rack.children) tape.setAttribute('aria-pressed',tape.dataset.cartridge === tool.id);
        const field = el(tool.input === 'textarea'?'textarea':'input');
        field.setAttribute('aria-label',tool.hint);
        if (tool.input === 'image') {
            field.type = 'file';
            field.accept = 'image/png,image/jpeg,image/webp';
            field.hidden = true;
            const choose = button(tool.hint,()=>field.click(),'key','image');
            choose.title = tr('本地处理，适合纯色背景。','Local processing for solid backgrounds.');
            const photo = state;
            choose.disabled = !!photo.busy;
            field.onchange = async()=>{
                const file = field.files[0];
                if (!file) return;
                photo.busy = choose.disabled = true;
                render();
                try {photo.value = await loadImage(file);}
                catch (e) {notify(e.message);}
                finally {
                    photo.busy = false;
                    field.value = '';
                    if (state === photo) {
                        input.querySelector('button').disabled = false;
                        render();
                    }
                }
            };
            input.replaceChildren(choose,field);
        } else {
            field.placeholder = tool.hint;
            field.value = state.value;
            field.maxLength = tool.input === 'textarea'?180:1024;
            field.oninput = ()=>{
                generation++;
                state.value = field.value;
                print.disabled = true;
                paper.hidden = true;
                clearTimeout(rendering);
                rendering = setTimeout(render,90);
            };
            input.replaceChildren(field);
        }
        variants.replaceChildren(...tool.variants.map((label,index)=>button(label,()=>{
            state.variant = index;
            render();
        },'key')));
        colors.replaceChildren(...tool.colors.map(([value,label])=>{
            const key = button('',()=>{state.color = value; render();},'swatch',value==='original'?'image':'check');
            key.title = label;
            key.setAttribute('aria-label',label);
            key.dataset.color = value;
            key.style.setProperty('--ink',value==='original'?'#ffe9c0':value);
            return key;
        }));
        render();
    }
    async function eject() {
        if (print.disabled || exporting) return;
        exporting = print.disabled = true;
        const rendered = generation;
        paper.hidden = true;
        const ctx = paper.getContext('2d');
        paper.width = 840;
        paper.height = 290;
        const w = 242*canvas.width/canvas.height;
        for (let i=0; i<3; i++) ctx.drawImage(canvas,140+280*i-w/2,24,w,242);
        try {
            await download(canvas,`BookStark-${current.id}.png`);
            if (generation === rendered) paper.hidden = false;
        } catch {notify(tr('导出失败，请重试。','Export failed. Try again.'));}
        finally {exporting = false; print.disabled = !error.hidden;}
    }
    insert(cartridges[0]);
    return openDrawer;
}
