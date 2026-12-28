import {city} from '../core/city-kit.js';
import {retailStreets} from './retail-streets.js';
const CELL = 72;
const TAU = Math.PI * 2;

const standardThemes = [
  ['肯德基', 'KFC · 炸鸡 汉堡', 'dining', '#a7192b', '#fff4e7', '#eacab5', 'ribbon'],
  ['老乡鸡', '安徽菜 · 现炖鸡汤', 'dining', '#216346', '#fff6dd', '#b3ce9c', 'line'],
  ['麦当劳', '麦咖啡 · 汉堡 薯条', 'dining', '#292524', '#ffe9b1', '#f5b827', 'ribbon'],
  ['庐州锅贴', '鲜肉锅贴 · 现包现煎', 'dining', '#62352c', '#ffe7c1', '#d29a58', 'line'],
  ['徽南小馆', '家常小炒 · 锅仔', 'dining', '#344b43', '#ffefc7', '#9caa61', 'serif'],
  ['巷口砂锅', '砂锅粉丝 · 小碗菜', 'dining', '#7f3c2c', '#fff1d6', '#edb47c', 'line'],
  ['北海牛肉汤', '淮南牛肉汤 · 烧饼', 'dining', '#681e26', '#fff3de', '#e9a75a', 'light'],
  ['沈记卤味', '鲜切卤菜 · 明档现做', 'food', '#8b3a30', '#ffe5b5', '#e7a156', 'serif'],
  ['桥东面馆', '手擀面 · 红油馄饨', 'dining', '#302e2e', '#fff2c8', '#c7754c', 'serif'],
  ['丹霞早餐铺', '蒸包 · 豆浆 · 米饺', 'food', '#d69a55', '#382b21', '#ffe0a4', 'paper'],
  ['拾光面包', 'BAKERY · 每日出炉', 'cafe', '#573b34', '#ffebca', '#d6ab71', 'serif'],
  ['日落奶茶', '鲜奶茶 · 水果冰', 'cafe', '#475b68', '#fbede1', '#d4a484', 'ribbon'],
  ['三刻咖啡', 'ESPRESSO · 手冲', 'cafe', '#3d4641', '#f0e8ce', '#c8aa7c', 'serif'],
  ['街心甜品', '冰粉 · 糖水 · 芋圆', 'cafe', '#b45f60', '#fff1e6', '#f5b5a1', 'paper'],
  ['清潭茶事', '茶饮百货 · 冷泡茶', 'cafe', '#385b56', '#eff2d6', '#c7bd84', 'line'],
  ['集日便利', '便利商店 · 日用', 'grocery', '#295a75', '#f0fcfc', '#e6bd47', 'ribbon'],
  ['四季果铺', '当季水果 · 鲜切果盒', 'grocery', '#556347', '#fff4d2', '#edba68', 'ribbon'],
  ['北海生鲜', '蔬菜 · 果品 · 粮油', 'grocery', '#32674b', '#fff5d4', '#acd099', 'line'],
  ['橙子便利', '冷饮 · 零食 · 必需品', 'grocery', '#a75134', '#fff0dc', '#f6b34f', 'ribbon'],
  ['芙蓉蔬果', '鲜果 · 时蔬', 'grocery', '#d4c38b', '#293e2b', '#6c9b62', 'paper'],
  ['明珠花房', 'FLOWER STUDIO · 鲜花 绿植', 'flowers', '#596252', '#fff0dc', '#c69faf', 'serif'],
  ['翠微花铺', '鲜切花 · 手作花束', 'flowers', '#e4c7c3', '#52363d', '#8b625a', 'paper'],
  ['街坊药房', '社区药房 · 健康咨询', 'pharmacy', '#2b6764', '#e8fbf8', '#abd99c', 'light'],
  ['安康药店', '日常健康 · 社区服务', 'pharmacy', '#4e7d70', '#f5efda', '#dadd7b', 'line'],
  ['留白眼镜', 'OPTICAL · 眼镜 验光', 'service', '#ded8c4', '#242e39', '#626b86', 'paper'],
  ['阿亮理发', '剪发 · 社区老店', 'salon', '#56333a', '#fff4e6', '#d6a281', 'line'],
  ['一间发廊', 'HAIR ATELIER', 'salon', '#26333b', '#faefda', '#79adad', 'light'],
  ['图钉文具', '文具 · 手账 · 打印', 'books', '#b35a3d', '#fff1d7', '#ebbf78', 'paper'],
  ['窄门书店', '旧书 · 图册 · 明信片', 'books', '#504134', '#fff0cb', '#ca9c62', 'serif'],
  ['纸间书局', 'BOOKS & PRINTS', 'books', '#333f53', '#f0efd4', '#91aba6', 'line'],
  ['折页印务', '文印 · 装订 · 照片', 'service', '#414e69', '#f3ecdb', '#acb9d5', 'light'],
  ['皖巷修鞋', '修鞋 · 配钥匙', 'service', '#674838', '#f2dfb5', '#ba9264', 'serif'],
  ['惠邻五金', '五金 · 家用电器', 'service', '#3a5566', '#f6e5be', '#f0b650', 'ribbon'],
  ['布谷干洗', '衣物护理 · 缝补', 'service', '#e8dacc', '#494657', '#b48197', 'paper'],
  ['竹屿小食', '茶点 · 徽州烧饼', 'food', '#4a583f', '#fff1ce', '#c09260', 'serif'],
  ['莲花鲜奶', '低温鲜奶 · 酸奶', 'grocery', '#d7dfd9', '#3d5468', '#76a5bb', 'paper'],
  ['寻味烤肉', '炭火烤肉 · 小菜', 'dining', '#502b32', '#fff2cf', '#c4634d', 'light'],
  ['经开照相馆', '证件照 · 胶片 · 冲洗', 'service', '#363a4a', '#fff0cf', '#cba064', 'light'],
  ['橄榄织物', '针织 · 衣物 · 布包', 'service', '#606951', '#f6f0d5', '#aeb48b', 'serif'],
  ['蜂巢驿站', '快递寄取 · 社区驿站', 'service', '#a96338', '#fff5da', '#ebba52', 'ribbon'],
  ['滨河水饺', '手工水饺 · 汤面', 'dining', '#2d5c5c', '#fff6dc', '#a6c4aa', 'line'],
  ['木樨里', '书报 · 香薰 · 小礼物', 'books', '#ac8a68', '#352b29', '#d1c4a0', 'paper'],
  ['少数派咖啡馆', '咖啡 · 烘焙', 'cafe', '#684635', '#fff1dc', '#bc9672', 'serif'],
];

