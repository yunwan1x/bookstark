import {advance, assess, clearance, curvature, innerRadii} from '../../physics/physics.js'
import {frontTires, mirrors} from '../../physics/footprint.js'

const PI = Math.PI, HPI = PI / 2, DEG = PI / 180
const colors = [0xe5ebf0, 0x324b68, 0xadafae, 0x972c35, 0x252931, 0xdde1dd, 0x6d777f, 0x356673, 0xe7e3da]

export const outdoorScenes = [
  {
    outdoor: true, outdoorKind: 'parallel-in', group: 'street', side: 1, diff: 4, badge: '车位+1.1m',
    name: '室外极窄侧方入库', desc: '老街单行窄道 · 高马路牙子 + 对侧停满车',
    hint: '「并排留半米，右满先看左前角；反打看后轮，压线不压牙」先右打满倒入，停稳反打左满贴路牙，再短进右满揉一把，最后左满摆正挂 P。'
  },
  {
    outdoor: true, outdoorKind: 'parallel-exit', group: 'street', side: 1, exit: true, diff: 4, badge: '前后57cm',
    name: '贴身侧方脱困出库', desc: '前后夹车仅留半米余 · 多把小幅揉出窄道',
    hint: '「出库先退不抢进，倒右甩头借角度；B柱过尾才回轮」先挂 R 右打满微退撬角度，再 D 左满短进、R 右满再退，角度足够后左满驶出并右满顺入车道。'
  },
  {
    outdoor: true, outdoorKind: 'narrow-bay-in', group: 'street', side: 1, diff: 3, badge: '通道5.3m',
    name: '窄道室外垂直倒库', desc: '5.3 m 窄通道 · 对面花坛路牙 · 反打斜插借角',
    hint: '「窄道莫硬一把拐，反打借角省一米」先靠车位一侧前行，再向左打满斜插借出角度，停稳后挂 R 右打满倒入并回正直退入位。'
  },
  {
    outdoor: true, outdoorKind: 'hutong-90', group: 'hutong', side: 1, exit: true, diff: 5, badge: '路宽4.05m',
    name: '胡同 90° 极窄直角弯', desc: '老小区青砖胡同 · 内弯防撞石墩 · 考验内轮差',
    hint: '「进弯先借左墙宽，B柱过角再打满；右镜贴轮不贴门」先贴左侧外墙直行至后视镜接近内弯墙角，再向右打满一次通过，出弯回正避开电动车。'
  },
  {
    outdoor: true, outdoorKind: 'hutong-slalom', group: 'hutong', side: 1, exit: true, diff: 4, badge: '净口3.2m',
    name: '胡同 S 形错位穿行', desc: '违停轿车 + 占道电动车 + 花箱石墩 · 连续反打防甩腰',
    hint: '「直过最窄，斜过变胖；车尾过了再打舵」先拉直车身通过违停轿车，待车尾完全清障再柔和左切、拉直过电动车堆，再右切绕开石墩。'
  },
  {
    outdoor: true, outdoorKind: 'deadend-uturn', group: 'hutong', side: -1, exit: true, diff: 5, badge: '宽6.6m',
    name: '死胡同多把极限掉头', desc: '尽头铁门 · 巷宽不足转弯直径 60% · 多把原地反打',
    hint: '「前进借右贴边起，停稳原地反打满，左右前角轮流守」贴右侧围墙起步，停稳后交替左满前进、右满倒退揉转 180° 驶出死胡同。'
  },
  {
    outdoor: true, outdoorKind: 'squeezed-bay-exit', group: 'escape', side: -1, exit: true, diff: 4, badge: '侧距42cm',
    name: '贴停夹死垂直出库', desc: '左右两台邻车 贴身夹停 · 4.85 m 窄通道退一把借角',
    hint: '「直出不过肩，千万别打盘；窄道退一把换角度」严格直行至肩膀越过邻车车头再左打满，快近对排车时停稳挂 R 右满短退借角，再左满驶出。'
  },
  {
    outdoor: true, outdoorKind: 'alley-yield', group: 'escape', side: 1, diff: 4, badge: '倒退10m',
    name: '窄巷会车倒退入豁口', desc: '4.1 m 单车道迎面堵车 · 贴右直退切入右侧错车豁口',
    hint: '「贴右直退留左头，车尾往右往右拧，收尾莫蹭镜」直退阶段靠右预留左侧甩头空间，到豁口前右满切入、再左满拉正停入错车豁口。'
  },
]

export function carMetrics(car) {
  const k = Math.abs(curvature(car, car.lock))
  const R = k > 1e-6 ? 1 / k : Infinity
  const front = car.front ?? (car.l - car.wb - car.rear)
  const inside = innerRadii(car, R)
  const innerDiff = inside.front - inside.rear
  const outerFront = Math.hypot(R + car.w / 2, car.wb + front)
  const sweptWidth = outerFront - Math.max(0, R - car.w / 2)
  return {R, innerDiff, outerFront, sweptWidth, front}
}

function minClearance(pose, obstacles, car, wheel = 0) {
  const body = {x: pose.x, z: pose.z, yaw: pose.yaw, w: car.w, l: car.l}
  let minD = Infinity
  const ownMirrors = car.wb ? mirrors(pose, car) : []
  const tires = car.wb && wheel ? frontTires(pose, car, wheel) : []
  for (const ob of obstacles) {
    const d = clearance(body, ob)
    if (d < minD) minD = d
    if (minD <= 0) return 0
    for (const t of tires) {
      const dt = clearance(t, ob)
      if (dt < minD) minD = dt
      if (minD <= 0) return 0
    }
    if ((ob.h ?? 3.0) >= 0.85) {
      for (const m of ownMirrors) {
        const dm = clearance(m, ob)
        if (dm < minD) minD = dm
        if (minD <= 0) return 0
      }
    }
    if (ob.wb) {
      for (const om of mirrors(ob)) {
        const dm = clearance(body, om)
        if (dm < minD) minD = dm
        for (const m of ownMirrors) {
          const mm = clearance(m, om)
          if (mm < minD) minD = mm
        }
      }
    }
  }
  return minD
}

function evalRouteMin(start, route, obstacles, car) {
  let p = {...start}, minD = Infinity
  for (const {wheel, ds} of route) {
    const steps = Math.max(12, Math.ceil(Math.abs(ds) / 0.14))
    for (let i = 0; i <= steps; i++) {
      const d = minClearance(advance(p, car, wheel, ds * i / steps), obstacles, car, wheel)
      if (d < minD) minD = d
      if (minD <= 0.01) return {end: p, min: minD}
    }
    p = advance(p, car, wheel, ds)
  }
  return {end: p, min: minD}
}

function outdoorPerimeter(backMargin=0) {
  return [-1, 1].flatMap(side => [
    {x: side * 23.1, z: 0, w: 0.2, l: 18.2, yaw: 0, h: 3.2, name: '街区边界'},
    {x: 0, z: side * 9.2+(side>0?backMargin:0), w: 46, l: 0.2, yaw: 0, h: 3.2, name: '街区边界'},
  ])
}

