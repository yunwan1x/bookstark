// 3D 台球大师 · 斯诺克 & 经典 15 子 (100% 本地离线 Three.js WebGL + 刚体加塞物理 + 智能 AI)
import * as THREE from './three.module.min.js';
import {
  bendMs, ease, planFootsteps, pullForStroke, railWalk, settleFootsteps,
  stanceMs, strokeMs, walkingProgress,
} from './opponent-motion.js';
import { CUE_LENGTH, CUSHION_DEPTH, RAIL_TOP, cueClearance, distanceToRail, railDepth } from './cue-clearance.js';

import { broadcastFrame, CLUB_OVERHEAD_FIXTURE, createClubRoom, makeClubCarpet } from './club-look.js';
import { fitTableViewport } from './table-viewport.js';
import { cornerPocketLook } from './corner-pocket-look.js';
import { SNOOKER_BED_MATERIAL, attachSnookerClothSpot } from './snooker-cloth-spot.js';

const $ = (id) => document.getElementById(id);
const SHOT_SECONDS = 25;

// ---------- Procedural WebAudio Sound Synthesizer ----------
class SoundFX {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.output = null;
  }
  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled && this.output) {
      // Never reconnect a graph that may still have scheduled voices.
      this.output.disconnect();
      this.output = null;
    }
  }
  connectVoice(ctx, osc, gain) {
    if (!this.output) {
      const output = ctx.createGain();
      output.gain.value = 1;
      output.connect(ctx.destination);
      this.output = output;
    }
    osc.connect(gain).connect(this.output);
  }
  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }
  cueHit(power01) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210 + power01 * 120, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.055);
    gain.gain.setValueAtTime(Math.min(0.45, 0.12 + power01 * 0.35), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    this.connectVoice(ctx, osc, gain);
    osc.start(now);
    osc.stop(now + 0.065);
  }
  ballClick(speed) {
    const ctx = this.ensure();
    if (!ctx || speed < 0.06) return;
    const now = ctx.currentTime;
    const vol = Math.min(0.5, speed * 0.11);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1650 + Math.min(900, speed * 160), now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.028);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    this.connectVoice(ctx, osc, gain);
    osc.start(now);
    osc.stop(now + 0.035);
  }
  cushionHit(speed) {
    const ctx = this.ensure();
    if (!ctx || speed < 0.08) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.065);
    gain.gain.setValueAtTime(Math.min(0.28, speed * 0.07), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    this.connectVoice(ctx, osc, gain);
    osc.start(now);
    osc.stop(now + 0.075);
  }
  pocketDrop() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const [dt, freq] of [[0, 280], [0.055, 195], [0.11, 145]]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + dt);
      osc.frequency.exponentialRampToValueAtTime(75, now + dt + 0.08);
      gain.gain.setValueAtTime(0.22, now + dt);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dt + 0.085);
      this.connectVoice(ctx, osc, gain);
      osc.start(now + dt);
      osc.stop(now + dt + 0.09);
    }
  }
}

const sfx = new SoundFX();

// ---------- Ball Color Catalogs ----------
const POOL_COLORS = {
  1: '#eab308', // Yellow
  2: '#1d4ed8', // Blue
  3: '#dc2626', // Red
  4: '#6d28d9', // Purple
  5: '#ea580c', // Orange
  6: '#15803d', // Green
  7: '#881337', // Maroon
  8: '#111827', // Black
  9: '#eab308',
  10: '#1d4ed8',
  11: '#dc2626',
  12: '#6d28d9',
  13: '#ea580c',
  14: '#15803d',
  15: '#881337',
};

const SNOOKER_COLORS = [
  { key: 'yellow', points: 2, hex: '#eab308', name: '黄球' },
  { key: 'green',  points: 3, hex: '#16a34a', name: '绿球' },
  { key: 'brown',  points: 4, hex: '#92400e', name: '棕球' },
  { key: 'blue',   points: 5, hex: '#2563eb', name: '蓝球' },
  { key: 'pink',   points: 6, hex: '#f472b6', name: '粉球' },
  { key: 'black',  points: 7, hex: '#111827', name: '黑球' },
];

// ---------- Game State ----------
const game = {
  mode: 'snooker',        // 'snooker' | 'eightball'
  camMode: 'tactical',         // 'aim' | 'tactical' | 'top'
  aiLevel: 'master',      // 'novice' | 'pro' | 'master' | 'pvp'
  tableW: 3.40,           // along X axis (length)
  tableH: 1.70,           // along Z axis (width)
  ballR: 0.038,
  pocketR: 0.078,
  pockets: [],

  aimAngle: 0,            // radians in XZ plane (0 = +X toward top cushion)
  camPitchOffset: 0,
  power: 68,              // 1..100
  pullBack: 0,            // live pullback visual 0..1
  spinX: -0.24,           // -1..1 (left/right English)
  spinY: -0.36,           // -1..1 (bottom=-1 backspin, top=+1 topspin)
  elevDeg: 6,             // 0..25

  phase: 'aiming',        // 'aiming' | 'moving' | 'ai_thinking' | 'ball_in_hand' | 'gameover'
  turn: 1,                // 1 = Player 1, 2 = AI / Player 2
  shotTimer: SHOT_SECONDS,
  shotDeadline: 0,
  placementCamera: null,
  balls: [],

  // Snooker match state
  snkScores: [0, 0],
  snkBreak: 0,
  snkOnRed: true,         // true = must hit Red, false = free color (while reds remain) or color sequence
  snkColorSeqIdx: 0,      // 0..5 during endgame color clearance
  snkBlackDecider: false, // re-spotted black after a tied frame

  // 15-Ball (8-Ball) match state
  p8Frames: [0, 0],
  p8Groups: [null, null], // 'solids' | 'stripes' | null (open table)
  isBreakShot: true,

  physicsCarry: 0, // Fractional tick, owned by this shot.

  // Shot tracking for rule adjudication
  shotFirstHit: null,
  shotRailAfterContact: false,
  shotPotted: [],
  undoStack: [],
};

// ---------- Three.js Scene Setup ----------
const canvas = $('webglCanvas');
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.07;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.05, 30);

// Procedural Studio HDRI Environment for glossy phenolic ball reflections
function createStudioEnvironment() {
  const ec = document.createElement('canvas');
  ec.width = 512; ec.height = 256;
  const ctx = ec.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#302318');
  bg.addColorStop(0.5, '#211912');
  bg.addColorStop(1, '#090706');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Rectangular reflections from the same visual three-pane warm fixture.
  ctx.fillStyle = '#ffe4b0';
  for (const x of [47, 317]) {
    ctx.fillRect(x, 48, 146, 17);
    ctx.fillStyle = '#523e2b';
    ctx.fillRect(x + 48, 48, 3, 17);
    ctx.fillRect(x + 97, 48, 3, 17);
    ctx.fillStyle = '#ffe4b0';
  }

  const tex = new THREE.CanvasTexture(ec);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromEquirectangular(tex);
  scene.environment = envRT.texture;

  tex.dispose();
  pmrem.dispose();
}

// Lights
const ambientLight = new THREE.AmbientLight(0xffe6c9, 0.43);
scene.add(ambientLight);

const tableSpot = new THREE.SpotLight(0xffebc8, 12.5, 14, Math.PI * 0.43, 0.66, 1.0);
tableSpot.position.set(0.36, 2.68, 0.02);
tableSpot.castShadow = true;
tableSpot.shadow.mapSize.set(2048, 2048);
tableSpot.shadow.bias = -0.0003;
tableSpot.shadow.normalBias = 0.002;
tableSpot.shadow.intensity = 0.28;
scene.add(tableSpot);
scene.add(tableSpot.target);

const rimLight1 = new THREE.DirectionalLight(0xc7af91, 0.18);
rimLight1.position.set(-3, 2.2, -2.5);
scene.add(rimLight1);

const rimLight2 = new THREE.DirectionalLight(0xffd6a5, 0.23);
rimLight2.position.set(3, 2.0, 2.5);
scene.add(rimLight2);

// Groups
const tableGroup = new THREE.Group();
const ballsGroup = new THREE.Group();
const guideGroup = new THREE.Group();
const cueGroup = new THREE.Group();
scene.add(tableGroup, ballsGroup, guideGroup, cueGroup);

// Shared Contact Shadow Texture
let renderPending = true;
const spriteLoader = new THREE.TextureLoader();
function loadOpponentPose(name) {
  const texture = spriteLoader.load(new URL(`./assets/${name}.webp`, import.meta.url).href,
    () => { renderPending = true; });
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const opponentTexture = loadOpponentPose('opponent');
const strideTexture = loadOpponentPose('opponent-stride');
const aimingTexture = loadOpponentPose('opponent-aim');
const loweringTexture = loadOpponentPose('opponent-lower');
const floorHeight = -0.88;
const standingClearance = 0.60;
function makeOpponentPicture(texture, columns = 24, rows = 36) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, columns, rows), new THREE.MeshBasicMaterial({
    map: texture,
    alphaTest: 0.13,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  }));
  scene.add(mesh);
  return mesh;
}
const aimingPose = makeOpponentPicture(aimingTexture, 72, 64);
const loweringPose = makeOpponentPicture(loweringTexture);
const rearGripWeights = gripWeights(aimingPose.geometry.attributes.uv);
const opponent = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 24, 36).translate(0, 0.5, 0),
  new THREE.MeshBasicMaterial({
    map: opponentTexture,
    alphaTest: 0.13,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
    side: THREE.DoubleSide,
  }));
const standingVertices = opponent.geometry.attributes.position.array.slice();
const strideSoles = [[0.086, 0.028], [0.73, 0.005]];
const aimSoles = [[0.075, 0.002], [0.495, 0.026]];
const strideHead = [0.428, 0.901];
const aimHead = [0.562, 0.887];
const loweringSoles = [[0.101, 0.004], [0.521, 0.026]];
const loweringHead = [0.580, 0.852];
opponent.renderOrder = 2;
loweringPose.renderOrder = 3;
aimingPose.renderOrder = 4;
let aiStroke = null;
let opponentRest = null;
let rackResetTimer;
let shotInputEpoch = 0;

function cancelShotInput() {
  shotInputEpoch++;
  game.pullBack = 0;
}

function humanTurn() {
  return game.turn === 1 || game.aiLevel === 'pvp';
}

function playerCanAim() {
  return humanTurn() && game.phase === 'aiming';
}
scene.add(opponent);

const contactShadowTex = (() => {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.84)');
  g.addColorStop(0.6, 'rgba(0, 0, 0, 0.26)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

// The room photo is the backdrop. The nearby floor lives in the same scene as
// the table so feet, shadows and perspective share one ground plane.
const floorFade = (() => {
  const surface = document.createElement('canvas');
  surface.width = surface.height = 256;
  const ctx = surface.getContext('2d');
  const fade = ctx.createRadialGradient(128, 128, 73, 128, 128, 127);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(0.45, '#c8c8c8');
  fade.addColorStop(1, '#000');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(surface);
})();
const roomFloor = new THREE.Mesh(new THREE.PlaneGeometry(12, 10), new THREE.MeshStandardMaterial({
  color: 0x967b64,
  map: makeClubCarpet(THREE),
  roughness: 0.98,
  alphaMap: floorFade,
  transparent: true,
  depthWrite: false,
}));
roomFloor.name = 'room-floor';
roomFloor.rotation.x = -Math.PI / 2;
roomFloor.position.y = floorHeight;
roomFloor.receiveShadow = true;
roomFloor.renderOrder = -2;
scene.add(roomFloor);

function groundShadow(opacity) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity,
  }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -1;
  return mesh;
}

const opponentShadows = [groundShadow(0.66), groundShadow(0.66)];
for (const shadow of opponentShadows) {
  shadow.scale.set(0.28, 0.22, 1);
  shadow.position.y = floorHeight + 0.003;
  scene.add(shadow);
}
const shadowPoint = new THREE.Vector3();

function placeFootShadows(feet) {
  feet.forEach(({x, z, lift}, index) => {
    const shadow = opponentShadows[index];
    shadow.position.set(x, floorHeight + 0.003, z);
    shadow.material.opacity = 0.70 - Math.min(0.47, lift * 4);
  });
}

function positionOpponentShadows(mesh, feet) {
  mesh.updateMatrixWorld();
  placeFootShadows(feet.map(([x, lift]) => {
    shadowPoint.set(x, 0, 0).applyMatrix4(mesh.matrixWorld);
    return {x: shadowPoint.x, z: shadowPoint.z, lift};
  }));
}