const regionalThemes = {
  huaihePastry: ['庐州点心局', '米饺 · 桂花糕', 'food', '#874739', '#fff2dc', '#dfa76d', 'serif'],
  huaiheTea: ['街巷茶事', '茶座 · 桂花乌龙', 'cafe', '#476559', '#f6edcd', '#d4b980', 'line'],
  huaiheBooks: ['老城读物', '旧书 · 合肥图志', 'books', '#43546b', '#f9efd7', '#c4ad84', 'paper'],
  huaiheCraft: ['巷口手作', '木刻 · 手账 · 明信片', 'books', '#a17d53', '#261f1c', '#dec197', 'paper'],
  leiClaypot: ['炉边小馆', '瓦罐 · 格拉条', 'dining', '#79413a', '#f9e8ce', '#d29d65', 'serif'],
  leiTea: ['灯下茶铺', '桂花茶 · 糕点', 'cafe', '#575d4c', '#fff0cf', '#d7b886', 'line'],
  leiDeli: ['巷口食记', '鲜切卤味 · 米饺', 'food', '#804c39', '#fff1d1', '#d8a874', 'serif'],
  leiSupper: ['水阳夜食', '小龙虾 · 晚间卤味', 'dining', '#853d3d', '#f9e4ce', '#dda76d', 'ribbon'],
  leiGrill: ['桥南烤铺', '炭烤 · 凉茶', 'dining', '#86493a', '#f8eed0', '#d6a76d', 'light'],
  leiTable: ['罍南小馆', '家常菜 · 宵夜', 'dining', '#425a51', '#f9edce', '#c0ac77', 'serif'],
  leiCoffee: ['南巷咖啡', '手冲 · 夜间咖啡座', 'cafe', '#54424f', '#f7e9d9', '#d2a48e', 'ribbon'],
  leiRice: ['老城米香', '糯米糕 · 甜米酒酿', 'food', '#826648', '#fef0d0', '#dfb578', 'paper'],
  leiPottery: ['小窑手作', '陶杯 · 地方手作', 'books', '#48646a', '#f3ebda', '#a4bbaf', 'paper'],
  runyuanStudy: ['默墨书房', '悦·书房　华地润园片区 · 室内为场景示意', 'books', '#483837', '#f6ead8', '#c0a176', 'paper'],
};
export const districtShopThemes = Object.fromEntries(
  Object.keys(regionalThemes).map((key,index)=>[key,index+standardThemes.length]));
