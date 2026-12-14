// Mingzhu Walk v2.0 — Rich Game Systems Module:
// 1. High-detail player vehicle kit + 3-car Garage (Sedan / SUV / Sports Car) + Tire Dust/Spray
// 2. 5-Mode Weather & Time-of-Day system (晴日 / 黄昏 / 夜景 / 小雨 / 清晨) + GPU Rain Particles
// 3. 10 Hefei Mingzhu Landmarks Check-in + Timed Delivery Challenge + Compass & Speedometer HUD + Photo Mode

const WEATHER_ORDER = ['sunny', 'dusk', 'night', 'rain', 'dawn'];
const WEATHER_META = {
  sunny: {
    label: '晴日', duskVal: 0.0, nightFlag: false,
    sunColor: 0xfff5d8, sunY: 122, sunInt: 2.45,
    hemiSky: 0xfff8ea, hemiGround: 0x96a89a, hemiInt: 1.55,
    fogColor: 0xcbe0eb, fogSmooth: 0.00132, fogHigh: 0.00072, fogOverview: 0.00040,
    exposure: 0.99, wind: 0.85, rain: false, lamps: false,
  },
  dusk: {
    label: '黄昏', duskVal: 0.88, nightFlag: true,
    sunColor: 0xffa95a, sunY: 56, sunInt: 1.85,
    hemiSky: 0xffc694, hemiGround: 0x62505c, hemiInt: 1.15,
    fogColor: 0xe2ad8c, fogSmooth: 0.00148, fogHigh: 0.00084, fogOverview: 0.00046,
    exposure: 1.08, wind: 1.1, rain: false, lamps: true,
  },
  night: {
    label: '夜景', duskVal: 1.0, nightFlag: true,
    sunColor: 0x5c7db8, sunY: 85, sunInt: 0.58,
    hemiSky: 0x26385c, hemiGround: 0x161b26, hemiInt: 0.68,
    fogColor: 0x101829, fogSmooth: 0.00175, fogHigh: 0.00112, fogOverview: 0.00058,
    exposure: 0.96, wind: 0.75, rain: false, lamps: true,
  },
  rain: {
    label: '小雨', duskVal: 0.35, nightFlag: true,
    sunColor: 0xb9cad8, sunY: 95, sunInt: 1.18,
    hemiSky: 0x9cb1c2, hemiGround: 0x4b565c, hemiInt: 1.15,
    fogColor: 0x8fa4b2, fogSmooth: 0.00215, fogHigh: 0.00145, fogOverview: 0.00068,
    exposure: 0.94, wind: 2.35, rain: true, lamps: true,
  },
  dawn: {
    label: '清晨', duskVal: 0.52, nightFlag: false,
    sunColor: 0xffd19e, sunY: 64, sunInt: 1.95,
    hemiSky: 0xffdfc4, hemiGround: 0x6d7d82, hemiInt: 1.25,
    fogColor: 0xead4c2, fogSmooth: 0.00155, fogHigh: 0.00088, fogOverview: 0.00045,
    exposure: 1.04, wind: 0.95, rain: false, lamps: false,
  },
};

export const CAR_PRESETS = [
  {
    id: 'sedan', name: '流线轿跑 · 琥珀金', short: '轿跑',
    color: 0xdba94b, plate: '皖A·D8868', plateBg: '#1c8a52', plateFg: '#ffffff',
    scale: [1.0, 1.0, 1.0], maxFwd: 20, maxSport: 26, maxRev: 8,
    spoiler: false, roofRack: false, wheelbase: 2.7,
  },
  {
    id: 'suv', name: '城市 SUV · 星河银', short: 'SUV',
    color: 0xb8c5d1, plate: '皖A·8629M', plateBg: '#1d4ea8', plateFg: '#ffffff',
    scale: [1.08, 1.18, 1.05], maxFwd: 18.5, maxSport: 24, maxRev: 7.5,
    spoiler: false, roofRack: true, wheelbase: 2.85,
  },
  {
    id: 'sport', name: '烈焰超跑 · 赛道红', short: '超跑',
    color: 0xc92c28, plate: '皖A·F0551', plateBg: '#1c8a52', plateFg: '#ffffff',
    scale: [1.07, 0.90, 1.05], maxFwd: 25, maxSport: 32, maxRev: 9,
    spoiler: true, roofRack: false, wheelbase: 2.55,
  },
];

