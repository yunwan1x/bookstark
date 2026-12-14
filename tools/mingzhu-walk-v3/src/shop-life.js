import { isFoodShop } from './shop-layout.js';
import { shift, trading } from './city-commerce.js';

const TAU = Math.PI * 2;

export function shopPoint(shop, u, v) {
  return [shop.x + u * shop.cos + v * shop.sin, shop.z - u * shop.sin + v * shop.cos];
}

export function roomLayout(shop) {
  if (shop.legacy) return { stand: { x: -.43, z: -2.73 }, activity: { x: .36, z: -1.83, yaw: 3.0, seated: false } };
  const lit = shop.theme.category;
  const right = Math.max(.62, shop.portalWidth * .64);
  const back = shop.short ? 3.75 : 4.9;
  const table = (lit === 'dining' || lit === 'cafe') && !shop.short;
  const stand = { x: right * (table ? -.72 : .67), z: -back + .52 };
  const queue = { x: table ? -right * .44 : right * .32, z: -back + 1.83, yaw: Math.PI, seated: false };
  let activity = queue;
  if (table) activity = { x: right, z: shop.width > 4.35 ? -2.67 : -2.35, yaw: -Math.PI / 2, seated: true };
  if (lit === 'grocery' || lit === 'flowers' || lit === 'books') {
    activity = { x: right - .55, z: -2.05, yaw: Math.PI / 2, seated: false };
  }
  if (lit === 'salon') activity = { x: -.47 * right, z: -1.69, yaw: -Math.PI / 2, seated: false };
  return { stand, activity, queue, back, right, table };
}

function segment(from, to, pace, phase, hold = 0, seat = false, facing) {
  const dx = to[0] - from[0], dz = to[1] - from[1];
  const len = Math.hypot(dx, dz);
  return { from, dx, dz, time: hold || len / pace, len, phase, seat, yaw: facing ?? Math.atan2(dx, dz) };
}

export function patronRoute(shop, layout, visitor = 0) {
  const side = (shop.seed % 2 === visitor ? -1 : 1);
  const streetX = Math.min(4.6, shop.width * .62 + .48);
  const outside = shop.access;
  const speed = 1.03 + ((shop.seed >>> (visitor * 4)) % 9) * .047;
  const from = [side * streetX, outside];
  const approach = [shop.doorSide + side * .61, outside * .85];
  const handle = [shop.doorSide, .59];
  const thresholdIn = [shop.doorSide, -.73];
  const out = [-side * streetX, outside];
  let activity = layout.activity;
  if (visitor) activity = layout.table ? layout.queue : { ...layout.queue, x: -.48 * layout.right, z: -2.21 };
  const standing = [activity.x, activity.z];
  const aisle = [thresholdIn];
  if (activity.seated) aisle.push([0, -1.13], [activity.x, -1.46]);
  aisle.push(standing);
  const enter = aisle.slice(1).map((point, i) => segment(aisle[i], point, speed, 'inside'));
  const leave = aisle.slice(0, -1).map((point, i) => segment(aisle[i+1], point, speed, 'inside')).reverse();
  const stages = [
    segment(from, approach, speed, 'approach'),
    segment(approach, handle, speed, 'approach'),
    segment(handle, handle, speed, 'at-door', .34, false, Math.PI),
    segment(handle, thresholdIn, speed * .79, 'enter'),
    ...enter,
    segment(standing, standing, speed, 'visit', 4.6 + (shop.seed % 11) * .64,
      activity.seated, activity.yaw),
    ...leave,
    segment(thresholdIn, handle, speed * .84, 'leave'),
    segment(handle, [shop.doorSide - side * .57, outside * .86], speed, 'depart'),
    segment([shop.doorSide - side * .57, outside * .86], out, speed, 'depart'),
    segment(out, out, speed, 'off-street', 3.6 + (shop.seed % 7), false, -side * Math.PI / 2),
  ];
  let elapsed = 0, travelled = 0;
  for (const stage of stages) {
    stage.start = elapsed;
    stage.distance = travelled;
    elapsed += stage.time;
    travelled += stage.len;
  }
  return { stages, duration: elapsed, offset: (shop.seed % 1021 / 1021 + visitor * .43) * elapsed };
}