export const SHOP_THEMES = [...standardThemes,...Object.values(regionalThemes)]
  .map(([name,caption,category,board,ink,accent,style])=>({name,caption,category,board,ink,accent,style}));

export const isFoodShop = shop => ['dining', 'cafe', 'food'].includes(shop.theme.category);

export function streetHash(x, z) {
  let value = Math.imul(Math.round(x * 37), 1597334677) ^ Math.imul(Math.round(z * 31), 3812015801);
  value ^= value >>> 16;
  return value >>> 0;
}

const cellKey = (x, z) => x + ',' + z;
function pushCell(map, x, z, item) {
  const key = cellKey(x, z);
  let cell = map.get(key);
  if (!cell) map.set(key, cell = []);
  cell.push(item);
}
const SURVEYED_STREETS = [
  'shijiaWestShops', 'dadiFrontage', 'lianhuaMarketFrontage', 'lianhuaMarketCourt', 'songguMarketFrontage',
  'bailemenWestCourt', 'bailemenWestSouthLanding', 'rongheyuanSouthApron',
  'mixcEastDoor', 'mixcWest', 'mixcWestRound', 'museumDFrontage',
  'huilinCommercial', 'fengdaPodium', 'huadiLotusShops', 'huadiBeihaiShops', 'jianghuaiYard',
  'shijiaSouthRow', 'gengyunFrontageCanopy', 'gengyunFrontageOrange', 'westStripFrontage',
  'tianmenHotelWalk', 'lanjingNorth', 'shangzeWestTowers',
];
const MARKET_STREETS = new Set(['lianhuaMarketFrontage', 'lianhuaMarketCourt', 'songguMarketFrontage']);
const MARKET_THEMES = [3, 6, 7, 9, 16, 17, 19, 20, 22, 32, 34, 35, 39, 40];
const dist2 = (x, z, p, q) => (x - p) ** 2 + (z - q) ** 2;

function roadsByCell(roads) {
  const cells = new Map();
  for (const [[a, b], width] of roads) {
    if (width < 3.2 || width > 46) continue;
    const dx = b[0] - a[0], dz = b[1] - a[1], size = dx * dx + dz * dz;
    if (size < .01) continue;
    const padding = width * .5 + 30;
    const road = { a, dx, dz, size, width };
    for (let x = Math.floor((Math.min(a[0], b[0]) - padding) / CELL); x <= Math.floor((Math.max(a[0], b[0]) + padding) / CELL); x++) {
      for (let z = Math.floor((Math.min(a[1], b[1]) - padding) / CELL); z <= Math.floor((Math.max(a[1], b[1]) + padding) / CELL); z++) {
        pushCell(cells, x, z, road);
      }
    }
  }
  return cells;
}

function roadGap(roads, x, z, nx, nz) {
  let best = Infinity;
  for (const { a, dx, dz, size, width } of roads ?? []) {
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / size));
    const rx = a[0] + dx * t - x, rz = a[1] + dz * t - z;
    const distance = Math.hypot(rx, rz);
    const gap = distance - width / 2;
    if (gap < 1.65 || gap > 20 || rx * nx + rz * nz < distance * .59) continue;
    best = Math.min(best, gap);
  }
  return best;
}

function pointInRing(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x1, z1] = ring[i], [x2, z2] = ring[j];
    if ((z1 > z) !== (z2 > z) && x < (x2 - x1) * (z - z1) / (z2 - z1) + x1) inside = !inside;
  }
  return inside;
}