const LANDMARK_DEFS = [
  { id: 'mall', name: '正大广场', key: 'mall', desc: '金寨路地标购物中心' },
  { id: 'mingzhu', name: '明珠广场', key: 'mingzhuNortheastApron', desc: '合肥经开区核心广场' },
  { id: 'oufeng', name: '欧风街', key: 'mingzhuD1Walk', desc: '欧式风情步行街区' },
  { id: 'huadi', name: '华地润园', key: 'huadiSouthGate', desc: '繁华大道南侧社区' },
  { id: 'huiyuan', name: '徽园 · 玉石馆', key: 'huiyuanJadeMuseum', desc: '徽派园林文化地标' },
  { id: 'feicui', name: '翡翠公园', key: 'feicuiNorthwestPlaza', desc: '翡翠湖畔亲水公园' },
  { id: 'hechai', name: '合柴 1972', key: 'hechaiEastwalk', desc: '红砖工业文创街区' },
  { id: 'museum', name: '安徽博物院', key: 'museumWestGate', desc: '天鹅湖畔文化地标' },
  { id: 'olympic', name: '奥体中心', key: 'olympicFitnessEastGate', desc: '合肥体育中心主馆' },
  { id: 'sams', name: '山姆会员店', key: 'samsEntry', desc: '经开区会员制商超' },
];

const SAVE_KEY = 'mingzhu.v2.progress';

