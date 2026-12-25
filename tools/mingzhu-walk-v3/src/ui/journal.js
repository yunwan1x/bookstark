import { WALKS, SEASON_WALKS, walkCheckpoint, fountainApproach, oufengApproach } from '../world/district.js';
import { museumExhibits } from '../landmarks/venues/museum-collection.js';

const STORAGE = 'mingzhu.v3.journal';
const MAX_PHOTOS = 12;
const WEATHER_NAMES = { sunny: '晴日', dusk: '黄昏', night: '夜景', rain: '小雨', dawn: '清晨' };
const byId = id => document.getElementById(id);

function readProgress() {
  let input;
  try { input = JSON.parse(localStorage.getItem(STORAGE)); } catch {}
  return {
    notes: Array.isArray(input?.notes) ? input.notes.filter(note => typeof note === 'string') : [],
    walks: Array.isArray(input?.walks) ? input.walks.filter(walk => typeof walk === 'string') : [],
    exhibits: Array.isArray(input?.exhibits)?museumExhibits.filter(exhibit=>input.exhibits.includes(exhibit.id)).map(exhibit=>exhibit.id):[],
    photos: Array.isArray(input?.photos) ? input.photos.filter(
      photo => typeof photo?.src === 'string' && /^data:image\/(webp|jpeg);base64,/.test(photo.src),
    ).slice(0, MAX_PHOTOS) : [],
  };
}

function node(name, className, content) {
  const element = document.createElement(name);
  if (className) element.className = className;
  if (content) element.textContent = content;
  if (name === 'button') element.type = 'button';
  return element;
}