function eligibleEdges({ points, top, family, market }, roads, parcels) {
  if (points.length < 4) return [];
  let winding = 0;
  for (let i = 1; i < points.length; i++) winding += points[i - 1][0] * points[i][1] - points[i][0] * points[i - 1][1];
  if (Math.abs(winding) < 120) return [];
  const outward = Math.sign(winding);
  const edges = [];
  for (let i = 1; i < points.length; i++) {
    const [x0, z0] = points[i - 1], [x1, z1] = points[i];
    const dx = x1 - x0, dz = z1 - z0, length = Math.hypot(dx, dz);
    if (length < 9 || length > 135) continue;
    const nx = dz / length * outward, nz = -dx / length * outward;
    const x = (x0 + x1) * .5, z = (z0 + z1) * .5;
    if (dist2(x, z, 0, 0) > 2935 ** 2) continue;
    const gap = roadGap(roads.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))), x, z, nx, nz);
    const at = parcels.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))) ?? [];
    const retailParcel = at.some(({ use, points }) => (use === 'retail' || top < 17.2) &&
      pointInRing(x - nx * 1.45, z - nz * 1.45, points));
    if (family === 3 || retailParcel || market || length >= 10) {
      edges.push({ x, z, nx, nz, dx, dz, length, gap, retailParcel,
        score: Math.abs(gap - 6) + 18 / length });
    }
  }
  return edges.sort((a, b) => a.score - b.score);
}

const themes=standardThemes.map(([id],index)=>({id,index}));
const retailOptions=themes.slice(3,-1),marketOptions=MARKET_THEMES.map(i=>themes[i]);
function arrangeBay(slot) {
  const [[x, z], yaw, base, width, type, sequence, access = 2.1, market = false, surveyedTheme, district] = slot;
  const seed = streetHash(x, z);
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const clearance = type === 'legacy' ? 0 : type === 'mall' ? .63 : type === 'european' ? .55 : type === 'infill' ? .42 : .47;
  const sill = type === 'legacy' ? .61 : type === 'mall' ? .19 : .17;
  const height = type === 'legacy' ? 3.02 : type === 'mall' ? 3.42 : type === 'xingjie' ? 3.31 : market ? 2.79 : 3.04;
  return {
    x: x + sin * clearance, z: z + cos * clearance, yaw, sin, cos, base, width: width * .91, sill, height, type, sequence, seed,
    access: Math.min(3.65, Math.max(1.18, access)), legacy: type === 'legacy', market,
    surveyedTheme, district,
    themeId: surveyedTheme ?? (type === 'legacy' ? standardThemes.length - 1 : city.pick(seed,'store',market?marketOptions:retailOptions).index),
  };
}

