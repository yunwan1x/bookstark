import { WALKS, SEASON_WALKS, walkCheckpoint, fountainApproach, oufengApproach } from '../world/district.js';
import { museumExhibits } from '../landmarks/venues/museum-collection.js';

const STORAGE = 'mingzhu.v3.journal';
const MAX_PHOTOS = 12;
const WEATHER_NAMES = { sunny: '晴日', dusk: '黄昏', night: '夜景', rain: '小雨', dawn: '清晨' };
const byId = id => document.getElementById(id);

function readProgress() {
  let input;
  try { input = JSON.parse(localStorage.getItem(STORAGE)); } catch {}
  return progressView(input);
}

function progressView(input) {
  return {
    notes: Array.isArray(input?.notes) ? input.notes.filter(note => typeof note === 'string') : [],
    walks: Array.isArray(input?.walks) ? input.walks.filter(walk => typeof walk === 'string') : [],
    exhibits: Array.isArray(input?.exhibits)?museumExhibits.filter(exhibit=>input.exhibits.includes(exhibit.id)).map(exhibit=>exhibit.id):[],
    photos: Array.isArray(input?.photos) ? input.photos.filter(
      photo => typeof photo?.src === 'string' && /^data:image\/(webp|jpeg);base64,/.test(photo.src),
    ).slice(0, MAX_PHOTOS) : [],
  };
}

// A tolerant startup view is not authority to overwrite unreadable storage.
// The app writes canonical JSON; reject ambiguous/non-round-trippable raw data
// rather than silently normalizing it while saving an unrelated record.
function safeJsonNumbers(value) {
  const pending = [value];
  while (pending.length) {
    const item = pending.pop();
    if (typeof item === 'number') {
      if (!Number.isFinite(item) || (Number.isInteger(item) && !Number.isSafeInteger(item))) return false;
    } else if (item && typeof item === 'object') {
      for (const key of Object.keys(item)) pending.push(item[key]);
    }
  }
  return true;
}

function strictProgress(raw) {
  try {
    const root = raw === null ? { notes: [], walks: [], exhibits: [], photos: [] } : JSON.parse(raw);
    if (!root || typeof root !== 'object' || Array.isArray(root) || !safeJsonNumbers(root)) return null;
    if (raw !== null && JSON.stringify(root) !== raw) return null;
    return { raw, root, view: progressView(root) };
  } catch {
    return null;
  }
}

function sourceList(root, field) {
  return Object.hasOwn(root, field) ? root[field] : [];
}

function validAlbum(items) {
  return Array.isArray(items) && items.length <= MAX_PHOTOS && items.every(photo =>
    typeof photo?.src === 'string' && /^data:image\/(webp|jpeg);base64,/.test(photo.src));
}

