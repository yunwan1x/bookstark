import {byId, tr, el, icon, button, read, notify} from './world-ui.js';
import {builtinHits} from './world-workshop.js';

const locale = tr('zh-CN','en-US');
const number = new Intl.NumberFormat(locale);
const compact = new Intl.NumberFormat(locale,{notation:'compact',maximumFractionDigits:1});

function control(label, action, cls, symbol) {
    const b = button('', action, cls, symbol);
    b.setAttribute('aria-label', label);
    b.title = label;
    return b;
}

function panel(title) {
    const box = el('dialog','instrument-panel');
    const close = control(tr('关闭','Close'),()=>box.close(),'round','xmark');
    box.setAttribute('aria-label',title);
    box.append(close,el('h2','',title));
    return box;
}

function clocks(root) {
    const box = panel(tr('世界时钟','World clocks'));
    const cities = [
        [tr('北京','Beijing'),'Asia/Shanghai'],
        [tr('伦敦','London'),'Europe/London'],
        [tr('纽约','New York'),'America/New_York']
    ].map(([name,timeZone],i)=>{
        const face = button('',()=>box.showModal(),'instrument dial');
        face.dataset.instrument = 'clock'+i;
        face.setAttribute('aria-haspopup','dialog');
        const area = el('span','',name);
        const sun = icon('sun');
        area.prepend(sun);
        const time = el('time');
        face.append(area,time);
        const row = el('div','clock-row'), date = el('span'), large = el('strong');
        row.append(el('b','',name),date,large);
        box.append(row);
        root.append(face);
        const hm = new Intl.DateTimeFormat(locale,{timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
        const md = new Intl.DateTimeFormat(locale,{timeZone,month:'short',day:'numeric',weekday:'short'});
        return now=>{
            const label = hm.format(now);
            const hour = Number(label.slice(0,2));
            sun.className = 'fa-solid '+(hour>=6 && hour<18?'fa-sun':'fa-moon');
            time.dateTime = now.toISOString();
            large.textContent = time.textContent = label;
            date.textContent = md.format(now);
            face.title = [name,date.textContent,label].join(' · ');
        };
    });
    root.append(box);
    return {box, tick(now){for (const update of cities) update(now);}};
}

function fountain(root, changed) {
    const box = panel(tr('访问统计','Visits'));
    const body = el('div');
    const refresh = button(tr('刷新','Refresh'),()=>load(),'small','arrows-rotate');
    box.append(body,refresh);
    const face = el('div','instrument fountain');
    face.dataset.instrument = 'stats';
    const details = button('',()=>box.showModal(),'counts');
    details.setAttribute('aria-haspopup','dialog');
    const viewsLabel = el('span'), views = el('b'), visitors = el('b');
    details.append(viewsLabel,el('span','',tr('访客','Visitors')),views,visitors);
    const toggle = button('',()=>{
        total = !total;
        draw();
    },'counter-switch');
    face.append(details,toggle);
    root.append(face,box);
    let total = false, data, pending, lastRequest = -Infinity;
    let bars = Array(7).fill(0);
    function draw() {
        viewsLabel.textContent = total ? tr('累计访问','All views') : tr('今日访问','Today');
        toggle.textContent = total ? tr('今日','Today') : tr('累计','All');
        toggle.setAttribute('aria-label',total ? tr('切换为今日访问','Show today') : tr('切换为累计访问','Show all visits'));
        const pv = total ? data?.total_views : data?.today_views;
        const uv = total ? data?.total_visitors : data?.today_visitors;
        const short = n=>n==null?'—':(n>=10000?compact:number).format(n);
        views.textContent = short(pv);
        visitors.textContent = short(uv);
        details.title = data ? [viewsLabel.textContent,number.format(pv),tr('访客','Visitors'),number.format(uv)].join(' ')
            : tr('查看访问统计','View visits');
        details.setAttribute('aria-label',details.title);
    }
    async function load() {
        if (pending) return;
        pending = new AbortController();
        const controller = pending;
        const timeout = setTimeout(()=>controller.abort(),12000);
        lastRequest = Date.now();
        refresh.disabled = true;
        if (!data) body.textContent = tr('正在读取…','Loading…');
        try {
            const response = await read('/api/world/visits',controller.signal);
            const d = response.data;
            if (!Array.isArray(d.daily_views) || d.daily_views.length !== 7 ||
                ![...d.daily_views,d.total_views,d.total_visitors,d.today_views,d.today_visitors].every(n=>Number.isSafeInteger(n)&&n>=0)) {
                throw new Error('Invalid visit data');
            }
            const peak = Math.max(1,...d.daily_views);
            bars = d.daily_views.map(n=>n/peak);
            data = d;
            const table = el('table','daily-visits');
            const heading = el('tr');
            heading.append(el('th'),el('th','',tr('访问量','Views')),el('th','',tr('访客','Visitors')));
            table.append(heading);
            for (const [name,views,visitors] of [
                [tr('今日','Today'),d.today_views,d.today_visitors],
                [tr('累计','All time'),d.total_views,d.total_visitors]
            ]) {
                const row = el('tr');
                row.append(el('th','',name),el('td','',number.format(views)),el('td','',number.format(visitors)));
                table.append(row);
            }
            const trend = el('ol','visit-trend');
            const today = Date.parse(d.today+'T00:00:00Z');
            const date = new Intl.DateTimeFormat(locale,{month:'numeric',day:'numeric',timeZone:'UTC'});
            d.daily_views.forEach((n,i)=>{
                const item = el('li');
                const jet = el('i');
                jet.style.setProperty('--height',bars[i]);
                item.append(el('span','',date.format(today-(6-i)*86400000)),jet,el('b','',number.format(n)));
                trend.append(item);
            });
            body.replaceChildren(table,el('h3','',tr('近七天访问量','Daily views')),trend);
        } catch {
            data = null;
            bars = Array(7).fill(0);
            body.textContent = tr('访问统计暂不可用，请重试。','Visit data unavailable. Please retry.');
        } finally {
            clearTimeout(timeout);
            pending = null;
            refresh.disabled = false;
            draw();
            changed();
        }
    }
    draw();
    return {box,heights:()=>bars,update(){if (Date.now()-lastRequest>=300000) load();}};
}

// The same official CNR streams and Beijing station frequencies as the built-in
// radio. Never read private tool storage or contact a station before a gesture.
const stations = [
    ['zgzs',tr('中国之声','CNR 1'),'106.1'],
    ['jjzs',tr('经济之声','CNR 2'),'96.6'],
    ['yyzs',tr('音乐之声','CNR 3'),'90.0'],
    ['wyzs',tr('文艺之声','CNR 9'),'106.6'],
    ['lnzs',tr('老年之声','CNR 10'),'104.4']
];
let hlsLoader;
function loadHls(src) {
    if (window.Hls) return Promise.resolve(window.Hls);
    if (!hlsLoader) hlsLoader = new Promise((resolve,reject)=>{
        const script = el('script');
        script.src = src || '/static/tv-preview/hls.min.js';
        script.onload = ()=>window.Hls ? resolve(window.Hls) : reject(new Error('HLS'));
        script.onerror = reject;
        document.head.append(script);
    }).catch(error=>{hlsLoader = null; throw error;});
    return hlsLoader;
}

function radio(root) {
    const face = el('div','instrument radio-van');
    face.dataset.instrument = 'radio';
    const box = panel(tr('收音机','Radio'));
    const display = button('',()=>box.showModal(),'tuner');
    display.setAttribute('aria-haspopup','dialog');
    const name = el('strong'), frequency = el('span');
    display.append(icon('wave-square'),name,frequency);
    const range = el('input');
    range.type = 'range';
    range.id = 'vanVolume';
    range.min = '0';
    range.max = '100';
    range.value = '50';
    const volume = el('label','van-volume',tr('音量','Volume'));
    volume.htmlFor = range.id;
    const level = el('b');
    volume.append(range,level);
    let drag, moved = false, volumeTimer;
    const knob = control(tr('调节音量','Adjust volume'),event=>{
        if (moved && event.detail) return;
        box.showModal();
        range.focus();
    },'knob','volume-high');
    knob.setAttribute('aria-haspopup','dialog');
    const media = el('audio');
    media.preload = 'none';
    const status = el('p');
    status.setAttribute('role','status');
    let station = 0, playing = false, generation = 0, stream, timeout;
    function keys(onVan) {
        const strip = el('div','radio-keys');
        const prev = control(tr('上一台','Previous station'),()=>choose(-1),'','backward-step');
        const toggle = control(tr('播放','Play'),()=>playing?stop():start(),'radio-play','play');
        const next = control(tr('下一台','Next station'),()=>choose(1),'','forward-step');
        strip.append(prev,toggle,next);
        if (onVan) strip.append(knob);
        return strip;
    }
    const controls = keys(true), full = keys(false);
    face.append(display,controls);
    const list = el('div','station-selection');
    const choices = stations.map(([,title,fm],i)=>{
        const b = button(title,()=>choose(i-station),'small');
        b.append(el('small','','FM '+fm));
        list.append(b);
        return b;
    });
    const [launch] = builtinHits('radio');
    launch.addEventListener('click',()=>{stop();box.close();});
    box.append(status,full,volume,list,launch);
    root.append(face,box,media);

    function update(message) {
        const [,title,mhz] = stations[station];
        name.textContent = title;
        frequency.textContent = 'FM '+mhz;
        display.title = status.textContent = title+' · '+message;
        const label = playing ? tr('停止播放','Stop') : tr('播放','Play');
        for (const strip of [controls,full]) {
            const b = strip.querySelector('.radio-play');
            b.setAttribute('aria-pressed',String(playing));
            b.setAttribute('aria-label',label);
            b.title = label;
            b.firstChild.className = 'fa-solid fa-'+(playing?'pause':'play');
        }
        face.classList.toggle('playing',playing);
        choices.forEach((b,i)=>b.setAttribute('aria-pressed',String(station===i)));
        window.dispatchEvent(new CustomEvent('world:radio',{detail:{playing,name:title}}));
    }
    function setVolume(feedback = false) {
        const value = range.valueAsNumber;
        media.volume = value/100;
        level.textContent = value+'%';
        knob.title = tr('上下拖动调节音量 · ','Drag up or down for volume · ')+level.textContent;
        knob.firstChild.className = 'fa-solid fa-volume-'+(value===0?'xmark':value<50?'low':'high');
        knob.style.setProperty('--turn',(value*2.7-135)+'deg');
        if (feedback) {
            clearTimeout(volumeTimer);
            frequency.textContent = tr('音量 ','Vol ')+level.textContent;
            volumeTimer = setTimeout(()=>frequency.textContent='FM '+stations[station][2],1100);
        }
    }
    range.oninput = ()=>setVolume();
    knob.onpointerdown = event=>{
        if (!event.isPrimary || event.button!==0) return;
        moved = false;
        drag = {id:event.pointerId,y:event.clientY,start:range.valueAsNumber};
        knob.setPointerCapture(drag.id);
    };
    knob.onpointermove = event=>{
        if (drag?.id!==event.pointerId) return;
        const delta = Math.round(drag.y-event.clientY);
        if (!moved && Math.abs(delta)<5) return;
        moved = true;
        range.valueAsNumber = drag.start+delta;
        setVolume(true);
    };
    knob.onlostpointercapture = ()=>drag=null;
    knob.addEventListener('wheel',e=>{
        if (e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        range.valueAsNumber += Math.sign(-e.deltaY)*5;
        setVolume(true);
    },{passive:false});
    setVolume();
    update(tr('点按播放','Press play'));

    function stop(message = tr('已停止','Stopped')) {
        generation++;
        clearTimeout(timeout);
        media.onplaying = media.onerror = media.onended = media.onwaiting = null;
        stream?.destroy();
        stream = null;
        media.pause();
        media.removeAttribute('src');
        media.load();
        playing = false;
        update(message);
    }
    function choose(delta) {
        if (playing) stop();
        station = (station+delta+stations.length)%stations.length;
        start();
    }
    async function start() {
        const id = ++generation;
        playing = true;
        const src = 'https://satellitepull.cnr.cn/live/wx'+stations[station][0]+'/playlist.m3u8';
        function fail() {
            if (id!==generation) return;
            const message = tr('无法播放，请换台或重试。','Unable to play. Retry or change station.');
            stop(message);
            if (!box.open) notify(message);
        }
        function wait() {
            if (id!==generation) return;
            clearTimeout(timeout);
            timeout = setTimeout(fail,15000);
            update(tr('正在连接…','Connecting…'));
        }
        wait();
        media.onwaiting = wait;
        media.onplaying = ()=>{
            if (id!==generation) return;
            clearTimeout(timeout);
            update(tr('正在播放','On air'));
        };
        media.onerror = media.onended = fail;
        try {
            // Chromium may report "maybe" for native HLS even on builds
            // without a working demuxer. Match the public player's MSE path.
            const native = media.canPlayType('application/vnd.apple.mpegurl');
            const Hls = (window.MediaSource || window.ManagedMediaSource || !native)
                ? await loadHls(root.dataset.hlsSrc) : null;
            if (id!==generation) return;
            if (!Hls?.isSupported()) {
                if (!native) return fail();
                media.src = src;
                await media.play();
                return;
            }
            const hls = stream = new Hls({lowLatencyMode:false,maxBufferLength:20,backBufferLength:15});
            let recovered = false;
            hls.on(Hls.Events.MANIFEST_PARSED,()=>{
                if (id===generation) media.play().catch(fail);
            });
            hls.on(Hls.Events.ERROR,(_,error)=>{
                if (id!==generation || !error.fatal) return;
                if (error.type===Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
                    recovered = true;
                    hls.recoverMediaError();
                } else fail();
            });
            hls.loadSource(src);
            hls.attachMedia(media);
        } catch {fail();}
    }
    window.addEventListener('pagehide',()=>{if (playing) stop();});
    return {box,pause:()=>{if (playing) stop();}};
}

export function createInstruments() {
    const root = byId('instruments');
    const clock = clocks(root);
    const stats = fountain(root,()=>api.onHeightsChange?.());
    const van = radio(root);
    const panels = {stats:stats.box,radio:van.box,clocks:clock.box};
    const faces = new Map([...root.querySelectorAll('[data-instrument]')].map(node=>[node.dataset.instrument,node]));
    let home = false, flat = false, timer;
    function tick() {
        clearTimeout(timer);
        if (!home || document.hidden) return;
        const now = new Date();
        clock.tick(now);
        stats.update();
        timer = setTimeout(tick,60050-now.getTime()%60000);
    }
    document.addEventListener('visibilitychange',tick);
    window.addEventListener('pageshow',tick);
    window.addEventListener('pagehide',()=>clearTimeout(timer));
    const api = {
        heights: stats.heights,
        pause: van.pause,
        enter(key) {
            const box = panels[key.startsWith('clock')?'clocks':key];
            if (home && box && !box.open) box.showModal();
        },
        show(visible,fallback) {
            home = visible;
            flat = fallback;
            root.hidden = !visible;
            root.classList.toggle('simple',flat);
            if (!home) for (const box of Object.values(panels)) box.close();
            if (flat) for (const face of faces.values()) face.hidden = false;
            tick();
        },
        // All coordinates are client pixels projected from the physical face.
        // Hide the face when the corresponding model turns away from the camera.
        project(key,x,y,width,height,visible=true,angle=0) {
            const face = faces.get(key);
            if (!face || flat) return;
            const hidden = !visible || width<28 || height<16;
            if (face.hidden!==hidden) face.hidden = hidden;
            if (hidden) return;
            // Keep text and touch targets legible at the steeper portrait
            // camera angle without enlarging the full-size desktop controls.
            if (width<160 && key==='radio') height = Math.max(height,width*.52);
            if (width<160 && key==='stats') height = Math.max(height,width*.36);
            const style = face.style;
            style.width = width+'px';
            style.height = height+'px';
            style.transform = 'translate('+x+'px,'+y+'px) translate(-50%,-50%) rotate('+angle+'rad)';
        }
    };
    for (const face of faces.values()) face.hidden = true;
    return api;
}