function makePlateTexture(THREE, text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 72;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 72);
  g.strokeStyle = '#ffffffcc';
  g.lineWidth = 4;
  g.strokeRect(4, 4, 248, 64);
  g.fillStyle = fg;
  g.font = '700 38px "PingFang SC", "Microsoft YaHei", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 38);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGameplay(env) {
  const { THREE, scene, car, getGroundY, places, audio, callbacks, onWeatherChange } = env;

  let saved = { visited: [], deliveries: 0, carIndex: 0, outfitIndex: 0 };
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
    if (Array.isArray(raw.visited)) saved.visited = raw.visited;
    if (Number.isInteger(raw.deliveries)) saved.deliveries = raw.deliveries;
    if (Number.isInteger(raw.carIndex) && CAR_PRESETS[raw.carIndex]) saved.carIndex = raw.carIndex;
    if (Number.isInteger(raw.outfitIndex)) saved.outfitIndex = raw.outfitIndex;
  } catch {}

  const visited = new Set(saved.visited);
  let deliveries = saved.deliveries;
  let carIndex = saved.carIndex;
  let outfitIndex = saved.outfitIndex;
  let weatherIndex = 0;
  let photoMode = false;
  let activeMission = null;
  let toastTimer = null;

  function persist() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        visited: [...visited], deliveries, carIndex, outfitIndex,
      }));
    } catch {}
  }

  function showToast(title, sub = '') {
    const box = document.getElementById('game-toast');
    if (!box) return;
    box.innerHTML = `<strong>${title}</strong>${sub ? `<span>${sub}</span>` : ''}`;
    box.hidden = false;
    box.classList.remove('pop');
    void box.offsetWidth;
    box.classList.add('pop');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.hidden = true; }, 3400);
  }

  // -------------------------------------------------------------------------
  // 1. Realistic Player Car Exterior/Interior Kit + 3-Car Garage + Tire Dust
  // -------------------------------------------------------------------------
  const carKit = new THREE.Group();
  carKit.name = 'player-car-detail-kit';
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, metalness: 0.88, roughness: 0.16 });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, metalness: 0.25, roughness: 0.55 });
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0x242120, metalness: 0.08, roughness: 0.82 });
  const drlMat = new THREE.MeshBasicMaterial({ color: 0xfff8e8 });
  const tailBarMat = new THREE.MeshBasicMaterial({ color: 0xff2c22 });
  const brakeCaliperMat = new THREE.MeshStandardMaterial({ color: 0xd62420, metalness: 0.4, roughness: 0.35 });

  // Soft feathered radial headlight light-pool texture on the road surface (zero hard polygon edges!)
  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = 256;
  poolCanvas.height = 256;
  const pg = poolCanvas.getContext('2d');
  const grad = pg.createRadialGradient(128, 224, 8, 128, 128, 122);
  grad.addColorStop(0, 'rgba(255, 244, 206, 0.92)');
  grad.addColorStop(0.35, 'rgba(255, 236, 184, 0.46)');
  grad.addColorStop(0.72, 'rgba(255, 228, 168, 0.12)');
  grad.addColorStop(1, 'rgba(255, 224, 160, 0.0)');
  pg.fillStyle = grad;
  pg.fillRect(0, 0, 256, 256);
  const poolTex = new THREE.CanvasTexture(poolCanvas);
  const beamMat = new THREE.MeshBasicMaterial({
    map: poolTex, transparent: true, opacity: 0.62, depthWrite: false, blending: 2,
  });

  // Front grille & chrome trim bar
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.24, 0.07), darkTrimMat);
  grille.position.set(0, 0.50, 2.13);
  carKit.add(grille);
  const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.045, 0.085), chromeMat);
  grilleBar.position.set(0, 0.57, 2.14);
  carKit.add(grilleBar);
  const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 14), chromeMat);
  emblem.rotation.x = Math.PI / 2;
  emblem.position.set(0, 0.61, 2.15);
  carKit.add(emblem);

  // Dual LED DRL headlight bars + soft road headlight glow pools for dusk/night/rain
  const headlightCones = [];
  for (const sx of [-1, 1]) {
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.055, 0.06), drlMat);
    drl.position.set(sx * 0.65, 0.68, 2.09);
    drl.rotation.y = -sx * 0.14;
    carKit.add(drl);

    const poolGeo = new THREE.PlaneGeometry(3.4, 13.5);
    poolGeo.rotateX(-Math.PI / 2);
    const pool = new THREE.Mesh(poolGeo, beamMat);
    pool.position.set(sx * 0.72, 0.07, 8.9);
    pool.visible = false;
    carKit.add(pool);
    headlightCones.push(pool);

    // Side mirrors
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.06), darkTrimMat);
    arm.position.set(sx * 0.96, 1.03, 0.55);
    carKit.add(arm);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.14), chromeMat);
    cap.position.set(sx * 1.04, 1.05, 0.52);
    carKit.add(cap);

    // Dual exhaust tips
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 10), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(sx * 0.56, 0.31, -2.13);
    carKit.add(pipe);
  }

  // Full-width LED tail light bar
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.065, 0.05), tailBarMat);
  tailBar.position.set(0, 0.84, -2.11);
  carKit.add(tailBar);

  // Shark-fin roof antenna
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11, 0.22), darkTrimMat);
  fin.position.set(0, 1.46, -0.78);
  fin.rotation.x = -0.25;
  carKit.add(fin);

  // Visible cabin silhouette (dashboard + steering wheel + twin seats)
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.24, 0.42), cabinMat);
  dash.position.set(0, 0.88, 0.42);
  carKit.add(dash);
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.024, 8, 18), darkTrimMat);
  wheelRing.position.set(0.36, 0.99, 0.26);
  wheelRing.rotation.x = -0.32;
  carKit.add(wheelRing);
  for (const sx of [-0.36, 0.36]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.16), cabinMat);
    seat.position.set(sx, 0.96, -0.34);
    seat.rotation.x = -0.18;
    carKit.add(seat);
  }

  // Front & rear Hefei license plates
  const plateGeo = new THREE.PlaneGeometry(0.46, 0.13);
  const frontPlateMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const rearPlateMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const frontPlate = new THREE.Mesh(plateGeo, frontPlateMat);
  frontPlate.position.set(0, 0.41, 2.17);
  carKit.add(frontPlate);
  const rearPlate = new THREE.Mesh(plateGeo, rearPlateMat);
  rearPlate.position.set(0, 0.56, -2.14);
  rearPlate.rotation.y = Math.PI;
  carKit.add(rearPlate);

  // Optional Sports Car GT rear spoiler
  const spoilerGrp = new THREE.Group();
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.055, 0.28), darkTrimMat);
  wing.position.set(0, 1.18, -1.96);
  wing.rotation.x = 0.08;
  spoilerGrp.add(wing);
  for (const sx of [-0.56, 0.56]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.18), darkTrimMat);
    strut.position.set(sx, 1.07, -1.94);
    spoilerGrp.add(strut);
  }
  carKit.add(spoilerGrp);

  // Optional SUV roof rails
  const rackGrp = new THREE.Group();
  for (const sx of [-0.56, 0.56]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 1.48), chromeMat);
    rail.position.set(sx, 1.46, -0.12);
    rackGrp.add(rail);
  }
  carKit.add(rackGrp);

  // Red sport brake calipers near wheels
  for (const z of [-1.29, 1.29]) {
    for (const sx of [-0.74, 0.74]) {
      const cal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.14), brakeCaliperMat);
      cal.position.set(sx, 0.34, z);
      carKit.add(cal);
    }
  }
  car.add(carKit);

  // Locate body paint mesh on car to recolor cleanly across presets
  const paintMesh = car.children.find(c => c.isMesh && c.material && 'clearcoat' in c.material && c.material.roughness > 0.15);

  function applyCarPreset(index, notify = false) {
    carIndex = ((index % CAR_PRESETS.length) + CAR_PRESETS.length) % CAR_PRESETS.length;
    const preset = CAR_PRESETS[carIndex];
    car.scale.set(...preset.scale);
    if (paintMesh) {
      paintMesh.material.color.setHex(preset.color);
      paintMesh.material.clearcoat = 1.0;
      paintMesh.material.clearcoatRoughness = 0.08;
      paintMesh.material.metalness = preset.id === 'suv' ? 0.42 : 0.32;
      paintMesh.material.roughness = 0.22;
      paintMesh.material.envMapIntensity = 1.35;
    }
    spoilerGrp.visible = preset.spoiler;
    rackGrp.visible = preset.roofRack;
    const tex = makePlateTexture(THREE, preset.plate, preset.plateBg, preset.plateFg);
    frontPlateMat.map?.dispose();
    frontPlateMat.map = tex;
    frontPlateMat.needsUpdate = true;
    rearPlateMat.map = tex;
    rearPlateMat.needsUpdate = true;
    const btn = document.getElementById('carPreset');
    if (btn) btn.textContent = '座驾 · ' + preset.short;
    persist();
    if (notify) showToast('已切换座驾', preset.name + ' · 极速 ' + Math.round(preset.maxSport * 3.6) + ' km/h');
  }
  applyCarPreset(carIndex, false);

  // Tire Dust / Rain Spray Particles (1 InstancedMesh Draw Call!)
  const DUST_COUNT = 32;
  const dustGeo = new THREE.SphereGeometry(0.24, 6, 5);
  const dustMat = new THREE.MeshBasicMaterial({ color: 0xd8dce0, transparent: true, opacity: 0.32, depthWrite: false });
  const dustMesh = new THREE.InstancedMesh(dustGeo, dustMat, DUST_COUNT);
  dustMesh.frustumCulled = false;
  const dustPool = Array.from({ length: DUST_COUNT }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.5 }));
  let dustCursor = 0;
  let dustCooldown = 0;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < DUST_COUNT; i++) {
    dummy.position.set(0, -99, 0);
    dummy.scale.setScalar(0.001);
    dummy.updateMatrix();
    dustMesh.setMatrixAt(i, dummy.matrix);
  }
  scene.add(dustMesh);

  function spawnDust(x, y, z, vx, vz, isRain) {
    const p = dustPool[dustCursor];
    dustCursor = (dustCursor + 1) % DUST_COUNT;
    p.x = x + (Math.random() - 0.5) * 0.25;
    p.y = y + 0.16;
    p.z = z + (Math.random() - 0.5) * 0.25;
    p.vx = vx * 0.18 + (Math.random() - 0.5) * 0.9;
    p.vy = isRain ? 0.8 + Math.random() * 0.7 : 0.45 + Math.random() * 0.5;
    p.vz = vz * 0.18 + (Math.random() - 0.5) * 0.9;
    p.maxLife = isRain ? 0.36 : 0.48;
    p.life = p.maxLife;
  }

  // -------------------------------------------------------------------------
  // 2. 5-Mode Weather & Time-of-Day + GPU Rain Particles (1 Draw Call!)
  // -------------------------------------------------------------------------
  const RAIN_COUNT = 750;
  const rainGeo = new THREE.BoxGeometry(0.022, 0.78, 0.022);
  const rainMat = new THREE.MeshBasicMaterial({ color: 0xd8ecff, transparent: true, opacity: 0.42, depthWrite: false });
  const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;
  const rainDrops = Array.from({ length: RAIN_COUNT }, () => ({
    ox: (Math.random() - 0.5) * 58,
    oy: Math.random() * 26,
    oz: (Math.random() - 0.5) * 58,
    spd: 20 + Math.random() * 9,
  }));
  scene.add(rainMesh);

  function setWeather(index, notify = false) {
    weatherIndex = ((index % WEATHER_ORDER.length) + WEATHER_ORDER.length) % WEATHER_ORDER.length;
    const key = WEATHER_ORDER[weatherIndex];
    const cfg = WEATHER_META[key];
    rainMesh.visible = cfg.rain;
    dustMat.color.setHex(cfg.rain ? 0xcbe0f0 : 0xd6c8b6);
    onWeatherChange(key, cfg);
    const btn = document.getElementById('light');
    if (btn) btn.textContent = '天气 · ' + cfg.label;
    if (notify) showToast('环境切换 · ' + cfg.label, cfg.rain ? '微风细雨，行车注意减速' : key === 'night' ? '夜景霓虹与车灯已开启' : '');
  }

  // -------------------------------------------------------------------------
  // 3. 10 Landmark Checkpoints + Timed Delivery Mission
  // -------------------------------------------------------------------------
  const landmarks = LANDMARK_DEFS.map(def => {
    const pos = places[def.key];
    if (!pos) return null;
    const [x, z] = pos;
    const y = getGroundY(x, z);
    const grp = new THREE.Group();
    grp.position.set(x, y, z);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.2, 0.14, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0xffd166 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.35;
    grp.add(ring);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 1.85, 22, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffcc55, transparent: true, opacity: 0.22, depthWrite: false, side: 2, blending: 2 })
    );
    beam.position.y = 11.2;
    grp.add(beam);

    const gem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.72, 1.5, 6),
      new THREE.MeshBasicMaterial({ color: 0xffe9a6 })
    );
    gem.position.y = 3.2;
    grp.add(gem);

    grp.visible = !visited.has(def.id);
    scene.add(grp);
    return { ...def, x, y, z, grp, ring, gem };
  }).filter(Boolean);

  // Mission target beacon (emerald beam)
  const missionBeacon = new THREE.Group();
  const mRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.8, 0.18, 10, 32),
    new THREE.MeshBasicMaterial({ color: 0x3ee88a })
  );
  mRing.rotation.x = Math.PI / 2;
  mRing.position.y = 0.4;
  missionBeacon.add(mRing);
  const mBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 2.5, 42, 18, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x2ce68a, transparent: true, opacity: 0.28, depthWrite: false, side: 2, blending: 2 })
  );
  mBeam.position.y = 21;
  missionBeacon.add(mBeam);
  missionBeacon.visible = false;
  scene.add(missionBeacon);

  function updateLandmarkCounter() {
    const el = document.getElementById('landmark-count');
    if (el) el.textContent = `地标 ${visited.size}/${landmarks.length}`;
    const delEl = document.getElementById('delivery-count');
    if (delEl) delEl.textContent = deliveries > 0 ? `送达 ${deliveries}` : '';
  }
  updateLandmarkCounter();

  function startOrCancelMission(px, pz) {
    const btn = document.getElementById('missionBtn');
    const card = document.getElementById('mission-hud');
    if (activeMission) {
      activeMission = null;
      missionBeacon.visible = false;
      if (btn) btn.textContent = '接单挑战';
      if (card) card.hidden = true;
      showToast('已取消配送挑战');
      return;
    }
    const candidates = landmarks.filter(lm => {
      const d = Math.hypot(lm.x - px, lm.z - pz);
      return d >= 220 && d <= 1600;
    });
    const pool = candidates.length ? candidates : landmarks.filter(lm => Math.hypot(lm.x - px, lm.z - pz) > 120);
    if (!pool.length) return;
    const target = pool[Math.floor(Math.random() * pool.length)];
    const dist = Math.hypot(target.x - px, target.z - pz);
    const timeLimit = Math.round(Math.max(40, dist / 11 + 22));
    activeMission = { target, dist, timeLimit, remaining: timeLimit };
    missionBeacon.position.set(target.x, target.y, target.z);
    missionBeacon.visible = true;
    if (btn) btn.textContent = '取消接单';
    if (card) card.hidden = false;
    audio.playMissionStart();
    showToast('新配送单 · 前往 ' + target.name, `距离约 ${Math.round(dist)} 米 · 限时 ${timeLimit} 秒（建议开车前往）`);
  }

  function togglePhotoMode(force) {
    photoMode = typeof force === 'boolean' ? force : !photoMode;
    document.body.classList.toggle('photo-mode', photoMode);
    const btn = document.getElementById('photoBtn');
    if (btn) btn.setAttribute('aria-pressed', String(photoMode));
    if (photoMode) showToast('拍照模式已开启', '按 P 或 Esc 恢复界面');
  }

  // Bind HUD buttons
  document.getElementById('carPreset')?.addEventListener('click', () => applyCarPreset(carIndex + 1, true));
  document.getElementById('outfitBtn')?.addEventListener('click', () => {
    outfitIndex = (outfitIndex + 1) % 4;
    persist();
    callbacks.onOutfitChange?.(outfitIndex);
    const names = ['商务夹克', '活力运动', '学院背包', '休闲风衣'];
    showToast('已更换穿搭', names[outfitIndex]);
  });
  document.getElementById('soundBtn')?.addEventListener('click', () => {
    audio.setEnabled(!audio.enabled);
    syncSoundBtn();
  });
  document.getElementById('photoBtn')?.addEventListener('click', () => togglePhotoMode());
  document.getElementById('hornBtn')?.addEventListener('click', () => audio.playHorn());

  function syncSoundBtn() {
    const btn = document.getElementById('soundBtn');
    if (!btn) return;
    btn.textContent = audio.enabled ? '音效 · 开' : '音效 · 关';
    btn.setAttribute('aria-pressed', String(audio.enabled));
  }
  syncSoundBtn();

  // Initialize weather & outfit silently
  setWeather(0, false);
  callbacks.onOutfitChange?.(outfitIndex);

  const compassEl = document.getElementById('compass-dir');
  const speedHud = document.getElementById('speed-hud');
  const speedVal = document.getElementById('speed-val');
  const gearVal = document.getElementById('gear-val');
  const leftInd = document.getElementById('turn-left');
  const rightInd = document.getElementById('turn-right');
  const missionTitle = document.getElementById('mission-title');
  const missionMeta = document.getElementById('mission-meta');
  const missionArrow = document.getElementById('mission-arrow');

  const DIRS = ['南', '东南', '东', '东北', '北', '西北', '西', '西南'];

  return {
    get preset() { return CAR_PRESETS[carIndex]; },
    get weather() { return WEATHER_ORDER[weatherIndex]; },
    get weatherCfg() { return WEATHER_META[WEATHER_ORDER[weatherIndex]]; },
    get photoMode() { return photoMode; },
    cycleWeather() { setWeather(weatherIndex + 1, true); },
    cycleCar() { applyCarPreset(carIndex + 1, true); },
    togglePhotoMode,
    toggleMission(px, pz) { startOrCancelMission(px, pz); },
    update({ dt, time, px, py, pz, heading, camYaw, driving, speed, steer, braking, throttle, shift, overview, inside }) {
      const cfg = WEATHER_META[WEATHER_ORDER[weatherIndex]];
      const absV = Math.abs(speed);

      // Update headlight cones
      const showCones = driving && cfg.lamps && !overview && !inside;
      for (const cone of headlightCones) cone.visible = showCones;
      if (driving) {
        wheelRing.rotation.z = -steer * 1.4;
      }

      // Tire dust / rain spray particles
      dustCooldown = Math.max(0, dustCooldown - dt);
      if (driving && !inside && ((cfg.rain && absV > 5.5) || (braking && absV > 6) || (Math.abs(steer) > 0.55 && absV > 10))) {
        if (dustCooldown <= 0) {
          const sinH = Math.sin(heading), cosH = Math.cos(heading);
          const rearX = px - sinH * 1.35, rearZ = pz - cosH * 1.35;
          for (const sx of [-0.72, 0.72]) {
            spawnDust(rearX + cosH * sx, py, rearZ - sinH * sx, -sinH * speed, -cosH * speed, cfg.rain);
          }
          dustCooldown = cfg.rain ? 0.045 : 0.065;
        }
      }
      let dustDirty = false;
      for (let i = 0; i < DUST_COUNT; i++) {
        const p = dustPool[i];
        if (p.life > 0) {
          p.life -= dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          const k = Math.max(0, p.life / p.maxLife);
          dummy.position.set(p.x, p.y, p.z);
          dummy.scale.setScalar((1.4 - k * 0.7) * k * (cfg.rain ? 0.75 : 1.05));
          dummy.updateMatrix();
          dustMesh.setMatrixAt(i, dummy.matrix);
          dustDirty = true;
        } else if (p.y > -90) {
          p.y = -99;
          dummy.position.set(0, -99, 0);
          dummy.scale.setScalar(0.001);
          dummy.updateMatrix();
          dustMesh.setMatrixAt(i, dummy.matrix);
          dustDirty = true;
        }
      }
      if (dustDirty) dustMesh.instanceMatrix.needsUpdate = true;

      // GPU Rain streak animation around player
      if (cfg.rain && !inside) {
        rainMesh.visible = true;
        for (let i = 0; i < RAIN_COUNT; i++) {
          const d = rainDrops[i];
          d.oy -= d.spd * dt;
          if (d.oy < -1) d.oy += 26;
          dummy.position.set(px + d.ox, py + d.oy, pz + d.oz);
          dummy.rotation.set(0, 0, 0.09);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          rainMesh.setMatrixAt(i, dummy.matrix);
        }
        rainMesh.instanceMatrix.needsUpdate = true;
      } else {
        rainMesh.visible = false;
      }

      // Landmark beacons animation & auto check-in
      if (!inside) {
        for (const lm of landmarks) {
          if (visited.has(lm.id)) continue;
          const d2 = (lm.x - px) ** 2 + (lm.z - pz) ** 2;
          lm.grp.visible = d2 < 900 * 900;
          if (lm.grp.visible) {
            lm.ring.rotation.z = time * 1.4;
            lm.gem.rotation.y = time * 1.8;
            lm.gem.position.y = 3.2 + Math.sin(time * 2.5) * 0.35;
          }
          if (d2 < 26 * 26) {
            visited.add(lm.id);
            lm.grp.visible = false;
            persist();
            updateLandmarkCounter();
            audio.playCheckpoint();
            showToast(`地标打卡成功 · ${lm.name}`, `${lm.desc}（${visited.size}/${landmarks.length}）`);
          }
        }
      }

      // Active Delivery Mission update
      if (activeMission && !inside) {
        activeMission.remaining = Math.max(0, activeMission.remaining - dt);
        const dx = activeMission.target.x - px;
        const dz = activeMission.target.z - pz;
        const dist = Math.hypot(dx, dz);
        mRing.rotation.z = time * 2.2;
        if (missionTitle) missionTitle.textContent = '送达 · ' + activeMission.target.name;
        if (missionMeta) missionMeta.textContent = `${Math.round(dist)} m · 剩余 ${Math.ceil(activeMission.remaining)}s`;
        if (missionArrow) {
          const bearing = Math.atan2(dx, dz);
          const rel = Math.atan2(Math.sin(bearing - camYaw), Math.cos(bearing - camYaw));
          missionArrow.style.transform = `rotate(${(-rel * 180 / Math.PI).toFixed(1)}deg)`;
        }
        if (dist < 28) {
          const ratio = activeMission.remaining / activeMission.timeLimit;
          const grade = ratio > 0.4 ? 'S 级飞驰' : ratio > 0.18 ? 'A 级准时' : 'B 级完成';
          deliveries++;
          persist();
          updateLandmarkCounter();
          audio.playMissionComplete();
          showToast(`送达 ${activeMission.target.name}！${grade}`, `剩余 ${Math.ceil(activeMission.remaining)} 秒 · 累计送达 ${deliveries} 单`);
          activeMission = null;
          missionBeacon.visible = false;
          const btn = document.getElementById('missionBtn');
          const card = document.getElementById('mission-hud');
          if (btn) btn.textContent = '接单挑战';
          if (card) card.hidden = true;
        } else if (activeMission.remaining <= 0) {
          showToast('配送超时', '再接一单试试看！');
          activeMission = null;
          missionBeacon.visible = false;
          const btn = document.getElementById('missionBtn');
          const card = document.getElementById('mission-hud');
          if (btn) btn.textContent = '接单挑战';
          if (card) card.hidden = true;
        }
      }

      // Compass HUD
      if (compassEl) {
        const norm = ((camYaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const idx = Math.round(norm / (Math.PI / 4)) % 8;
        const deg = Math.round(norm * 180 / Math.PI);
        compassEl.textContent = `${DIRS[idx]} ${deg}°`;
      }

      // Speedometer HUD when driving
      if (speedHud) {
        speedHud.hidden = !driving || overview || inside || photoMode;
        if (!speedHud.hidden) {
          const kmh = Math.round(absV * 3.6);
          if (speedVal) speedVal.textContent = String(kmh);
          if (gearVal) gearVal.textContent = absV < 0.3 ? 'P' : speed < -0.2 ? 'R' : shift ? 'S' : 'D';
          const blink = Math.floor(time * 2.9) % 2 === 0;
          if (leftInd) leftInd.classList.toggle('on', steer > 0.25 && blink);
          if (rightInd) rightInd.classList.toggle('on', steer < -0.25 && blink);
        }
      }
    },
  };
}