export function planStorefronts({ mapped, additional = [], buildings, roads, features, ground, places }) {
  const shops = [];
  const occupied = new Map();
  const footprints = new WeakSet();
  function place(slot) {
    if (slot[3] < 1.9 || !Number.isFinite(slot[2])) return;
    const shop = arrangeBay(slot);
    const cx = Math.floor(shop.x / 8), cz = Math.floor(shop.z / 8);
    for (let x = cx - 1; x <= cx + 1; x++) {
      for (let z = cz - 1; z <= cz + 1; z++) {
        if (occupied.get(cellKey(x, z))?.some(other => {
          const nearest = Math.min(shop.width, other.width);
          return Math.abs(shop.base - other.base) < 1.55 &&
            dist2(shop.x, shop.z, other.x, other.z) < (shop.type === 'infill' ? Math.max(2.95, nearest * .62) : 1.1) ** 2;
        })) return;
      }
    }
    shop.id = shops.length;
    shops.push(shop);
    pushCell(occupied, cx, cz, shop);
  }
  for (const slot of mapped) place(slot);
  const roadCells = roadsByCell(roads);
  const parcelCells = new Map();
  for (const [kind, , , use, , points] of features) {
    if (kind !== 'land' || (use !== 'retail' && use !== 'commercial') || points.length < 4) continue;
    const xs = points.map(point => point[0]), zs = points.map(point => point[1]);
    const area = { use, points };
    for (let x = Math.floor(Math.min(...xs) / CELL); x <= Math.floor(Math.max(...xs) / CELL); x++) {
      for (let z = Math.floor(Math.min(...zs) / CELL); z <= Math.floor(Math.max(...zs) / CELL); z++) pushCell(parcelCells, x, z, area);
    }
  }
  const hints = SURVEYED_STREETS.flatMap(name => {
    const pos = places[name];
    return pos ? [{ name, x: pos[0], z: pos[1], nx: Math.sin(pos[2]), nz: Math.cos(pos[2]),
      market: MARKET_STREETS.has(name), score: Infinity, target: null }] : [];
  });
  const used = new Set();
  function addEdge(building, edge, frontageHint) {
    const { nx, nz, length, gap, dx, dz, x, z } = edge;
    const market = building.market || frontageHint?.market;
    const count = Math.min(12, Math.floor((length - 1.8) / 4.6));
    const pitch = (length - 1.8) / Math.max(1, count);
    for (let i = 0; i < count; i++) {
      const t = (i + .5 - count * .5) * pitch / length;
      const x0 = x + dx * t, z0 = z + dz * t;
      const localGap = roadGap(roadCells.get(cellKey(Math.floor(x0 / CELL), Math.floor(z0 / CELL))), x0, z0, nx, nz);
      if (!frontageHint && !Number.isFinite(localGap)) continue;
      const base = building.floor ?? ground(x0, z0);
      if (Math.abs(base - ground(x0, z0)) > 1.05) continue;
      place([[x0, z0], Math.atan2(nx, nz), base, Math.min(6.0, pitch - .22), 'infill', i,
        Math.min(3.45, Math.min(localGap, gap) - .55), market]);
    }
    used.add(edge);
  }
  for (const building of buildings) {
    if (footprints.has(building.points)) continue;
    footprints.add(building.points);
    const edges = eligibleEdges(building, roadCells, parcelCells);
    for (const edge of edges) {
      for (const hint of hints) {
        const tx = hint.x - edge.x, tz = hint.z - edge.z;
        const along = Math.max(-.5, Math.min(.5, (tx * edge.dx + tz * edge.dz) / edge.length ** 2));
        const hx = tx - along * edge.dx, hz = tz - along * edge.dz;
        const distance = Math.hypot(hx, hz);
        if (distance < 1.7 || distance > 54 || hx * edge.nx + hz * edge.nz < distance * .61) continue;
        const approach = (-hx * hint.nx - hz * hint.nz) / distance;
        if (distance > 8.5 && approach < (building.market && hint.market ? -.25 : .12)) continue;
        const score = distance + (1 - approach) * 11 + (Number.isFinite(edge.gap) ? 0 : 3) -
          (building.market && hint.market ? 8 : 0);
        if (score < hint.score) { hint.target = { building, edge }; hint.score = score; }
      }
    }
    const frontage = edges.find(edge => Number.isFinite(edge.gap) &&
      (building.family === 3 || edge.retailParcel || building.market));
    if (frontage) addEdge(building, frontage);
  }
  for (const hint of hints) {
    if (hint.target && !used.has(hint.target.edge)) addEdge(hint.target.building, hint.target.edge, hint);
  }

  for (const [x,z,yaw,width] of retailStreets) {
    const base=ground(x,z);
    if (Math.abs(base-ground(x+Math.sin(yaw)*2.7,z+Math.cos(yaw)*2.7))>.52) continue;
    const count=shops.length;
    place([[x,z],yaw,base,width,'infill',0,2.58]);
    if (shops.length>count) shops[count].surveyedBay=true;
  }
  // Append fitted regional bays so existing shop numbers and orders retain their addresses.
  for (const slot of additional) place(slot);

  // Anchor the requested chains in the main shopping streets. All other shop
  // names vary with location and stay consistent when the player returns.
  const reserved = new Set();
  function assign(key, family, themes, index = 0) {
    const [x, z] = places[key] ?? [0, 0];
    const row = shops.filter(shop => shop.type === family &&
      dist2(shop.x, shop.z, x, z) < 70 ** 2 && !reserved.has(shop))
      .sort((a, b) => dist2(a.x, a.z, x, z) - dist2(b.x, b.z, x, z));
    for (let i = 0; i < themes.length && row[i + index]; i++) {
      const shop = row[i + index];
      shop.themeId = themes[i];
      reserved.add(shop);
    }
  }
  assign('mallShopWalk', 'mall', [0, 1, 2]);
  assign('mallSouthShops', 'mall', [1, 2, 0]);
  assign('huadiLotusShops', 'huadi', [1, 18, 22]);
  assign('huilinCommercial', 'arcade', [0, 2, 17]);
  assign('oufengShopWalk', 'european', [10, 12, 28, 21]);
  assign('huadiFozhangShops', 'huadi', [6, 32, 18]);
  const readingRoom=shops.filter(shop=>shop.type==='huadi'&&shop.x>=498.8&&shop.x<=539.4&&shop.z>-61&&shop.z<-49&&shop.cos>.65)
    .sort((a,b)=>dist2(a.x,a.z,507.8,-53.5)-dist2(b.x,b.z,507.8,-53.5))[0];
  if(readingRoom){readingRoom.themeId=districtShopThemes.runyuanStudy;readingRoom.publicRoom='runyuanStudy';reserved.add(readingRoom);}
  const fixed = new Set(shops.filter(shop => shop.legacy || shop.surveyedTheme!==undefined || reserved.has(shop)));
  const chosen = [...fixed].filter(shop=>!shop.district);
  for (const shop of shops) {
    if (!fixed.has(shop)) {
      const nearby = chosen.filter(other => dist2(shop.x, shop.z, other.x, other.z) < 8.7 ** 2 &&
        Math.abs(shop.base - other.base) < 1.6 && shop.sin * other.sin + shop.cos * other.cos > .46);
      if(nearby.some(other=>other.themeId===shop.themeId)){
        const options=shop.market?marketOptions:retailOptions;
        const available=options.filter(part=>!nearby.some(other=>other.themeId===part.index));
        if(available.length)shop.themeId=city.pick(shop.seed,'store',available).index;
      }
      chosen.push(shop);
    }
    shop.theme = SHOP_THEMES[shop.themeId];
    // The surveyed row has a wash bay and two glass awnings. Preserve each
    // simulated tenant and order key; keep historic names in the guide only.
    if(shop.type==='huadi'&&shop.sin>.99&&Math.abs(shop.x-806.59)<.025){
      const bay=[-217.72,-210.45,-207.46].findIndex(z=>Math.abs(z-shop.z)<.025);
      if(bay>=0)shop.fozhangBay=bay+1;
    }
    shop.floor = shop.base + shop.sill;
    shop.portalWidth = shop.width * (shop.type === 'arcade' ? .45 : .48);
    shop.doorWidth = Math.min(1.92, Math.max(1.06, shop.width * .39));
    shop.phase = (shop.seed % 360) * TAU / 360;
    shop.short = shop.width < 2.75;
    shop.hinged = shop.short || (!shop.legacy && shop.width < 3.7 && (shop.seed % 4) < 2);
    shop.doorSide = shop.legacy ? 1.23 : 0;
  }
  return shops;
}

