// One player, two faces. This view owns no playback or persistent state.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const desk = window.radioDesk;
  const room = $('vRoom');
  const root = document.documentElement;
  const spectrum = $('spectrum-canvas');
  const meterHome = spectrum.parentNode;
  const meterNext = spectrum.nextSibling;
  const controls = $('vTransport');
  const book = $('vExplorer');
  const sources = {chinese:'中文电台', curated:'品质精选', somafm:'SomaFM', language:'语言学习', custom:'自定义与订阅'};
  const glyphs = {
    play:'M6 3L21 12 6 21Z',
    pause:'M5 4H10V20H5ZM14 4H19V20H14Z',
    prev:'M2 4H5V20H2ZM5 12L21 3V21Z',
    next:'M19 4H22V20H19ZM19 12L3 3V21Z',
    heart:'M12 21C9 19 2 14 2 8A5 5 0 0 1 12 7A5 5 0 0 1 22 8C22 14 15 19 12 21Z',
    moon:'M20 15A9 9 0 0 1 9 3A9.5 9.5 0 1 0 20 15Z',
    search:'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10ZM15 15L22 22'
  };
  function icon(el,name) {
    el.dataset.icon = name;
    if (name === 'settings') {
      el.replaceChildren($('btn-m-manage').firstElementChild.cloneNode(true));
      return;
    }
    const stroke = name === 'heart' || name === 'search';
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path = document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',glyphs[name]);
    path.setAttribute('fill',stroke ? 'none' : 'currentColor');
    path.setAttribute('stroke','currentColor');
    path.setAttribute('stroke-width', stroke ? 2 : 1);
    svg.append(path);
    el.replaceChildren(svg);
  }
  room.querySelectorAll('[data-icon]').forEach(i => icon(i,i.dataset.icon));
  function label(el,text) {
    el.title = text;
    el.setAttribute('aria-label',text);
  }
  function setText(el,text) {
    if (el.textContent !== text) el.textContent = text;
  }
  const shortName = st => (st?.name || '收音机').replace(/^CNR\s+|^SomaFM · /,'').replace(/^FIP · Radio France$/,'FIP');
  const freq = st => Math.max(88, Math.min(108, parseFloat(st?.freq) || 98));
  let view = 'tuner', source = 'chinese', country = 'FR', personal = '';
  let visible = [], queue = [], globe, remote = [], request, searchTimer, countdown;
  let tuning = false, networkState = '';
  const active = () => root.hasAttribute('data-voxel');

  // The needle previews while dragging. Only releasing it requests a stream.
  for (let i=88; i<=108; i+=2) {
    const tick = document.createElement('span');
    tick.textContent = i;
    tick.style.left = (i-88)*5 + '%';
    $('vTickLabels').append(tick);
  }
  function dial(id,value,fraction) {
    const input = $(id);
    input.value = value;
    input.parentNode.style.setProperty('--turn', (fraction*280-140) + 'deg');
  }
  function showFreq(n) {
    setText($('vMHz'),n.toFixed(1));
    $('vNeedle').style.left = (n-88)*5 + '%';
    $('vSeek').value = n;
    dial('vTune', n, (n-88)/20);
  }
  function playList() {
    if (view !== 'tuner' && visible.length) return visible;
    const st = desk.getState().station;
    if (queue.some(item=>item.id===st?.id)) return queue;
    const group = desk.stations(st?.source || 'chinese');
    return group.length ? group : desk.stations('chinese');
  }
  function step(delta) {
    const list = playList();
    if (list.length) {
      queue = list;
      desk.step(delta,list);
    }
  }
  for (const id of ['vTune','vSeek']) {
    const input = $(id);
    input.onkeydown = e=>{
      if (!['ArrowUp','ArrowRight','ArrowLeft','ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      step(e.key==='ArrowUp' || e.key==='ArrowRight'?1:-1);
    };
    input.oninput = () => { tuning = true; showFreq(input.valueAsNumber); };
    input.onchange = () => {
      tuning = false;
      const list = playList();
      if (list.length) desk.tune(input.valueAsNumber, list);
      showFreq(freq(desk.getState().station));
    };
    input.onpointercancel = input.onblur = () => {
      if (tuning) { tuning = false; showFreq(freq(desk.getState().station)); }
    };
  }
  for (const id of ['vVolume','vMiniVolume']) $(id).oninput = e=>desk.volume(e.target.valueAsNumber/100);
  // A knob moves relative to its current value. A press in the center should
  // never jump to 50% volume. Leave keyboard operation to the range control.
  for (const input of room.querySelectorAll('.v-wheel input')) {
    let drag;
    input.onpointerdown = e=>{
      if (!e.isPrimary || e.button !== 0) return;
      e.preventDefault();
      input.focus({preventScroll:true});
      input.setPointerCapture(e.pointerId);
      drag = {x:e.clientX,y:e.clientY,value:input.valueAsNumber,id:e.pointerId};
    };
    input.onpointermove = e=>{
      if (drag?.id !== e.pointerId) return;
      const x = e.clientX - drag.x, y = drag.y - e.clientY;
      const delta = Math.abs(x) > Math.abs(y) ? x : y;
      const before = input.valueAsNumber;
      input.valueAsNumber = drag.value + delta * (input.max - input.min) / 160;
      if (input.valueAsNumber !== before) input.dispatchEvent(new Event('input',{bubbles:true}));
    };
    input.onpointerup = e=>{
      if (drag?.id !== e.pointerId) return;
      drag = null;
      if (input.id==='vTune' && tuning) input.dispatchEvent(new Event('change',{bubbles:true}));
    };
    input.onlostpointercapture = ()=>{drag = null;};
  }
  $('vMute').onclick = desk.mute;
  $('vPower').onclick = desk.toggle;
  $('vPrev').onclick = ()=>step(-1);
  $('vNext').onclick = ()=>step(1);
  $('vFav').onclick = ()=>desk.favorite();
  $('vSleep').onclick = desk.sleep;
  $('vManage').onclick = ()=>desk.manage();
  $('vEq').onclick = () => {
    desk.manage('sources');
    document.querySelector('.eq-card').scrollIntoView({block:'center'});
  };
  for (let i=0; i<6; i++) {
    const key = document.createElement('button');
    key.className = 'v-key';
    key.textContent = i+1;
    key.onclick = () => { queue=[]; desk.preset(i); };
    key.oncontextmenu = e=>{e.preventDefault();desk.preset(i,true);};
    $('vPresets').append(key);
  }
  const bands = ['60 Hz','230 Hz','910 Hz','3.6 kHz','14 kHz'].map((name,i)=>{
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = -12;
    slider.max = 12;
    label(slider,name+' 增益');
    slider.oninput = ()=>desk.gain(i,slider.valueAsNumber);
    $('vBands').append(slider);
    return slider;
  });

  function refreshTime() {
    const ms = Math.max(0,desk.getState().sleepEndAt - Date.now());
    setText($('vSleep').querySelector('span'), ms ? Math.ceil(ms/60000)+' 分钟' : '定时');
    $('vSleep').classList.toggle('lit',ms>0);
    if (!ms || room.hidden) { clearInterval(countdown); countdown = null; }
    else if (!countdown) countdown = setInterval(refreshTime,10000);
  }
  function sync() {
    if (room.hidden) return;
    const state = desk.getState();
    const {station,playing,status,muted,volume,eq} = state;
    room.dataset.status = status;
    room.inert = state.manageOpen;
    const name = shortName(station);
    setText($('vName'),name);
    $('vName').classList.toggle('long',name.length>7);
    setText($('vCurrent'),name);
    const info = [station?.badge, status==='error' || state.loading ? state.statusText : station?.nowPlaying].filter(Boolean).join(' · ');
    setText($('vStatus'), info || state.statusText);
    $('vStation').title = [station?.name,station?.nowPlaying,state.statusText].filter(Boolean).join(' · ');
    $('vReturn').title = $('vStation').title;
    $('vFav').setAttribute('aria-pressed',state.favorite);
    label($('vFav'),state.favorite?'取消收藏':'收藏当前电台');
    const action = playing?'pause':'play';
    const mark = $('vPower').firstElementChild;
    if (mark.dataset.icon !== action) icon(mark,action);
    label($('vPower'),playing?'暂停':'播放');
    if (!tuning) showFreq(freq(station));
    for (const id of ['vVolume','vMiniVolume']) {
      dial(id,muted?0:Math.round(volume*100),muted?0:volume);
      $(id).title = muted?'已静音':'音量 '+Math.round(volume*100)+'%';
    }
    setText($('vMute'),muted?'已静音':'音量');
    $('vMute').setAttribute('aria-pressed',muted);
    state.presets.forEach((s,i)=>{
      const key = $('vPresets').children[i];
      key.setAttribute('aria-pressed',Boolean(s && s.id === station?.id));
      label(key,(i+1)+(s?' · '+s.name+'，右键或长按覆盖':' · 存入当前电台'));
    });
    bands.forEach((slider,i)=>{
      slider.value = eq.gains[i];
      slider.disabled = !eq.enabled;
      slider.setAttribute('aria-valuetext',eq.gains[i]+' dB');
    });
    $('vEq').title = playing && !state.hiFi ? '当前音频为直通模式，均衡器仅对支持 Web Audio 的电台生效' : '设置五段均衡器';
    refreshTime();
    if (view !== 'tuner') updateList(state);
  }

  // Station covers are local artwork. Treat all network metadata as text.
  function cover(st,index) {
    const str = [st.name,st.genre].join(' ');
    if (/jazz|爵士/i.test(str)) return 1;
    if (/rock|摇滚/i.test(str)) return 2;
    if (/groove|轻音乐/i.test(str)) return 3;
    if (/electro|电子/i.test(str)) return 4;
    if (/^FIP/.test(st.name)) return 0;
    if (/新闻|news/i.test(str)) return 5;
    return index%6;
  }
  function postcard(st,index) {
    const card = document.createElement('div');
    card.className = 'v-card';
    const play = document.createElement('button');
    const picture = document.createElement('i');
    picture.style.setProperty('--print',cover(st,index)*20+'%');
    const title = document.createElement('strong');
    title.textContent = shortName(st);
    play.append(picture,title);
    play.title = [st.name,st.country,st.genre].filter(Boolean).join(' · ');
    play.onclick = ()=>{ queue = visible; desk.play(st); };
    const heart = document.createElement('button');
    heart.className = 'v-heart';
    icon(heart,'heart');
    heart.onclick = ()=>desk.favorite(st);
    card.append(play,heart);
    return card;
  }
  function updateList(state) {
    const query = $('vQuery').value.trim().toLowerCase();
    const candidates = personal ? state[personal] : view === 'world'
      ? Object.keys(sources).flatMap(desk.stations).filter(st=>st.countryCode===country).concat(remote)
      : desk.stations(source);
    const seen = new Set();
    const next = candidates.filter(st=>{
      if (!st?.id || seen.has(st.id)) return false;
      seen.add(st.id);
      return !query || [st.name,st.subtitle,st.genre,st.country,st.language].join(' ').toLowerCase().includes(query);
    });
    const list = $('vList');
    if (next.length !== visible.length || next.some((st,i)=>st !== visible[i])) {
      list.replaceChildren(...next.map(postcard));
      visible = next;
    }
    const favorites = new Set(state.favorites.map(s=>s.id));
    visible.forEach((st,i)=>{
      const card = list.children[i];
      const heart = card.lastElementChild;
      const current = st.id === state.station?.id;
      card.classList.toggle('selected',current);
      card.firstElementChild.setAttribute('aria-current',current);
      heart.setAttribute('aria-pressed',favorites.has(st.id));
      label(heart,(favorites.has(st.id)?'取消收藏 ':'收藏 ')+st.name);
    });
    $('vSource').classList.toggle('lit',!personal);
    $('vStars').setAttribute('aria-pressed',personal==='favorites');
    $('vHistory').setAttribute('aria-pressed',personal==='recent');
    const hint = $('vHint');
    hint.hidden = Boolean(next.length);
    if (!next.length) hint.textContent = personal && !query
      ? (personal==='recent'?'还没有收听记录':'点电台旁的爱心即可收藏')
      : (!personal && view==='world' && networkState) || (query?'没有匹配的电台':'暂无电台');
  }
  function stopLookup() {
    request?.abort();
    request = null;
    clearTimeout(searchTimer);
  }
  function searchWorld(delay=0) {
    stopLookup();
    remote = [];
    networkState = '';
    if (view !== 'world' || personal || !desk.getState().enabledSources.global) return;
    networkState = '正在查找电台…';
    const controller = new AbortController();
    request = controller;
    searchTimer = setTimeout(async()=>{
      try {
        const list = await desk.global(country,$('vQuery').value.trim(),controller.signal);
        if (controller.signal.aborted) return;
        remote = list;
        networkState = '';
      } catch {
        if (controller.signal.aborted) return;
        networkState = '全球电台连接失败，请换个国家或稍后再试';
      }
      updateList(desk.getState());
    },delay);
  }
  function setSourceValue(code) {
    const select = $('vSource');
    if (personal && !select.querySelector('[value=""]')) {
      const title = new Option(view==='world'?'选择国家':'电台源','');
      title.disabled = true;
      select.prepend(title);
    }
    select.value = personal ? '' : code;
  }
  function browse(code,tab='') {
    if (view === 'world') {
      country = code;
      globe.select(code);
    } else source = code;
    personal = tab;
    setSourceValue(code);
    $('vQuery').value = '';
    $('vList').scrollTop = 0;
    searchWorld();
    updateList(desk.getState());
  }
  function setCountries(list) {
    const entries = list.filter(c=>c.code && c.name);
    if (!entries.some(c=>c.code===country)) entries.push(window.RadioSources.makeCountryEntry(country,0));
    const options = entries.map(c=>new Option(c.name || c.nameZh,c.code));
    $('vSource').replaceChildren(...options);
    setSourceValue(country);
    globe.setCountries(entries);
    globe.select(country);
  }
  $('vSource').onchange = e=>browse(e.target.value);
  $('vStars').onclick = ()=>browse(view==='world'?country:source,personal==='favorites'?'':'favorites');
  $('vHistory').onclick = ()=>browse(view==='world'?country:source,personal==='recent'?'':'recent');
  $('vQuery').oninput = ()=>{
    $('vList').scrollTop = 0;
    searchWorld(300);
    updateList(desk.getState());
  };
  function show(next) {
    stopLookup();
    view = next;
    room.dataset.view = next;
    const main = next==='tuner';
    $('vTuner').hidden = !main;
    book.hidden = main;
    $('vGlobe').hidden = next!=='world';
    $('vBack').hidden = main;
    if (main) {
      $('vMeter').append(spectrum);
      $('vPresets').before(controls);
    } else {
      $('vMiniMeter').append(spectrum);
      $('vMiniKeys').append(controls);
      const state = desk.getState();
      if (next === 'world') {
        globe ||= window.createRadioGlobe($('vGlobe'), code=>browse(code));
        setCountries(state.countries);
        globe.resize();
        browse(country);
        desk.countries().then(list=>{if(view==='world' && !room.hidden && list.length) setCountries(list);});
      } else {
        const options = Object.entries(sources).filter(([key])=>state.enabledSources[key]!==false);
        $('vSource').replaceChildren(...options.map(([key,title])=>new Option(title,key)));
        browse(state.enabledSources[source]===false?options[0][0]:source);
      }
    }
    sync();
  }
  function appearance(on) {
    root.toggleAttribute('data-voxel',on);
    room.hidden = !on;
    if (on) show('tuner');
    else {
      stopLookup();
      clearInterval(countdown);
      countdown = null;
      meterHome.insertBefore(spectrum,meterNext);
    }
  }
  document.querySelectorAll('.v-open').forEach(b=>b.onclick = ()=>appearance(true));
  $('vFlat').onclick = ()=>appearance(false);
  $('vWorld').onclick = ()=>show('world');
  $('vLibrary').onclick = $('vStation').onclick = ()=>show('library');
  $('vBack').onclick = $('vReturn').onclick = ()=>show('tuner');
  document.addEventListener('keydown',e=>{
    if (!active() || e.defaultPrevented || e.isComposing || e.altKey || e.metaKey || e.ctrlKey
      || room.inert || document.querySelector('dialog[open]')) return;
    if (e.key==='Escape' && view!=='tuner') {
      e.preventDefault();
      show('tuner');
      return;
    }
    if (e.target.closest('input,select,textarea,canvas')) return;
    if (e.key==='ArrowUp' || e.key==='ArrowDown') {
      e.preventDefault();
      step(e.key==='ArrowUp'?-1:1);
    }
  });
  window.addEventListener('radiochange',sync);
  appearance(active() || new URLSearchParams(location.search).get('view')==='voxel');
})();