// ---------- Procedural Cloth & Wood Textures ----------
const CLOTH_RASTER_VARIANT = 'bookstark-club-cloth-canvas-r170-12';
const CLOTH_WIDTH = 1024, CLOTH_HEIGHT = 512;
const clothCanvases = new Map();
function createClothTexture(mode) {
  const variantMode = mode === 'snooker' ? 'snooker' : 'eightball';
  const key = [CLOTH_RASTER_VARIANT, CLOTH_WIDTH, CLOTH_HEIGHT, variantMode].join(':');
  let c = clothCanvases.get(key);
  if (!c) {
    c = generateClothCanvas(variantMode);
    clothCanvases.set(key, c);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function generateClothCanvas(mode) {
  const c = document.createElement('canvas');
  c.width = CLOTH_WIDTH; c.height = CLOTH_HEIGHT;
  const ctx = c.getContext('2d');

  const isSnooker = mode === 'snooker';
  const cloth = ctx.createRadialGradient(506, 240, 42, 506, 240, 558);
  cloth.addColorStop(0, isSnooker ? '#346228' : '#28606e');
  cloth.addColorStop(0.52, isSnooker ? '#2e5721' : '#225463');
  cloth.addColorStop(1, isSnooker ? '#234518' : '#1e4450');
  ctx.fillStyle = cloth;
  ctx.fillRect(0, 0, 1024, 512);

  const pixels = ctx.getImageData(0, 0, c.width, c.height);
  let seed = 257;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const grain = ((seed >>> 27) - 16) * 0.23;
    for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] += grain;
  }
  ctx.putImageData(pixels, 0, 0);

  ctx.strokeStyle = 'rgba(235, 232, 212, 0.66)';
  ctx.lineWidth = 1.35;
  if (mode === 'snooker') {
    // Baulk line at 20% from left (-X) & D semicircle
    const bx = 1024 * 0.21;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(bx, 256, 512 * 0.165, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();

    // Spot markers (Brown, Blue, Pink, Black)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    for (const sx of [bx, 512, 1024 * 0.75, 1024 * 0.909]) {
      ctx.beginPath();
      ctx.arc(sx, 256, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Head string line & foot spot for 15-Ball
    const hx = 1024 * 0.25;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
    ctx.beginPath();
    ctx.moveTo(hx, 0); ctx.lineTo(hx, 512);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.beginPath();
    ctx.arc(1024 * 0.75, 256, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  return c;
}

function createWoodTexture(hexBase, hexDark) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = hexBase;
  ctx.fillRect(0, 0, 512, 128);
  for (let y = 0; y < c.height; y++) {
    ctx.strokeStyle = y % 5 === 0 ? '#efbd90' : hexDark;
    ctx.globalAlpha = 0.04 + (Math.sin(y * 2.399) + 1) * 0.09;
    ctx.lineWidth = y % 7 === 0 ? 2.1 : 0.7;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(150, y + Math.sin(y * 0.045) * 23, 360, y + Math.cos(y * 0.037) * 12, 512, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ---------- Build 3D Table & Pocket Highlight Ring ----------
let pocketHighlightRing = null;

function disposeGroup(group, sharedMaps = []) {
  const geometries = new Set();
  const materials = new Set();
  const maps = new Set();
  for (const mesh of group.children) {
    geometries.add(mesh.geometry);
    materials.add(mesh.material);
    if (mesh.material.map && !sharedMaps.includes(mesh.material.map)) maps.add(mesh.material.map);
  }
  group.clear();
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const map of maps) map.dispose();
}

function bevelBox(length, width, height, bevel) {
  const x = length / 2 - bevel;
  const z = width / 2 - bevel;
  const profile = new THREE.Shape();
  profile.moveTo(-x, -z);
  profile.lineTo(x, -z);
  profile.lineTo(x, z);
  profile.lineTo(-x, z);
  profile.closePath();
  const geometry = new THREE.ExtrudeGeometry(profile, {
    depth: height - bevel * 2,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    steps: 1,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, bevel - height / 2, 0);
  const p = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    uv.setXY(i, p.getX(i) / length + 0.5, (p.getZ(i) + p.getY(i)) / (width + height) + 0.5);
  }
  return geometry;
}

const middlePocketHalfMouth = (pocketRadius) => pocketRadius * 1.08;
const cornerPocketRecess = (pocketRadius) => pocketRadius * 1.18;

function buildTable3D() {
  opponentRest = null;
  disposeGroup(tableGroup, [contactShadowTex]);
  renderer.shadowMap.needsUpdate = true;
  const isSnooker = game.mode === 'snooker';
  $('gameRoot').dataset.mode = game.mode;
  game.tableW = isSnooker ? 3.40 : 2.64;
  game.tableH = isSnooker ? 1.70 : 1.32;
  game.ballR = isSnooker ? 0.037 : 0.041;
  game.pocketR = isSnooker ? 0.076 : 0.088;

  const W = game.tableW, H = game.tableH;
  roomFloor.material.color.setHex(isSnooker ? 0xb2a18d : 0x879695);
  const hw = W / 2, hh = H / 2;

  // Playing bed
  const clothTex = createClothTexture(game.mode);
  const bedGeo = new THREE.PlaneGeometry(W, H);
  bedGeo.rotateX(-Math.PI / 2);
  const bedMat = new THREE.MeshStandardMaterial({
    map: clothTex,
    roughness: 0.86,
    metalness: 0.02,
  });
  if (isSnooker) {
    bedMat.name = SNOOKER_BED_MATERIAL;
    attachSnookerClothSpot(THREE, bedMat, game.mode);
  }
  const bedMesh = new THREE.Mesh(bedGeo, bedMat);
  bedMesh.receiveShadow = true;
  tableGroup.add(bedMesh);

  // Cushions (6 segments leaving clean openings at 4 corners + 2 middle pockets)
  const cushMat = new THREE.MeshStandardMaterial({
    color: isSnooker ? 0x2b5420 : 0x205461,
    roughness: 0.78,
  });
  const gapCorner = cornerPocketRecess(game.pocketR);
  const gapMid = middlePocketHalfMouth(game.pocketR);
  const cushThick = CUSHION_DEPTH;
  const cushH = game.ballR * 1.35;

  // Top & Bottom long cushions (2 halves each: [-hw+gapCorner .. -gapMid] and [gapMid .. hw-gapCorner])
  const halfSegLen = (hw - gapCorner) - gapMid;
  const halfCenter = (hw - gapCorner + gapMid) * 0.5;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(halfSegLen, cushH, cushThick), cushMat);
      m.position.set(sx * halfCenter, cushH * 0.5, sz * (hh + cushThick * 0.5));
      m.castShadow = true;
      m.receiveShadow = true;
      tableGroup.add(m);
    }
  }
  // Left & Right end cushions
  const endLen = H - gapCorner * 2;
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(cushThick, cushH, endLen), cushMat);
    m.position.set(sx * (hw + cushThick * 0.5), cushH * 0.5, 0);
    m.castShadow = true;
    m.receiveShadow = true;
    tableGroup.add(m);
  }

  // The carved rails stop at the pocket jaws. Grain runs along each rail.
  const woodTex = createWoodTexture(isSnooker ? '#4c2718' : '#664027', '#1e110c');
  const woodMat = new THREE.MeshPhysicalMaterial({
    map: woodTex,
    roughness: 0.38,
    clearcoat: 0.60,
    clearcoatRoughness: 0.28,
  });
  const railW = railDepth(game.mode) - CUSHION_DEPTH;
  const railH = 0.082;
  const outerW = W + 2 * (cushThick + railW);
  const outerH = H + 2 * (cushThick + railW);
  const railTop = RAIL_TOP;
  const longRail = bevelBox(halfSegLen, railW, railH, 0.013);
  const endRail = bevelBox(endLen, railW, railH, 0.013);
  const sideZ = hh + cushThick + railW / 2;
  const endX = hw + cushThick + railW / 2;
  for (const side of [-1, 1]) {
    for (const half of [-1, 1]) {
      const rail = new THREE.Mesh(longRail, woodMat);
      rail.position.set(half * halfCenter, railTop - railH / 2, side * sideZ);
      rail.receiveShadow = true;
      tableGroup.add(rail);
    }
    const rail = new THREE.Mesh(endRail, woodMat);
    rail.rotation.y = Math.PI / 2;
    rail.position.set(side * endX, railTop - railH / 2, 0);
    rail.receiveShadow = true;
    tableGroup.add(rail);
  }

  const sightMat = new THREE.MeshStandardMaterial({ color: 0xe5d6b3, roughness: 0.32 });
  const sightGeo = new THREE.CylinderGeometry(0.0075, 0.0075, 0.002, 4);
  for (const side of [-1, 1]) {
    for (const offset of [-3, -2, -1, 1, 2, 3]) {
      const sight = new THREE.Mesh(sightGeo, sightMat);
      sight.position.set(offset * W / 8, railTop + 0.001, side * sideZ);
      tableGroup.add(sight);
    }
  }

  const apronMat = woodMat.clone();
  apronMat.color.setHex(0x8b624c);
  // Only the visible near-short apron gets a low satin bounce and brighter
  // grain; no new light source and no effect on cloth or ball shading.
  const baulkApron = apronMat.clone();
  baulkApron.color.setHex(0xb68c6a);
  baulkApron.roughness = .43;
  baulkApron.clearcoat = .48;
  baulkApron.emissiveMap = woodTex;
  baulkApron.emissive.setHex(0x9d6540);
  baulkApron.emissiveIntensity = .31;
  // The apron below play stops short of each corner basket. The bed,
  // continuous rail dimensions and all six existing pocket centers stay put.
  const longApron = bevelBox(W - 0.070, 0.17, 0.25, 0.022);
  const shortApron = bevelBox(H - 0.140, 0.17, 0.25, 0.022);
  const footHeight = 0.033;
  const legTop = -0.17;
  const legBottom = floorHeight + footHeight;
  const legHeight = legTop - legBottom;
  const legGeo = new THREE.LatheGeometry([
    [.078, 0], [.1, .07], [.103, .15], [.082, .25], [.089, .32],
    [.113, .40], [.116, .49], [.105, .55], [.078, .62], [.085, .72],
    [.105, .78], [.111, .86], [.103, .93], [.102, 1],
  ].map(([radius, height]) => new THREE.Vector2(radius, (height - .5) * legHeight)), 20);
  const footGeo = new THREE.CylinderGeometry(0.077, 0.096, footHeight, 24);
  const footMat = new THREE.MeshStandardMaterial({ color: 0x463b32, roughness: 0.63, metalness: 0.25 });
  const tableShadow = groundShadow(0.64);
  tableShadow.position.y = floorHeight + 0.001;
  tableShadow.scale.set(outerW * 1.40, outerH * 1.52, 1);
  tableGroup.add(tableShadow);
  for (const side of [-1, 1]) {
    const longSide = new THREE.Mesh(longApron, apronMat);
    longSide.position.set(0, -0.145, side * (outerH / 2 - 0.1));
    const shortSide = new THREE.Mesh(shortApron, side < 0 ? baulkApron : apronMat);
    shortSide.rotation.y = Math.PI / 2;
    shortSide.position.set(side * (outerW / 2 - 0.1), -0.145, 0);
    longSide.castShadow = shortSide.castShadow = true;
    tableGroup.add(longSide, shortSide);
    for (const end of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, apronMat);
      leg.position.set(end * (hw - 0.17), (legTop + legBottom) / 2, side * (hh - 0.06));
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.name = 'table-foot';
      foot.position.set(leg.position.x, floorHeight + footHeight / 2, leg.position.z);
      leg.castShadow = foot.castShadow = true;
      leg.receiveShadow = foot.receiveShadow = true;
      const shadow = groundShadow(0.96);
      shadow.position.set(foot.position.x, floorHeight + 0.002, foot.position.z);
      shadow.scale.set(0.42, 0.33, 1);
      tableGroup.add(shadow, leg, foot);
    }
  }

  // 6 Pockets + Metal Corner Castings
  const metalMat = new THREE.MeshStandardMaterial({
    color: isSnooker ? 0xb39252 : 0xb2bac0,
    metalness: 0.55,
    roughness: 0.37,
  });
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x050709 });

  game.pockets = [
    { x: -hw - 0.012, z: -hh - 0.012 },
    { x: 0,           z: -hh - 0.022 },
    { x:  hw + 0.012, z: -hh - 0.012 },
    { x: -hw - 0.012, z:  hh + 0.012 },
    { x: 0,           z:  hh + 0.022 },
    { x:  hw + 0.012, z:  hh + 0.012 },
  ];

  const jawMat = new THREE.MeshStandardMaterial({ color: 0x171511, roughness: 0.74 });
  const pocketDepth = new THREE.CylinderGeometry(game.pocketR * 1.13, game.pocketR, 0.14, 36, 1, true);
  const pocketFloor = new THREE.CircleGeometry(game.pocketR * 1.13, 36);
  const cornerLook = cornerPocketLook(
    THREE, game.pocketR, Math.min(railTop - .014, cushH - .006), isSnooker,
    { railRecess: gapCorner, railMidOffset: cushThick + railW / 2, railMidHeight: railTop - railH / 2 },
  );
  // Keep the 2 center-pocket mouths and capture radius exactly where they
  // are. Only the decorative outer-facing metal lip is shorter and thinner.
  const midArc = Math.PI * .64;
  const midJaw = new THREE.RingGeometry(game.pocketR * 1.13, game.pocketR * 1.33, 26, 1, 0, midArc);
  const midLip = new THREE.TorusGeometry(game.pocketR * 1.15, .0042, 7, 26, midArc);
  const midMetal = new THREE.MeshStandardMaterial({
    color: isSnooker ? 0x95774d : 0xa8abad, metalness: .51, roughness: .46,
  });
  for (const p of game.pockets) {
    const hole = new THREE.Mesh(pocketFloor, holeMat);
    hole.rotation.x = -Math.PI / 2;
    hole.position.set(p.x, 0.002, p.z);
    if (p.x !== 0) {
      tableGroup.add(hole);
      cornerLook.addTo(tableGroup, p.x, p.z);
      continue;
    }
    const well = new THREE.Mesh(pocketDepth, jawMat);
    well.position.set(p.x, -.079, p.z);
    const outAngle = Math.atan2(p.z, p.x);
    const jaw = new THREE.Mesh(midJaw, midMetal);
    jaw.rotation.set(-Math.PI / 2, 0, -outAngle - midArc / 2);
    jaw.position.set(p.x, Math.min(railTop - .012, cushH - .006), p.z);
    const lip = new THREE.Mesh(midLip, midMetal);
    lip.rotation.copy(jaw.rotation);
    lip.position.copy(jaw.position);
    // The dark under-pocket basket is only rendered geometry. Its center
    // coincides with the existing rule/physics pocket above.
    const basket = new THREE.Mesh(pocketDepth, jawMat);
    basket.scale.set(.82, 1, .82);
    basket.position.set(p.x, -.196, p.z);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(game.pocketR * .82, .005, 5, 20), metalMat);
    collar.rotation.x = -Math.PI / 2;
    collar.position.set(p.x, -.098, p.z);
    tableGroup.add(hole, well, jaw, lip, basket, collar);
  }

  // Glowing Cyan Target Pocket Ring (shown when aiming at a pocketable target ball!)
  pocketHighlightRing = makeGuideGlow(game.pocketR * 3.6, 0x74eaff);
  pocketHighlightRing.rotation.x = -Math.PI / 2;
  pocketHighlightRing.position.y = 0.004;
  pocketHighlightRing.visible = false;
  tableGroup.add(pocketHighlightRing);
}

// ---------- Ball Texture Factory ----------
const ballTexCache = new Map();

function getPoolBallTexture(num) {
  const key = `pool-${num}`;
  if (ballTexCache.has(key)) return ballTexCache.get(key);

  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');

  if (num === 0) {
    // Ivory cue ball with small red spin-indicator measles spots
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#dc2626';
    for (const [x, y] of [[128, 128], [384, 128], [256, 64], [256, 192]]) {
      ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    const col = POOL_COLORS[num] || '#dc2626';
    const isStripe = num >= 9;
    if (isStripe) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = col;
      ctx.fillRect(0, 62, 512, 132);
    } else {
      ctx.fillStyle = col;
      ctx.fillRect(0, 0, 512, 256);
    }
    // Crisp white number circles on both sides
    for (const cx of [128, 384]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, 128, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 40px -apple-system, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(num), cx, 130);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  ballTexCache.set(key, tex);
  return tex;
}

// ---------- Create 3DCue Stick ----------
function buildCueStick3D() {
  while (cueGroup.children.length) cueGroup.remove(cueGroup.children[0]);
  const len = CUE_LENGTH;
  // Cue extends along -X in local space from tip at x=0 to butt at x=-len
  const tipGeo = new THREE.CylinderGeometry(0.0055, 0.0058, 0.012, 16);
  tipGeo.rotateZ(Math.PI / 2);
  tipGeo.translate(-0.006, 0, 0);
  const tip = new THREE.Mesh(tipGeo, new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.7 }));

  const ferruleGeo = new THREE.CylinderGeometry(0.0058, 0.0062, 0.018, 16);
  ferruleGeo.rotateZ(Math.PI / 2);
  ferruleGeo.translate(-0.021, 0, 0);
  const ferrule = new THREE.Mesh(ferruleGeo, new THREE.MeshStandardMaterial({ color: 0xfef3c7, metalness: 0.6, roughness: 0.25 }));

  const shaftGeo = new THREE.CylinderGeometry(0.0062, 0.0115, 0.92, 20);
  shaftGeo.rotateZ(Math.PI / 2);
  shaftGeo.translate(-0.49, 0, 0);
  const maple = createWoodTexture('#c6a06b', '#594124');
  maple.rotation = Math.PI / 2;
  maple.center.set(0.5, 0.5);
  const shaft = new THREE.Mesh(shaftGeo, new THREE.MeshStandardMaterial({ map: maple, roughness: 0.32 }));

  const buttGeo = new THREE.CylinderGeometry(0.0115, 0.0155, len - 0.95, 20);
  buttGeo.rotateZ(Math.PI / 2);
  buttGeo.translate(-0.95 - (len - 0.95) * 0.5, 0, 0);
  const butt = new THREE.Mesh(buttGeo, new THREE.MeshPhysicalMaterial({ color: 0x1e1410, roughness: 0.2, clearcoat: 0.8 }));

  cueGroup.add(tip, ferrule, shaft, butt);
}

// ---------- Aiming Guides (Ghost Ball + Trajectory + Deflection) ----------
let aimLineMesh, targetLineMesh, deflectLineMesh, ghostBallMesh, ghostRingMesh, cueRingMesh;

