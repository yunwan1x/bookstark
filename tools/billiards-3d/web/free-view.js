// A table-centred orbit rig. No match state, cue angle or clock lives here.
export const FREE_FOV = 48;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const halfFrame = Math.tan(FREE_FOV * Math.PI / 360);
const navigation = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract',
]);

export class FreeView {
  pointers = new Map();
  keys = new Set();

  reset(width, height, aspect) {
    this.cancel();
    this.x = this.z = 0;
    this.maxX = width / 2;
    this.maxZ = height / 2;
    this.yaw = aspect < 1 ? -Math.PI / 2 : -0.48;
    this.pitch = 0.69;
    const framing = aspect < 1 ? 1.3 + 0.7 * Math.max(0, 1 / aspect - 1.25)
      : Math.max(1.3, 1.45 / aspect);
    this.radius = Math.min(7.5, width * framing);
  }

  cancel() {
    this.pointers.clear();
    this.pinch = null;
    this.keys.clear();
  }

  orbit(yaw, pitch) {
    this.yaw = (this.yaw + yaw) % (Math.PI * 2);
    this.pitch = clamp(this.pitch + pitch, Math.max(0.13, Math.asin(0.22 / this.radius)), 1.46);
  }

  zoom(factor) {
    this.radius = clamp(this.radius * factor, 0.52, 7.5);
    this.orbit(0, 0); // Re-clamp elevation before zooming into the rail.
  }

  // Grab the felt along the screen's right and forward directions. Keep
  // the pivot on the bed even at high magnification or shallow angles.
  pan(dx, dy) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    dy /= Math.max(0.45, Math.sin(this.pitch));
    this.x = clamp(this.x - c * dx - s * dy, -this.maxX, this.maxX);
    this.z = clamp(this.z + s * dx - c * dy, -this.maxZ, this.maxZ);
  }

  pose(eye, target, ballR) {
    target.set(this.x, ballR, this.z);
    const height = this.radius * Math.sin(this.pitch);
    const reach = this.radius * Math.cos(this.pitch);
    eye.set(this.x + reach * Math.sin(this.yaw), ballR + height,
      this.z + reach * Math.cos(this.yaw));
  }

  start(e) {
    const active = this.pointers;
    if (active.size === 0) {
      if (!e.isPrimary || ![0, 1, 2].includes(e.button)) return false;
    } else if (active.size !== 1 || e.pointerType !== 'touch' ||
        active.values().next().value.type !== 'touch') return false;
    active.set(e.pointerId, { type: e.pointerType, x: e.clientX, y: e.clientY, pan: e.button !== 0 || e.shiftKey });
    if (active.size === 2) {
      const [a, b] = active.values();
      this.pinch = {
        x: a.x + b.x, y: a.y + b.y, spread: Math.max(12, Math.hypot(a.x - b.x, a.y - b.y)),
        pivotX: this.x, pivotZ: this.z, radius: this.radius,
        pitch: this.pitch, appliedPitch: this.pitch,
      };
    }
    return true;
  }

  move(e, height) {
    const p = this.pointers.get(e.pointerId);
    if (!p || p.type !== e.pointerType) return false;
    if (p.type !== 'touch' && !e.buttons) {
      this.end(e);
      return false;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (this.pinch) {
      // Track the pair from a common baseline so two sequential pointermove
      // events cannot turn a symmetric pinch into a drifting pan.
      const [a, b] = this.pointers.values();
      const start = this.pinch;
      this.x = start.pivotX;
      this.z = start.pivotZ;
      this.radius = start.radius;
      // A single moving finger may briefly raise the safe pitch. Recompute
      // it for the pair, keeping any intervening keyboard or wheel tilt.
      if (this.pitch !== start.appliedPitch) start.pitch = this.pitch;
      this.pitch = start.pitch;
      this.zoom(start.spread / Math.max(12, Math.hypot(a.x - b.x, a.y - b.y)));
      start.appliedPitch = this.pitch;
      const scale = this.radius * halfFrame / height;
      this.pan((a.x + b.x - start.x) * scale, (a.y + b.y - start.y) * scale);
    } else if (p.pan) {
      const scale = 2 * this.radius * halfFrame / height;
      this.pan(dx * scale, dy * scale);
    } else {
      this.orbit(-dx * 4 / height, dy * 3 / height);
    }
    return true;
  }

  end(e) {
    if (this.pointers.get(e.pointerId)?.type !== e.pointerType) return;
    this.pointers.delete(e.pointerId);
    this.pinch = null;
  }

  press(code) {
    if (!navigation.has(code)) return false;
    this.keys.add(code);
    return true;
  }

  step(dt) {
    if (!this.keys.size) return false;
    const key = (code) => Number(this.keys.has(code));
    const distance = this.radius * dt * 0.48;
    this.orbit((key('ArrowRight') - key('ArrowLeft')) * dt * 2,
      (key('ArrowUp') - key('ArrowDown')) * dt * 1.3);
    this.pan((key('KeyA') - key('KeyD')) * distance, (key('KeyW') - key('KeyS')) * distance);
    const zoom = key('Minus') + key('NumpadSubtract') - key('Equal') - key('NumpadAdd');
    if (zoom) this.zoom(Math.exp(zoom * dt * 1.25));
    return true;
  }
}