function appendOnce(items, id) {
  return items.includes(id) ? undefined : [...items, id];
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
  let currentPhotoSelection = null;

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

  // Synchronous per-operation read/modify/write, not a cross-tab atomic lock.
  // Each operation starts from the actual current raw data and changes one
  // field only. The last raw check detects observable conflicts, but cannot
  // eliminate another writer racing the subsequent setItem.
  function persist(field, change) {
    let exhibitsChanged = false;
    const result = status => ({ status, exhibitsChanged });
    const reject = (status = 'rejected', message = '请重新尝试，原有记录没有被覆盖。') => {
      toast('记录未保存', message);
      return result(status);
    };
    let snapshot;
    try { snapshot = strictProgress(localStorage.getItem(STORAGE)); } catch {}
    if (!snapshot) return reject('rejected', '无法核验本机记录，未覆盖原有数据。');
    exhibitsChanged = syncProgress(snapshot.view);
    const items = sourceList(snapshot.root, field);
    if (!Array.isArray(items) || (field === 'photos' && !validAlbum(items))) {
      return reject(field === 'photos' ? 'reselect' : 'rejected', '原有记录格式无法核验，未覆盖原有数据。');
    }
    const next = change(items);
    if (next === undefined) return result('duplicate');
    if (next === null) return reject('reselect', '相册已经变化，请重新选择要移除的照片。');
    // A fixed field name and an own-property spread retain all non-target
    // values, including unknown JSON keys, without a prototype setter.
    const draft = { ...snapshot.root, [field]: next };
    // Preserve the legacy initialization of absent known fields on a
    // successful write, without normalizing any existing non-target value.
    for (const known of ['notes', 'walks', 'exhibits', 'photos']) {
      if (!Object.hasOwn(draft, known)) draft[known] = [];
    }
    let raw, current;
    try {
      raw = JSON.stringify(draft);
      current = localStorage.getItem(STORAGE);
    } catch {
      return reject();
    }
    if (current !== snapshot.raw) {
      const observed = strictProgress(current);
      if (observed) exhibitsChanged = syncProgress(observed.view) || exhibitsChanged;
      return reject('conflict', '记录已变化，请重新尝试。');
    }
    try {
      localStorage.setItem(STORAGE, raw);
    } catch (error) {
      if (error?.name === 'QuotaExceededError') {
        toast('本机相册存储已满', '可以在相册里移除旧照片。');
        return result('rejected');
      }
      return reject();
    }
    exhibitsChanged = syncProgress(progressView(draft)) || exhibitsChanged;
    return result('stored');
  }

  // Keep the owner object and its arrays stable. Only a verified durable
  // snapshot (or successful write), never an uncommitted draft, reaches UI.
  function syncProgress(view) {
    const exhibitsChanged = saved.exhibits.length !== view.exhibits.length ||
      saved.exhibits.some((id, index) => id !== view.exhibits[index]);
    for (const field of ['notes', 'walks', 'exhibits', 'photos']) {
      const target = saved[field], source = view[field];
      if (target.length === source.length && target.every((item, index) => item === source[index])) continue;
      target.length = source.length;
      for (let index = 0; index < source.length; index++) target[index] = source[index];
    }
    return exhibitsChanged;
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
    // A gallery tile owns the exact full album that was rendered, not a
    // later object reference or a single title/image identifier. One shared
    // sequence per render; no per-tile photo data duplication.
    let album = null;
    if (selected === 'photos') {
      let snapshot;
      try { snapshot = strictProgress(localStorage.getItem(STORAGE)); } catch {}
      if (snapshot) {
        syncProgress(snapshot.view);
        const items = sourceList(snapshot.root, 'photos');
        if (validAlbum(items)) album = items;
      }
    }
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
        for (const [index, photo] of saved.photos.entries()) {
          const selection = album ? { album, index, item: album[index] } : null;
          const button = action('', () => showPhoto(photo, selection));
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

  function showPhoto(photo, selection) {
    currentPhoto = photo;
    currentPhotoSelection = selection;
    byId('preview-image').src = photo.src;
    byId('preview-image').alt = photo.title;
    byId('preview-caption').textContent = photo.title;
    preview.hidden = false;
    byId('preview-back').focus({ preventScroll: true });
  }

  function closePreview() {
    preview.hidden = true;
    currentPhoto = null;
    currentPhotoSelection = null;
    byId('preview-image').removeAttribute('src');
  }

  function writeNote() {
    if (!nearby || lastState?.inside || lastState?.driving || lastState?.overview) return false;
    const result = persist('notes', items => appendOnce(items, nearby.id));
    if (result.status === 'stored') {
      audio.playCheckpoint();
      toast('手记已记录', nearby.name);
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
    const result = persist('photos', items => [photo, ...items].slice(0, MAX_PHOTOS));
    if (result.status !== 'stored') return;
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
      const result=persist('walks',items=>appendOnce(items,route.id));
      const stored=result.status==='stored'||result.status==='duplicate';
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
    const selection = currentPhotoSelection;
    const result = persist('photos', items => {
      if (!selection || !Number.isInteger(selection.index) || selection.index < 0 || selection.index >= items.length ||
          JSON.stringify(items) !== JSON.stringify(selection.album) ||
          JSON.stringify(items[selection.index]) !== JSON.stringify(selection.item)) return null;
      // Even two fully equal entries retain distinct ordinals in the verified
      // sequence. This is not a persistent identity across changed albums/ABA.
      return items.filter((_, index) => index !== selection.index);
    });
    if (result.status === 'stored' || result.status === 'reselect' || result.status === 'conflict') {
      closePreview();
      render();
    }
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
      if (!museumExhibits.some(exhibit=>exhibit.id===id)) {
        return {fresh:false,count:saved.exhibits.length,total:museumExhibits.length};
      }
      const result = persist('exhibits', items => appendOnce(items, id));
      const fresh = result.status === 'stored';
      if ((fresh || result.exhibitsChanged) && open && selected === 'exhibits') render();
      if (fresh) {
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