function makeGuideGlow(size, color) {
  const geometry = new THREE.PlaneGeometry(size, size);
  const material = new THREE.ShaderMaterial({
    uniforms: { glow: { value: new THREE.Color(color) } },
    vertexShader: `
      varying vec2 diskUv;
      void main() {
        diskUv = uv - 0.5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 glow;
      varying vec2 diskUv;
      void main() {
        float ring = abs(length(diskUv) - 0.30);
        float light = exp(-ring * 28.0) * 0.30 + exp(-ring * 155.0) * 0.82;
        gl_FragColor = vec4(glow, light * (1.0 - smoothstep(0.40, 0.50, length(diskUv))));
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Mesh(geometry, material);
}

function makeGuideLine(color, opacity) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  const material = new THREE.MeshBasicMaterial({
    color, opacity, transparent: true, side: THREE.DoubleSide, depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

function placeGuideLine(line, ax, az, bx, bz, height, width) {
  const length = Math.hypot(bx - ax, bz - az) || 1;
  const ox = (bz - az) * width / (2 * length);
  const oz = (ax - bx) * width / (2 * length);
  const position = line.geometry.attributes.position;
  position.setXYZ(0, ax + ox, height, az + oz);
  position.setXYZ(1, ax - ox, height, az - oz);
  position.setXYZ(2, bx + ox, height, bz + oz);
  position.setXYZ(3, bx - ox, height, bz - oz);
  position.needsUpdate = true;
}

function initGuides3D() {
  while (guideGroup.children.length) guideGroup.remove(guideGroup.children[0]);

  const lineMatDeflect = new THREE.LineDashedMaterial({ color: 0xe2e8f0, dashSize: 0.035, gapSize: 0.025, transparent: true, opacity: 0.72 });

  aimLineMesh = makeGuideLine(0xe5faf3, 0.72);
  targetLineMesh = makeGuideLine(0xb7f6f4, 0.66);
  deflectLineMesh = new THREE.Line(new THREE.BufferGeometry(), lineMatDeflect);

  ghostBallMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 24, 24),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      roughness: 0.15,
      clearcoat: 1.0,
    })
  );

  ghostRingMesh = makeGuideGlow(4.4, 0xc3fbff);
  ghostRingMesh.rotation.x = -Math.PI / 2;

  cueRingMesh = makeGuideGlow(4.7, 0x92f0ff);
  cueRingMesh.rotation.x = -Math.PI / 2;

  guideGroup.add(aimLineMesh, targetLineMesh, deflectLineMesh, ghostBallMesh, ghostRingMesh, cueRingMesh);
}

// ---------- Spawn & Rack Balls ----------
function makeBall(opts) {
  const R = game.ballR;
  const geo = new THREE.SphereGeometry(R, 36, 36);
  let mat;
  if (opts.poolNum !== undefined) {
    mat = new THREE.MeshPhysicalMaterial({
      map: getPoolBallTexture(opts.poolNum),
      roughness: 0.15,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.055,
      envMapIntensity: 1.55,
    });
  } else {
    mat = new THREE.MeshPhysicalMaterial({
      color: opts.hex,
      map: opts.isCue ? getPoolBallTexture(0) : null,
      roughness: 0.15,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.055,
      envMapIntensity: 1.55,
    });
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.position.set(opts.x, R, opts.z);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(R * 2.5, R * 2.5),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(opts.x, 0.001, opts.z);

  ballsGroup.add(mesh, shadow);

  return {
    id: opts.id,
    kind: opts.kind,       // 'cue' | 'red' | 'color' | 'solid' | 'stripe' | 'eight'
    points: opts.points || 0,
    poolNum: opts.poolNum || 0,
    colorKey: opts.colorKey || '',
    name: opts.name || '',
    hex: opts.hex || '#ffffff',
    spotX: opts.spotX ?? opts.x,
    spotZ: opts.spotZ ?? opts.z,
    x: opts.x,
    z: opts.z,
    vx: 0,
    vz: 0,
    wx: 0, // roll/topspin velocity component along X
    wz: 0, // roll/topspin velocity component along Z
    wy: 0, // English side-spin
    swerveX: 0,
    swerveZ: 0,
    pocketed: false,
    mesh,
    shadow,
  };
}

function setupRack() {
  clearTimeout(rackResetTimer);
  cancelShotInput();
  leaveBallPlacement();
  clearAiStroke();
  renderer.shadowMap.needsUpdate = true;
  disposeGroup(ballsGroup, [contactShadowTex, ...ballTexCache.values()]);
  game.balls = [];
  game.undoStack = [];
  game.phase = 'aiming';
  game.turn = 1;
  game.physicsCarry = 0;
  resetShotClock();
  game.shotFirstHit = null;
  game.shotRailAfterContact = false;
  game.shotPotted = [];
  game.snkBlackDecider = false;

  const W = game.tableW, H = game.tableH, R = game.ballR;
  const hw = W / 2;

  if (game.mode === 'snooker') {
    game.snkScores = [0, 0];
    game.snkBreak = 0;
    game.snkOnRed = true;
    game.snkColorSeqIdx = 0;
    game.isBreakShot = false;

    const baulkX = -hw + W * 0.21;
    const dRadius = H * 0.165;

    // Cue ball inside D-zone angled cleanly past Blue onto the Red pack
    const cueStartX = baulkX - dRadius * 0.45;
    const cueStartZ = dRadius * 0.68;
    game.balls.push(makeBall({
      id: 'cue', kind: 'cue', isCue: true, hex: '#ffffff', name: '母球',
      x: cueStartX, z: cueStartZ,
      spotX: baulkX - dRadius * 0.48, spotZ: 0,
    }));

    // 6 Snooker Colors on official spots
    const colorDefs = [
      { ...SNOOKER_COLORS[0], x: baulkX, z:  dRadius }, // Yellow (right of D looking from baulk)
      { ...SNOOKER_COLORS[1], x: baulkX, z: -dRadius }, // Green (left of D)
      { ...SNOOKER_COLORS[2], x: baulkX, z: 0 },        // Brown (center baulk)
      { ...SNOOKER_COLORS[3], x: 0,      z: 0 },        // Blue (center spot)
      { ...SNOOKER_COLORS[4], x: hw * 0.50, z: 0 },     // Pink (pyramid spot)
      { ...SNOOKER_COLORS[5], x: hw * 0.818, z: 0 },    // Black (top spot)
    ];
    for (const cd of colorDefs) {
      game.balls.push(makeBall({
        id: cd.key, kind: 'color', colorKey: cd.key, points: cd.points,
        hex: cd.hex, name: cd.name, x: cd.x, z: cd.z, spotX: cd.x, spotZ: cd.z,
      }));
    }

    // 15 Reds in 5-row triangle behind Pink
    const apexX = hw * 0.50 + R * 2.18;
    const rowDx = R * 1.75;
    let redIdx = 1;
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col <= row; col++) {
        const rx = apexX + row * rowDx;
        const rz = (col - row * 0.5) * (R * 2.04);
        game.balls.push(makeBall({
          id: `red-${redIdx++}`, kind: 'red', points: 1, hex: '#dc2626', name: '红球',
          x: rx, z: rz,
        }));
      }
    }
    // Aim cleanly onto the outer Red ball on opening
    const outerRed = game.balls[game.balls.length - 1];
    const cueNow = game.balls[0];
    game.aimAngle = Math.atan2(outerRed.z - cueNow.z, outerRed.x - cueNow.x);
  } else {
    // Classic 15-Ball (8-Ball) Rack
    game.p8Groups = [null, null];
    game.isBreakShot = true;

    const headX = -hw + W * 0.25;
    game.balls.push(makeBall({
      id: 'cue', kind: 'cue', poolNum: 0, hex: '#ffffff', name: '母球',
      x: headX, z: 0.04, spotX: headX, spotZ: 0,
    }));

    // This game’s 15-ball rack: #8 in the middle, opposite groups in the back corners.
    const rackOrder = [
      [1],
      [9, 2],
      [10, 8, 3],
      [4, 14, 6, 11],
      [12, 5, 13, 15, 7],
    ];
    const apexX = hw * 0.50;
    const rowDx = R * 1.75;
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col <= row; col++) {
        const num = rackOrder[row][col];
        const kind = num === 8 ? 'eight' : (num < 8 ? 'solid' : 'stripe');
        game.balls.push(makeBall({
          id: `pool-${num}`, kind, poolNum: num, hex: POOL_COLORS[num],
          name: `${num}号球`,
          x: apexX + row * rowDx,
          z: (col - row * 0.5) * (R * 2.03),
        }));
      }
    }
    game.aimAngle = -0.02;
  }

  updateScoreboardUI();
}

function getCueBall() {
  return game.balls.find((b) => b.kind === 'cue');
}

// A potted ball still counts when reconstructing which group was on at impact.
function eightBallTarget(group, recentlyPotted = []) {
  if (!group) return null;
  const kind = group === 'solids' ? 'solid' : 'stripe';
  const remaining = game.balls.some(ball =>
    ball.kind === kind && (!ball.pocketed || recentlyPotted.includes(ball))
  );
  return remaining ? kind : 'eight';
}

// ---------- Legal Target Ball Check ----------
function isLegalTargetBall(ball) {
  if (!ball || ball.pocketed || ball.kind === 'cue') return false;
  if (game.mode === 'snooker') {
    const redsLeft = game.balls.some((b) => b.kind === 'red' && !b.pocketed);
    if (redsLeft) {
      return game.snkOnRed ? ball.kind === 'red' : ball.kind === 'color';
    }
    if (!game.snkOnRed && game.snkColorSeqIdx === 0) {
      // Free color right after potting the final red!
      return ball.kind === 'color';
    }
    const targetColor = SNOOKER_COLORS[Math.min(5, game.snkColorSeqIdx)];
    return ball.kind === 'color' && ball.colorKey === targetColor.key;
  } else {
    const target = eightBallTarget(game.p8Groups[game.turn - 1]);
    return target ? ball.kind === target : ball.kind === 'solid' || ball.kind === 'stripe';
  }
}

// ---------- Raycast Aiming & Ghost Ball Prediction ----------
// This only labels a clear straight line. It does not predict bank shots or
// adjust the strike. Leave a small margin at both the pocket and obstacles.
function directPocketHint(ball, cue, ux, uz, onlyPocket = null) {
  const margin = 0.002;
  const radius = game.ballR + margin;
  const pocketRadius = game.pocketR * 0.96 - margin;
  const halfW = game.tableW / 2, halfH = game.tableH / 2;
  const ax = Math.abs(ball.x), az = Math.abs(ball.z);
  if (ax > halfW - radius || az > halfH - radius) {
    // Keep the player hint conservative. An AI candidate can start close
    // to a cushion only if its whole width is already in this clear mouth.
    if (!onlyPocket || ax >= halfW || az >= halfH || ball.z * onlyPocket.z <= 0) return null;
    if (onlyPocket.x === 0) {
      if (ax >= middlePocketHalfMouth(game.pocketR) - radius) return null;
    } else {
      const recess = cornerPocketRecess(game.pocketR);
      if (ball.x * onlyPocket.x <= 0 || ax <= halfW - recess + radius || az <= halfH - recess + radius) return null;
    }
  }

  let best = null;
  for (const p of game.pockets) {
    if (onlyPocket && p !== onlyPocket) continue;
    const px = p.x - ball.x, pz = p.z - ball.z;
    const along = px * ux + pz * uz;
    if (along <= 0) continue;
    const cross = px * uz - pz * ux;
    const chord2 = pocketRadius * pocketRadius - cross * cross;
    if (chord2 <= 0) continue;

    const sx = Math.sign(p.x), sz = Math.sign(p.z);
    const toX = sx * ux > 0 ? (sx * halfW - ball.x) / ux : Infinity;
    const toZ = sz * uz > 0 ? (sz * halfH - ball.z) / uz : Infinity;
    const chord = Math.sqrt(chord2);
    const distance = Math.max(along - chord, Math.min(toX, toZ)) + margin;
    if (distance >= along + chord || (best && distance >= best.distance)) continue;
    const dx = ux * distance, dz = uz * distance;

    if (sx === 0) {
      const halfMouth = middlePocketHalfMouth(game.pocketR);
      const z = ball.z * sz - halfH, travelZ = dz * sz;
      if (guideHitsJaw(ball.x - halfMouth, z, dx, travelZ, radius) ||
          guideHitsJaw(-ball.x - halfMouth, z, -dx, travelZ, radius)) continue;
    } else {
      const recess = cornerPocketRecess(game.pocketR);
      const x = ball.x * sx, z = ball.z * sz;
      if (guideHitsJaw(halfW - recess - x, z - halfH, -dx * sx, dz * sz, radius) ||
          guideHitsJaw(halfH - recess - z, x - halfW, -dz * sz, dx * sx, radius)) continue;
    }
    if (!guideHitsBall(ball, cue, ux, uz, distance, radius)) best = { pocket: p, distance };
  }
  return best;
}

function guideHitsJaw(x, z, dx, dz, radius) {
  return sweepPocketJaw(x, z, dx, dz, x + dx, z + dz, radius) !== null;
}

function guideHitsBall(object, cue, ux, uz, length, radius) {
  const clearance2 = (game.ballR + radius) ** 2;
  return game.balls.some((b) => {
    if (b === object || b === cue || b.pocketed) return false;
    const x = b.x - object.x, z = b.z - object.z;
    const t = Math.max(0, Math.min(length, x * ux + z * uz));
    const dx = x - t * ux, dz = z - t * uz;
    return dx * dx + dz * dz < clearance2;
  });
}

// Draw only the known first leg of an object-ball line. This uses the
// visible finite cushions and ball radius, not any planned bounce or strike.
function objectGuideEnd(ball, cue, ux, uz) {
  const radius = game.ballR;
  const x = ball.x, z = ball.z;
  const halfW = game.tableW / 2, halfH = game.tableH / 2;
  if (Math.abs(x) > halfW || Math.abs(z) > halfH) return 0;

  // If the ray leaves the bed through a mouth we haven't confirmed, don't
  // draw a path out onto the apron. Otherwise retain the ordinary 0.72 m aid.
  const exitX = ux === 0 ? Infinity : (Math.sign(ux) * halfW - x) / ux;
  const exitZ = uz === 0 ? Infinity : (Math.sign(uz) * halfH - z) / uz;
  let limit = Math.min(0.72, exitX, exitZ);
  const diameter2 = (2 * radius) ** 2;
  for (const other of game.balls) {
    if (other === ball || other === cue || other.pocketed) continue;
    const bx = other.x - x, bz = other.z - z;
    const ahead = bx * ux + bz * uz;
    if (ahead <= 0 || ahead >= limit + 2 * radius) continue;
    const cross = bx * uz - bz * ux;
    const chord2 = diameter2 - cross * cross;
    if (chord2 > 0) limit = Math.min(limit, Math.max(0, ahead - Math.sqrt(chord2)));
  }

  const recess = cornerPocketRecess(game.pocketR);
  const halfMouth = middlePocketHalfMouth(game.pocketR);
  const tipX = halfW - recess, tipZ = halfH - recess;
  const checkEnd = (a, b, da, db, segmentLength) => {
    if (limit <= 0 || Math.max(b, b + db * limit) < -radius ||
        Math.min(a, a + da * limit) > segmentLength || Math.max(a, a + da * limit) < -radius) return;
    const dx = da * limit, dz = db * limit;
    const hit = sweepPocketJaw(a, b, dx, dz, a + dx, b + dz, radius);
    // Each local profile extends indefinitely into the rail. Only use its
    // contact when it belongs to the actual segment; its paired end covers
    // the other rounded shoulder. Unknown overlap gives no useful line.
    if (hit && a + dx * hit.time <= segmentLength) limit = hit.separation > 0 ? 0 : limit * hit.time;
  };
  for (const side of [-1, 1]) {
    for (const half of [-1, 1]) {
      checkEnd(half * x - halfMouth, side * z - halfH, half * ux, side * uz, tipX - halfMouth);
      checkEnd(tipX - half * x, side * z - halfH, -half * ux, side * uz, tipX - halfMouth);
      checkEnd(tipZ - half * z, side * x - halfW, -half * uz, side * ux, 2 * tipZ);
    }
  }
  return limit;
}

const SWERVE_MIN = 0.001;

function cuePowerFraction(powerPct) {
  return Math.max(0.04, Math.min(1, powerPct / 100));
}

function cueLaunchSpeed(mode, p01) {
  const maxSpeed = mode === 'snooker' ? 7.8 : 7.2;
  return 0.55 + Math.pow(p01, 1.12) * maxSpeed;
}

function cueSwerve(dx, dz, spinX, speed, elevation) {
  const elevFactor = Math.min(1, Math.max(0, (elevation - 3) / 22));
  return {
    x: -dz * spinX * elevFactor * speed * 0.55,
    z:  dx * spinX * elevFactor * speed * 0.55,
  };
}

function computeAimPrediction(angle, elevation) {
  const cue = getCueBall();
  if (!cue || cue.pocketed) return null;

  const dx = Math.cos(angle);
  const dz = Math.sin(angle);
  const R = game.ballR;
  const twoR = R * 2;

  let bestT = Infinity;
  let hitBall = null;

  for (const b of game.balls) {
    if (b === cue || b.pocketed) continue;
    const ox = b.x - cue.x;
    const oz = b.z - cue.z;
    const proj = ox * dx + oz * dz;
    if (proj <= 0) continue;
    const perp2 = (ox * ox + oz * oz) - proj * proj;
    if (perp2 >= twoR * twoR) continue;
    const t = proj - Math.sqrt(twoR * twoR - perp2);
    if (t > 0 && t < bestT) {
      bestT = t;
      hitBall = b;
    }
  }

  // Cushion intersection if no ball hit
  const hw = game.tableW / 2 - R;
  const hh = game.tableH / 2 - R;
  let wallT = Infinity;
  if (Math.abs(dx) > 1e-5) {
    const tx = ((dx > 0 ? hw : -hw) - cue.x) / dx;
    if (tx > 0) wallT = Math.min(wallT, tx);
  }
  if (Math.abs(dz) > 1e-5) {
    const tz = ((dz > 0 ? hh : -hh) - cue.z) / dz;
    if (tz > 0) wallT = Math.min(wallT, tz);
  }

  if (game.spinX) {
    const effective = elevation ?? cueClearance(game, cue, angle, game.spinX, game.spinY, game.elevDeg).elevation;
    const speed = cueLaunchSpeed(game.mode, cuePowerFraction(game.power));
    const bend = cueSwerve(dx, dz, game.spinX, speed, effective);
    if (Math.abs(bend.x) > SWERVE_MIN || Math.abs(bend.z) > SWERVE_MIN) {
      // A straight ray cannot promise a contact or pot on a bending shot.
      // Still show the initial cue direction, without drawing a fake curve.
      const length = Math.min(0.23, bestT, wallT);
      return { cue, gx: cue.x + dx * length, gz: cue.z + dz * length,
        hitBall: null, targetPocket: null, initialOnly: true };
    }
  }

  if (hitBall && bestT < wallT) {
    const gx = cue.x + dx * bestT;
    const gz = cue.z + dz * bestT;
    const nx = (hitBall.x - gx) / twoR;
    const nz = (hitBall.z - gz) / twoR;

    const pocketHint = directPocketHint(hitBall, cue, nx, nz);
    const targetPocket = pocketHint?.pocket ?? null;
    const targetLen = pocketHint?.distance ?? objectGuideEnd(hitBall, cue, nx, nz);

    // Cue ball tangent + spin/draw deflection vector
    let tx = dx - (dx * nx + dz * nz) * nx;
    let tz = dz - (dx * nx + dz * nz) * nz;
    const tLen = Math.hypot(tx, tz);
    if (tLen > 1e-4) { tx /= tLen; tz /= tLen; }
    // Top/backspin bends post-impact cue path forward/backward along normal
    const fx = tx * 0.32 + nx * (game.spinY * 0.28) - dz * (game.spinX * 0.12);
    const fz = tz * 0.32 + nz * (game.spinY * 0.28) + dx * (game.spinX * 0.12);

    return {
      cue, gx, gz, hitBall, nx, nz, targetLen, targetPocket,
      deflectX: gx + fx, deflectZ: gz + fz,
    };
  }

  const gx = cue.x + dx * Math.min(wallT, 4);
  const gz = cue.z + dz * Math.min(wallT, 4);
  return { cue, gx, gz, hitBall: null };
}

function updateGuides3D(now) {
  const show = (game.phase === 'aiming' && (game.turn === 1 || game.aiLevel === 'pvp'));
  guideGroup.visible = show;
  const cue = getCueBall();
  const aiPreparing = aiStroke?.stage === 'aim' && aiStroke.lean >= (loweringTexture.image ? 0.49 : 0.73);
  const aiFollowingThrough = aiStroke?.stage === 'strike';
  cueGroup.visible = Boolean(cue && (
    (game.phase === 'aiming' && !cue.pocketed) || aiPreparing || aiFollowingThrough
  ));
  if (pocketHighlightRing) pocketHighlightRing.visible = false;
  if (!cueGroup.visible) return;

  const R = game.ballR;
  const activeAiCue = aiPreparing || aiFollowingThrough;
  const angle = activeAiCue ? aiStroke.angle : game.aimAngle;
  const clearance = activeAiCue ? aiStroke.clearance :
    cueClearance(game, cue, angle, game.spinX, game.spinY, game.elevDeg);
  const followThrough = aiFollowingThrough ? cueFollowThrough(now) : 0;
  const pullbackDist = R * 1.11 + game.pullBack * 0.42 - followThrough;
  const cueLift = aiPreparing ? (1 - aiStroke.lean) * 0.29 : 0;
  const elevation = Math.atan(clearance.slope) - cueLift * 0.4;
  cueGroup.position.set(
    clearance.x + clearance.dx * pullbackDist,
    clearance.tipHeight + clearance.slope * pullbackDist + cueLift,
    clearance.z + clearance.dz * pullbackDist,
  );
  cueGroup.rotation.set(0, -angle, -elevation);
  const rearHand = activeAiCue ? aiStroke.pose.centerBack + 0.39 * aiStroke.pose.width : 0;
  const reach = activeAiCue ? (rearHand + 0.16 - pullbackDist) / Math.cos(elevation) : CUE_LENGTH;
  cueGroup.scale.x = Math.max(1, reach / CUE_LENGTH);

  if (!show) return;

  const pred = computeAimPrediction(game.aimAngle, clearance.elevation);
  if (!pred) return;

  const yLine = R * 0.48;
  placeGuideLine(aimLineMesh, cue.x, cue.z, pred.gx, pred.gz, yLine, 0.007);

  ghostBallMesh.visible = !pred.initialOnly;
  ghostBallMesh.scale.setScalar(R);
  ghostBallMesh.position.set(pred.gx, R, pred.gz);

  ghostRingMesh.visible = !pred.initialOnly;
  ghostRingMesh.scale.setScalar(R);
  ghostRingMesh.position.set(pred.gx, 0.003, pred.gz);

  cueRingMesh.visible = game.mode === 'eightball';
  cueRingMesh.scale.setScalar(R);
  cueRingMesh.position.set(cue.x, 0.003, cue.z);

  if (pred.hitBall) {
    const legal = isLegalTargetBall(pred.hitBall);
    ghostBallMesh.material.color.setHex(legal ? 0xffffff : 0xef4444);
    targetLineMesh.visible = pred.targetLen > 0.003;
    targetLineMesh.material.color.setHex(legal ? 0xc4f7f2 : 0xef4444);
    placeGuideLine(targetLineMesh, pred.hitBall.x, pred.hitBall.z,
      pred.hitBall.x + pred.nx * pred.targetLen, pred.hitBall.z + pred.nz * pred.targetLen, yLine, 0.006);

    deflectLineMesh.visible = true;
    deflectLineMesh.geometry.setFromPoints([
      new THREE.Vector3(pred.gx, yLine, pred.gz),
      new THREE.Vector3(pred.deflectX, yLine, pred.deflectZ),
    ]);
    deflectLineMesh.computeLineDistances();

    if (pred.targetPocket && legal && pocketHighlightRing) {
      pocketHighlightRing.visible = true;
      pocketHighlightRing.position.set(pred.targetPocket.x, 0.068, pred.targetPocket.z);
    }
  } else {
    ghostBallMesh.material.color.setHex(0xffffff);
    targetLineMesh.visible = false;
    deflectLineMesh.visible = false;
  }
}

// ---------- Save Snapshot for Undo ("悔球练习") ----------
function saveUndoSnapshot() {
  game.undoStack.push({
    turn: game.turn,
    snkScores: [...game.snkScores],
    snkBreak: game.snkBreak,
    snkOnRed: game.snkOnRed,
    snkColorSeqIdx: game.snkColorSeqIdx,
    snkBlackDecider: game.snkBlackDecider,
    p8Frames: [...game.p8Frames],
    p8Groups: [...game.p8Groups],
    isBreakShot: game.isBreakShot,
    balls: game.balls.map((b) => ({
      id: b.id, x: b.x, z: b.z, pocketed: b.pocketed,
      qx: b.mesh.quaternion.x, qy: b.mesh.quaternion.y, qz: b.mesh.quaternion.z, qw: b.mesh.quaternion.w,
    })),
  });
  if (game.undoStack.length > 12) game.undoStack.shift();
}

function undoLastShot() {
  renderer.shadowMap.needsUpdate = true;
  const snap = game.undoStack[game.undoStack.length - 1];
  if (!snap || game.phase === 'moving' ||
      (game.phase === 'gameover' && snap.turn === 2 && game.aiLevel !== 'pvp')) return;
  clearTimeout(rackResetTimer);
  cancelShotInput();
  leaveBallPlacement();
  clearAiStroke();
  game.undoStack.pop();
  game.turn = snap.turn;
  game.snkScores = [...snap.snkScores];
  game.snkBreak = snap.snkBreak;
  game.snkOnRed = snap.snkOnRed;
  game.snkColorSeqIdx = snap.snkColorSeqIdx;
  game.snkBlackDecider = snap.snkBlackDecider;
  game.p8Frames = [...snap.p8Frames];
  game.p8Groups = [...snap.p8Groups];
  game.isBreakShot = snap.isBreakShot;
  game.shotRailAfterContact = false;
  game.phase = 'aiming';
  resetShotClock();

  for (const sb of snap.balls) {
    const b = game.balls.find((x) => x.id === sb.id);
    if (!b) continue;
    b.x = sb.x; b.z = sb.z;
    b.vx = b.vz = b.wx = b.wz = b.wy = b.swerveX = b.swerveZ = 0;
    b.pocketed = sb.pocketed;
    b.mesh.visible = !sb.pocketed;
    b.shadow.visible = !sb.pocketed;
    b.mesh.position.set(b.x, game.ballR, b.z);
    b.shadow.position.set(b.x, 0.001, b.z);
    b.mesh.quaternion.set(sb.qx, sb.qy, sb.qz, sb.qw);
  }
  showBanner('已撤回上一杆 · 继续瞄准练习');
  updateScoreboardUI();
  if (!humanTurn()) startTurn(false);
}

// ---------- Execute Cue Strike ----------
function executeShot(powerPct = game.power, angle = game.aimAngle, spinX = game.spinX, spinY = game.spinY, elevDeg = game.elevDeg) {
  const playerShot = playerCanAim();
  const computerShot = !humanTurn() && game.phase === 'ai_thinking';
  if (!playerShot && !computerShot) return;
  if (playerShot && updateShotClock(performance.now())) return;
  const cue = getCueBall();
  if (!cue || cue.pocketed) return;
  if (playerShot) saveUndoSnapshot();
  cancelShotInput();

  const p01 = cuePowerFraction(powerPct);
  const speed = cueLaunchSpeed(game.mode, p01);

  const dx = Math.cos(angle);
  const dz = Math.sin(angle);

  cue.vx = dx * speed;
  cue.vz = dz * speed;

  // Topspin (+spinY) adds forward rolling velocity; Backspin (-spinY) adds strong reverse spin!
  const spinFactor = speed * 2.35;
  cue.wx = dx * (spinY * spinFactor);
  cue.wz = dz * (spinY * spinFactor);
  cue.wy = spinX * speed * 2.2;

  // Masse / Swerve impulse when cue is elevated
  const safeElevation = cueClearance(game, cue, angle, spinX, spinY, elevDeg).elevation;
  const bend = cueSwerve(dx, dz, spinX, speed, safeElevation);
  cue.swerveX = bend.x;
  cue.swerveZ = bend.z;
  game.physicsCarry = 0;

  game.shotFirstHit = null;
  game.shotRailAfterContact = false;
  game.shotPotted = [];
  game.pullBack = 0;
  game.phase = 'moving';
  updateTurnControls();

  sfx.cueHit(p01);
}

// ---------- Fixed-step rigid-body & spin physics ----------
const rollQuat = new THREE.Quaternion();
const rollAxis = new THREE.Vector3();

function headingIntoPocket(ball, axis, side, captureRadius, halfMouth, cornerTip) {
  const speed = Math.hypot(ball.vx, ball.vz);
  if (speed < 0.008) return false;
  const ux = ball.vx / speed;
  const uz = ball.vz / speed;
  return game.pockets.some((pocket) => {
    if (Math.sign(pocket[axis]) !== side) return false;
    if (pocket.x === 0) {
      if (Math.abs(ball.x) >= halfMouth) return false;
    } else if (Math.abs(axis === 'x' ? ball.z : ball.x) <= cornerTip) {
      return false; // The visible flat face continues this far.
    }
    const dx = pocket.x - ball.x;
    const dz = pocket.z - ball.z;
    const ahead = dx * ux + dz * uz;
    return ahead > 0 && ahead < captureRadius + game.ballR &&
      Math.abs(dx * uz - dz * ux) < captureRadius;
  });
}

// Local jaw: its visible rubber occupies x >= 0 and 0 <= z <= depth.
// Sweep the ball center around that profile expanded by the ball radius.
function sweepPocketJaw(x, z, dx, dz, endX, endZ, radius) {
  let time = Infinity, nx = 0, nz = 0;

  // An angled path can cross the visible flat face and pass its endpoint
  // in the same substep. Don't mistake that earlier flat hit for a jaw hit.
  if (dz > 0) {
    const t = (-radius - z) / dz;
    if (t >= 0 && t <= 1 && x + t * dx >= 0) {
      time = t;
      nz = -1;
    }
  }

  // The rounded leading edge joins the ordinary z cushion; the trailing
  // edge uses the exact same cushion depth as the visible model.
  const a = dx * dx + dz * dz;
  if (a > 0) {
    for (const end of [0, CUSHION_DEPTH]) {
      const offsetZ = z - end;
      const approach = x * dx + offsetZ * dz;
      const c = x * x + offsetZ * offsetZ - radius * radius;
      const discriminant = approach * approach - a * c;
      if (approach >= 0 || discriminant <= 0 || c < 0) continue;
      const t = (-approach - Math.sqrt(discriminant)) / a;
      if (t < 0 || t > 1 || t >= time) continue;
      const cx = x + t * dx, cz = offsetZ + t * dz;
      if (cx > 0 || (end === 0 ? cz > 0 : cz < 0)) continue;
      time = t;
      nx = cx / radius;
      nz = cz / radius;
    }
  }
  if (dx > 0) {
    const t = (-radius - x) / dx;
    const contactZ = z + t * dz;
    if (t >= 0 && t <= 1 && t < time && contactZ >= 0 && contactZ <= CUSHION_DEPTH) {
      time = t;
      nx = -1;
      nz = 0;
    }
  }

  if (Number.isFinite(time)) return { time, nx, nz, separation: 0 };

  // Ball-ball position correction can leave a ball overlapping a jaw.
  if (endX >= 0) return null;
  const toZ = endZ - Math.max(0, Math.min(CUSHION_DEPTH, endZ));
  const distance = Math.hypot(endX, toZ);
  if (distance >= radius) return null;
  return { time: 1, nx: endX / distance, nz: toZ / distance, separation: radius - distance };
}

// Location along the flat cushion at the start of the same recorded hit.
// This interpolation is for foul adjudication only; bounce/position stay unchanged.
function railTouchAlong(fromNormal, toNormal, fromAlong, toAlong, edge) {
  if (toNormal === fromNormal) return toAlong;
  const time = Math.max(0, Math.min(1, (edge - fromNormal) / (toNormal - fromNormal)));
  return fromAlong + time * (toAlong - fromAlong);
}

function applyPocketJawHit(ball, fromX, fromZ, contact, nx, nz, h, noteRail) {
  const { time, separation } = contact;
  if (separation > 0) {
    ball.x += nx * separation;
    ball.z += nz * separation;
  } else {
    ball.x = fromX + (ball.x - fromX) * time;
    ball.z = fromZ + (ball.z - fromZ) * time;
  }
  const inward = ball.vx * nx + ball.vz * nz;
  if (inward < 0) {
    noteRail(ball, -inward);
    // Same normal bounce, rolling exchange and side-spin loss as a cushion.
    ball.vx -= 1.80 * inward * nx;
    ball.vz -= 1.80 * inward * nz;
    const rollDelta = -0.40 * inward - (ball.wx * nx + ball.wz * nz);
    ball.wx += rollDelta * nx;
    ball.wz += rollDelta * nz;
    ball.vx += nz * ball.wy * 0.14;
    ball.vz -= nx * ball.wy * 0.14;
    ball.wy *= 0.55;
    const remaining = (1 - time) * h;
    ball.x += ball.vx * remaining;
    ball.z += ball.vz * remaining;
  }
}

function hitMiddlePocketJaw(ball, fromX, fromZ, radius, halfMouth, cushionZ, h, noteRail) {
  const absX = Math.abs(ball.x), absZ = Math.abs(ball.z);
  const fromAbsX = Math.abs(fromX), fromAbsZ = Math.abs(fromZ);
  if (Math.max(absZ, fromAbsZ) < cushionZ - radius ||
      Math.min(absZ, fromAbsZ) > cushionZ + CUSHION_DEPTH + radius ||
      Math.max(absX, fromAbsX) < halfMouth - radius ||
      Math.min(absX, fromAbsX) > halfMouth) return;

  const half = Math.sign(absX >= fromAbsX ? ball.x : fromX);
  const side = Math.sign(ball.z);
  const x = fromX * half - halfMouth, z = fromZ * side - cushionZ;
  const dx = (ball.x - fromX) * half, dz = (ball.z - fromZ) * side;
  const contact = sweepPocketJaw(x, z, dx, dz, ball.x * half - halfMouth, ball.z * side - cushionZ, radius);
  if (contact) applyPocketJawHit(ball, fromX, fromZ, contact, contact.nx * half, contact.nz * side, h, noteRail);
}

function hitCornerPocketJaws(ball, fromX, fromZ, radius, cushionX, cushionZ, tipX, tipZ, h, noteRail) {
  if (Math.max(Math.abs(ball.x), Math.abs(fromX)) < tipX - radius ||
      Math.max(Math.abs(ball.z), Math.abs(fromZ)) < tipZ - radius) return;
  const sx = Math.sign(ball.x), sz = Math.sign(ball.z);
  const x = fromX * sx, z = fromZ * sz;
  const dx = (ball.x - fromX) * sx, dz = (ball.z - fromZ) * sz;
  const endX = ball.x * sx, endZ = ball.z * sz;

  // The two rubber caps are the same profile, facing each other after a
  // quarter turn. Resolve the earliest of the paired rail contacts.
  const long = sweepPocketJaw(tipX - x, z - cushionZ, -dx, dz, tipX - endX, endZ - cushionZ, radius);
  const short = sweepPocketJaw(tipZ - z, x - cushionX, -dz, dx, tipZ - endZ, endX - cushionX, radius);
  if (long && (!short || long.time <= short.time)) {
    applyPocketJawHit(ball, fromX, fromZ, long, -sx * long.nx, sz * long.nz, h, noteRail);
  } else if (short) {
    applyPocketJawHit(ball, fromX, fromZ, short, sx * short.nz, -sz * short.nx, h, noteRail);
  }
}

// Render cadence only decides how many ticks to run. Keep the existing
// long-frame cap; never borrow time from a previous shot or the background.
const PHYSICS_HZ = 720;
function stepPhysics(dt) {
  if (!(dt > 0)) return;
  const ticks = game.physicsCarry + Math.min(dt, 0.033) * PHYSICS_HZ;
  game.physicsCarry = ticks % 1;
  if (ticks < 1) return;
  let moving = true;
  for (let i = Math.floor(ticks); i > 0 && moving; i--) moving = stepPhysicsTick();

  // Publish positions once, before adjudication can respot any ball.
  for (const b of game.balls) {
    if (b.pocketed) continue;
    b.mesh.position.set(b.x, game.ballR, b.z);
    b.shadow.position.set(b.x, 0.001, b.z);
  }
  if (!moving) {
    game.physicsCarry = 0;
    for (const b of game.balls) { b.vx = b.vz = b.wx = b.wz = b.wy = 0; }
    adjudicateTurnEnd();
  }
}

// Find the first closing intersection of a pair's relative path with the
// contact circle. Using an end-of-frame overlap normal skews cuts and can
// miss a thin hit entirely. Re-evaluate after every impulse (including racks).
function nextBallContact(limit, diameter) {
  const balls = game.balls;
  let first = limit;
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    if (a.pocketed) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if (b.pocketed) continue;
      const x = b.x - a.x, z = b.z - a.z;
      const vx = a.vx - b.vx, vz = a.vz - b.vz;
      const approach = x * vx + z * vz;
      if (approach <= 0) continue;
      const gap = x * x + z * z - diameter * diameter;
      if (gap > 2 * approach * first) continue;
      const discriminant = approach * approach - gap * (vx * vx + vz * vz);
      if (discriminant <= 0) continue;
      first = Math.min(first, Math.max(0, gap) / (approach + Math.sqrt(discriminant)));
    }
  }
  // Advance a fraction of a nanosecond into contact for the strict overlap
  // checks and simultaneous rail contacts; never advance beyond this tick.
  return Math.min(limit, first + 1e-10);
}

function stepPhysicsTick() {
  const elapsed = 1 / PHYSICS_HZ;
  const R = game.ballR;
  const cushionX = game.tableW / 2;
  const cushionZ = game.tableH / 2;
  const hw = cushionX - R;
  const hh = cushionZ - R;
  const halfMouth = middlePocketHalfMouth(game.pocketR);
  const recess = cornerPocketRecess(game.pocketR);
  const tipX = cushionX - recess, tipZ = cushionZ - recess;
  const pocketCaptureR = game.pocketR * 0.96;
  const rule8 = game.mode === 'eightball' && !game.isBreakShot;
  const cueRailPoints = [];
  const noteRail = (ball, speed, x = ball.x, z = ball.z) => {
    if (rule8) {
      if (game.shotFirstHit) game.shotRailAfterContact = true;
      else if (ball.kind === 'cue') cueRailPoints.push(x, z);
    }
    sfx.cushionHit(speed);
  };

  // Apply swerve once before tracing the linear motion of this tick.
  for (const b of game.balls) {
    if (b.pocketed) continue;
    if (Math.abs(b.swerveX) > SWERVE_MIN || Math.abs(b.swerveZ) > SWERVE_MIN) {
      b.vx += b.swerveX * elapsed * 1.8;
      b.vz += b.swerveZ * elapsed * 1.8;
      b.swerveX *= Math.exp(-3.2 * elapsed);
      b.swerveZ *= Math.exp(-3.2 * elapsed);
    }
  }

  // A predicted contact can be preempted by a cushion or pocket; resolve
  // only pairs actually touching below. Bound splits for jammed clusters.
  let remaining = elapsed;
  for (let pass = 0; remaining > 0; pass++) {
    const h = pass < 2 * game.balls.length ? nextBallContact(remaining, R * 2) : remaining;
    remaining -= h;
    cueRailPoints.length = 0;
    for (const b of game.balls) {
      if (b.pocketed) continue;

      const fromX = b.x, fromZ = b.z;
      b.x += b.vx * h;
      b.z += b.vz * h;

      // Slip between linear velocity (v) and rolling surface velocity (w)
      const slipX = b.vx - b.wx;
      const slipZ = b.vz - b.wz;
      const slipLen = Math.hypot(slipX, slipZ);

      const sliding = slipLen > 0.02;
      if (sliding) {
        // Sliding friction is the only change to the surface speed while it
        // differs from translation. Draw can carry the cue through zero speed.
        const muSlide = 0.78;
        const dv = Math.min(slipLen * 0.45, muSlide * h);
        const ux = slipX / slipLen;
        const uz = slipZ / slipLen;
        b.vx -= ux * dv;
        b.vz -= uz * dv;
        b.wx += ux * dv * 2.5;
        b.wz += uz * dv * 2.5;
      }

      // Retain the same linear drag, but only synchronize the spin on a
      // rolling ball. Near-zero translation alone does not stop backspin.
      const speed = Math.hypot(b.vx, b.vz);
      if (speed > 0) {
        const ratio = Math.max(0, (speed - 0.21 * h) / speed);
        b.vx *= ratio;
        b.vz *= ratio;
      }
      if (!sliding) {
        b.wx = b.vx;
        b.wz = b.vz;
      }
      b.wy *= Math.exp(-1.2 * h);

      hitMiddlePocketJaw(b, fromX, fromZ, R, halfMouth, cushionZ, h, noteRail);
      hitCornerPocketJaws(b, fromX, fromZ, R, cushionX, cushionZ, tipX, tipZ, h, noteRail);

      // The capture disk overlaps the bed. Do not pull a ball off the cloth
      // until its center crosses a cushion line on the side of this pocket.
      const outsideX = Math.abs(b.x) > hw;
      const outsideZ = Math.abs(b.z) > hh;
      let captured = false;
      if (outsideX || outsideZ) {
        for (const p of game.pockets) {
          // The capture disk extends in front of the visible mouth. Give
          // both end profiles their chance to deflect a ball before it
          // leaves the physical bed through either side of that corner.
          // A middle pocket has only a z side (its x coordinate is zero).
          const crossedMouth = (Math.abs(b.z) >= cushionZ && b.z * p.z > 0) ||
            (Math.abs(b.x) >= cushionX && b.x * p.x > 0);
          if (!crossedMouth || Math.hypot(b.x - p.x, b.z - p.z) >= pocketCaptureR) continue;
          b.pocketed = true;
          b.vx = b.vz = b.wx = b.wz = b.wy = 0;
          b.mesh.visible = false;
          b.shadow.visible = false;
          game.shotPotted.push(b);
          sfx.pocketDrop();
          captured = true;
          break;
        }
      }
      if (captured) continue;

      // A ball can cross the cushion line only while its trajectory enters a pocket.
      if (Math.abs(b.x) > hw) {
        const side = Math.sign(b.x);
        const inCornerMouth = Math.abs(b.z) > tipZ && Math.abs(b.x) < cushionX;
        if (!inCornerMouth && !headingIntoPocket(b, 'x', side, pocketCaptureR, halfMouth, tipZ)) {
          const edge = side * hw;
          const along = railTouchAlong(fromX, b.x, fromZ, b.z, edge);
          b.x = edge;
          if (b.vx * side > 0) {
            noteRail(b, Math.abs(b.vx), edge, along);
            b.vz += side * b.wy * 0.14;
            b.vx *= -0.80;
            b.wx = b.vx * 0.5;
            b.wy *= 0.55;
          }
        }
      }
      if (Math.abs(b.z) > hh) {
        const side = Math.sign(b.z);
        // Between the jaws and the bed edge, the swept shape above owns
        // contact. A sideways ball here may meet a jaw next substep even
        // when its current ray doesn't point at the capture disk.
        const inMiddleMouth = Math.abs(b.x) < halfMouth && Math.abs(b.z) < cushionZ;
        const inCornerMouth = Math.abs(b.x) > tipX && Math.abs(b.z) < cushionZ;
        if (!inMiddleMouth && !inCornerMouth && !headingIntoPocket(b, 'z', side, pocketCaptureR, halfMouth, tipX)) {
          const edge = side * hh;
          const along = railTouchAlong(fromZ, b.z, fromX, b.x, edge);
          b.z = edge;
          if (b.vz * side > 0) {
            noteRail(b, Math.abs(b.vz), along, edge);
            b.vx -= side * b.wy * 0.14;
            b.vz *= -0.80;
            b.wz = b.vz * 0.5;
            b.wy *= 0.55;
          }
        }
      }
    }

    // 4. Pairwise Ball-Ball Collisions
    const n = game.balls.length;
    const minDist = R * 2;
    for (let i = 0; i < n; i++) {
      const a = game.balls[i];
      if (a.pocketed) continue;
      for (let j = i + 1; j < n; j++) {
        const b = game.balls[j];
        if (b.pocketed) continue;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist2 = dx * dx + dz * dz;
        if (dist2 > 0 && dist2 < minDist * minDist) {
          const dist = Math.sqrt(dist2);
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minDist - dist) * 0.502;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          const rvx = a.vx - b.vx;
          const rvz = a.vz - b.vz;
          const relNormal = rvx * nx + rvz * nz;
          if (relNormal > 0) {
            if (!game.shotFirstHit && (a.kind === 'cue' || b.kind === 'cue')) {
              game.shotFirstHit = a.kind === 'cue' ? b : a;
              if (cueRailPoints.length) {
                // The cushion pass runs before the ball-pair pass. Give the
                // first ball precedence only if it was also at the cue's
                // same-substep rail point (small geometric tolerance).
                const hit = game.shotFirstHit;
                const correction = hit === a ? overlap : -overlap;
                const ox = hit.x + nx * correction, oz = hit.z + nz * correction;
                const simultaneousR2 = (minDist + 0.00025) ** 2;
                for (let j = 0; j < cueRailPoints.length; j += 2) {
                  if ((ox - cueRailPoints[j]) ** 2 + (oz - cueRailPoints[j + 1]) ** 2 <= simultaneousR2) {
                    game.shotRailAfterContact = true;
                    break;
                  }
                }
              }
            }
            sfx.ballClick(relNormal);
            const imp = relNormal * 0.96;
            a.vx -= nx * imp;
            a.vz -= nz * imp;
            b.vx += nx * imp;
            b.vz += nz * imp;
          }
        }
      }
    }
  }

  // Apply rotations in tick order; rolling axes can change within a frame.
  let anyMoving = false;
  for (const b of game.balls) {
    if (b.pocketed) continue;
    const speed = Math.hypot(b.vx, b.vz);
    const spinMag = Math.hypot(b.wx, b.wz);
    if (speed > 0.008 || spinMag > 0.015) anyMoving = true;

    // Rolling visuals advance over the same capped time as physics.
    const dispX = b.wx * elapsed;
    const dispZ = b.wz * elapsed;
    const disp = Math.hypot(dispX, dispZ);
    if (disp > 1e-5) {
      rollAxis.set(dispZ / disp, 0, -dispX / disp).normalize();
      rollQuat.setFromAxisAngle(rollAxis, disp / R);
      b.mesh.quaternion.premultiply(rollQuat);
    }
  }
  return anyMoving;
}

// ---------- Respot Ball Helper ----------
function findFreeSpot(prefX, prefZ, ignore) {
  const R = game.ballR;
  const isFree = (x, z) => game.balls.every((b) => b === ignore || b.pocketed || Math.hypot(b.x - x, b.z - z) > R * 2.08);
  if (isFree(prefX, prefZ)) return { x: prefX, z: prefZ };

  // Try official Snooker spots from Black down
  if (game.mode === 'snooker') {
    for (const b of [...game.balls].filter((x) => x.kind === 'color').reverse()) {
      if (isFree(b.spotX, b.spotZ)) return { x: b.spotX, z: b.spotZ };
    }
  }
  // Linear search toward top/center
  for (let step = 1; step < 60; step++) {
    for (const dir of [-1, 1]) {
      const tx = prefX + dir * step * R * 1.1;
      if (Math.abs(tx) < game.tableW * 0.46 && isFree(tx, prefZ)) {
        return { x: tx, z: prefZ };
      }
    }
  }
  return { x: 0, z: 0 };
}

function respotBall(b, x = b.spotX, z = b.spotZ) {
  renderer.shadowMap.needsUpdate = true;
  const pos = findFreeSpot(x, z, b);
  b.x = pos.x; b.z = pos.z;
  b.vx = b.vz = b.wx = b.wz = b.wy = b.swerveX = b.swerveZ = 0;
  b.pocketed = false;
  b.mesh.visible = true;
  b.shadow.visible = true;
  b.mesh.position.set(b.x, game.ballR, b.z);
  b.shadow.position.set(b.x, 0.001, b.z);
}

function finishSnookerFrame(label = '清台结束') {
  clearAiStroke();
  game.phase = 'gameover';
  const [first, second] = game.snkScores;
  const wins = game.aiLevel === 'pvp' ? ['玩家 1 获胜！', '玩家 2 获胜！'] : ['玩家获胜！', '电脑 AI 获胜！'];
  const outcome = first === second ? '双方平分' : wins[first > second ? 0 : 1];
  showBanner(`${label} · ${first} : ${second} · ${outcome}`);
  updateScoreboardUI();
}

// ---------- Adjudicate Rules After Balls Stop ----------
function adjudicateTurnEnd() {
  const cue = getCueBall();
  const cuePotted = game.shotPotted.some((b) => b.kind === 'cue');
  const objectPotted = game.shotPotted.filter((b) => b.kind !== 'cue');
  const pIdx = game.turn - 1;
  const oppIdx = 1 - pIdx;
  let ballInHand = false;

  if (game.mode === 'snooker') {
    const redsBefore = game.balls.some((b) => b.kind === 'red' && (!b.pocketed || objectPotted.includes(b)));
    const anyColorOn = !game.snkOnRed && (redsBefore || game.snkColorSeqIdx === 0);
    // Without a nomination control, the first color actually struck is the
    // player's choice. A different color does not become legal on the way in.
    const chosenColor = anyColorOn && game.shotFirstHit?.kind === 'color' ? game.shotFirstHit : null;
    let foulPts = 0;
    let foulReason = '';

    const expectedLegal = (b) => {
      if (!b) return false;
      if (anyColorOn) return b.kind === 'color';
      if (redsBefore) return b.kind === 'red';
      const tc = SNOOKER_COLORS[Math.min(5, game.snkColorSeqIdx)];
      return b.kind === 'color' && b.colorKey === tc.key;
    };

    if (!game.shotFirstHit) {
      foulPts = 4;
      foulReason = '未击中目标球';
    } else if (!expectedLegal(game.shotFirstHit)) {
      foulPts = Math.max(4, game.shotFirstHit.points || 4);
      foulReason = `误击${game.shotFirstHit.name}`;
    }

    if (cuePotted) {
      // A scratch is worth at least the implicitly chosen color.
      foulPts = Math.max(foulPts, 4, chosenColor?.points ?? 0);
      foulReason = '母球落袋犯规';
    }

    // Check if wrong balls were potted
    for (const pb of objectPotted) {
      if (!expectedLegal(pb) || (chosenColor && pb !== chosenColor)) {
        const chosenPenalty = chosenColor ? Math.max(4, chosenColor.points) : 0;
        foulPts = Math.max(foulPts, pb.points || 4, chosenPenalty);
        foulReason = `${pb.name}违例落袋`;
      }
    }
    // Potting multiple different colors or multiple colors in one shot is a foul
    if (!game.snkOnRed && objectPotted.length > 1) {
      foulPts = Math.max(foulPts, ...objectPotted.map((x) => x.points || 4));
      foulReason = '单杆多颗彩球落袋犯规';
    }

    // Reconstruct the table at the start of the shot; a ball potted in it was still in play.
    const black = game.balls.find((b) => b.colorKey === 'black');
    const wasInPlay = (b) => !b.pocketed || objectPotted.includes(b);
    const blackOnly = black && wasInPlay(black) && !game.balls.some((b) =>
      b !== cue && b !== black && wasInPlay(b));
    if (blackOnly && (foulPts > 0 || objectPotted.includes(black))) {
      // The first pot or foul on a lone black settles the frame, unless it makes the scores equal.
      game.snkScores[foulPts > 0 ? oppIdx : pIdx] += black.points;
      game.snkBreak = foulPts > 0 ? 0 : game.snkBreak + black.points;
      game.snkColorSeqIdx = 6;
      if (!game.snkBlackDecider && game.snkScores[0] === game.snkScores[1]) {
        game.snkBlackDecider = true;
        game.snkBreak = 0;
        game.snkOnRed = true;
        game.snkColorSeqIdx = 5;
        respotBall(black);
        // The local game draws the starter directly, without a separate nomination UI.
        game.turn = Math.random() < 0.5 ? 1 : 2;
        const starter = game.aiLevel === 'pvp' ? `玩家 ${game.turn}` : (game.turn === 1 ? '玩家' : '电脑 AI');
        startTurn(true);
        showBanner(`平分 · 重摆黑球 · ${starter}抽到先手，从 D 区开球`);
      } else {
        finishSnookerFrame(foulPts > 0 ? `末黑犯规（${foulReason}）` : game.snkBlackDecider ? '黑球加赛结束' : '清台结束');
      }
      return;
    }

    if (foulPts > 0) {
      // Respot any potted colors (and cue ball!)
      for (const pb of objectPotted) {
        if (pb.kind === 'color') respotBall(pb);
      }
      if (cuePotted) respotBall(cue, cue.spotX, cue.spotZ);

      game.snkScores[oppIdx] += foulPts;
      game.snkBreak = 0;
      game.turn = oppIdx + 1;
      game.snkOnRed = true;
      showBanner(`犯规（${foulReason}）· 对手获罚分 +${foulPts}`);
    } else if (objectPotted.length > 0) {
      // Valid pot!
      let ptsGained = 0;
      for (const pb of objectPotted) ptsGained += pb.points;
      game.snkScores[pIdx] += ptsGained;
      game.snkBreak += ptsGained;

      if (redsBefore && game.snkOnRed) {
        game.snkOnRed = false;
        game.snkColorSeqIdx = 0;
      } else if (!game.snkOnRed && game.snkColorSeqIdx === 0) {
        // The chosen colour after any red is always spotted, including yellow
        // after the final red. Clearance then starts at yellow.
        for (const pb of objectPotted) respotBall(pb);
        game.snkOnRed = true;
      } else {
        game.snkColorSeqIdx++;
      }
      showBanner(`好球！+${ptsGained} 分 · 当前单杆 ${game.snkBreak}`);
    } else {
      // Legal shot, nothing potted -> switch turn
      game.snkBreak = 0;
      game.turn = oppIdx + 1;
      game.snkOnRed = true;
    }

    // Check Snooker Game Over (all balls potted)
    const anyObjectLeft = game.balls.some((b) => b.kind !== 'cue' && !b.pocketed);
    if (!anyObjectLeft) {
      finishSnookerFrame();
      return;
    }
  } else {
    // ---------- Classic 15-Ball (8-Ball) Rules ----------
    const eightPotted = objectPotted.some((b) => b.kind === 'eight');
    const myGrp = game.p8Groups[pIdx];

    const target = eightBallTarget(myGrp, objectPotted);
    let foulReason = '';
    if (cuePotted) {
      foulReason = '母球落袋犯规';
    } else if (!game.shotFirstHit) {
      foulReason = '未击中任何目标球';
    } else if (!game.isBreakShot &&
      (target ? game.shotFirstHit.kind !== target : game.shotFirstHit.kind === 'eight')) {
      foulReason = '首球误击非目标球';
    } else if (!game.isBreakShot && objectPotted.length === 0 && !game.shotRailAfterContact) {
      foulReason = '未进球且首碰后未碰库';
    }

    if (eightPotted) {
      const won = target === 'eight' && !foulReason;
      game.p8Frames[won ? pIdx : oppIdx]++;
      const players = game.aiLevel === 'pvp' ? ['玩家 1', '玩家 2'] : ['玩家', '若岚'];
      showBanner(won ? `${players[pIdx]}打进黑 8，赢下本局` :
        `黑 8 违例落袋${foulReason ? '（' + foulReason + '）' : ''} · ${players[oppIdx]}赢下本局`);
      clearAiStroke();
      game.phase = 'gameover';
      updateScoreboardUI();
      rackResetTimer = setTimeout(setupRack, 2400);
      return;
    }

    game.isBreakShot = false;

    if (foulReason) {
      game.turn = oppIdx + 1;
      ballInHand = true;
      showBanner(`${foulReason} · 对手自由球`);
    } else if (objectPotted.length > 0) {
      if (!game.p8Groups[0]) {
        // Assign solids vs stripes based on first potted ball!
        const firstKind = objectPotted[0].kind;
        if (firstKind === 'solid' || firstKind === 'stripe') {
          const chosen = firstKind === 'solid' ? 'solids' : 'stripes';
          const other = chosen === 'solids' ? 'stripes' : 'solids';
          game.p8Groups[pIdx] = chosen;
          game.p8Groups[oppIdx] = other;
          showBanner(`开台定色：${game.turn === 1 ? '玩家' : '对手'} 锁定 ${chosen === 'solids' ? '全色球 (1-7)' : '花色球 (9-15)'}`);
        }
      } else {
        const wanted = myGrp === 'solids' ? 'solid' : 'stripe';
        const pottedOwn = objectPotted.some((b) => b.kind === wanted);
        if (!pottedOwn) {
          game.turn = oppIdx + 1;
        } else {
          showBanner('漂亮进球！继续击球');
        }
      }
    } else {
      game.turn = oppIdx + 1;
    }
  }

  startTurn(ballInHand);
}

function startTurn(ballInHand = false) {
  cancelShotInput();
  clearAiStroke();
  resetShotClock();
  if (ballInHand) {
    const cue = getCueBall();
    respotBall(cue);
  }
  if (!humanTurn()) {
    leaveBallPlacement();
    game.phase = 'ai_thinking';
    runAiTurn();
  } else if (ballInHand) {
    if (game.placementCamera === null) game.placementCamera = game.camMode;
    game.phase = 'ball_in_hand';
    setCameraMode('top');
    canvas.focus({ preventScroll: true });
  } else {
    leaveBallPlacement();
    game.phase = 'aiming';
  }
  updateScoreboardUI();
}

function resetShotClock() {
  game.shotTimer = SHOT_SECONDS;
  game.shotDeadline = performance.now() + SHOT_SECONDS * 1000;
  $('turnTimerText').textContent = `${SHOT_SECONDS}s`;
}

function updateShotClock(now) {
  if (game.mode !== 'eightball' || !humanTurn() ||
    (game.phase !== 'aiming' && game.phase !== 'ball_in_hand')) return false;
  const seconds = Math.max(0, Math.ceil((game.shotDeadline - now) / 1000));
  const displayedSeconds = Math.min(SHOT_SECONDS, seconds);
  if (displayedSeconds !== game.shotTimer) {
    game.shotTimer = displayedSeconds;
    $('turnTimerText').textContent = `${displayedSeconds}s`;
  }
  if (seconds > 0) return false;
  game.turn = 3 - game.turn;
  game.isBreakShot = false;
  showBanner('出杆超时 · 对手自由球');
  startTurn(true);
  return true;
}

function leaveBallPlacement(restoreView = true) {
  if (game.placementCamera === null) return;
  if (restoreView) setCameraMode(game.placementCamera);
  game.placementCamera = null;
}

function inCuePlacementArea(x, z) {
  const R = game.ballR;
  if (Math.abs(x) > game.tableW / 2 - R || Math.abs(z) > game.tableH / 2 - R) return false;
  if (game.mode === 'snooker' && game.snkBlackDecider) {
    const baulkX = -game.tableW / 2 + game.tableW * 0.21;
    const dRadius = game.tableH * 0.165;
    if (x > baulkX || Math.hypot(x - baulkX, z) > dRadius) return false;
  }
  return true;
}

function canPlaceCueBall(x, z) {
  if (!inCuePlacementArea(x, z)) return false;
  const R = game.ballR;
  if (game.pockets.some(p => Math.hypot(x - p.x, z - p.z) < game.pocketR + R * 0.2)) return false;
  return game.balls.every(b => b.kind === 'cue' || b.pocketed || Math.hypot(x - b.x, z - b.z) > R * 2.08);
}

function nextKeyboardCuePlacement(cue, [dx, dz]) {
  const step = 0.045;
  const maxSteps = Math.ceil((dx ? game.tableW : game.tableH) / step);
  // An in-hand ball can be lifted past obstructions. Stop at the first
  // legal preview point, and never search past the bed or the D boundary.
  for (let n = 1; n <= maxSteps; n++) {
    const x = cue.x + dx * step * n, z = cue.z + dz * step * n;
    if (!inCuePlacementArea(x, z)) return null;
    if (canPlaceCueBall(x, z)) return { x, z };
  }
  return null;
}

function placeCueBall(x, z, confirm) {
  if (game.phase !== 'ball_in_hand' || !humanTurn() || updateShotClock(performance.now())) return;
  if (!canPlaceCueBall(x, z)) {
    if (confirm) showBanner(game.mode === 'snooker' && game.snkBlackDecider
      ? '请在 D 区内摆放母球' : '请选择台面内的空位摆放母球');
    return;
  }
  respotBall(getCueBall(), x, z);
  if (!confirm) return;
  leaveBallPlacement();
  game.phase = 'aiming';
  clearTimeout(bannerTimer);
  $('broadcastBanner').hidden = true;
  updateTurnControls();
}

// ---------- Smart Computer AI Opponent (Novice / Pro / Master) ----------
function hasClearLine(ax, az, bx, bz, ignoreA, ignoreB) {
  const dx = bx - ax, dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) return true;
  const ux = dx / len, uz = dz / len;
  const clearance = game.ballR * 1.98;
  for (const b of game.balls) {
    if (b.pocketed || b === ignoreA || b === ignoreB) continue;
    const ox = b.x - ax, oz = b.z - az;
    const proj = ox * ux + oz * uz;
    if (proj <= 0 || proj >= len) continue;
    const perp = Math.abs(ox * uz - oz * ux);
    if (perp < clearance) return false;
  }
  return true;
}

function runAiTurn() {
  if (game.phase !== 'ai_thinking') return;
  const cue = getCueBall();
  if (!cue || cue.pocketed) return;

  const legalBalls = game.balls.filter((b) => isLegalTargetBall(b));
  let best = null;
  let bestScore = -Infinity;
  const twoR = game.ballR * 2;

  for (const tb of legalBalls) {
    for (const p of game.pockets) {
      const tpx = p.x - tb.x, tpz = p.z - tb.z;
      const tpDist = Math.hypot(tpx, tpz);
      const ux = tpx / tpDist, uz = tpz / tpDist;

      // Required ghost ball impact center
      const gx = tb.x - ux * twoR;
      const gz = tb.z - uz * twoR;

      // Must be inside playable cushion bounds
      if (Math.abs(gx) > game.tableW / 2 - game.ballR || Math.abs(gz) > game.tableH / 2 - game.ballR) continue;

      const cgx = gx - cue.x, cgz = gz - cue.z;
      const cgDist = Math.hypot(cgx, cgz);
      if (cgDist < 0.02) continue;
      const cudx = cgx / cgDist, cudz = cgz / cgDist;

      // Cut angle cosine (1.0 = dead straight, < 0.2 = razor-thin cut)
      const cutCos = cudx * ux + cudz * uz;
      if (cutCos < 0.20) continue;

      if (!hasClearLine(cue.x, cue.z, gx, gz, cue, tb)) continue;
      if (!hasClearLine(tb.x, tb.z, p.x, p.z, tb, cue)) continue;
      // Rank only direct pots with a clear rubber mouth. This does not
      // change the safety fallback, ranking, or difficulty jitter.
      if (!directPocketHint(tb, cue, ux, uz, p)) continue;

      const score = cutCos * 120 - cgDist * 18 - tpDist * 22 + (tb.points || 2) * 5;
      if (score > bestScore) {
        bestScore = score;
        best = {
          angle: Math.atan2(cgz, cgx),
          power: Math.min(88, Math.max(36, 34 + (cgDist + tpDist) * 18 + (1 - cutCos) * 20)),
          spinY: cutCos > 0.75 ? -0.35 : 0.15,
          spinX: 0,
        };
      }
    }
  }

  // Fallback safety / thin contact shot if no open pot exists
  if (!best && legalBalls.length > 0) {
    const tb = legalBalls[0];
    best = {
      angle: Math.atan2(tb.z - cue.z, tb.x - cue.x) + 0.015,
      power: 46,
      spinY: -0.2,
      spinX: 0,
    };
  }

  if (!best) {
    game.phase = 'aiming';
    return;
  }

  // Difficulty angular jitter
  const jitterMap = { novice: 0.038, pro: 0.012, master: 0.0022 };
  const maxJitter = jitterMap[game.aiLevel] ?? 0.003;
  const finalAngle = best.angle + (Math.random() * 2 - 1) * maxJitter;

  game.aimAngle = finalAngle;
  game.spinX = best.spinX;
  game.spinY = best.spinY;
  updateSpinUI();
  setPowerUI(Math.round(best.power));

  const clearance = cueClearance(game, cue, finalAngle, best.spinX, best.spinY, 4);
  const margin = railDepth(game.mode) + standingClearance;
  const pose = aimingPoseLayout(clearance);
  const footBack = pose.centerBack + 0.215 * pose.width;
  const stance = {
    x: clearance.x + clearance.dx * footBack - clearance.dz * 0.035,
    z: clearance.z + clearance.dz * footBack + clearance.dx * 0.035,
  };
  keepStandingPoseOutsideTable();
  const path = railWalk(opponent.position, cue, finalAngle, game.tableW / 2 + margin, game.tableH / 2 + margin, stance);
  const next = path.at(0.08);
  standRight.setFromMatrixColumn(camera.matrixWorld, 0);
  const mirror = (next.x - opponent.position.x) * standRight.x + (next.z - opponent.position.z) * standRight.z < 0 ? -1 : 1;
  const startFeet = (mirror > 0 ? [-0.095, 0.047] : [0.047, -0.095]).map(offset => ({
    x: opponent.position.x + standRight.x * offset,
    z: opponent.position.z + standRight.z * offset,
  }));
  const aimFeet = aimSoles.map(([u]) => aimGroundPoint(clearance, pose, u));
  const ordered = mirror > 0 ? aimFeet : [...aimFeet].reverse();
  const walkFeet = ordered.map(foot => ({
    x: THREE.MathUtils.lerp(stance.x, foot.x, 0.51),
    z: THREE.MathUtils.lerp(stance.z, foot.z, 0.51),
  }));
  aiStroke = {
    shot: best,
    clearance,
    pose,
    mirror,
    lean: 0,
    angle: finalAngle,
    started: performance.now(),
    walkMs: Math.max(380, 200 + path.distance * 850),
    path,
    position: path.at(0),
    footsteps: planFootsteps(path, startFeet, walkFeet),
    aimFeet: ordered,
    feet: startFeet,
    cameraFocus: null,
    origin: { x: cue.x, z: cue.z },
    stage: 'walk',
    strikeTime: null,
  };
  game.elevDeg = 4;
  $('elevSlider').value = game.elevDeg;
  updateSpinUI();
  setAiStage('walk', '若岚正在走向出杆位');
}

function setAiStage(stage, message) {
  if (aiStroke) aiStroke.stage = stage;
  if (stage) $('gameRoot').dataset.aiAction = stage;
  else delete $('gameRoot').dataset.aiAction;
  if (message) showBanner(message);
}

function clearAiStroke() {
  if (aiStroke?.strikeTime != null) opponentRest = aiStroke.path.destination;
  aiStroke = null;
  game.pullBack = 0;
  setAiStage('');
}

function updateAiStroke(now) {
  if (!aiStroke) return;
  const stroke = aiStroke;
  if (stroke.strikeTime !== null) {
    const elapsed = now - stroke.strikeTime;
    if (elapsed >= 420 && stroke.stage === 'strike') setAiStage('watch');
    stroke.lean = 1 - ease((elapsed - 430) / 510);
    return;
  }

  const elapsed = Math.max(0, now - stroke.started);
  const afterWalk = elapsed - stroke.walkMs;
  if (afterWalk < 0) {
    const progress = walkingProgress(elapsed / stroke.walkMs);
    stroke.position = stroke.path.at(progress);
    stroke.feet = stroke.footsteps.at(progress);
    return;
  }

  stroke.position = stroke.path.destination;
  stroke.feet = settleFootsteps(stroke.footsteps.landing, stroke.aimFeet, afterWalk / stanceMs);
  if (stroke.stage === 'walk') setAiStage('aim', '若岚正在瞄准');
  stroke.lean = ease((afterWalk - stanceMs) / bendMs);
  const cueTime = afterWalk - stanceMs - bendMs;
  if (cueTime < strokeMs) {
    game.pullBack = pullForStroke(cueTime, stroke.shot.power / 100);
    return;
  }

  stroke.strikeTime = now;
  setAiStage('strike', '若岚出杆');
  executeShot(stroke.shot.power, stroke.angle, stroke.shot.spinX, stroke.shot.spinY, 4);
}

// ---------- HUD & Scoreboard Rendering ----------
let bannerTimer = null;
function showBanner(text) {
  const el = $('broadcastBanner');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { el.hidden = true; }, 2900);
}

function computeSnookerRemaining() {
  const reds = game.balls.filter((b) => b.kind === 'red' && !b.pocketed).length;
  let rem = reds * 8; // each red + potential black
  if (!game.snkOnRed) rem += 7; // The next chosen colour can still score up to seven.
  for (const b of game.balls) {
    if (b.kind === 'color' && !b.pocketed) rem += b.points;
  }
  return rem;
}

function updateTurnControls() {
  const placing = game.phase === 'ball_in_hand';
  $('btnShootNow').disabled = !playerCanAim();
  $('placementHint').hidden = !placing;
  $('camSwitchGroup').querySelectorAll('[data-cam]').forEach(button => {
    button.disabled = placing;
  });
}

function updatePoolGroupLabel(id, player, group, openLabel) {
  const label = $(id);
  const short = group ? (group === 'solids' ? '全色球' : '花色球') : '待定花色';
  const full = group ? `${short} (${group === 'solids' ? '1-7' : '9-15'})` : openLabel;
  label.querySelector('.group-label-full').textContent = `${player} · ${full}`;
  label.querySelector('.group-label-compact').textContent = short;
}

function updateScoreboardUI() {
  updateTurnControls();
  const isSnk = game.mode === 'snooker';
  $('gameRoot').classList.toggle('local-match', game.aiLevel === 'pvp');
  $('scoreboardSnooker').hidden = !isSnk;
  $('scoreboard15Ball').hidden = isSnk;
  $('aiDifficultySnooker').style.display = isSnk ? '' : 'none';

  const aiNames = { novice: '新手级', pro: '职业级', master: '大师级', pvp: '玩家 2' };
  const oppTitle = game.aiLevel === 'pvp' ? '玩家 2' : `若岚 · ${aiNames[game.aiLevel]} AI`;
  const turn = game.phase === 'gameover' ? '本局结束' :
    game.turn === 1 ? '玩家 1 出杆' : game.aiLevel === 'pvp' ? '玩家 2 出杆' : '若岚出杆';
  for (const id of ['snkTurnLabel', 'p8TurnLabel']) {
    if ($(id).textContent !== turn) $(id).textContent = turn;
  }

  if (isSnk) {
    $('snkPlayerCard').classList.toggle('is-active', game.turn === 1);
    $('snkAiCard').classList.toggle('is-active', game.turn === 2);
    $('snkOpponentName').textContent = oppTitle;
    $('snkP1Score').textContent = String(game.snkScores[0]);
    $('snkP2Score').textContent = String(game.snkScores[1]);

    $('snkP1Break').hidden = game.turn !== 1;
    $('snkP2Break').hidden = game.turn !== 2;
    $('snkP1Break').textContent = `单杆 ${game.turn === 1 ? game.snkBreak : 0}`;
    $('snkP2Break').textContent = `单杆 ${game.turn === 2 ? game.snkBreak : 0}`;

    const redsLeft = game.balls.some((b) => b.kind === 'red' && !b.pocketed);
    if (redsLeft) {
      if (game.snkOnRed) {
        $('snkTargetOrb').style.setProperty('--orb', '#dc2626');
        $('snkTargetText').textContent = '目标球: 红球 (1分)';
      } else {
        $('snkTargetOrb').style.setProperty('--orb', '#38bdf8');
        $('snkTargetText').textContent = '目标球: 任意彩球 (2-7分)';
      }
    } else if (!game.snkOnRed && game.snkColorSeqIdx === 0) {
      $('snkTargetOrb').style.setProperty('--orb', '#38bdf8');
      $('snkTargetText').textContent = '目标球: 任意彩球 (2-7分)';
    } else {
      const tc = SNOOKER_COLORS[Math.min(5, game.snkColorSeqIdx)];
      $('snkTargetOrb').style.setProperty('--orb', tc.hex);
      $('snkTargetText').textContent = `目标球: ${tc.name} (${tc.points}分)`;
    }
    $('snkRemainingText').textContent = `台面剩余: ${computeSnookerRemaining()}`;
  } else {
    $('p8PlayerCard').classList.toggle('is-active', game.turn === 1);
    $('p8AiCard').classList.toggle('is-active', game.turn === 2);
    $('p8MatchScore').textContent = `${game.p8Frames[0]} : ${game.p8Frames[1]}`;

    const g1 = game.p8Groups[0];
    const g2 = game.p8Groups[1];
    updatePoolGroupLabel('p8P1GroupLabel', '玩家', g1, '开球定花色 (1-7)');
    updatePoolGroupLabel('p8P2GroupLabel', oppTitle, g2, '待定花色 (9-15)');

    renderMiniBallsRow($('p8P1Balls'), g1 === 'stripes' ? [9,10,11,12,13,14,15] : [1,2,3,4,5,6,7]);
    renderMiniBallsRow($('p8P2Balls'), g2 === 'solids' ? [1,2,3,4,5,6,7] : [9,10,11,12,13,14,15]);
  }
}

function renderMiniBallsRow(container, nums) {
  container.innerHTML = '';
  for (const n of nums) {
    const bObj = game.balls.find((x) => x.poolNum === n);
    const pocketed = bObj ? bObj.pocketed : false;
    const div = document.createElement('div');
    div.className = 'mini-ball' + (n >= 9 ? ' is-stripe' : '') + (pocketed ? ' is-pocketed' : '');
    div.style.setProperty('--mc', POOL_COLORS[n]);
    div.innerHTML = `<span>${n}</span>`;
    container.appendChild(div);
  }
}

function setPowerUI(pct) {
  game.power = Math.max(5, Math.min(100, Math.round(pct)));
  $('powerPctText').textContent = `${game.power}%`;
  $('powerGaugeWrap').setAttribute('aria-valuenow', game.power);
  $('powerFill').style.height = `${game.power}%`;
}

function updateSpinUI() {
  const rx = 50 + game.spinX * 36;
  const ry = 50 - game.spinY * 36;
  $('spinReticle').style.left = `${rx}%`;
  $('spinReticle').style.top = `${ry}%`;

  let vTxt = '中杆';
  if (game.spinY > 0.22) vTxt = '高杆';
  else if (game.spinY < -0.22) vTxt = '低杆';

  let hTxt = '';
  if (game.spinX < -0.18) hTxt = '左塞';
  else if (game.spinX > 0.18) hTxt = '右塞';
  else hTxt = vTxt === '中杆' ? '定杆' : (vTxt === '高杆' ? '跟进' : '缩杆');

  $('spinLabel').textContent = `${vTxt}${hTxt}`;
  $('elevLabel').textContent = `抬杆 ${game.elevDeg}°`;
}

// ---------- Camera Controller (3D Aim / 3D Tactical / 2D Top) ----------
const camTarget = new THREE.Vector3();
const camDesired = new THREE.Vector3();

function applyCameraFov(fov) {
  if (camera.fov === fov) return;
  camera.fov = fov;
  camera.updateProjectionMatrix();
}

const fitCamera = new THREE.PerspectiveCamera();
const fitPoint = new THREE.Vector3();
const playfieldHud = {
  snooker: $('scoreboardSnooker'),
  eightball: $('scoreboard15Ball'),
  tools: document.querySelector('.top-right-hud'),
  touchHint: document.querySelector('.touch-aim-hint'),
  left: document.querySelector('.spin-card'),
  right: document.querySelector('.power-card'),
};
let fitView = null, fitKey = '';
const fitObserver = new ResizeObserver(() => {
  fitKey = '';
  renderPending = true;
});
for (const el of Object.values(playfieldHud)) fitObserver.observe(el);

function clearTableViewport() {
  if (camera.view?.enabled) camera.clearViewOffset();
}

function fitVisibleTable(view) {
  const width = window.innerWidth, height = window.innerHeight;
  const key = [view, game.mode, width, height].join(':');
  if (fitKey !== key) {
    fitKey = key;
    fitCamera.fov = camera.fov;
    fitCamera.aspect = width / Math.max(1, height);
    fitCamera.position.copy(camDesired);
    fitCamera.lookAt(camTarget);
    fitCamera.updateProjectionMatrix();
    fitCamera.updateMatrixWorld();

    const bound = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0, game.ballR * 2]) {
      fitPoint.set(x * (game.tableW / 2 + game.ballR), y, z * (game.tableH / 2 + game.ballR)).project(fitCamera);
      const sx = (1 + fitPoint.x) * width / 2, sy = (1 - fitPoint.y) * height / 2;
      bound.left = Math.min(bound.left, sx);
      bound.right = Math.max(bound.right, sx);
      bound.top = Math.min(bound.top, sy);
      bound.bottom = Math.max(bound.bottom, sy);
    }

    const rect = (el) => el.getClientRects().length ? el.getBoundingClientRect() : null;
    fitView = fitTableViewport(width, height, bound, {
      top: [playfieldHud[game.mode], playfieldHud.tools, playfieldHud.touchHint].map(rect).filter(Boolean),
      left: rect(playfieldHud.left),
      right: rect(playfieldHud.right),
    });
  }
  if (!fitView) return clearTableViewport();
  if (!camera.view?.enabled || camera.view.offsetX !== fitView[2] ||
      camera.view.offsetY !== fitView[3] || camera.view.width !== fitView[4] ||
      camera.view.height !== fitView[5]) camera.setViewOffset(...fitView);
}

// Match the split-scoreboard landscape layout. Move the rendered sightline
// below the top controls without changing the cue camera's eye, lens or yaw.
const compactAimViewport = window.matchMedia(
  '(min-width: 480px) and (max-width: 900px) and (max-height: 479px) and (orientation: landscape)'
);
function composeFirstPersonView() {
  if (!compactAimViewport.matches) return clearTableViewport();
  const width = window.innerWidth, height = window.innerHeight;
  // Snooker brings more near-side color balls into the lower corners, so
  // it only needs a small accent below the thinner two-player scoreboard.
  const drop = game.mode === 'snooker'
    ? Math.min(15, Math.round(height * .035))
    : Math.min(42, Math.round(height * .125));
  const view = camera.view;
  if (!view?.enabled || view.offsetX !== 0 || view.offsetY !== -drop ||
      view.width !== width || view.height !== height) {
    camera.setViewOffset(width, height, 0, -drop, width, height);
  }
}

function updateCamera(dt = 1 / 60) {
  clubFixture.visible = game.camMode !== 'top';
  if (aiStroke && game.camMode === 'aim') {
    clearTableViewport();
    applyCameraFov(42);
    const { x, z } = aiStroke.position;
    const dx = Math.cos(aiStroke.angle);
    const dz = Math.sin(aiStroke.angle);
    const range = Math.max(1.04, 1.30 / camera.aspect);
    const framing = aiStroke.strikeTime === null ? aiStroke.lean : 1;
    const distance = (2.18 + 0.21 * framing) * range;
    camDesired.set(x - (dx + dz * 1.27) * distance,
      (1.46 - 0.22 * framing) * range,
      z + (-dz + dx * 1.27) * distance);
    camTarget.set(x * 0.58 + aiStroke.origin.x * 0.42,
      0.11 - 0.06 * framing,
      z * 0.58 + aiStroke.origin.z * 0.42);
    if (!aiStroke.cameraFocus) {
      const depth = Math.max(1, camera.position.distanceTo(camTarget));
      aiStroke.cameraFocus = camera.getWorldDirection(new THREE.Vector3())
        .multiplyScalar(depth).add(camera.position);
    }
    camera.position.lerp(camDesired, 1 - Math.exp(-dt * 5.3));
    aiStroke.cameraFocus.lerp(camTarget, 1 - Math.exp(-dt * 7.0));
    camera.lookAt(aiStroke.cameraFocus);
    return;
  }
  const cue = getCueBall();
  const cx = cue && !cue.pocketed ? cue.x : 0;
  const cz = cue && !cue.pocketed ? cue.z : 0;

  if (game.camMode === 'aim' && (game.phase === 'aiming' || game.phase === 'ai_thinking') && cue && !cue.pocketed) {
    applyCameraFov(42);
    // Original first-person aiming geometry and input remain unchanged.
    const distBack = (game.mode === 'snooker' ? 0.68 : 0.72) * Math.max(1, 0.9 / camera.aspect);
    const height = 0.30 + Math.max(0, game.camPitchOffset);
    camDesired.set(
      cx - Math.cos(game.aimAngle) * distBack,
      height,
      cz - Math.sin(game.aimAngle) * distBack
    );
    camTarget.set(
      cx + Math.cos(game.aimAngle) * 0.95,
      -0.135,
      cz + Math.sin(game.aimAngle) * 0.95
    );
    camera.position.lerp(camDesired, 0.18);
    camera.lookAt(camTarget);
    composeFirstPersonView();
  } else if (game.camMode === 'top') {
    applyCameraFov(42);
    // Original top-down geometry doubles as the ball-in-hand placement view.
    const h = (game.mode === 'snooker' ? 4.35 : 3.45) * Math.max(1, 1.35 / camera.aspect);
    camDesired.set(0, h, 0.001);
    camera.position.copy(camDesired);
    camTarget.set(0, 0, 0);
    camera.lookAt(camTarget);
    fitVisibleTable('top');
  } else {
    const frame = broadcastFrame(game.mode === 'snooker', camera.aspect);
    applyCameraFov(frame.fov);
    camDesired.set(...frame.position);
    camTarget.set(...frame.target);
    camera.position.lerp(camDesired, 1 - Math.exp(-dt * 12));
    camera.lookAt(camTarget);
    fitVisibleTable('tactical');
  }
}

// ---------- Desktop Mouse & Keyboard Controls ----------
const standDirection = new THREE.Vector3();
const standRight = new THREE.Vector3();
const standUp = new THREE.Vector3();
const standOffset = new THREE.Vector3();
const facePosition = new THREE.Vector3();
const standExit = new THREE.Vector3();

function configureStandingPose(texture, height, mirror = 1) {
  const pose = texture.image ? texture : opponentTexture;
  opponent.material.map = pose;
  if (pose.image) opponent.scale.set(mirror * height * pose.image.width / pose.image.height, height, 1);
  opponent.lookAt(camera.position.x, floorHeight, camera.position.z);
  opponent.updateMatrixWorld();
}

function setPoseVisibility(mesh, show, opacity) {
  mesh.visible = Boolean(show && opacity > 0.002);
  mesh.material.opacity = opacity;
  mesh.material.alphaTest = Math.max(0.001, 0.13 * opacity);
}

function setStandingVertices(feet, head, braced = 0) {
  const position = opponent.geometry.attributes.position;
  const footOffsets = feet ? strideSoles.map(([u, v], i) => opponent.worldToLocal(
    new THREE.Vector3(feet[i].x, floorHeight + (feet[i].lift || 0), feet[i].z)
  ).sub(new THREE.Vector3(u - 0.5, v, 0))) : null;
  const headOffset = head ? opponent.worldToLocal(head.clone())
    .sub(new THREE.Vector3(strideHead[0] - 0.5, strideHead[1], 0)) : null;

  for (let i = 0; i < position.count; i++) {
    const x = standingVertices[i * 3];
    const y = standingVertices[i * 3 + 1];
    let dx = 0, dy = 0, dz = 0;
    if (footOffsets) {
      // Each sole uses a fixed world contact until it is the swinging foot.
      // Keep the printed cue straight where its shaft borders the rear leg.
      const shaft = 1 - THREE.MathUtils.smoothstep(Math.abs(x + 0.372), 0.012, 0.034);
      const sole = (1 - THREE.MathUtils.smoothstep(y, 0.09, 0.49)) *
        (1 - shaft * 0.94 * THREE.MathUtils.smoothstep(y, 0.095, 0.22));
      const right = THREE.MathUtils.smoothstep(x, -0.18, 0.12);
      const [left, rightFoot] = footOffsets;
      dx += sole * THREE.MathUtils.lerp(left.x, rightFoot.x, right);
      dy += sole * THREE.MathUtils.lerp(left.y, rightFoot.y, right);
      dz += sole * THREE.MathUtils.lerp(left.z, rightFoot.z, right);
    }
    if (headOffset) {
      const upper = THREE.MathUtils.smoothstep(y, 0.31, 0.84);
      dx += headOffset.x * upper;
      dy += headOffset.y * upper;
      dz += headOffset.z * upper;
    }
    const hips = 1 - THREE.MathUtils.smoothstep(Math.abs(y - 0.50), 0, 0.28);
    position.setXYZ(i, x + dx, y + dy - hips * braced * 0.031, dz);
  }
  position.needsUpdate = true;
  opponent.geometry.computeBoundingSphere();
}

function aimingPoseLayout(clearance) {
  const handBack = Math.max(0.17, clearance.outsideRail - 0.31);
  const height = Math.min(1.65, (clearance.tipHeight + clearance.slope * handBack - floorHeight) / 0.63);
  const image = aimingTexture.image;
  const width = height * (image ? image.width / image.height : 0.96);
  const centerBack = Math.max(handBack + 0.43 * width, clearance.outsideRail + 0.16 * width + 0.035);
  const handHeight = (x, y) => (
    (clearance.tipHeight + clearance.slope * (centerBack - (x - 0.5) * width) - floorHeight) / y
  );
  const gripHeight = handHeight(0.11, 0.67);
  const bridgeHeight = handHeight(0.93, 0.63);
  const rise = (bridgeHeight - gripHeight) / 0.82;
  const leftHeight = THREE.MathUtils.clamp(gripHeight - 0.11 * rise, 1.23, 1.68);
  const rightHeight = THREE.MathUtils.clamp(bridgeHeight + 0.07 * rise, 1.23, 1.68);
  return { width, centerBack, leftHeight, rightHeight };
}

function cueFollowThrough(now) {
  return Math.min(0.04, Math.max(0, now - aiStroke.strikeTime) * 0.00022);
}

function aimGroundPoint(clearance, pose, u) {
  const back = pose.centerBack - (u - 0.5) * pose.width;
  return {
    x: clearance.x + clearance.dx * back - clearance.dz * 0.035,
    z: clearance.z + clearance.dz * back + clearance.dx * 0.035,
  };
}

function aimingHead(stroke) {
  const {clearance, pose} = stroke;
  const [u, v] = aimHead;
  const {x, z} = aimGroundPoint(clearance, pose, u);
  return new THREE.Vector3(x, floorHeight + v * THREE.MathUtils.lerp(pose.leftHeight, pose.rightHeight, u), z);
}

function placeLoweringPose(stroke, head, height) {
  const {clearance, pose} = stroke;
  const center = aimGroundPoint(clearance, pose, (aimSoles[0][0] + aimSoles[1][0]) / 2);
  const image = loweringTexture.image;
  const width = height * image.width / image.height;
  const soleCenter = (loweringSoles[0][0] + loweringSoles[1][0]) / 2;
  const shift = (soleCenter - 0.5) * width;
  loweringPose.position.set(center.x + clearance.dx * shift, floorHeight, center.z + clearance.dz * shift);
  loweringPose.rotation.y = -stroke.angle;
  loweringPose.scale.set(width, height, 1);
  loweringPose.updateMatrixWorld();

  const footOffsets = loweringSoles.map(([u, v], i) => {
    const floor = aimGroundPoint(clearance, pose, aimSoles[i][0]);
    return loweringPose.worldToLocal(new THREE.Vector3(floor.x, floorHeight, floor.z))
      .sub(new THREE.Vector3(u - 0.5, v, 0));
  });
  const headOffset = loweringPose.worldToLocal(head.clone())
    .sub(new THREE.Vector3(loweringHead[0] - 0.5, loweringHead[1], 0));
  const hands = [[0.895, 0.546], [0.123, 0.570]].map(([u, v], index) => {
    const back = index === 0 ? pose.centerBack - pose.width * 0.43 : pose.centerBack + pose.width * 0.39;
    const hand = aimGroundPoint(clearance, pose, index === 0 ? 0.93 : 0.11);
    const heightOnCue = clearance.tipHeight + clearance.slope * back;
    const lift = index === 0 ? 0.18 : 0.22;
    const target = new THREE.Vector3(hand.x,
      Math.max(index === 0 ? RAIL_TOP + 0.047 : floorHeight + height * 0.54, heightOnCue) +
      lift * (1 - stroke.lean),
      hand.z);
    return loweringPose.worldToLocal(target).sub(new THREE.Vector3(u - 0.5, v, 0));
  });
  const vertices = loweringPose.geometry.attributes.position;
  const uv = loweringPose.geometry.attributes.uv;
  for (let i = 0; i < vertices.count; i++) {
    const x = uv.getX(i), y = uv.getY(i);
    const lower = 1 - THREE.MathUtils.smoothstep(y, 0.09, 0.53);
    const foot = THREE.MathUtils.smoothstep(x, loweringSoles[0][0] + 0.05, loweringSoles[1][0] - 0.05);
    const top = THREE.MathUtils.smoothstep(y, 0.37, 0.82);
    const frontArm = THREE.MathUtils.smoothstep(x, 0.65, 0.89) *
      (1 - THREE.MathUtils.smoothstep(Math.abs(y - 0.56), 0.04, 0.22));
    const rearArm = (1 - THREE.MathUtils.smoothstep(x, 0.132, 0.164)) *
      THREE.MathUtils.smoothstep(y, 0.534, 0.564) *
      (1 - THREE.MathUtils.smoothstep(y, 0.60, 0.77));
    vertices.setXYZ(i,
      x - 0.5 + lower * THREE.MathUtils.lerp(footOffsets[0].x, footOffsets[1].x, foot) +
        top * headOffset.x * (1 - frontArm) + frontArm * hands[0].x + rearArm * hands[1].x,
      y + lower * THREE.MathUtils.lerp(footOffsets[0].y, footOffsets[1].y, foot) +
        top * headOffset.y * (1 - frontArm) + frontArm * hands[0].y + rearArm * hands[1].y,
      top * headOffset.z * (1 - frontArm) + frontArm * hands[0].z + rearArm * hands[1].z);
  }
  vertices.needsUpdate = true;
  loweringPose.geometry.computeBoundingSphere();
}

function gripWeights(uv) {
  const weights = new Float32Array(uv.count);
  for (let i = 0; i < uv.count; i++) {
    const x = uv.getX(i);
    const y = uv.getY(i);
    // Match the wrist and forearm on opponent-aim.webp. The hip starts
    // immediately to the right of the hand, so the falloff stops at its outline.
    const armEdge = 0.136 + 0.039 * THREE.MathUtils.smoothstep(y, 0.74, 0.93);
    const arm = 1 - THREE.MathUtils.smoothstep(x, armEdge - 0.016, armEdge);
    const wrist = THREE.MathUtils.smoothstep(y, 0.654, 0.683);
    const elbow = 1 - THREE.MathUtils.smoothstep(y, 0.75, 0.91);
    weights[i] = arm * wrist * elbow;
  }
  return weights;
}

function placeAimingPose(stroke, now, head) {
  const { clearance, angle, pose } = stroke;
  const center = aimGroundPoint(clearance, pose, 0.5);
  aimingPose.position.set(center.x, floorHeight, center.z);
  aimingPose.rotation.y = -angle;
  aimingPose.scale.set(pose.width, 1, 1);
  aimingPose.updateMatrixWorld();

  const vertices = aimingPose.geometry.attributes.position;
  const uv = aimingPose.geometry.attributes.uv;
  const gripTravel = stroke.stage === 'strike' ? cueFollowThrough(now) :
    stroke.stage === 'aim' ? -game.pullBack * 0.42 : 0;
  const localHead = aimingPose.worldToLocal(head.clone());
  const headHeight = aimHead[1] * THREE.MathUtils.lerp(pose.leftHeight, pose.rightHeight, aimHead[0]);
  for (let i = 0; i < vertices.count; i++) {
    const x = uv.getX(i);
    const y = uv.getY(i);
    const height = THREE.MathUtils.lerp(pose.leftHeight, pose.rightHeight, x);
    const frontFoot = THREE.MathUtils.smoothstep(x, 0.28, 0.40);
    const sole = THREE.MathUtils.lerp(aimSoles[0][1], aimSoles[1][1], frontFoot);
    const correction = sole * (1 - THREE.MathUtils.smoothstep(y, 0.04, 0.36));
    const grip = rearGripWeights[i];
    const shoulder = THREE.MathUtils.smoothstep(y, 0.56, 0.82) *
      (1 - THREE.MathUtils.smoothstep(Math.abs(x - aimHead[0]), 0.14, 0.36));
    vertices.setXYZ(i,
      x - 0.5 + grip * gripTravel / pose.width + shoulder * (localHead.x - (aimHead[0] - 0.5)),
      (y - correction) * height - grip * gripTravel * clearance.slope + shoulder * (localHead.y - headHeight),
      shoulder * localHead.z);
  }
  vertices.needsUpdate = true;
  aimingPose.geometry.computeBoundingSphere();

}

function keepStandingPoseOutsideTable() {
  const margin = railDepth(game.mode) + standingClearance;
  const xLimit = game.tableW / 2 + margin;
  const zLimit = game.tableH / 2 + margin;
  const { x, z } = opponent.position;
  if (Math.abs(x) >= xLimit || Math.abs(z) >= zLimit) return;
  if (xLimit - Math.abs(x) < zLimit - Math.abs(z)) {
    opponent.position.x = x < 0 ? -xLimit : xLimit;
  } else {
    opponent.position.z = z < 0 ? -zLimit : zLimit;
  }
}

function keepStandingPoseClearOfCue() {
  const cue = getCueBall();
  if (!cue || cue.pocketed || game.phase !== 'aiming') return;
  const dx = -Math.cos(game.aimAngle);
  const dz = -Math.sin(game.aimAngle);
  const x = opponent.position.x - cue.x;
  const z = opponent.position.z - cue.z;
  const back = x * dx + z * dz;
  const lateral = z * dx - x * dz;
  if (back < 0 || back > CUE_LENGTH + 0.55 || Math.abs(lateral) >= standingClearance) return;
  const halfLength = game.tableW / 2 + railDepth(game.mode);
  const outward = Math.abs(opponent.position.x) > halfLength ?
    -dz * Math.sign(opponent.position.x) : dx * Math.sign(opponent.position.z);
  const shift = Math.sign(outward || lateral || 1) * standingClearance - lateral;
  opponent.position.x -= dz * shift;
  opponent.position.z += dx * shift;
}

function keepIdleFaceVisible(height) {
  const bar = $(game.mode === 'snooker' ? 'scoreboardSnooker' : 'scoreboard15Ball').getBoundingClientRect();
  const width = canvas.clientWidth;
  const heightPx = canvas.clientHeight;
  standUp.set(0, 1, 0);
  facePosition.copy(opponent.position).addScaledVector(standUp, height * 0.90);
  standOffset.subVectors(facePosition, camera.position);
  const depth = standOffset.dot(standDirection);
  if (depth <= 0) return;
  facePosition.project(camera);
  const faceX = (facePosition.x + 1) * width / 2;
  const faceY = (1 - facePosition.y) * heightPx / 2;
  const padding = Math.max(20, width * (game.mode === 'eightball' ? 0.029 : 0.024));
  if (faceX + padding < bar.left || faceX - padding > bar.right ||
    faceY + padding < bar.top || faceY - padding > bar.bottom) return;

  const openSide = bar.left > padding * 2 ? bar.left - padding : bar.right + padding;
  const projection = (openSide / width * 2 - 1) / camera.projectionMatrix.elements[0];
  opponent.position.addScaledVector(standRight, projection * depth - standOffset.dot(standRight));

  // Move farther along the same screen column if the new position meets the rail.
  const margin = railDepth(game.mode) + standingClearance;
  const xLimit = game.tableW / 2 + margin;
  const zLimit = game.tableH / 2 + margin;
  if (Math.abs(opponent.position.x) >= xLimit || Math.abs(opponent.position.z) >= zLimit) return;
  standExit.set(standDirection.x, 0, standDirection.z);
  standExit.addScaledVector(standRight, projection * standExit.lengthSq()).normalize();
  const edge = distanceToRail(opponent.position.x, opponent.position.z, standExit.x, standExit.z, xLimit, zLimit);
  opponent.position.addScaledVector(standExit, edge + 0.01);
}

function updateOpponent(now) {
  // Leave the broadcast opening clean; the same opponent still approaches
  // and strokes when actually playing. The aiming camera keeps its idle opponent.
  const show = game.aiLevel !== 'pvp' && game.camMode !== 'top' &&
    (aiStroke || (game.camMode === 'aim' && camera.aspect >= 0.95));
  const height = game.mode === 'snooker' ? 1.66 : 1.54;
  const lean = aiStroke?.lean || 0;
  const loadingReady = aimingTexture.image && strideTexture.image;
  const middle = Boolean(loadingReady && loweringTexture.image);
  const stand = middle ? 1 - ease((lean - 0.20) / 0.12) : loadingReady && lean >= 0.52 ? 0 : 1;
  const aim = middle ? ease((lean - 0.68) / 0.13) : 1 - stand;
  setPoseVisibility(opponent, show, stand);
  setPoseVisibility(loweringPose, show && middle, Math.max(0, 1 - stand - aim));
  setPoseVisibility(aimingPose, show, aim);
  for (const shadow of opponentShadows) shadow.visible = Boolean(show);
  if (!show) return;

  if (aiStroke) {
    const { position, mirror, feet, lean } = aiStroke;
    const plant = ease((now - aiStroke.started - aiStroke.walkMs) / stanceMs);
    opponent.position.set(position.x, floorHeight, position.z);
    if (strideTexture.image) {
      configureStandingPose(strideTexture, height, mirror);
      const head = opponent.localToWorld(new THREE.Vector3(strideHead[0] - 0.5, strideHead[1], 0));
      head.y -= 0.040 * plant;
      if (aimingTexture.image) head.lerp(aimingHead(aiStroke), lean);
      if (opponent.visible) setStandingVertices(feet, head, plant);
      if (loweringPose.visible) placeLoweringPose(aiStroke, head, height);
      if (aimingPose.visible) placeAimingPose(aiStroke, now, head);
      placeFootShadows(feet);
    } else {
      configureStandingPose(opponentTexture, height);
      setStandingVertices();
      if (aimingPose.visible) placeAimingPose(aiStroke, now, aimingHead(aiStroke));
      placeFootShadows(feet);
    }
    return;
  }

  if (opponentRest) {
    opponent.position.set(opponentRest.x, floorHeight, opponentRest.z);
    configureStandingPose(opponentTexture, height);
    setStandingVertices();
    positionOpponentShadows(opponent, [[-0.13, 0], [0.02, 0]]);
    return;
  }

  const nearCue = game.camMode === 'aim' && (game.phase === 'aiming' || game.phase === 'ai_thinking');
  if (nearCue) {
    const cue = getCueBall();
    const dx = Math.cos(game.aimAngle);
    const dz = Math.sin(game.aimAngle);
    const toRail = distanceToRail(cue.x, cue.z, dx, dz, game.tableW / 2, game.tableH / 2);
    const pastRail = Math.max(1.95, toRail + 0.75);
    opponent.position.set(cue.x + dx * pastRail, floorHeight, cue.z + dz * pastRail);
  } else {
    opponent.position.set(-0.42, floorHeight, -game.tableH / 2 - 0.47);
  }

  // Keep the character between the power gauge and the scoreboard as the camera moves.
  camera.getWorldDirection(standDirection);
  standRight.setFromMatrixColumn(camera.matrixWorld, 0);
  standOffset.subVectors(opponent.position, camera.position);
  const depth = standOffset.dot(standDirection);
  const sideAtDepth = -0.67 * depth / camera.projectionMatrix.elements[0];
  opponent.position.addScaledVector(standRight, sideAtDepth - standOffset.dot(standRight));
  keepStandingPoseOutsideTable();
  keepStandingPoseClearOfCue();
  keepIdleFaceVisible(height);
  configureStandingPose(opponentTexture, height);
  setStandingVertices();
  positionOpponentShadows(opponent, [[-0.13, 0], [0.02, 0]]);
}

function setCameraMode(mode) {
  game.camMode = mode;
  $('camSwitchGroup').querySelectorAll('[data-cam]').forEach(button => {
    const active = button.dataset.cam === mode;
    button.classList.toggle('is-active', active);
    const pressed = String(active);
    if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
  });
}

const pointerRay = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const ballHeightPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0));
const tableHit = new THREE.Vector3();

function pointerOnTable(event) {
  const rect = canvas.getBoundingClientRect();
  pointerNdc.set((event.clientX - rect.left) / rect.width * 2 - 1,
    1 - (event.clientY - rect.top) / rect.height * 2);
  camera.updateMatrixWorld();
  pointerRay.setFromCamera(pointerNdc, camera);
  ballHeightPlane.constant = -game.ballR;
  return pointerRay.ray.intersectPlane(ballHeightPlane, tableHit);
}

function aimAtPointer(event) {
  const point = pointerOnTable(event);
  const cue = getCueBall();
  if (point && cue && Math.hypot(point.x - cue.x, point.z - cue.z) > 0.04) {
    game.aimAngle = Math.atan2(point.z - cue.z, point.x - cue.x);
  }
}

function bindControls() {
  let gesture = null;
  let lastMouseX = null;
  let chargeEpoch = null;
  const arrowHolds = new Map();

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    if (gesture && gesture.epoch === shotInputEpoch) return;
    if (e.pointerType !== 'mouse' && !e.isPrimary) return;
    sfx.ensure();
    if (e.button === 0 && game.phase === 'ball_in_hand') {
      const point = pointerOnTable(e);
      if (point) placeCueBall(point.x, point.z, true);
      return;
    }
    if (!playerCanAim() || (e.button !== 0 && e.button !== 2)) return;
    const kind = e.pointerType === 'touch' ? 'touch' : e.button === 2 ? 'orbit' : 'pull';
    gesture = { id: e.pointerId, epoch: shotInputEpoch, kind, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
    if (kind === 'touch' && game.camMode !== 'aim') aimAtPointer(e);
  });

  window.addEventListener('pointermove', (e) => {
    if (!playerCanAim()) return;
    if (gesture?.id === e.pointerId && gesture.epoch === shotInputEpoch) {
      const dx = e.clientX - gesture.x;
      if (gesture.kind === 'pull') {
        const dy = Math.max(0, e.clientY - gesture.y);
        const pct = Math.min(100, Math.round(12 + dy / 220 * 88));
        game.pullBack = pct / 100;
        setPowerUI(pct);
        return;
      }
      if (gesture.kind === 'orbit' || game.camMode === 'aim') {
        game.aimAngle += dx * (e.shiftKey ? 0.0008 : gesture.kind === 'touch' ? 0.009 : 0.0032);
      } else {
        aimAtPointer(e);
      }
      gesture.x = e.clientX;
      return;
    }

    if (e.pointerType === 'touch' || e.target !== canvas) {
      lastMouseX = null;
      return;
    }
    if (game.camMode === 'aim') {
      const dx = lastMouseX === null ? 0 : e.clientX - lastMouseX;
      if (Math.abs(dx) < 80) game.aimAngle += dx * (e.shiftKey ? 0.0008 : 0.0032);
      lastMouseX = e.clientX;
    } else {
      aimAtPointer(e);
    }
  });

  const finishPointer = (e) => {
    if (gesture?.id !== e.pointerId) return;
    const current = gesture.epoch === shotInputEpoch;
    const shoot = current && e.type === 'pointerup' && gesture.kind === 'pull' &&
      game.pullBack > 0.14 && playerCanAim();
    gesture = null;
    if (current) game.pullBack = 0;
    if (shoot) executeShot(game.power);
  };
  window.addEventListener('pointerup', finishPointer);
  window.addEventListener('pointercancel', finishPointer);
  window.addEventListener('blur', () => {
    gesture = null;
    chargeEpoch = null;
    arrowHolds.clear();
    cancelShotInput();
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (playerCanAim()) game.aimAngle += (e.deltaY > 0 ? 1 : -1) * (e.shiftKey ? 0.002 : 0.008);
  }, { passive: false });

  // Each adjustment owns one pointer, which can be the second touch if the
  // other finger is already using the other adjustment. Never share moves.
  const bindAdjustmentDrag = (control, update) => {
    let owner = null;
    const owns = (e) => owner?.id === e.pointerId && owner?.type === e.pointerType;
    const clear = () => { owner = null; };
    const finish = (e) => { if (owns(e)) clear(); };
    control.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || (e.pointerType !== 'touch' && !e.isPrimary) ||
          owner?.epoch === shotInputEpoch) return;
      owner = { id: e.pointerId, type: e.pointerType, epoch: shotInputEpoch };
      update(e);
    });
    window.addEventListener('pointermove', (e) => {
      if (!owns(e)) return;
      // Mouse/pen may lose the primary button without a pointerup (a
      // secondary button is still down, or the release was off-window).
      const hardware = e.pointerType === 'mouse' || e.pointerType === 'pen';
      if (owner.epoch !== shotInputEpoch || (hardware && !(e.buttons & 1))) { clear(); return; }
      update(e);
    });
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    control.addEventListener('lostpointercapture', finish);
    window.addEventListener('blur', clear);
    window.addEventListener('resize', clear);
  };

  // Left Power Gauge drag
  const setPowerFromEvent = (e) => {
    const rect = $('powerGaugeWrap').getBoundingClientRect();
    const pct = (1 - (e.clientY - rect.top) / rect.height) * 100;
    setPowerUI(pct);
  };
  $('powerGaugeWrap').addEventListener('keydown', (e) => {
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setPowerUI(game.power + step);
  });
  bindAdjustmentDrag($('powerGaugeWrap'), setPowerFromEvent);

  const shootButton = $('btnShootNow');
  let touchPress = null;
  let hardwarePress = null;
  const matchesPress = (press, e) => press?.id === e.pointerId && press?.type === e.pointerType;
  const hardwarePointer = (e) => e.isTrusted && e.isPrimary && e.button === 0 &&
    (e.pointerType === 'mouse' || e.pointerType === 'pen');
  const insideShootButton = (p, rect) =>
    p.clientX >= rect.left && p.clientX < rect.left + rect.width &&
    p.clientY >= rect.top && p.clientY < rect.top + rect.height;
  const missesTap = (p, press, rect) => !insideShootButton(p, rect) ||
    Math.hypot(p.clientX - press.x, p.clientY - press.y) >= 18;

  shootButton.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || !playerCanAim() ||
        !insideShootButton(e, shootButton.getBoundingClientRect())) return;
    const press = { id: e.pointerId, type: e.pointerType, epoch: shotInputEpoch, x: e.clientX, y: e.clientY };
    if (e.pointerType === 'touch' && touchPress?.epoch !== shotInputEpoch) touchPress = press;
    if (hardwarePointer(e) && hardwarePress?.epoch !== shotInputEpoch) hardwarePress = press;
  });
  window.addEventListener('pointermove', (e) => {
    if (!touchPress || !matchesPress(touchPress, e) || touchPress.cancelled) return;
    const rect = shootButton.getBoundingClientRect();
    if (touchPress.epoch !== shotInputEpoch || missesTap(e, touchPress, rect) ||
        e.getCoalescedEvents?.().some((p) => missesTap(p, touchPress, rect))) touchPress.cancelled = true;
  });
  shootButton.addEventListener('pointerup', (e) => {
    if (touchPress && matchesPress(touchPress, e)) {
      const press = touchPress;
      touchPress = null;
      if (press.cancelled || press.epoch !== shotInputEpoch ||
          missesTap(e, press, shootButton.getBoundingClientRect())) return;
      if (playerCanAim()) executeShot(game.power);
      return;
    }
    // Finish the hardware sequence before an app-level or compatibility click can act.
    if (hardwarePress && hardwarePointer(e) && matchesPress(hardwarePress, e)) {
      const press = hardwarePress;
      hardwarePress = null;
      if (press.epoch === shotInputEpoch && insideShootButton(e, shootButton.getBoundingClientRect()) &&
          playerCanAim()) executeShot(game.power);
    }
  });
  const abandonPress = (e) => {
    if (touchPress && matchesPress(touchPress, e)) touchPress = null;
    if (hardwarePress && e.isTrusted && matchesPress(hardwarePress, e)) hardwarePress = null;
  };
  // Ending outside the button is cleanup only, even without pointer capture.
  window.addEventListener('pointerup', abandonPress);
  window.addEventListener('pointercancel', abandonPress);
  shootButton.addEventListener('pointercancel', abandonPress);
  shootButton.addEventListener('lostpointercapture', abandonPress);
  window.addEventListener('blur', () => { touchPress = hardwarePress = null; });
  shootButton.addEventListener('click', (e) => {
    // Only semantic activation belongs here. Touch and hardware already finish on pointerup.
    if (e.detail !== 0 || e.pointerType === 'touch' || e.sourceCapabilities?.firesTouchEvents ||
        ((e.pointerType === 'mouse' || e.pointerType === 'pen') && e.pointerId > 0)) return;
    if (playerCanAim()) executeShot(game.power);
  });

  // Right Cue Ball Spin Pad drag
  const setSpinFromEvent = (e) => {
    const rect = $('cueBallPad').getBoundingClientRect();
    let nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    let ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    const len = Math.hypot(nx, ny);
    if (len > 0.88) { nx = (nx / len) * 0.88; ny = (ny / len) * 0.88; }
    game.spinX = nx;
    game.spinY = ny;
    updateSpinUI();
  };
  bindAdjustmentDrag($('cueBallPad'), setSpinFromEvent);

  $('btnResetSpin').addEventListener('click', () => {
    game.spinX = 0; game.spinY = 0; game.elevDeg = 0;
    $('elevSlider').value = 0;
    updateSpinUI();
  });

  $('elevSlider').addEventListener('input', (e) => {
    game.elevDeg = Number(e.target.value) || 0;
    updateSpinUI();
  });

  // Mode Switch (Snooker vs Classic 15-Ball)
  $('modeSwitchGroup').addEventListener('click', (e) => {
    const btn = e.target.closest('.gseg-btn[data-game]');
    if (!btn || btn.dataset.game === game.mode) return;
    $('modeSwitchGroup').querySelectorAll('.gseg-btn').forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    leaveBallPlacement(false);
    game.mode = btn.dataset.game;
    // Open each rack in the same broadcast view; aim and top remain available.
    setCameraMode('tactical');
    buildTable3D();
    setupRack();
    showBanner(game.mode === 'snooker' ? '已切换至：斯诺克标准 22 球模式' : '已切换至：经典 15 子八球模式');
  });

  $('camSwitchGroup').addEventListener('click', (e) => {
    const btn = e.target.closest('.cam-btn[data-cam]');
    if (btn && game.phase !== 'ball_in_hand') setCameraMode(btn.dataset.cam);
  });

  $('btnSoundToggle').addEventListener('click', () => {
    sfx.setEnabled(!sfx.enabled);
    $('soundIcon').className = sfx.enabled ? 'fa-solid fa-volume-high' : 'fa-solid fa-volume-xmark';
  });

  // AI Difficulty sync
  const syncAi = (val) => {
    const wasLocal = game.aiLevel === 'pvp';
    const delegatesToAi = val === 'novice' || val === 'pro' || val === 'master';
    if (game.mode === 'eightball' && wasLocal && delegatesToAi && game.turn === 2 &&
        (game.phase === 'aiming' || game.phase === 'ball_in_hand') &&
        Number.isFinite(game.shotDeadline) && game.shotDeadline > 0) {
      const now = performance.now();
      // Settle a due human clock before an AI takeover can mask it.
      if (now >= game.shotDeadline) updateShotClock(now);
    }
    game.aiLevel = val;
    cancelShotInput();
    if (val === 'pvp' && aiStroke) {
      clearAiStroke();
      if (game.phase === 'ai_thinking') {
        resetShotClock();
        game.phase = 'aiming';
      }
    } else if (val !== 'pvp' && wasLocal && game.turn === 2 &&
      (game.phase === 'aiming' || game.phase === 'ball_in_hand')) {
      startTurn(game.phase === 'ball_in_hand');
    }
    $('aiDifficultySelect').value = val;
    $('aiDifficultySnooker').value = val;
    updateScoreboardUI();
  };
  $('aiDifficultySelect').addEventListener('change', (e) => syncAi(e.target.value));
  $('aiDifficultySnooker').addEventListener('change', (e) => syncAi(e.target.value));

  $('btnUndoShot').addEventListener('click', undoLastShot);
  $('btnNewMatch').addEventListener('click', () => {
    setupRack();
    showBanner('新对局已开始 · 请击球');
  });

  // Keyboard shortcuts and ball-in-hand placement.
  const placementArrows = new Map([
    ['ArrowLeft', [-1, 0]], ['ArrowRight', [1, 0]], ['ArrowUp', [0, -1]], ['ArrowDown', [0, 1]],
  ]);
  window.addEventListener('keydown', (e) => {
    const target = e.target instanceof Element ? e.target : document.body;
    if (target.closest('input, select, [role="slider"]')) return;
    const move = placementArrows.get(e.code);
    if (move) {
      const owner = arrowHolds.get(e.code);
      if (!e.repeat) arrowHolds.set(e.code, { epoch: shotInputEpoch, phase: game.phase });
      else if (owner?.epoch !== shotInputEpoch || owner.phase !== game.phase) {
        // Keep normal held-key motion, but don't carry it into a different
        // turn or from ball placement into aiming.
        if (game.phase === 'ball_in_hand') e.preventDefault();
        return;
      }
    }
    if (game.phase === 'ball_in_hand') {
      const cue = getCueBall();
      if (move) {
        e.preventDefault();
        if (!humanTurn() || updateShotClock(performance.now())) return;
        const next = nextKeyboardCuePlacement(cue, move);
        if (next) placeCueBall(next.x, next.z, false);
      } else if (e.code === 'Enter' && !target.closest('button')) {
        e.preventDefault();
        if (!e.repeat) placeCueBall(cue.x, cue.z, true);
      }
      return;
    }
    if (e.code === 'KeyV') {
      const order = ['aim', 'tactical', 'top'];
      setCameraMode(order[(order.indexOf(game.camMode) + 1) % order.length]);
      return;
    }
    if (!playerCanAim()) return;
    if (e.code === 'KeyW') { game.spinY = Math.min(0.88, game.spinY + 0.12); updateSpinUI(); }
    else if (e.code === 'KeyS') { game.spinY = Math.max(-0.88, game.spinY - 0.12); updateSpinUI(); }
    else if (e.code === 'KeyA') { game.spinX = Math.max(-0.88, game.spinX - 0.12); updateSpinUI(); }
    else if (e.code === 'KeyD') { game.spinX = Math.min(0.88, game.spinX + 0.12); updateSpinUI(); }
    else if (e.code === 'ArrowLeft') { game.aimAngle -= e.shiftKey ? 0.004 : 0.018; }
    else if (e.code === 'ArrowRight') { game.aimAngle += e.shiftKey ? 0.004 : 0.018; }
    else if (e.code === 'Space' && !target.closest('button')) {
      e.preventDefault();
      if (e.repeat && chargeEpoch !== shotInputEpoch) return;
      chargeEpoch = shotInputEpoch;
      setPowerUI(Math.min(100, game.power + 2));
      game.pullBack = game.power / 100;
    }
  });
  window.addEventListener('keyup', (e) => {
    arrowHolds.delete(e.code);
    if (e.code !== 'Space') return;
    const shoot = chargeEpoch === shotInputEpoch && playerCanAim();
    chargeEpoch = null;
    if (shoot) {
      e.preventDefault();
      executeShot(game.power);
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderPending = true;
  });
}

// A monotonic deadline gives each player the full limit and survives a delayed tick.
setInterval(() => updateShotClock(performance.now()), 150);

// ---------- Main Render & Simulation Loop ----------
let lastTime = performance.now();
let lastVisualState = '';
function animate(now) {
  requestAnimationFrame(animate);
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  if (game.phase === 'moving') {
    stepPhysics(dt);
    renderer.shadowMap.needsUpdate = true;
  }
  updateAiStroke(now);
  const visualState = [
    game.mode, game.camMode, game.phase, game.turn, game.aiLevel, game.aimAngle,
    game.camPitchOffset, game.spinX, game.spinY, game.elevDeg, game.power, game.pullBack,
  ].join('|');
  const cameraSettling = camera.position.distanceToSquared(camDesired) > 0.000001;
  if (aiStroke || renderPending || renderer.shadowMap.needsUpdate || cameraSettling || visualState !== lastVisualState) {
    updateGuides3D(now);
    updateCamera(Math.min(Math.max(dt, 0), 0.08));
    updateOpponent(now);
    renderer.render(scene, camera);
    renderPending = false;
    lastVisualState = visualState;
  }
}

// ---------- Initialize ----------
createStudioEnvironment();
const clubRoom = createClubRoom(THREE, createWoodTexture, floorHeight);
const clubFixture = clubRoom.getObjectByName(CLUB_OVERHEAD_FIXTURE);
scene.add(clubRoom);
buildCueStick3D();
initGuides3D();
buildTable3D();
setupRack();
setPowerUI(68);
updateSpinUI();
bindControls();
const opening = broadcastFrame(true, camera.aspect);
camera.position.set(...opening.position);
camDesired.copy(camera.position);
applyCameraFov(opening.fov);
camera.lookAt(...opening.target);
requestAnimationFrame(animate);
