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

// The <time> element still carries the localized text for assistive technology.
function drawDigits(canvas,label) {
    const ctx=canvas.getContext('2d');
    const segments=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
    const strokes=[[3,2,17,2],[19,4,19,15],[19,19,19,30],[3,32,17,32],
        [1,19,1,30],[1,4,1,15],[3,17,17,17]];
    ctx.setTransform(3,0,0,3,0,0);
    ctx.clearRect(0,0,116,36);
    ctx.translate(6,1);
    ctx.transform(1,0,-.13,1,0,0);
    ctx.strokeStyle=ctx.fillStyle='#ffd575';
    ctx.lineWidth=3;
    ctx.lineCap='round';
    for(const digit of label){
        if(digit===':'){
            for(const y of [10,21]) ctx.fillRect(0,y,4,4);
            ctx.translate(11,0);
            continue;
        }
        for(const key of segments[Number(digit)] || ''){
            const [x,y,u,v]=strokes[key.charCodeAt(0)-97];
            ctx.beginPath();
            ctx.moveTo(x,y);
            ctx.lineTo(u,v);
            ctx.stroke();
        }
        ctx.translate(26,0);
    }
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
        const digits=el('canvas','digits');
        digits.width=348;
        digits.height=108;
        digits.setAttribute('aria-hidden','true');
        face.append(area,time,digits);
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
            if(time.textContent!==label) drawDigits(digits,label);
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

// Default official CNR streams available immediately before radio-sources.js is loaded.
const defaultStations = [
    ['zgzs',tr('CNR 中国之声','CNR 1'),'106.1',tr('新闻综合 · 央广官方','News · CNR'),'CNR-1'],
    ['jjzs',tr('CNR 经济之声','CNR 2'),'96.6',tr('财经资讯 · 央广官方','Finance · CNR'),'CNR-2'],
    ['yyzs',tr('CNR 音乐之声','CNR 3'),'90.0',tr('华语流行 · 央广官方','Pop Music · CNR'),'CNR-3'],
    ['wyzs',tr('CNR 文艺之声','CNR 9'),'106.6',tr('戏曲相声 · 央广官方','Arts · CNR'),'CNR-9'],
    ['lnzs',tr('CNR 老年之声','CNR 10'),'104.4',tr('养生评书 · 央广官方','Talk · CNR'),'CNR-10']
].map(([slug,name,freq,subtitle,badge])=>({
    id:'cnr:'+slug, source:'chinese', name, subtitle, badge, freq,
    country:tr('中国','China'), genre:subtitle.split(' · ')[0], codec:'HLS', hls:true, bitrate:128,
    streams:['https://satellitepull.cnr.cn/live/wx'+slug+'/playlist.m3u8']
}));

let hlsLoader, sourcesLoader;
function loadScript(src, check) {
    if (check()) return Promise.resolve(check());
    return new Promise((resolve,reject)=>{
        const script = el('script');
        script.src = src;
        script.onload = ()=>{ const v = check(); v ? resolve(v) : reject(new Error('Script load failed')); };
        script.onerror = reject;
        document.head.append(script);
    });
}
function loadHls(src) {
    if (window.Hls) return Promise.resolve(window.Hls);
    if (!hlsLoader) hlsLoader = loadScript(src || '/static/tv-preview/hls.min.js',()=>window.Hls)
        .catch(error=>{hlsLoader = null; throw error;});
    return hlsLoader;
}
function loadRadioSources(src) {
    if (window.RadioSources) return Promise.resolve(window.RadioSources);
    if (!sourcesLoader) sourcesLoader = loadScript(src || '/static/js/radio-sources.js',()=>window.RadioSources)
        .catch(error=>{sourcesLoader = null; throw error;});
    return sourcesLoader;
}
function fipStations(RS) {
    return (RS.FIP_STATIONS || []).map(f=>({
        id:'fip:'+f.slug, source:'curated', name:f.name,
        subtitle:tr('法国国家广播 · ','Radio France · ')+f.genre,
        badge:f.badge, freq:f.freq, country:tr('法国','France'), countryCode:'FR',
        genre:f.genre, codec:'AAC', bitrate:192, hls:false,
        streams:[`https://icecast.radiofrance.fr/${f.slug}-hifi.aac`,`https://icecast.radiofrance.fr/${f.slug}-midfi.mp3`]
    }));
}
function readStorage(key) {
    try {
        const raw = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(raw) ? raw.filter(s=>s&&s.id&&s.name&&Array.isArray(s.streams)&&s.streams.length) : [];
    } catch { return []; }
}
function writeStorage(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}
function needlePct(freq) {
    const n = parseFloat(freq);
    if (!Number.isFinite(n)) return 50;
    return Math.max(2, Math.min(98, ((n - 88) / 20) * 100));
}

function radio(root) {
    const FAV_KEY = 'bookstark.world.radio.favs';
    const CUSTOM_KEY = 'bookstark.world.radio.custom';
    const face = el('div','instrument radio-van');
    face.dataset.instrument = 'radio';
    const box = el('dialog','instrument-panel radio-console');
    box.setAttribute('aria-label',tr('全波段收音机','Full-band radio'));

    // 3D van compact face
    const display = button('',()=>openConsole(),'tuner');
    display.setAttribute('aria-haspopup','dialog');
    const name = el('strong'), frequency = el('span');
    display.append(icon('wave-square'),name,frequency);

    const range = el('input');
    range.type = 'range';
    range.id = 'vanVolume';
    range.min = '0';
    range.max = '100';
    range.value = '50';
    const level = el('b');
    let drag, moved = false, volumeTimer;
    const knob = control(tr('调节音量','Adjust volume'),event=>{
        if (moved && event.detail) return;
        openConsole();
        range.focus();
    },'knob','volume-high');
    knob.setAttribute('aria-haspopup','dialog');
    const media = el('audio');
    media.preload = 'none';

    let favs = readStorage(FAV_KEY);
    let customList = readStorage(CUSTOM_KEY);
    const catalogs = {
        chinese: defaultStations.slice(),
        music: [],
        language: [],
        global: []
    };
    const loadedRemote = { chinese: false, music: false };
    let activeBand = 'chinese';
    let subFilter = '';
    let localQuery = '';
    let globalCountry = '';
    let globalTag = '';
    let globalQuery = '';
    let globalBusy = false;
    let globalMessage = '';
    let remoteBusy = false;
    let sourcesReady = false;
    let current = catalogs.chinese[0];
    let playlist = catalogs.chinese;
    let playing = false, generation = 0, stream, timeout, statusMsg = tr('点按播放','Press play');

    function isFav(st) { return favs.some(x=>x.id===st.id); }
    function toggleFav(st) {
        if (!st) return;
        if (isFav(st)) favs = favs.filter(x=>x.id!==st.id);
        else favs = [{
            id:st.id, name:st.name, subtitle:st.subtitle||'', badge:st.badge||'FM',
            freq:st.freq||'98.0', country:st.country||'', countryCode:st.countryCode||'',
            genre:st.genre||'', codec:st.codec||'', hls:!!st.hls, bitrate:st.bitrate||0,
            streams:st.streams.slice(0,2)
        }, ...favs.filter(x=>x.id!==st.id)].slice(0,80);
        writeStorage(FAV_KEY, favs);
        updateFavUI();
        renderBands();
        if (activeBand === 'favorites') renderList();
        else syncCards();
    }

    function keys(onVan) {
        const strip = el('div','radio-keys');
        const prev = control(tr('上一台','Previous station'),()=>step(-1),'','backward-step');
        const toggle = control(tr('播放','Play'),()=>playing?stop():start(),'radio-play','play');
        const next = control(tr('下一台','Next station'),()=>step(1),'','forward-step');
        strip.append(prev,toggle,next);
        if (onVan) strip.append(knob);
        return strip;
    }
    const controls = keys(true);
    face.append(display,controls);

    // Console header: titlebar + vintage FM dial + transport controls
    const closeBtn = control(tr('关闭','Close'),()=>box.close(),'round rc-close','xmark');
    const [atticLaunch] = builtinHits('radio');
    atticLaunch.className = 'rc-attic-link';
    atticLaunch.replaceChildren(icon('earth-asia'),el('span','',tr('3D 地球仪阁楼','3D Radio Attic')),icon('arrow-up-right-from-square'));
    atticLaunch.addEventListener('click',()=>{stop();box.close();});
    const h2 = el('h2');
    h2.append(icon('radio'),el('span','',tr('全波段收音机','Full-band Radio')));
    const titlebar = el('div','rc-titlebar');
    titlebar.append(h2,atticLaunch,closeBtn);

    const liveDot = el('span','rc-live-dot',tr('待机','STANDBY'));
    const nowName = el('span','rc-now-name');
    const nowSub = el('div','rc-now-sub');
    nowSub.setAttribute('role','status');
    const nowTop = el('div','rc-now-top');
    nowTop.append(liveDot,nowName);
    const nowInfo = el('div','rc-now-info');
    nowInfo.append(nowTop,nowSub);
    const freqBold = el('b'), freqUnit = el('small','','FM MHz');
    const freqReadout = el('div','rc-freq-readout');
    freqReadout.append(freqBold,freqUnit);
    const needle = el('span','rc-needle');
    const ruler = el('div','rc-ruler');
    for (const mark of ['88','92','96','100','104','108']) ruler.append(el('span','',mark));
    ruler.append(needle);
    const dialGlass = el('div','rc-dial-glass');
    dialGlass.append(nowInfo,freqReadout,ruler);

    const prevBtn = control(tr('上一台','Previous station'),()=>step(-1),'rc-btn','backward-step');
    const playBtn = button(tr('播放','Play'),()=>playing?stop():start(),'rc-btn radio-play','play');
    const nextBtn = control(tr('下一台','Next station'),()=>step(1),'rc-btn','forward-step');
    const favBtn = button(tr('收藏','Favorite'),()=>toggleFav(current),'rc-btn rc-fav-btn','star');
    const volWrap = el('label','rc-vol');
    volWrap.htmlFor = range.id;
    volWrap.append(icon('volume-high'),range,level);
    const transport = el('div','rc-controls');
    transport.append(prevBtn,playBtn,nextBtn,favBtn,volWrap);
    const topSection = el('div','rc-top');
    topSection.append(titlebar,dialGlass,transport);

    // Body: Left band rail + Right station area
    const bandNav = el('nav','rc-bands');
    bandNav.setAttribute('aria-label',tr('电台波段','Radio bands'));
    const searchInput = el('input');
    searchInput.type = 'search';
    searchInput.setAttribute('aria-label',tr('搜索电台','Search stations'));
    const searchBox = el('label','rc-search');
    searchBox.append(icon('magnifying-glass'),searchInput);
    const searchGo = button(tr('搜全球','Search'),()=>runGlobalSearch(),'rc-search-go');
    searchGo.hidden = true;
    const searchRow = el('div','rc-search-row');
    searchRow.append(searchBox,searchGo);

    const pillBar = el('div','rc-pills');
    const customForm = el('form','rc-custom-form');
    customForm.hidden = true;
    const customName = el('input');
    customName.type = 'text';
    customName.placeholder = tr('电台名称（如：私人音乐台）','Station name');
    customName.maxLength = 60;
    const customUrl = el('input');
    customUrl.type = 'url';
    customUrl.placeholder = tr('音频流地址（https://… .m3u8 / .mp3 / .aac）','Stream URL (https://… .m3u8 / .mp3)');
    customUrl.required = true;
    const customSubmit = button(tr('添加并播放','Add & Play'),null,'rc-search-go','plus');
    customSubmit.type = 'submit';
    customForm.append(customName,customUrl,customSubmit);
    customForm.onsubmit = e=>{
        e.preventDefault();
        const raw = customUrl.value.trim();
        let u;
        try { u = new URL(raw); } catch {}
        if (!u || !['http:','https:'].includes(u.protocol) || u.username || u.password) {
            return notify(tr('请输入有效的 HTTP 或 HTTPS 音频流地址。','Enter a valid HTTP(S) audio stream URL.'));
        }
        const st = {
            id:'custom:'+Date.now().toString(36),
            source:'custom',
            name:customName.value.trim() || u.hostname,
            subtitle:tr('自定义流 · ','Custom · ')+u.hostname,
            badge:/\.m3u8(\?|$)/i.test(raw)?'HLS':'STREAM',
            freq:'98.8',
            country:tr('自定义','Custom'),
            genre:tr('自定义','Custom'),
            hls:/\.m3u8(\?|$)/i.test(raw),
            streams:[raw]
        };
        customList = [st, ...customList.filter(x=>x.streams[0]!==raw)].slice(0,50);
        writeStorage(CUSTOM_KEY, customList);
        customName.value = '';
        customUrl.value = '';
        renderBands();
        playStation(st, customList);
        renderList();
    };

    const grid = el('div','rc-grid station-selection');
    const mainArea = el('div','rc-main');
    mainArea.append(searchRow,pillBar,customForm,grid);
    const bodySection = el('div','rc-body');
    bodySection.append(bandNav,mainArea);
    box.append(topSection,bodySection);
    root.append(face,box,media);

    searchInput.oninput = ()=>{
        if (activeBand === 'global') globalQuery = searchInput.value;
        else { localQuery = searchInput.value; renderList(); }
    };
    searchInput.onkeydown = e=>{
        if (activeBand === 'global' && e.key === 'Enter') { e.preventDefault(); runGlobalSearch(); }
    };

    const bands = [
        { sec: tr('我的电台','Library'), id:'favorites', label:tr('我的收藏','Favorites'), sym:'star' },
        { sec: tr('电台波段','Bands'), id:'chinese', label:tr('华语广播','Chinese'), sym:'tower-broadcast' },
        { id:'music', label:tr('精选音乐','Curated Music'), sym:'music' },
        { id:'language', label:tr('外语精听','Languages'), sym:'language' },
        { id:'global', label:tr('全球搜台','Global Search'), sym:'globe' },
        { sec: tr('扩展','More'), id:'custom', label:tr('自定义流','Custom URL'), sym:'link' }
    ];

    function bandCount(id) {
        if (id === 'favorites') return String(favs.length);
        if (id === 'chinese') return String(catalogs.chinese.length);
        if (id === 'music') return String(catalogs.music.length || 11);
        if (id === 'language') return String(catalogs.language.length || 15);
        if (id === 'global') return catalogs.global.length ? String(catalogs.global.length) : tr('全球','10k+');
        if (id === 'custom') return customList.length ? String(customList.length) : '';
        return '';
    }
    function renderBands() {
        const nodes = [];
        for (const b of bands) {
            if (b.sec) nodes.push(el('div','rc-band-sec',b.sec));
            const btn = el('button','rc-band'+(activeBand===b.id?' on':''));
            btn.type = 'button';
            btn.dataset.band = b.id;
            btn.setAttribute('aria-pressed',String(activeBand===b.id));
            btn.append(icon(b.sym),el('span','',b.label));
            const cnt = bandCount(b.id);
            if (cnt) btn.append(el('span','cnt',cnt));
            btn.onclick = ()=>{
                activeBand = b.id;
                subFilter = '';
                localQuery = '';
                searchInput.value = activeBand === 'global' ? globalQuery : '';
                renderBands();
                renderPills();
                renderList();
            };
            nodes.push(btn);
        }
        bandNav.replaceChildren(...nodes);
    }

    const globalPresets = [
        { label:tr('热门电台','Top'), country:'', tag:'' },
        { label:tr('中国','China'), country:'CN', tag:'' },
        { label:tr('日本','Japan'), country:'JP', tag:'' },
        { label:tr('英国','UK'), country:'GB', tag:'' },
        { label:tr('美国','USA'), country:'US', tag:'' },
        { label:tr('法国','France'), country:'FR', tag:'' },
        { label:tr('德国','Germany'), country:'DE', tag:'' },
        { label:tr('韩国','Korea'), country:'KR', tag:'' },
        { label:tr('香港','HK'), country:'HK', tag:'' },
        { label:tr('爵士','Jazz'), country:'', tag:'jazz' },
        { label:tr('古典','Classical'), country:'', tag:'classical' },
        { label:'Lo-Fi', country:'', tag:'lofi' }
    ];

    async function loadMoreChinese() {
        if (remoteBusy || loadedRemote.chinese) return;
        remoteBusy = true; renderPills();
        try {
            const RS = await loadRadioSources(root.dataset.radioSourcesSrc);
            const res = await RS.fetchChineseLive('auto');
            if (Array.isArray(res?.stations) && res.stations.length) {
                catalogs.chinese = res.stations;
                loadedRemote.chinese = true;
                renderBands();
            }
        } catch {
            notify(tr('无法连接电台目录，继续使用内置央广频道。','Catalog unreachable; using built-in stations.'));
        } finally {
            remoteBusy = false; renderPills(); renderList();
        }
    }
    async function loadMoreMusic() {
        if (remoteBusy || loadedRemote.music) return;
        remoteBusy = true; renderPills();
        try {
            const RS = await loadRadioSources(root.dataset.radioSourcesSrc);
            const [cur, soma] = await Promise.allSettled([RS.fetchCurated(), RS.fetchSomaFM()]);
            const merged = [];
            const seen = new Set();
            for (const item of [...(cur.value?.stations||[]), ...(soma.value?.stations||[]), ...catalogs.music]) {
                if (!item?.id || seen.has(item.id)) continue;
                seen.add(item.id);
                merged.push(item);
            }
            if (merged.length) {
                catalogs.music = merged;
                loadedRemote.music = true;
                renderBands();
            }
        } catch {
            notify(tr('无法拉取在线音乐台，继续使用内置 FIP 频道。','Could not load SomaFM/NTS; using built-in FIP channels.'));
        } finally {
            remoteBusy = false; renderPills(); renderList();
        }
    }
    async function runGlobalSearch() {
        if (globalBusy) return;
        globalBusy = true;
        globalMessage = tr('正在搜索全球电台…','Searching global stations…');
        renderList();
        try {
            const RS = await loadRadioSources(root.dataset.radioSourcesSrc);
            const res = await RS.searchGlobalRadio({
                query: globalQuery.trim(),
                countryCode: globalCountry,
                tag: globalTag,
                limit: 40
            });
            catalogs.global = Array.isArray(res?.stations) ? res.stations : [];
            globalMessage = catalogs.global.length ? '' : tr('没有找到匹配的电台，换个关键词或国家试试。','No stations matched. Try another query or country.');
            renderBands();
        } catch {
            globalMessage = tr('全球目录暂时连接失败，请稍后重试。','Global radio directory unreachable. Please retry.');
        } finally {
            globalBusy = false;
            renderList();
        }
    }

    function renderPills() {
        searchRow.hidden = activeBand === 'custom';
        customForm.hidden = activeBand !== 'custom';
        searchGo.hidden = activeBand !== 'global';
        searchInput.placeholder = activeBand === 'global'
            ? tr('搜全球上万个电台：台名、城市、流派（回车搜索）…','Search 10k+ global stations (press Enter)…')
            : tr('在当前波段搜台名、地区或频率…','Filter stations by name, region or frequency…');
        pillBar.replaceChildren();
        if (activeBand === 'chinese') {
            for (const [key, label] of [['',tr('全部华语','All')],['央广',tr('央广官方','CNR')],['音乐',tr('音乐','Music')],['新闻',tr('新闻财经','News')],['交通',tr('交通','Traffic')],['香港',tr('粤语/港澳','Cantonese')]]) {
                const p = button(label,()=>{ subFilter=key; renderPills(); renderList(); },'rc-pill'+(subFilter===key?' on':''));
                pillBar.append(p);
            }
            if (!loadedRemote.chinese) {
                const more = button(remoteBusy?tr('正在加载地方台…','Loading…'):tr('+ 加载更多地方台','+ Load regional stations'),loadMoreChinese,'rc-pill rc-pill-more');
                more.disabled = remoteBusy;
                pillBar.append(more);
            }
        } else if (activeBand === 'music') {
            for (const [key, label] of [['',tr('全部音乐','All')],['爵士',tr('爵士','Jazz')],['古典',tr('古典','Classical')],['电子',tr('电子/氛围','Electronic')],['摇滚',tr('摇滚','Rock')]]) {
                const p = button(label,()=>{ subFilter=key; renderPills(); renderList(); },'rc-pill'+(subFilter===key?' on':''));
                pillBar.append(p);
            }
            if (!loadedRemote.music) {
                const more = button(remoteBusy?tr('正在加载 SomaFM…','Loading…'):tr('+ 加载 SomaFM / NTS','+ Load SomaFM / NTS'),loadMoreMusic,'rc-pill rc-pill-more');
                more.disabled = remoteBusy;
                pillBar.append(more);
            }
        } else if (activeBand === 'language') {
            for (const [key, label] of [['',tr('全部语言','All')],['英语',tr('英语','English')],['法语',tr('法语','French')],['日语',tr('日语','Japanese')],['德语',tr('德语','German')],['韩语',tr('韩语','Korean')],['粤语',tr('粤语','Cantonese')]]) {
                const p = button(label,()=>{ subFilter=key; renderPills(); renderList(); },'rc-pill'+(subFilter===key?' on':''));
                pillBar.append(p);
            }
        } else if (activeBand === 'global') {
            for (const item of globalPresets) {
                const active = globalCountry === item.country && globalTag === item.tag;
                const p = button(item.label,()=>{
                    globalCountry = item.country;
                    globalTag = item.tag;
                    renderPills();
                    runGlobalSearch();
                },'rc-pill'+(active?' on':''));
                pillBar.append(p);
            }
        }
        pillBar.hidden = !pillBar.childElementCount;
    }

    function visibleStations() {
        let base = [];
        if (activeBand === 'favorites') base = favs;
        else if (activeBand === 'custom') base = customList;
        else base = catalogs[activeBand] || [];
        if (activeBand === 'global') return base;
        const q = localQuery.trim().toLowerCase();
        return base.filter(s=>{
            const hay = `${s.name||''} ${s.subtitle||''} ${s.country||''} ${s.language||''} ${s.genre||''} ${s.freq||''} ${s.badge||''}`.toLowerCase();
            if (subFilter && !hay.includes(subFilter.toLowerCase())) return false;
            if (q && !hay.includes(q)) return false;
            return true;
        });
    }

    function syncCards() {
        for (const card of grid.querySelectorAll('.st-card')) {
            const on = card.dataset.stationId === current?.id;
            card.classList.toggle('playing', on && playing);
            card.setAttribute('aria-pressed', String(on));
            const star = card.querySelector('.st-fav');
            if (star) {
                const f = favs.some(x=>x.id===card.dataset.stationId);
                star.classList.toggle('on', f);
                star.setAttribute('aria-pressed', String(f));
            }
        }
    }

    function renderList() {
        const list = visibleStations();
        if (!list.length) {
            let msg = tr('当前波段没有匹配的电台。','No matching stations in this band.');
            if (activeBand === 'favorites') msg = tr('还没有收藏电台，点电台右侧的星标即可收藏。','No favorites yet. Tap a star to save stations.');
            else if (activeBand === 'custom') msg = tr('在上方粘贴音频流地址（.m3u8 / .mp3 / .aac）即可添加自定义电台。','Paste any .m3u8 / .mp3 / .aac stream URL above to listen.');
            else if (activeBand === 'global') msg = globalMessage || tr('点选上方国家/流派，或输入关键词搜索全球上万个电台。','Pick a country/genre or type a keyword to search global stations.');
            grid.replaceChildren(el('p','rc-empty',msg));
            return;
        }
        const nodes = list.map(st=>{
            const on = st.id === current?.id;
            const card = el('div','st-card'+(on&&playing?' playing':''));
            card.dataset.stationId = st.id;
            card.setAttribute('aria-pressed',String(on));
            const mainBtn = el('button','st-main');
            mainBtn.type = 'button';
            const badge = el('span','st-badge');
            badge.append(el('b','',st.freq||'FM'),el('small','',(st.badge||st.countryCode||'LIVE').slice(0,6)));
            const info = el('span','st-info');
            const title = el('span','st-name');
            if (on && playing) title.append(icon('wave-square'));
            title.append(document.createTextNode(st.name));
            const meta = [st.country, st.genre || st.subtitle, st.bitrate ? st.bitrate+'k' : st.codec].filter(Boolean).join(' · ');
            info.append(title,el('span','st-sub',meta || st.subtitle || ''));
            mainBtn.append(badge,info);
            mainBtn.onclick = ()=>playStation(st, list);
            card.append(mainBtn);
            if (activeBand === 'custom') {
                const del = control(tr('删除自定义台','Remove custom station'),()=>{
                    customList = customList.filter(x=>x.id!==st.id);
                    writeStorage(CUSTOM_KEY, customList);
                    renderBands(); renderList();
                },'st-fav','trash-can');
                card.append(del);
            } else {
                const f = isFav(st);
                const star = control(f?tr('取消收藏','Remove favorite'):tr('收藏电台','Favorite station'),()=>toggleFav(st),'st-fav'+(f?' on':''),'star');
                star.setAttribute('aria-pressed',String(f));
                card.append(star);
            }
            return card;
        });
        grid.replaceChildren(...nodes);
    }

    function updateFavUI() {
        const f = isFav(current);
        favBtn.classList.toggle('fav-on', f);
        favBtn.setAttribute('aria-pressed', String(f));
        favBtn.replaceChildren(icon('star'),el('span','',f?tr('已收藏','Saved'):tr('收藏','Save')));
    }

    function update(message) {
        statusMsg = message;
        const st = current || defaultStations[0];
        const mhz = st.freq || '98.0';
        name.textContent = st.name;
        frequency.textContent = 'FM '+mhz;
        display.title = st.name+' · '+message;
        nowName.textContent = st.name;
        nowSub.textContent = [st.country, st.subtitle || st.genre, message].filter(Boolean).join(' · ');
        freqBold.textContent = mhz;
        needle.style.left = needlePct(mhz)+'%';
        liveDot.textContent = playing ? 'ON AIR' : tr('待机','STANDBY');
        liveDot.classList.toggle('live', playing);
        const label = playing ? tr('暂停','Pause') : tr('播放','Play');
        const vanPlay = controls.querySelector('.radio-play');
        vanPlay.setAttribute('aria-pressed',String(playing));
        vanPlay.setAttribute('aria-label',label);
        vanPlay.title = label;
        vanPlay.firstChild.className = 'fa-solid fa-'+(playing?'pause':'play');
        playBtn.setAttribute('aria-pressed',String(playing));
        playBtn.replaceChildren(icon(playing?'pause':'play'),el('span','',label));
        face.classList.toggle('playing',playing);
        updateFavUI();
        syncCards();
        window.dispatchEvent(new CustomEvent('world:radio',{detail:{playing,name:st.name}}));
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
            volumeTimer = setTimeout(()=>frequency.textContent='FM '+(current?.freq||'98.0'),1100);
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

    async function ensureSources() {
        if (sourcesReady) return;
        try {
            const RS = await loadRadioSources(root.dataset.radioSourcesSrc);
            sourcesReady = true;
            if (!loadedRemote.chinese && Array.isArray(RS.CNR_EVERGREEN) && RS.CNR_EVERGREEN.length) {
                catalogs.chinese = RS.CNR_EVERGREEN.map(x=>({...x, streams:x.streams.slice()}));
                if (current?.id?.startsWith('cnr:')) {
                    current = catalogs.chinese.find(x=>x.id===current.id) || current;
                    playlist = catalogs.chinese;
                }
            }
            if (!catalogs.music.length) catalogs.music = fipStations(RS);
            if (!catalogs.language.length && Array.isArray(RS.LANGUAGE_EVERGREEN)) {
                catalogs.language = RS.LANGUAGE_EVERGREEN.map(x=>({...x, streams:x.streams.slice()}));
            }
            renderBands();
            renderPills();
            renderList();
        } catch {}
    }

    function openConsole() {
        renderBands();
        renderPills();
        renderList();
        if (!box.open) box.showModal();
        ensureSources();
    }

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
    function playStation(st, fromList) {
        if (!st) return;
        if (fromList?.length) playlist = fromList;
        current = st;
        if (playing) stop();
        start();
    }
    function step(delta) {
        const list = playlist.length ? playlist : catalogs.chinese;
        const idx = list.findIndex(s=>s.id===current?.id);
        const next = list[((idx >= 0 ? idx : 0) + delta + list.length) % list.length];
        playStation(next, list);
    }
    async function start(streamIndex = 0) {
        const id = ++generation;
        playing = true;
        const urls = Array.isArray(current?.streams) && current.streams.length ? current.streams : defaultStations[0].streams;
        const src = urls[streamIndex] || urls[0];
        const isHls = !!current?.hls || /\.m3u8(\?|$)/i.test(src);

        function fail() {
            if (id!==generation) return;
            if (streamIndex + 1 < urls.length) {
                stream?.destroy(); stream = null;
                start(streamIndex + 1);
                return;
            }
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
            if (!isHls) {
                media.src = src;
                await media.play();
                return;
            }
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
    return {box,open:openConsole,pause:()=>{if (playing) stop();}};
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
        api.onTimeChange?.(now);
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
            if (home && key === 'radio') { van.open(); return; }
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