export function entryFrame(shop) {
  return shop.theme.category === 'pharmacy' || shop.theme.style === 'paper' ? '#8c8b7c' : '#443e38';
}

export function entryLayout(shop) {
  const half = Math.min(3.62, shop.portalWidth);
  const door = shop.doorWidth * .5;
  const side = shop.seed % 2 ? -1 : 1;
  const width = Math.min(1.17, half - door - .25);
  const display = width >= .33 ? { x: side * (half - width * .5 - .10), z: -.36, w: width, d: .43 } : null;
  return { half, door, height: shop.base + shop.height - shop.floor, display };
}

const packages = ['#b16f51', '#aab291', '#d8c099', '#6e8b97', '#ede6d2'];

const bread = ['#ba783d', '#e3ad63', '#d59950', '#bf8241'];
export function bakeryLoaf(d,x,y,z,i,size=1) {
  for(let k=-3;k<=3;k++){
    const a=Math.abs(k)/3, px=x+k*.071*size, pz=z+a*a*.128*size;
    d.bulb(px,y-a*.048*size,pz,(.145-a*.038)*size,(.22-a*.13)*size,(.26-a*.15)*size,
      bread[(i+Math.abs(k)%2)%4],k*-.22);
    if(Math.abs(k)<3)d.bulb(px+.023*size,y+(.089-a*.08)*size,pz,.021*size,.025*size,(.17-a*.08)*size,'#e7b47b',k*-.22);
  }
}