function addParked(bays, parked, neighbourFn, idx, type, x, z, yaw, colorOverride, idStr) {
  const model = neighbourFn(type, idx)
  const bay = {id: idStr, x, z, w: Math.max(2.3, model.w + 0.4), l: Math.max(5.2, model.l + 0.35), yaw, target: false}
  bays.push(bay)
  parked.push({...model, x, z, yaw, color: colorOverride ?? (idx % 2 ? model.color : colors[idx % colors.length])})
}

export function makeOutdoorLayout(scene, car, neighbourFn) {
  const R = 1 / Math.abs(curvature(car, car.lock))
  const L = 1 / Math.abs(curvature(car, -car.lock))
  const lock = car.lock
  const offset = car.l / 2 - car.rear
  const m = carMetrics(car)
  const bays = [], parked = [], walls = [], decor = []
  const kind = scene.outdoorKind

  // Helper to register physical static outdoor structures
  const addWall = o => { walls.push(o); return o }
  const addDecor = o => { decor.push(o); return o }

  if (kind === 'parallel-in' || kind === 'parallel-exit') {
    const exit = kind === 'parallel-exit'
    const slotL = +(exit ? Math.max(5.75, car.l + 1.18) : Math.max(5.80, car.l + 1.18)).toFixed(2)
    const slotW = 2.60, curbZ = 3.22, laneW = 3.80
    const slot = {id: 'W01', x: 0, z: 1.72, w: slotW, l: slotL, yaw: HPI, target: !exit}
    bays.push(slot)
    const laneTop = 0.42 - laneW // -3.38
    const oppositeHalf = 1.18, oppositeEdge = laneTop - oppositeHalf * 2
    const frontX = slotL / 2 + 2.55, rearX = -slotL / 2 - 2.55
    addParked(bays, parked, neighbourFn, 11, 1, frontX, slot.z, HPI, 0x2a3642, 'W02')
    addParked(bays, parked, neighbourFn, 12, 2, rearX, slot.z, HPI, 0x5d6770, 'W03')
    ;[-8.2, -2.4, 3.4, 9.2].forEach((ox, i) =>
      addParked(bays, parked, neighbourFn, 20 + i, [3, 1, 5, 0][i], ox, laneTop - oppositeHalf, -HPI, null, 'W1' + i)
    )
    const curb = addWall({x: 0, z: curbZ + 0.55, w: 44, l: 1.1, yaw: 0, h: 0.16, kind: 'curb', name: '马路牙子'})
    const t1 = addDecor({x: frontX - 1.8, z: curbZ + 0.85, w: 0.85, l: 0.85, yaw: 0, h: 3.2, kind: 'tree', name: '行道树'})
    const t2 = addDecor({x: rearX + 1.8, z: curbZ + 0.85, w: 0.85, l: 0.85, yaw: 0, h: 3.2, kind: 'tree', name: '行道树'})
    const t3 = addDecor({x: -14.5, z: curbZ + 0.85, w: 0.85, l: 0.85, yaw: 0, h: 3.2, kind: 'tree', name: '行道树'})
    const t4 = addDecor({x: 14.5, z: curbZ + 0.85, w: 0.85, l: 0.85, yaw: 0, h: 3.2, kind: 'tree', name: '行道树'})
    // The stone lip ends before the tactile strip and the shop thresholds.
    const oppCurb = addWall({x: 0, z: oppositeEdge - .09, w: 44, l: .18, yaw: 0, h: 0.16, kind: 'curb', name: '对侧路牙'})
    const obstacles = [...parked, curb, oppCurb, t1, t2, t3, t4, ...outdoorPerimeter()]

    const shift = 2.50
    const inSlot = {x: slot.x, z: slot.z, yaw: slot.yaw}
    let start, route, target
    if (!exit) {
      const A = 6.0 * DEG, B = 15.5 * DEG
      const C = Math.acos(Math.max(-1, Math.min(1, 1 - Math.cos(A) + Math.cos(B) - shift / (L + R))))
      const leave = [
        {wheel: -lock, ds: L * A},
        {wheel: lock, ds: -R * (B - A)},
        {wheel: -lock, ds: L * (C - B)},
        {wheel: lock, ds: R * C},
      ]
      start = {x: slot.x + (L + R) * (Math.sin(A) - Math.sin(B) + Math.sin(C)), z: slot.z - shift, yaw: slot.yaw}
      route = leave.slice().reverse().map(({wheel, ds}) => ({wheel, ds: -ds}))
      target = slot
    } else {
      const segs = [{wheel: lock, ds: -0.26}, {wheel: -lock, ds: 0.56}, {wheel: lock, ds: -0.52}]
      let p2 = {...inSlot}
      for (const seg of segs) p2 = advance(p2, car, seg.wheel, seg.ds)
      const phi3 = HPI - p2.yaw
      const rearZ3 = p2.z + offset * Math.cos(p2.yaw)
      const targetRearZ = slot.z - shift
      const phi4 = Math.acos(Math.max(-1, Math.min(1, (targetRearZ - rearZ3 + L * Math.cos(phi3) + R) / (L + R))))
      route = [...segs, {wheel: -lock, ds: L * (phi4 - phi3)}, {wheel: lock, ds: R * phi4}]
      let endPose = {...inSlot}
      for (const seg of route) endPose = advance(endPose, car, seg.wheel, seg.ds)
      start = inSlot
      target = {...endPose, w: slotW, l: 6.1, id: '驶出', exit: true, target: true}
    }

    const phases = exit ? [
      {label: '退右借角', koujue: '「出库先退不抢进，倒右甩头借角度」',
        principle: `挂 R 右打满微退 26 cm，以后轴右侧为支点撬出车头左偏角，避免右前角（扫掠半径 ${m.outerFront.toFixed(2)} m）直接蹭前车尾。`,
        ref: '看内镜/后摄盯紧后车，同时右镜确认右后轮不压马路牙子。',
        trap: '直接挂 D 左打满硬出，右前角立刻刮中前车左尾角。'},
      {label: '短进左满', koujue: '「前探留一掌，宁揉两把不硬蹭」',
        principle: '利用刚才退出的空间挂 D 左打满短进，把横向位移转化为更大的出库偏航角。',
        ref: '透过右前风挡盯紧右前角与前车后杠间距，留安全余量即停稳。',
        trap: '贪进过头顶上前车保险杠。'},
      {label: '再退扩角', koujue: '「二次右满退，角度够了再驶出」',
        principle: '再次挂 R 右打满短退，使车身偏角增至约 18°，右前角轨迹彻底越过前车尾角包络。',
        ref: '交替看后车余量与右镜中的马路牙子边沿。',
        trap: '偏角不够强行出库，右前翼子板擦刮前车。'},
      {label: '驶出防左', koujue: '「右前角过尾，立刻切眼看左前」',
        principle: '挂 D 左满驶出后，风险重心从前车立刻转移到左前角与对侧停放车之间。',
        ref: '确认右前角绕过前车后，抬头看左前角与对侧车辆净距。',
        trap: '只顾着右侧脱离，左前角扫撞对侧停放车。'},
      {label: '回顺出库', koujue: '「B 柱过尾才回轮，车顺车道稳挂 P」',
        principle: '后视镜与 B 柱越过前车尾部后再右打满回顺，保证右后门不因内轮差反刮前车。',
        ref: '右镜确认车尾脱离原车位，车身平行进入驶出达标区停稳挂 P。',
        trap: '过早向右回轮导致右后门扫蹭前车尾角。'},
    ] : [
      {label: '右满防头', koujue: '「并排留半米，右满先看左前角」',
        principle: `右打满倒车时 ICR 在右侧后轴延长线上，左前角以 ${m.outerFront.toFixed(2)} m 大半径向对侧停放车扫出。`,
        ref: '余光先锁死左前角与对侧车辆，右镜找前车左尾角与车位白线。',
        trap: '只盯右镜不看左前，左前杠直接擦挂对侧停放车。'},
      {label: '反打盯牙', koujue: '「反打看后轮，压线不压牙」',
        principle: '停稳反打左满后，右后轮成为内侧极值点，距 16 cm 马路牙子最近。',
        ref: '点开右镜，选「看路沿」下倾镜面，观察右后轮旁的路牙。收起后核对后车。',
        trap: '退得太深导致右后轮啃上马路牙子刮伤轮毂。'},
      {label: '前揉换深', koujue: '「车位短莫硬退，前揉一把换空间」',
        principle: '超短车位需挂 D 右满短进微调，把横向余量换算成更平顺的纵深与角度。',
        ref: '看右前角与前车后杠间距，保持安全余量后刹停。',
        trap: '不换挡调整，顶着后车强倒。'},
      {label: '倒正入位', koujue: '「前顶后留余，摆正回轮挂 P 挡」',
        principle: '小幅左满摆正车身并回正方向盘，前后均分约 ' + Math.round((slotL - car.l) * 50) + ' cm 余量。',
        ref: '右镜确认车身与马路牙子平行，停稳回正挂 P 挡。',
        trap: '车身仍斜或轮未回正即停车。'},
    ]

    return {
      outdoor: true, outdoorKind: kind, exit, slot, narrowLane: false,
      aisle: {left: laneTop, right: 0.42, center: (laneTop + 0.42) / 2},
      bays, target, pillars: [], walls, decor, parked, obstacles, start, route, phases,
      siteDesc: `室外老街 · 车道宽 ${laneW.toFixed(2)} m · 车位长 ${slotL.toFixed(2)} m（比本车长 ${Math.round((slotL - car.l) * 100)} cm）`,
      outdoorSpec: {
        theme: 'street',
        roads: [{x: -23, z: oppositeEdge, w: 46, l: curbZ - oppositeEdge}],
        sidewalks: [{x: -23, z: curbZ, w: 46, l: 5.9}, {x: -23, z: -9.1, w: 46, l: 9.1 + oppositeEdge}],
        dashedLines: [{x1: -22, z1: 0.42, x2: 22, z2: 0.42}],
        buildings: [
          {x: -17.5, z: 7.4, w: 9.8, h: 12.6, l: 3.2, style: 2, face: '-z', shops: 3},
          {x: -6.2,  z: 7.5, w: 10.6, h: 10.2, l: 3.4, style: 3, face: '-z', shops: 3},
          {x: 5.8,   z: 7.4, w: 11.2, h: 14.8, l: 3.2, style: 1, face: '-z', shops: 3},
          {x: 17.4,  z: 7.5, w: 9.8, h: 11.6, l: 3.4, style: 0, face: '-z', shops: 3},
          {x: -16.8, z: -7.9, w: 10.6, h: 14.4, l: 2.4, style: 0, face: '+z', shops: 3},
          {x: -4.8,  z: -7.8, w: 11.2, h: 10.8, l: 2.2, style: 1, face: '+z', shops: 3},
          {x: 7.2,   z: -7.9, w: 10.4, h: 15.8, l: 2.4, style: 2, face: '+z', shops: 3},
          {x: 18.0,  z: -7.8, w: 9.2, h: 12.2, l: 2.2, style: 3, face: '+z', shops: 2},
        ],
      },
    }
  }

  if (kind === 'narrow-bay-in') {
    const bayW = 2.58, bayL = 5.45, aisleW = 5.40
    const bay = {id: 'W01', x: 0, z: 5.20, w: bayW, l: bayL, yaw: 0, target: true}
    bays.push(bay)
    const mouthZ = bay.z - bayL / 2 // 2.475
    const oppWallZ = mouthZ - aisleW // -2.925
    addParked(bays, parked, neighbourFn, 31, 1, -(bayW / 2 + 1.18), bay.z, 0, 0x3b4d5e, 'W02')
    addParked(bays, parked, neighbourFn, 32, 2,  (bayW / 2 + 1.18), bay.z, 0, 0x85929a, 'W03')
    addParked(bays, parked, neighbourFn, 33, 3, -(bayW / 2 + 3.86), bay.z, 0, 0x566068, 'W04')
    addParked(bays, parked, neighbourFn, 34, 4,  (bayW / 2 + 3.86), bay.z, 0, 0x45535d, 'W05')
    addParked(bays, parked, neighbourFn, 35, 6, -(bayW / 2 + 6.54), bay.z, 0, null, 'W06')
    addParked(bays, parked, neighbourFn, 36, 0,  (bayW / 2 + 6.54), bay.z, 0, null, 'W07')
    const flower = addWall({x: 0, z: oppWallZ - 0.70, w: 44, l: 1.4, yaw: 0, h: 0.60, kind: 'flowerbed', name: '对面花坛路牙'})
    const backWall = addWall({x: 0, z: bay.z + bayL / 2 + 0.45, w: 44, l: 0.9, yaw: 0, h: 2.4, kind: 'brickwall', name: '后方砖墙'})
    const t1 = addDecor({x: -9.5, z: oppWallZ - 1.85, w: 0.85, l: 0.85, yaw: 0, h: 3.2, kind: 'tree', name: '行道树'})
    const t2 = addDecor({x: 0.5, z: oppWallZ - 1.85, w: 0.85, l: 0.85, yaw: 0, h: 3.2, kind: 'tree', name: '行道树'})
    const t3 = addDecor({x: 10.5, z: oppWallZ - 1.85, w: 0.85, l: 0.85, yaw: 0, h: 3.2, kind: 'tree', name: '行道树'})
    const obstacles = [...parked, flower, backWall, t1, t2, t3, ...outdoorPerimeter()]

    let best = null
    for (const zS of [bay.z - 3.0, bay.z - 2.75, bay.z - 2.55, bay.z - 2.35]) {
      for (const tm of [50, 54, 58, 62]) {
        const thetaM = tm * DEG
        const pMid = advance({x: 0, z: zS, yaw: 0}, car, lock, R * thetaM)
        const pStart = advance(pMid, car, -lock, -L * (HPI - thetaM))
        const pInit = advance(pStart, car, 0, -1.5)
        if (Math.abs(pInit.x) + car.l / 2 > 19.5) continue
        const route = [
          {wheel: 0, ds: 1.5},
          {wheel: -lock, ds: L * (HPI - thetaM)},
          {wheel: lock, ds: -R * thetaM},
          {wheel: 0, ds: -(bay.z - zS)},
        ]
        const res = evalRouteMin(pInit, route, obstacles, car)
        if (!best || res.min > best.res.min) best = {start: pInit, route, res, tm}
      }
    }
    const swingDeg = 90 - best.tm
    const phases = [
      {label: '贴位前行', koujue: '「窄道入库先贴近，留出对侧外摆区」',
        principle: '先贴着车位排一侧前行，把宝贵的 5.4 m 通道宽度尽量留给左侧斜插外摆区。',
        ref: '右侧与邻车车头保持约 1.2 m 横距，肩膀越过目标位中线准备借角。',
        trap: '开在花坛边上，丧失向左斜插借角的空间。'},
      {label: '左满借角', koujue: `「窄道莫硬一把拐，反打借角 ${swingDeg}° 省一米」`,
        principle: `先挂 D 左打满斜插 ${swingDeg}°，将原本 90° 的倒车弧缩减为 ${best.tm}°，外前角扫掠带宽大幅收缩。`,
        ref: '看左前角与对面花坛路牙留足安全余量后停稳，此时车尾已斜指目标库口。',
        trap: '不借角直接原地 90° 倒车，车头外摆必然顶上对面花坛。'},
      {label: '右满倒入', koujue: '「右镜看库角，左余光守花坛」',
        principle: `挂 R 右打满沿 ${m.R.toFixed(2)} m 后轴半径切入 2.58 m 车位，同时左前角贴近花坛内侧回摆。`,
        ref: '右镜紧盯右后侧与右侧邻车前角间距，同时确认左前角远离花坛。',
        trap: '盲目猛倒导致右后侧刮蹭右侧邻车或左后角扫左车。'},
      {label: '回正直退', koujue: '「车身平行立刻停，回正直退看两镜」',
        principle: `车身拉直回正后占宽从 ${m.sweptWidth.toFixed(2)} m 收回至 ${car.w.toFixed(2)} m（含镜 ${(car.w + 0.27).toFixed(2)} m）。`,
        ref: '左右镜确认车身居中、与两侧邻车间距对称，直退到位挂 P 挡。',
        trap: '车身未完全平行就直退，越退越歪蹭到后视镜。'},
    ]
    return {
      outdoor: true, outdoorKind: kind, exit: false, slot: bay,
      bays, target: bay, pillars: [], walls, decor, parked, obstacles, start: best.start, route: best.route, phases,
      siteDesc: `室外露天车位 · 通道宽 ${aisleW.toFixed(2)} m · 车位宽 ${bayW.toFixed(2)} m × 长 ${bayL.toFixed(2)} m`,
      outdoorSpec: {
        theme: 'lot',
        roads: [{x: -23, z: oppWallZ, w: 46, l: bay.z + bayL / 2 - oppWallZ}],
        sidewalks: [{x: -23, z: -9.1, w: 46, l: 9.1 + oppWallZ}],
        buildings: [
          {x: -16.5, z: -7.3, w: 10.4, h: 11.2, l: 3.0, style: 1, face: '+z', shops: 3},
          {x: -4.8,  z: -7.2, w: 11.0, h: 15.2, l: 3.0, style: 2, face: '+z', shops: 3},
          {x: 6.8,   z: -7.3, w: 10.2, h: 12.0, l: 3.0, style: 0, face: '+z', shops: 3},
          {x: 17.5,  z: -7.2, w: 9.2, h: 13.8, l: 3.0, style: 3, face: '+z', shops: 2},
        ],
      },
    }
  }

  if (kind === 'hutong-90') {
    // Incoming brick alley along -Z (x in [-8.25, -4.15], width 4.10m), turning RIGHT (+PI/2) into horizontal alley z in [-4.50, -0.40]!
    const W = 4.10
    const leftEdge = -8.25, innerX = leftEdge + W // -4.15
    const topEdge = -4.50, innerZ = topEdge + W   // -0.40
    const leftWall = addWall({x: leftEdge - 0.6, z: 2.0, w: 1.2, l: 15.0, yaw: 0, h: 2.35, kind: 'brickwall', name: '左侧青砖墙'})
    const topWall = addWall({x: 6.5, z: topEdge - 0.6, w: 31.0, l: 1.2, yaw: 0, h: 2.35, kind: 'brickwall', name: '对面青砖墙'})
    const innerBlock = addWall({x: innerX + 13.0, z: innerZ + 4.7, w: 26.0, l: 9.4, yaw: 0, h: 2.35, kind: 'brickwall', name: '内弯院墙'})
    const bollard = addDecor({x: innerX + 0.14, z: innerZ + 0.14, w: 0.28, l: 0.28, yaw: 0, h: 0.70, kind: 'bollard', name: '内弯防撞石墩'})
    const scooter = addDecor({x: innerX + 9.2, z: topEdge + 0.36, w: 0.56, l: 1.65, yaw: HPI, h: 1.05, kind: 'scooter', name: '墙边电动车'})
    // Realistic parked neighbor car further down the outgoing hutong (well past exit target!)
    addParked(bays, parked, neighbourFn, 41, 2, 16.5, innerZ - 1.18, HPI, 0xd8dedc, 'W02')
    const obstacles = [...parked, leftWall, topWall, innerBlock, bollard, scooter, ...outdoorPerimeter()]

    let best = null
    for (const lx of [0.38, 0.46, 0.54]) {
      const p0 = {x: leftEdge + car.w / 2 + lx, z: 5.75, yaw: 0}
      for (let d0 = 4.45; d0 <= 5.75; d0 += 0.25) {
        const route = [{wheel: 0, ds: d0}, {wheel: lock, ds: R * HPI}, {wheel: 0, ds: 2.8}]
        const res = evalRouteMin(p0, route, obstacles, car)
        if (!best || res.min > best.res.min) best = {p0, route, res, lx}
      }
    }
    const slot = {id: 'W01', x: best.p0.x, z: best.p0.z, w: Math.max(2.3, car.w + 0.38), l: Math.max(5.4, car.l + 0.4), yaw: 0, target: false}
    bays.push(slot)
    const target = {...best.res.end, w: 2.38, l: 5.5, id: '出弯', exit: true, target: true}
    const phases = [
      {label: '借左外道', koujue: '「进弯先借左墙宽，贴左不贴死留半米」',
        principle: `进右弯前先向左侧外墙靠拢（车身距左墙约 ${Math.round(best.lx * 100)} cm），既放大内弯转弯半径，又防转弯瞬间后悬左甩擦墙。`,
        ref: '左镜确认左侧车身与左墙保持约 40~50 cm，右侧给内弯石墩留出最大缓冲带。',
        trap: '习惯性走胡同正中甚至靠右，内侧净距直接少掉 1 米。'},
      {label: 'B柱过角', koujue: '「过角看 B 柱，莫看前车头；右镜贴轮不贴门」',
        principle: `${car.name} 轴距 ${car.wb.toFixed(2)} m，满舵前后轮内轮差高达 ${m.innerDiff.toFixed(2)} m！等后视镜/B 柱接近内墙角再右打满，右后轮弧线才不会切上石墩。`,
        ref: '直行至后视镜与内弯墙角齐平立刻右打满，弯中右镜紧盯石墩，余光扫对面砖墙。',
        trap: '车头刚进弯口就急着右打，右后门直接骑上防撞石墩！'},
      {label: '回正出弯', koujue: '「出弯回正早半拍，留神墙边电动车」',
        principle: `回正方向后车身扫掠带宽从 ${m.sweptWidth.toFixed(2)} m 立刻收窄至 ${car.w.toFixed(2)} m，平稳避让左侧墙边电动车。`,
        ref: '车头顺直后回正驶入出弯达标区，挂 P 挡完成。',
        trap: '回正太晚导致车头扎向右侧砖墙。'},
    ]
    return {
      outdoor: true, outdoorKind: kind, exit: true, slot, side: -1,
      bays, target, pillars: [], walls, decor, parked, obstacles, start: best.p0, route: best.route, phases,
      siteDesc: `老小区青砖胡同 · 路宽 ${W.toFixed(2)} m · 本车满舵内轮差 ${m.innerDiff.toFixed(2)} m`,
      outdoorSpec: {
        theme: 'hutong',
        roads: [
          {x: leftEdge, z: topEdge, w: W, l: 13.6},
          {x: leftEdge, z: topEdge, w: 31.2, l: W},
        ],
        sidewalks: [],
        convexMirror: {x: innerX - 0.65, z: topEdge + 0.43, aimX: best.p0.x - .21*car.w, aimZ: best.p0.z,
          exitX: scooter.x, exitZ: topEdge + 1.35},
        sceneryWalls: [
          {x: leftEdge - 0.6, z: 16.5, w: 1.2, l: 14.0, h: 2.35},
          {x: innerX + 0.6, z: 16.5, w: 1.2, l: 15.0, h: 2.35},
        ],
        sceneryRoads: [
          {x: leftEdge, z: 9.1, w: W, l: 18.0},
          {x: 23.0, z: topEdge, w: 18.0, l: W},
        ],
        buildings: [
          {x: -14.5, z: 2.0, w: 10, h: 7.5, l: 15, color: 0x8b867d},
          {x: 6.0, z: -7.4, w: 28, h: 8.5, l: 3.4, color: 0x918a7f},
          {x: 8.5, z: 5.5, w: 22, h: 7.2, l: 7.5, color: 0x88837b},
          {x: -6.2, z: 24.5, w: 14, h: 7.8, l: 3.2, color: 0x8e877c},
        ],
      },
    }
  }

  if (kind === 'hutong-slalom') {
    // Horizontal hutong along +X (yaw = +HPI), z in [-2.62, +2.62] -> total alley width 5.24m!
    const halfW = 2.62
    const northWall = addWall({x: 0, z: -halfW - 0.6, w: 46, l: 1.2, yaw: 0, h: 2.35, kind: 'brickwall', name: '左侧胡同墙'})
    const southWall = addWall({x: 0, z:  halfW + 0.6, w: 46, l: 1.2, yaw: 0, h: 2.35, kind: 'brickwall', name: '右侧胡同墙'})
    // Obstacle 1 (north/left wall): real parked hatchback car via neighbour()!
    const ob1Model = neighbourFn(1, 51) // Golf or imported hatchback
    addParked(bays, parked, neighbourFn, 51, 1, -11.0, -halfW + ob1Model.w / 2 + 0.10, HPI, 0xdbe2e5, 'W02')
    // Obstacle 2 (south/right wall): parked e-scooters cluster
    const ob2 = addDecor({x: 1.8, z: halfW - 0.72, w: 2.50, l: 1.40, yaw: 0, h: 1.10, kind: 'scooter', name: '右侧占道电动车'})
    // Obstacle 3 (north/left wall): planter + stone bollard
    const ob3 = addDecor({x: 14.2, z: -halfW + 0.72, w: 1.60, l: 1.40, yaw: 0, h: 1.50, kind: 'bollard', name: '左侧花箱石墩'})
    const obstacles = [...parked, northWall, southWall, ob2, ob3, ...outdoorPerimeter()]

    const p0 = {x: -18.2, z: 0.96, yaw: HPI}
    const wS = lock * 0.72, rS = 1 / Math.abs(curvature(car, wS))
    const ob1Front = -11.0 + ob1Model.l / 2
    const ob2Front = ob2.x + ob2.w / 2
    let best = null
    for (const z2 of [-0.46, -0.60, -0.74]) {
      const a1 = Math.acos(Math.max(-1, 1 - (p0.z - z2) / (2 * rS)))
      const a2 = Math.acos(Math.max(-1, 1 - (0.50 - z2) / (2 * rS)))
      if (!Number.isFinite(a1) || !Number.isFinite(a2)) continue
      for (const m1 of [-0.4, 0.2, 0.8]) {
        const d1 = Math.max(4.0, (ob1Front + car.l / 2 + m1) - p0.x)
        const x1 = p0.x + d1 + 2 * rS * Math.sin(a1)
        for (const m2 of [-0.4, 0.2, 0.8]) {
          const dMid = Math.max(1.2, (ob2Front + car.l / 2 + m2) - x1)
          const route = [
            {wheel: 0, ds: d1},
            {wheel: -wS, ds: rS * a1},
            {wheel:  wS, ds: rS * a1},
            {wheel: 0, ds: dMid},
            {wheel:  wS, ds: rS * a2},
            {wheel: -wS, ds: rS * a2},
            {wheel: 0, ds: 4.2},
          ]
          const res = evalRouteMin(p0, route, obstacles, car)
          if (res.end.x + car.l / 2 > 22.0) continue
          if (!best || res.min > best.res.min) best = {route, res}
        }
      }
    }
    const slot = {id: 'W01', x: p0.x, z: p0.z, w: Math.max(2.3, car.w + 0.38), l: Math.max(5.4, car.l + 0.4), yaw: HPI, target: false}
    bays.push(slot)
    const target = {...best.res.end, w: 2.38, l: 5.5, id: '出巷', exit: true, target: true}
    const tightMouth = +(halfW * 2 - ob1Model.w - 0.10).toFixed(2)
    const phases = [
      {label: '拉直过车', koujue: '「直过最窄，斜过变胖；尾过再打舵」',
        principle: `车身直行含镜宽 ${(car.w + 0.27).toFixed(2)} m，一旦偏斜占宽立刻暴涨。必须整车完全越过左侧违停轿车再切线。`,
        ref: '左镜确认左后视镜安全通过违停车，右镜兼顾右侧砖墙。',
        trap: '车头刚过违停车就急着左打躲前方电动车，左后腰直接刮中违停车。'},
      {label: '左切借道', koujue: '「确认车尾清障，柔和左切贴左墙」',
        principle: '用约 70% 温和转角切向左侧，大幅抑制急打满舵造成的车尾甩动与内轮差。',
        ref: '看左前角贴近左侧砖墙，右镜目送违停车远离车尾。',
        trap: '猛打满舵导致左前角蹭墙或右后轮甩碰障碍。'},
      {label: '回正拉直', koujue: '「逢窄必先拉直车，切忌斜身钻缝过」',
        principle: '抵达右侧电动车堆前提前回正拉直，以最窄车身投影钻过第二处窄口。',
        ref: '右镜紧盯右后视镜与电动车把手净距，左镜保持与左墙平行。',
        trap: '斜着车身硬钻窄口，右后视镜刮碰电动车。'},
      {label: '直行通过', koujue: '「左右镜轮流扫，稳住方向不乱晃」',
        principle: '保持直线直至后轮彻底离开电动车堆，再开始下一段右切。',
        ref: '右镜确认电动车退至车尾后方再动方向盘。',
        trap: '提前右打躲花箱，右后腰反甩扫倒电动车。'},
      {label: '右切绕墩', koujue: '「过尾再右借，看左前防花箱石墩」',
        principle: '先清尾再柔和右切，留意低矮石墩进入前机盖视野盲区前的横向位置。',
        ref: '用左 A 柱下沿提前锁定花箱边界，平稳绕开。',
        trap: '贴得太近让低矮石墩钻进车头盲区擦伤前唇。'},
      {label: '左回拉正', koujue: '「车正进直道，平稳驶出窄胡同」',
        principle: '左回消除偏角并直行进入安全出巷达标区。',
        ref: '两镜对称，停稳挂 P 挡完成挑战。',
        trap: '回正过晚擦碰右侧砖墙。'},
    ]
    return {
      outdoor: true, outdoorKind: kind, exit: true, slot, side: -1,
      bays, target, pillars: [], walls, decor, parked, obstacles, start: p0, route: best.route, phases,
      siteDesc: `老小区窄胡同 · 巷宽 ${(halfW * 2).toFixed(2)} m · 违停车旁净口 ${tightMouth.toFixed(2)} m`,
      outdoorSpec: {
        theme: 'hutong',
        roads: [{x: -23, z: -halfW, w: 46, l: halfW * 2}],
        sidewalks: [],
        buildings: [
          {x: -10, z: -6.2, w: 18, h: 8.5, l: 4.5, color: 0x8f887d},
          {x: 11, z: -6.2, w: 18, h: 7.8, l: 4.5, color: 0x868178},
          {x: -8, z: 6.2, w: 20, h: 8.0, l: 4.5, color: 0x8c857b},
          {x: 12, z: 6.2, w: 17, h: 8.8, l: 4.5, color: 0x847f77},
        ],
      },
    }
  }

  if (kind === 'deadend-uturn') {
    // Horizontal dead-end brick alley along +X, width W = 6.65m (z in [-3.325, +3.325]), iron gate at x = +10.2!
    const W = 6.65
    const northWall = addWall({x: -6.0, z: -W / 2 - 0.6, w: 34.0, l: 1.2, yaw: 0, h: 2.35, kind: 'brickwall', name: '左侧围墙'})
    const southWall = addWall({x: -6.0, z:  W / 2 + 0.6, w: 34.0, l: 1.2, yaw: 0, h: 2.35, kind: 'brickwall', name: '右侧围墙'})
    const endGate = addWall({x: 10.6, z: 0, w: 1.0, l: W + 2.4, yaw: 0, h: 2.35, kind: 'gate', name: '死胡同尽头铁门'})
    // Parked car well back near the alley entrance (x = -16.5) so U-turn box [-6, +10] is clear
    addParked(bays, parked, neighbourFn, 61, 3, -16.5, W / 2 - 1.15, HPI, 0x5c6872, 'W02')
    const obstacles = [...parked, northWall, southWall, endGate, ...outdoorPerimeter()]

    // Start hugged to right (south) wall facing east (+HPI)
    const p0 = {x: 1.8, z: W / 2 - car.w / 2 - 0.38, yaw: HPI}
    let cur = {...p0}, route = [], forward = true
    const safety = 0.21
    for (let iter = 0; iter < 11 && Math.abs(cur.yaw - (-HPI)) > 0.01; iter++) {
      const wheel = forward ? -lock : lock
      const sign = forward ? 1 : -1
      const remYaw = cur.yaw - (-HPI) // positive radians remaining from +PI/2 down to -PI/2
      const Rcur = 1 / Math.abs(curvature(car, wheel))
      const maxDs = Rcur * remYaw
      let bestDs = 0
      for (let s = 0.05; s <= maxDs + 1e-6; s += 0.05) {
        const ds = Math.min(s, maxDs) * sign
        if (minClearance(advance(cur, car, wheel, ds), obstacles, car) >= safety) bestDs = ds
        else break
      }
      if (Math.abs(bestDs) < 0.05) break
      route.push({wheel, ds: +bestDs.toFixed(4)})
      cur = advance(cur, car, wheel, bestDs)
      forward = !forward
    }
    // Guarantee exact -HPI alignment on final leg
    const resid = cur.yaw - (-HPI)
    if (Math.abs(resid) > 1e-6) {
      const wheel = forward ? -lock : lock
      const Rcur = 1 / Math.abs(curvature(car, wheel))
      route.push({wheel, ds: (forward ? 1 : -1) * Rcur * resid})
      cur = advance(cur, car, wheel, route.at(-1).ds)
    }
    route.push({wheel: 0, ds: 5.4})
    cur = advance(cur, car, 0, 5.4)
    const slot = {id: 'W01', x: p0.x, z: p0.z, w: Math.max(2.3, car.w + 0.38), l: Math.max(5.4, car.l + 0.4), yaw: HPI, target: false}
    bays.push(slot)
    const target = {...cur, w: 2.45, l: 5.6, id: '驶出', exit: true, target: true}
    const legs = route.length - 1
    const phases = route.map((seg, i) => {
      if (i === route.length - 1) return {
        label: '回正驶出', koujue: '「180° 拉正，从容开出死胡同」',
        principle: `完成 ${legs} 把原地反打揉头后，车身已完全调头朝向出口。`,
        ref: '两镜确认与左右围墙平行，直行停入驶出达标区挂 P 挡。',
        trap: '最后一把未转足 180° 擦墙。'
      }
      if (i === 0) return {
        label: '第1把左满', koujue: '「前进借右贴边起，左满顶墙留一掌」',
        principle: `巷宽 6.65 m 仅本车转弯直径（${(m.R * 2 + car.w).toFixed(1)} m）的一半多。贴右墙起步可把第一把左满弧长最大化！`,
        ref: '停稳原地左打满，挂 D 缓进至左前角距左侧围墙约 20 cm 刹停。',
        trap: '走在巷子正中就打方向，第一把没转几度就被左墙顶死。'
      }
      return seg.ds > 0 ? {
        label: `第${i + 1}把左进`, koujue: '「停稳原地反打满，别在走中慢揉盘」',
        principle: '在极限宽度内行进中慢打方向会白白吃掉纵向推进距离，停稳反打满才能拿到最大曲率转角。',
        ref: '挂 D 缓进，紧盯左前角与左侧围墙及铁门间距，留约 20 cm 停稳。',
        trap: '边走边慢揉方向盘，多耗两把甚至顶墙。'
      } : {
        label: `第${i + 1}把右退`, koujue: '「倒右甩尾更甩头，左右前角轮流守」',
        principle: '挂 R 右打满倒车时，车尾朝后摆的同时车头继续向右前方甩出赚取宝贵转角！',
        ref: '先看右镜/后摄防车尾碰右侧围墙，余光同步扫左前角防扫左墙。',
        trap: '倒车只看后面，忘了前悬扫墙或后杠顶墙。'
      }
    })
    return {
      outdoor: true, outdoorKind: kind, exit: true, slot, side: 1,
      bays, target, pillars: [], walls, decor, parked, obstacles, start: p0, route, phases,
      siteDesc: `死胡同尽头铁门 · 巷宽 ${W.toFixed(2)} m · 本车标准 ${legs} 把揉头掉头`,
      outdoorSpec: {
        theme: 'hutong',
        roads: [{x: -23, z: -W / 2, w: 33.1, l: W}],
        sidewalks: [],
        buildings: [
          {x: -6, z: -6.8, w: 32, h: 9.0, l: 4.5, color: 0x8b847a},
          {x: -6, z:  6.8, w: 32, h: 8.5, l: 4.5, color: 0x837e75},
          {x: 15.5, z: 0, w: 8.5, h: 10.0, l: 14, color: 0x7b756e},
        ],
      },
    }
  }

  if (kind === 'squeezed-bay-exit') {
    const bayW = 2.58, bayL = 5.40, aisleW = 4.90
    const slot = {id: 'W01', x: 0, z: 5.20, w: bayW, l: bayL, yaw: 0, target: false}
    bays.push(slot)
    const mouthZ = slot.z - bayL / 2 // 2.50
    const oppZ = mouthZ - aisleW     // -2.40
    // The 18.6 cm shop thresholds meet the back boundary of the drill.
    const shopFace = -9.1 - .186, shopZ = shopFace - .9
    const gapSide = 0.44
    const leftCar = neighbourFn(5, 71)
    const rightCar = neighbourFn(4, 72)
    const lx = -(car.w / 2 + gapSide + leftCar.w / 2)
    const rx =  (car.w / 2 + gapSide + rightCar.w / 2)
    const leftZ = Math.min(6.35, slot.z + leftCar.l / 2 - car.l / 2 + 0.72)
    const rightZ = Math.min(6.35, slot.z + rightCar.l / 2 - car.l / 2 + 0.66)
    addParked(bays, parked, neighbourFn, 71, 5, lx, leftZ, 0, 0x2c343e, 'W02')
    addParked(bays, parked, neighbourFn, 72, 4, rx, rightZ, 0, 0x434c54, 'W03')
    ;[-6.8, -3.9, -1.0, 1.9, 4.8].forEach((ox, i) =>
      addParked(bays, parked, neighbourFn, 73 + i, [0, 2, 1, 3, 6][i], ox, oppZ - 2.60, PI, null, 'W1' + i)
    )
    const backCurb = addWall({x: 0, z: 8.85, w: 44, l: 0.4, yaw: 0, h: 0.18, kind: 'curb', name: '后方路牙'})
    const t1 = addDecor({x: -9.8, z: 8.2, w: 0.85, l: 0.85, yaw: 0, h: 3.2, kind: 'tree', name: '行道树'})
    const t2 = addDecor({x: 9.8, z: 8.2, w: 0.85, l: 0.85, yaw: 0, h: 3.2, kind: 'tree', name: '行道树'})
    // A rear overhang may pass above the 18 cm kerb. Keep the simulation
    // boundary behind that overhang while the rear wheels remain on the lot.
    const obstacles = [...parked, backCurb, t1, t2, ...outdoorPerimeter(.86)]

    const p0 = {x: 0, z: slot.z, yaw: 0}
    let best = null
    for (const d0 of [2.6, 2.9, 3.2]) {
      for (const a1 of [32, 38, 44]) {
        for (const a2 of [12, 18, 24]) {
          const a3 = 90 - a1 - a2
          if (a3 < 10) continue
          const route = [
            {wheel: 0, ds: d0},
            {wheel: -lock, ds: L * a1 * DEG},
            {wheel: lock, ds: -R * a2 * DEG},
            {wheel: -lock, ds: L * a3 * DEG},
            {wheel: 0, ds: 2.2},
          ]
          const res = evalRouteMin(p0, route, obstacles, car)
          if (!best || res.min > best.res.min) best = {route, res, d0, a1, a2, a3}
        }
      }
    }
    const target = {...best.res.end, w: 2.40, l: 5.5, id: '驶出', exit: true, target: true}
    const phases = [
      {label: '直出过肩', koujue: '「直出不过肩，千万别打盘」',
        principle: '旋转圆心恒在后轴延长线上。直行 ' + best.d0.toFixed(1) + ' m 前后轴仍被左右邻车 夹住，此时打方向内侧后门必然向内切入啃上左车！',
        ref: '方向盘死守 0° 居中直出，直到肩膀 / B 柱越过左侧邻车 车头再动方向。',
        trap: '看见对排车近就心急早打方向，左后门瞬间刮花左侧邻车（停车场最高发事故）！'},
      {label: '左满前探', koujue: '「过肩左打满，右前角守对排车」',
        principle: `过肩后左打满顺出 ${best.a1}°，因通道仅 ${aisleW.toFixed(1)} m，留足右前角与对排车间距后刹停。`,
        ref: '左镜确认左后门安全绕过左车，视线切向右前角距对排车约 25 cm 停稳。',
        trap: '试图一把硬拧出去，右前角直接撞上对排停放车。'},
      {label: '退右借角', koujue: '「窄道一把出不去，退一把换出大角度」',
        principle: `停稳挂 R 右打满短退借出 ${best.a2}° 偏角，瞬间解开窄通道死锁。`,
        ref: '看内镜/右镜防车尾逼近右侧邻车，短退到位即刹停。',
        trap: '挂 R 忘了反打（保持左满倒回原位）。'},
      {label: '左满驶顺', koujue: '「再挂 D 左满，丝滑顺出窄通道」',
        principle: `剩余 ${best.a3}° 转角可轻松绕开对排车并平行切入通道。`,
        ref: '右前角扫视对排车，左镜确认左后轮远离左侧邻车。',
        trap: '出库过快忽略两侧余量。'},
      {label: '回正驶离', koujue: '「车正轮正，停稳挂 P 达标」',
        principle: '车身与通道完全平行后回正车轮，驶入出库达标区。',
        ref: '停稳挂 P 查看结果。',
        trap: '未完全驶入达标区即停车。'},
    ]
    return {
      outdoor: true, outdoorKind: kind, exit: true, slot, side: 1,
      bays, target, pillars: [], walls, decor, parked, obstacles, start: p0, route: best.route, phases,
      siteDesc: `室外露天车位 · 左右邻车仅留 ${Math.round(gapSide * 100)} cm · 通道宽 ${aisleW.toFixed(2)} m`,
      outdoorSpec: {
        theme: 'lot',
        roads: [{x: -23, z: oppZ - 5.2, w: 46, l: slot.z + bayL / 2 - (oppZ - 5.2)}],
        sidewalks: [{x: -23, z: slot.z + bayL / 2, w: 46, l: 9.1 - (slot.z + bayL / 2)},
          {x: -23, z: shopFace, w: 46, l: oppZ - 5.3 - shopFace, flushHeight: .025}],
        buildings: [
          {x: -16.5, z: shopZ, w: 10.8, h: 13.6, l: 1.8, style: 0, face: '+z', shops: 3},
          {x: -4.2,  z: shopZ, w: 11.2, h: 10.8, l: 1.8, style: 1, face: '+z', shops: 3},
          {x: 8.2,   z: shopZ, w: 11.2, h: 15.4, l: 1.8, style: 2, face: '+z', shops: 3},
          {x: 18.6,  z: shopZ, w: 8.4, h: 11.8, l: 1.8, style: 3, face: '+z', shops: 2},
        ],
      },
    }
  }

  // kind === 'alley-yield' (S8: Horizontal narrow alley along +X, oncoming car blocks ahead to east, recessed pull-in pocket on south/right side!)
  const alleyW = 4.10
  const northZ = -2.45, southZ = northZ + alleyW // +1.65
  const northWall = addWall({x: 0, z: northZ - 0.6, w: 46, l: 1.2, yaw: 0, h: 2.35, kind: 'brickwall', name: '左侧围墙'})
  const rightFront = addWall({x: 9.0, z: southZ + 1.5, w: 18.0, l: 3.0, yaw: 0, h: 2.35, kind: 'brickwall', name: '右侧前段院墙'})
  const rightBack = addWall({x: -16.8, z: southZ + 1.5, w: 14.0, l: 3.0, yaw: 0, h: 2.35, kind: 'brickwall', name: '右侧后段院墙'})
  const pocketWall = addWall({x: -4.9, z: southZ + 3.25, w: 10.6, l: 0.9, yaw: 0, h: 2.35, kind: 'brickwall', name: '豁口右侧墙'})
  const bFront = addDecor({x: -0.14, z: southZ + 0.14, w: 0.24, l: 0.24, yaw: 0, h: 0.65, kind: 'bollard', name: '豁口前角石墩'})
  const bBack = addDecor({x: -9.66, z: southZ + 0.14, w: 0.24, l: 0.24, yaw: 0, h: 0.65, kind: 'bollard', name: '豁口后角石墩'})
  // Oncoming vehicle head-on facing west (-HPI) blocking the alley!
  addParked(bays, parked, neighbourFn, 81, 5, 11.2, -0.35, -HPI, 0x8f3434, 'W02')
  const slot = {id: 'W01', x: -5.0, z: southZ + 1.28, w: 2.42, l: 7.8, yaw: HPI, target: true}
  bays.push(slot)
  const obstacles = [...parked, northWall, rightFront, rightBack, pocketWall, bFront, bBack, ...outdoorPerimeter()]

  const laneZ = 0.35, latShift = slot.z - laneZ // ~2.58m
  const theta = Math.acos(Math.max(-1, Math.min(1, 1 - latShift / (R + L))))
  const pMid = advance(slot, car, -lock, L * theta)
  const pCS = advance(pMid, car, lock, R * theta)
  const lead = Math.max(2.6, Math.min(4.2, 5.2 - pCS.x))
  const start = {x: pCS.x + lead, z: pCS.z, yaw: HPI}
  const route = [{wheel: 0, ds: -lead}, {wheel: lock, ds: -R * theta}, {wheel: -lock, ds: -L * theta}]
  const totalRev = (lead + (R + L) * theta).toFixed(1)
  const phases = [
    {label: '贴右直退', koujue: '「贴右直退留左头，微修不过 1/4 圈」',
      principle: '倒车切入右侧豁口时车头必然向左大幅甩出！直退阶段先靠右侧院墙走（留约 35 cm），把宽阔空间全留给左侧车头甩摆。',
      ref: '左右镜交替校准院墙平行，小幅微修方向，直退至车尾到达豁口前角石墩。',
      trap: '贴着左墙倒退，到了豁口右打方向时左前角直接扫撞左侧围墙！'},
    {label: '右满切入', koujue: '「车尾往右往右拧，切入豁口防左头」',
      principle: `倒车前轮导向反向摆头：右打满使车尾右移进豁口，同时左前角以 ${m.outerFront.toFixed(2)} m 半径向左墙扫摆（偏角 ${Math.round(theta / DEG)}°）。`,
      ref: '右镜看右后角绕过前角石墩进入豁口，余光盯紧左前角与左墙净距。',
      trap: '只盯右镜看车尾，左前杠划花左侧砖墙。'},
    {label: '左满收尾', koujue: '「退入豁口先收尾，左满拉正莫蹭镜」',
      principle: '后轮进入豁口纵深后停稳反打左满，把车头顺进右侧避让区，完全让出主车道给迎面来车。',
      ref: '右镜确认右后视镜与豁口右侧墙保留安全余量，车正回正挂 P 挡避让。',
      trap: '反打过晚导致右后角顶上豁口右侧墙或后角石墩。'},
  ]
  return {
    outdoor: true, outdoorKind: kind, exit: false, slot,
    bays, target: slot, pillars: [], walls, decor, parked, obstacles, start, route, phases,
    siteDesc: `单车道窄巷会车 · 巷宽 ${alleyW.toFixed(2)} m · 倒退约 ${totalRev} m 切入错车豁口`,
    outdoorSpec: {
      theme: 'hutong',
      roads: [
        {x: -23, z: northZ, w: 46, l: alleyW},
        {x: -9.8, z: southZ, w: 9.8, l: 2.8},
      ],
      sidewalks: [],
      buildings: [
        {x: -8, z: -6.2, w: 22, h: 8.5, l: 4.5, color: 0x8e867c},
        {x: 12, z: -6.2, w: 18, h: 9.0, l: 4.5, color: 0x857f76},
        {x: 11, z: 6.5, w: 18, h: 8.0, l: 4.0, color: 0x8a8278},
        {x: -14, z: 6.5, w: 14, h: 8.2, l: 4.0, color: 0x837d75},
        {x: -31, z: 0, w: 5.0, h: 8.5, l: 14.0, color: 0x898278},
        {x: 31, z: 0, w: 5.0, h: 8.5, l: 14.0, color: 0x8c857b},
      ],
    },
  }
}