export function createJournal({ THREE, scene, sites, places, ground, audio, toast, glowTexture, onOpen, onCapture, onSeasonRoute }) {
  const saved = readProgress();
  const panel = byId('journal');
  const trigger = byId('journalBtn');
  const tabs = byId('journal-tabs');
  const list = byId('journal-list');
  const walkHud = byId('walk-hud');
  const walkArrow = byId('walk-arrow');
  const walkTitle = byId('walk-title');
  const walkDistance = byId('walk-distance');
  const nearbyPrompt = byId('nearby-prompt');
  const preview = byId('photo-preview');
  const photoReady = byId('photo-ready');
  let selected = 'places';
  let open = false;
  let track = null;
  let nearby = null;
  let lastUpdate = -Infinity;
  let lastState = null;
  let capturePending = false;
  let currentPhoto = null;

  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x72e1b7, map: glowTexture, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, opacity: .46, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -1,
    }),
  );
  halo.visible = false;
  scene.add(halo);

  function persist() {
    try {
      localStorage.setItem(STORAGE, JSON.stringify(saved));
      return true;
    } catch {
      toast('本机相册存储已满', '可以在相册里移除旧照片。');
      return false;
    }
  }

  function setOpen(show) {
    open = show;
    panel.hidden = !show;
    trigger.setAttribute('aria-expanded', String(show));
    if (show) {
      onOpen();
      render();
      byId('journal-close').focus({ preventScroll: true });
    }
  }

  function select(tab) {
    selected = tab;
    for (const button of tabs.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.tab === tab));
    }
    render();
  }

  function action(label, callback) {
    const button = node('button', 'journal-action', label);
    button.addEventListener('click', callback);
    return button;
  }

  function card(title, subtitle, detail) {
    const element = node('article', 'journal-card');
    element.append(node('strong', '', title), node('small', '', subtitle));
    if (detail) element.append(node('p', '', detail));
    list.append(element);
    return element;
  }

  function render() {
    list.replaceChildren();
    const routes=(selected==='seasons'?SEASON_WALKS:WALKS).filter(route=>route.stops.every(([key])=>places[key]));
    const completed=routes.filter(route=>saved.walks.includes(route.id)).length;
    panel.querySelector('.journal-count').textContent = selected === 'places'
      ? `${saved.notes.length} / ${sites.length} 已记录`
      : selected === 'walks' ? `${completed} / ${routes.length} 已走完`
      : selected === 'seasons' ? `${completed} / ${routes.length} 枚寻访印章`
      : selected === 'exhibits' ? `${saved.exhibits.length} / ${museumExhibits.length} 枚印章` : `${saved.photos.length} / ${MAX_PHOTOS} 张`;
    if (selected === 'places') {
      const order = [...sites].sort((a, b) => {
        if (!lastState) return 0;
        return Math.hypot(a.x - lastState.x, a.z - lastState.z) - Math.hypot(b.x - lastState.x, b.z - lastState.z);
      });
      for (const site of order) {
        const active = track?.site?.id === site.id;
        const found = saved.notes.includes(site.id);
        const entry = card(site.name, site.area + (found ? ' · 已记录' : ''), found ? site.note : '');
        entry.append(action(active ? '取消导航' : '导航', () => {
          track = active ? null : { site, index: 0 };
          refresh(true);
          setOpen(false);
          if (!active) toast('开始导航', '前往 ' + site.name + '，到店后可翻阅手记。');
        }));
      }
    } else if (selected === 'walks' || selected === 'seasons') {
      const seasonal=selected==='seasons';
      for (const route of routes) {
        const active = track?.route?.id === route.id;
        const found=saved.walks.includes(route.id);
        const entry = card(route.name,
          seasonal ? route.label+(found?' · 已盖章':'') : route.stops.map(stop=>stop[1]).join(' · '),
          active ? `已完成 ${track.index} / ${route.stops.length} 站`
            : seasonal ? route.story : found ? '已走完，可以再次开始。' : `依次步行经过路线上的 ${route.stops.length} 个地点。`);
        entry.append(action(active ? '结束路线' : seasonal ? '开始寻访' : '开始步行', () => {
          track = active ? null : { route, index: 0 };
          if(!active){
            if(seasonal)onSeasonRoute?.(route);
            audio.playMissionStart();
            toast(route.name, '先步行至' + route.stops[0][1] + '。');
          }
          setOpen(false);
          refresh(true);
        }));
      }
    } else if (selected === 'exhibits') {
      for (const exhibit of museumExhibits) {
        const collected = saved.exhibits.includes(exhibit.id);
        card(exhibit.name, exhibit.area + (collected ? ' · 已盖章' : ''), collected ? exhibit.text : '');
      }
    } else {
      if (!saved.photos.length) {
        list.append(node('p', 'journal-empty', '用拍照模式记录街景。照片保存在本机相册。'));
      } else {
        for (const photo of saved.photos) {
          const button = action('', () => showPhoto(photo));
          const image = node('img');
          image.src = photo.src;
          image.alt = photo.title ?? '明珠街景';
          image.loading = 'lazy';
          button.className = 'photo-tile';
          button.append(image, node('span', '', photo.title ?? '明珠街景'));
          list.append(button);
        }
      }
    }
  }

  function showPhoto(photo) {
    currentPhoto = photo;
    byId('preview-image').src = photo.src;
    byId('preview-image').alt = photo.title;
    byId('preview-caption').textContent = photo.title;
    preview.hidden = false;
    byId('preview-back').focus({ preventScroll: true });
  }

  function closePreview() {
    preview.hidden = true;
    currentPhoto = null;
    byId('preview-image').removeAttribute('src');
  }

  function writeNote() {
    if (!nearby || lastState?.inside || lastState?.driving || lastState?.overview) return false;
    if (!saved.notes.includes(nearby.id)) {
      saved.notes.push(nearby.id);
      if (persist()) {
        audio.playCheckpoint();
        toast('手记已记录', nearby.name);
      } else {
        saved.notes.pop();
      }
    }
    if (track?.site?.id === nearby.id) track = null;
    select('places');
    setOpen(true);
    return true;
  }

  function requestPhoto() {
    if (lastState?.inside) {
      toast('室内地点', '请回到街面后拍照。');
      return;
    }
    capturePending = true;
  }

  function capture(canvas) {
    if (!capturePending) return;
    capturePending = false;
    const frame = document.createElement('canvas');
    const scale = Math.min(1, 1200 / Math.max(canvas.width, canvas.height));
    frame.width = Math.round(canvas.width * scale);
    frame.height = Math.round(canvas.height * scale);
    const ctx = frame.getContext('2d');
    ctx.drawImage(canvas, 0, 0, frame.width, frame.height);
    const state = lastState;
    const sceneName = state.location || '明珠街景';
    const photo = {
      title: `${sceneName} · ${WEATHER_NAMES[state.weather] ?? '街景'}`,
      src: frame.toDataURL('image/jpeg', .77),
    };
    const previous = saved.photos;
    saved.photos = [photo, ...saved.photos].slice(0, MAX_PHOTOS);
    if (!persist()) {
      saved.photos = previous;
      return;
    }
    audio.playShutter();
    photoReady.textContent = '已拍摄 · 相册 ' + saved.photos.length + ' 张';
    if(track?.route&&walkCheckpoint(track.route,track.index,places,state,true))advanceWalk();
    onCapture?.();
    document.body.classList.remove('photo-flash');
    void document.body.offsetWidth;
    document.body.classList.add('photo-flash');
    if (open && selected === 'photos') render();
  }

  function advanceWalk() {
    const {route,index}=track;
    track.index++;
    if(track.index>=route.stops.length){
      track=null;
      halo.visible=false;
      walkHud.hidden=true;
      const fresh=!saved.walks.includes(route.id);
      let stored=true;
      if(fresh){
        saved.walks.push(route.id);
        stored=persist();
        if(!stored)saved.walks.pop();
      }
      audio.playMissionComplete();
      toast(route.label?(stored?'寻访完成 · 已盖章':'寻访完成 · 印章未保存'):(stored?'步行完成':'步行完成 · 记录未保存'),route.finishHint??route.name);
    }else{
      audio.playCheckpoint();
      const [,,step]=route.stops[track.index];
      toast('已抵达 · '+route.stops[index][1], '下一站 · '+route.stops[track.index][1]+(step==='photo'?' · 到站后拍照':''));
    }
    if(open)render();
  }

  function refresh(force = false) {
    const state = lastState;
    if (!state) return;
    if (!force && state.time - lastUpdate < .115) return;
    lastUpdate = state.time;
    const { x, z, camYaw, driving, overview, inside } = state;
    const accessible = !inside && !overview && !driving;
    const found = accessible
      ? sites.find(site => Math.hypot(site.x - x, site.z - z) < (site.id === 'metro' ? 8.5 : 5.4))
      : null;
    if (nearby !== found) {
      nearby = found;
      nearbyPrompt.textContent = nearby ? `X · ${nearby.name}` : '';
      nearbyPrompt.hidden = !nearby;
    }

    const target = track?.route?.stops[track.index];
    const leg=track?.index===1 ? track.route?.id : null;
    const via=leg==='station-square' ? fountainApproach(x,z) : leg==='d1-oufeng' ? oufengApproach(x,z) : null;
    const goal = via ?? (target ? places[target[0]] : track?.site ? [track.site.x, track.site.z] : null);
    walkHud.hidden = !goal || inside;
    halo.visible = Boolean(goal && !inside && !overview);
    if (!goal || inside) return;

    const [gx, gz, , elevation = 0] = goal;
    const dx = gx - x, dz = gz - z;
    const distance = Math.hypot(dx, dz);
    walkTitle.textContent = via?.[2] ?? (target ? target[1] : track.site.name);
    const photoHere=target?.[2]==='photo'&&accessible&&distance<(track.route.radius??11);
    // On the long D1 leg, the arrow often points to a turn, not the actual checkpoint.
    walkDistance.textContent = leg==='d1-oufeng'
      ? `${via?'下一提示点':'终点直线'} ${Math.round(distance)} m`
      : (track.route ? `${track.index + 1}/${track.route.stops.length} · ` : '') +
        (photoHere?'P 拍照 · Enter 快门':`${Math.round(distance)} m`);
    const direction = Math.atan2(dx, dz) - camYaw;
    walkArrow.style.transform = `rotate(${(-direction * 180 / Math.PI).toFixed(0)}deg)`;
    halo.position.set(gx, ground(gx, gz) + elevation + .17, gz);
    halo.scale.setScalar(1 + Math.sin(state.time * 3.2) * .11);
    if(target&&walkCheckpoint(track.route,track.index,places,state))advanceWalk();
  }

  trigger.addEventListener('click', () => setOpen(!open));
  byId('journal-close').addEventListener('click', () => setOpen(false));
  nearbyPrompt.addEventListener('click', writeNote);
  byId('photo-gallery').addEventListener('click', () => {
    select('photos');
    setOpen(true);
  });
  byId('photo-capture').addEventListener('click', requestPhoto);
  byId('preview-back').addEventListener('click', closePreview);
  byId('preview-remove').addEventListener('click', () => {
    if (!currentPhoto) return;
    saved.photos = saved.photos.filter(photo => photo !== currentPhoto);
    persist();
    closePreview();
    render();
  });
  for (const button of tabs.querySelectorAll('button')) {
    button.addEventListener('click', () => select(button.dataset.tab));
  }
  return {
    update(state) { lastState = state; refresh(); },
    capture,
    requestPhoto,
    get capturePending() { return capturePending; },
    writeNote,
    stampExhibit(id) {
      const fresh = !saved.exhibits.includes(id) && museumExhibits.some(exhibit=>exhibit.id===id);
      if (fresh) {
        saved.exhibits.push(id);
        if (!persist()) {
          saved.exhibits.pop();
          return {fresh:false,count:saved.exhibits.length,total:museumExhibits.length};
        }
        if (open && selected === 'exhibits') render();
        if (saved.exhibits.length === museumExhibits.length) audio.playMissionComplete();
        else audio.playCheckpoint();
      }
      return {fresh,count:saved.exhibits.length,total:museumExhibits.length};
    },
    setOpen,
    get active() { return open; },
    escape() {
      if (!preview.hidden) { closePreview(); return true; }
      if (open) { setOpen(false); return true; }
      return false;
    },
  };
}