// Generic packaged display stock, shared by the original storefront and private room.
export function packageDisplay(box,label,u,z,size,h,length,tone,books,accent){
  box(u,.59+h*.5,z,size,h,length,tone);
  label(u,.61+h*.42,z+length*.51,size*.69,h*.56,books?'#ede0c2':'#eee8d4');
  label(u,.585+h*.76,z+length*.55,size*.59,.013,accent);
}

// Keep the window display and threshold in the same place on either side of the transition.
export function entryFixtures(shop, box, cylinder, sphere) {
  const { door, display } = entryLayout(shop);
  box(0,.012,-.455,door*1.81,.024,.68,'#454845','rubberDeck');
  for(const side of [-1,1])box(side*door*.89,.018,-.455,.016,.016,.68,'#9d9884');
  if(!display)return;
  const {x,z,w,d}=display;
  const {category,accent,board}=shop.theme;
  const metal=category==='pharmacy'||category==='grocery'||category==='service';
  const shelf=metal?'#abb1a7':'#ad8d64';
  box(x,.274,z,w-.038,.533,d-.045,metal?'#686e67':board);
  box(x,.556,z,w,.065,d,shelf,metal?'steel':'laminate');
  box(x,.108,z+.20,w*.96,.060,.034,'#514d43');
  box(x,.530,z+.208,w*.95,.042,.024,accent);
  const slots=w>.84?4:w>.56?3:2;
  const spacing=w/(slots+.22);
  const cx=i=>x+(i+.5-slots*.5)*spacing;
  const label=(u,y,v,width,height,tone)=>box(u,y,v,width,height,.006,tone);

  if(category==='flowers'){
    for(let i=0;i<slots;i++){
      const u=cx(i),size=Math.min(.19,spacing*.78);
      cylinder(u,.674,z,size,.178,size,packages[(i+shop.seed)%5]);
      for(let j=-1;j<=1;j++){
        const xx=u+j*size*.28,v=z+Math.abs(j)*.07,h=.115+(j===0?.080:0);
        cylinder(xx,.762+h*.52,v,.016,h,.016,'#647550');
        sphere(xx,.762+h,v,size*.43,size*.42,size*.44,j===0?accent:'#e2c2a1');
      }
    }
  }else if(category==='dining'||category==='food'||category==='cafe'){
    box(x,.607,z-.043,w*.89,.043,.264,'#6b6961','steel');
    for(let i=0;i<slots;i++){
      const u=cx(i),size=Math.min(.19,spacing*.77);
      if(category==='cafe'){
        cylinder(u,.699,z-.046,size,.15,size,i%2?'#ba9c78':'#e0d2b9');
        cylinder(u,.784,z-.046,size*1.07,.026,size*1.07,'#f1e3cb');
        label(u,.702,z-.039+size/2,size*.77,.050,'#9a7350');
      }else{
        box(u,.650,z-.037,size,.064,.189,'#e3d4b1');
        sphere(u,.699,z-.025,size*.90,.09,.144,i%2?'#d3ad72':'#b27b4b');
      }
    }
    box(x,.792,z-.161,w*.94,.033,.033,'#b0a68d');
    for(const s of [-1,1])box(x+s*w*.47,.704,z-.158,.032,.180,.034,'#a09883');
  }else{
    const books=category==='books';
    for(let i=0;i<slots;i++){
      const u=cx(i),size=Math.min(.22,spacing*.82),h=books?.182:.105+(i%3)*.052;
      const tone=packages[(i+shop.seed)%packages.length];
      if(category==='salon'){
        const diameter=size*.68;
        cylinder(u,.595+h*.50,z,diameter,h,diameter,tone);
        cylinder(u,.598+h,z,diameter*.62,.034,diameter*.62,'#d5ccbb');
        label(u,.612+h*.45,z+diameter*.51,diameter*.69,.045,'#e3d6b9');
      }else{
        const length=books?.063:.127;
        packageDisplay(box,label,u,z,size,h,length,tone,books,accent);
      }
    }
  }
}