export function patronAt(route, seconds, target) {
  const time = ((seconds + route.offset) % route.duration + route.duration) % route.duration;
  const index = route.stages.findIndex(stage => time < stage.start + stage.time);
  const stage = route.stages[index < 0 ? route.stages.length - 1 : index];
  const amount = (time - stage.start) / stage.time;
  const last = route.stages[(index + route.stages.length - 1) % route.stages.length];
  const turn = stage.yaw - last.yaw;
  const orient = Math.min(1, (time - stage.start) * 4.25);
  target.x = stage.from[0] + stage.dx * amount;
  target.z = stage.from[1] + stage.dz * amount;
  target.yaw = last.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * orient;
  target.walk = stage.len > .001 ? 1 : 0;
  target.stride = ((stage.distance + stage.len * amount) / .86) % 1;
  target.sit = stage.seat ? Math.min(1, amount * 8, (1 - amount) * 6) : 0;
  target.visible = stage.phase !== 'off-street';
  target.phase = stage.phase;
  return target;
}

export function doorDemand(person, doorWidth) {
  if (!person.visible || Math.abs(person.x) > doorWidth * .45 + .31) return 0;
  const proximity = Math.abs(person.z - .03);
  if (proximity > 1.32) return 0;
  return Math.min(1, (1.32 - proximity) * 3.1);
}

export function initialiseLife(shop) {
  const layout = roomLayout(shop);
  const count = !shop.legacy && isFoodShop(shop) && shop.width > 3.7 ? 2 : 1;
  shop.room = layout;
  shop.visits = Array.from({ length: count }, (_, i) => ({
    route: patronRoute(shop, layout, i), value: {}, style: (shop.seed + i * 3 + 1) % 4,
  }));
  if (count === 2) {
    const [first, second] = shop.visits.map(visit => visit.route);
    const delay = Math.max(...['enter', 'leave'].map(phase => {
      const lead = first.stages.find(stage => stage.phase === phase);
      const follow = second.stages.find(stage => stage.phase === phase);
      return lead.start + lead.time - follow.start;
    })) + .82;
    const duration = Math.max(first.duration, delay + second.duration);
    second.offset = first.offset - delay;
    for (const route of [first, second]) {
      route.stages.at(-1).time += duration - route.duration;
      route.duration = duration;
    }
  }
  shop.door = 0;
}

export function sampleLife(shop, time, dt, phase, minute) {
  const scheduled=phase!==undefined;
  const admitting=!scheduled||trading(phase);
  const reset=scheduled&&(shop.lastSample===undefined||Math.abs(time-shop.lastSample)>.55||
    Math.abs((minute-shop.lastMinute+2160)%1440-720)>10);
  const requested=phase===shift.closed?1:phase===shift.setup?.72:0;
  if(reset)shop.shutter=requested;
  const ending=scheduled&&!admitting&&trading(shop.service);
  let opened = 0;
  let inService=false;
  for (const visitor of shop.visits) {
    if(scheduled){
      const previous=visitor.value;
      if(reset||admitting)visitor.leaving=false;
      else if(ending)visitor.leaving=previous.visible&&['enter','inside','visit','leave','depart'].includes(previous.phase);
    }
    const state = patronAt(visitor.route, time, visitor.value);
    if(scheduled&&!admitting){
      if(state.phase==='approach'||state.phase==='off-street')visitor.leaving=false;
      state.visible=state.visible&&Boolean(visitor.leaving);
    }
    if(scheduled&&admitting&&shop.shutter>.15)state.visible=false;
    if(state.visible&&state.z<1.22)inService=true;
    opened = Math.max(opened, doorDemand(state, shop.doorWidth));
  }
  if(scheduled){
    const target=inService?0:requested;
    shop.shutter+=(target-shop.shutter)*(1-Math.exp(-dt*(target>shop.shutter?1.75:2.2)));
    shop.service=phase;
    shop.lastSample=time;shop.lastMinute=minute;
  }
  shop.door += (opened - shop.door) * (1 - Math.exp(-(opened > shop.door ? 14 : 5) * dt));
  return shop.door;
}
