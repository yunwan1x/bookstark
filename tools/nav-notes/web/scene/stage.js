import { gripTexture } from './lever.js';
import {
  TextureLoader,
  SRGBColorSpace,
  Scene,
  WebGLRenderer,
  OrthographicCamera,
  DirectionalLight,
  HemisphereLight,
} from '../vendor/three/three.module.min.js';
import { capGeometry, createKey } from './keyboard.js';

export function startStage(board) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return;
  canvas.className = 'desk-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const cap = new TextureLoader().load(
    new URL('../assets/cap.webp', import.meta.url).href,
    invalidate,
    undefined,
    dispose,
  );
  cap.colorSpace = SRGBColorSpace;
  const grip = gripTexture();
  const scene = new Scene();
  const camera = new OrthographicCamera(0, 1, 0, -1, 1, 500);
  camera.position.z = 300;
  const sun = new DirectionalLight(0xfff9f0, 1.91);
  sun.position.set(-3, 5, 6);
  scene.add(sun, new HemisphereLight(0xffffff, 0xffe5c7, 1.78));
  const edge = new DirectionalLight(0xffac50, 0);
  edge.position.set(-6, 4, -1);
  scene.add(edge);
  const keys = new Map(),
    shapes = new Map();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  let frame = 0,
    dead = false,
    width = 0,
    height = 0;
  board.prepend(canvas);
  function invalidate() {
    if (!frame && !dead && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function draw() {
    frame = 0;
    try {
      const box = board.getBoundingClientRect();
      if (!box.width || !box.height || box.bottom < 0 || box.top > innerHeight) return;
      // Limit the backing buffer even when a group contains thousands of links.
      const top = Math.max(0, Math.floor(-box.top) - 30);
      const w = Math.ceil(box.width),
        h = Math.ceil(Math.min(box.height - top, innerHeight + 60));
      if (canvas.style.top !== top + 'px') canvas.style.top = top + 'px';
      if (w !== width || h !== height) {
        width = w;
        height = h;
        renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
        renderer.setSize(w, h);
        camera.right = w;
        camera.bottom = -h;
        camera.updateProjectionMatrix();
      }
      const dark = document.documentElement.dataset.theme === 'dark';
      edge.intensity = dark ? 4.6 : 0.34;
      const visible = new Set(),
        used = new Set();
      for (const el of board.querySelectorAll('.url-tile,.add-key,.thumb')) {
        const r = el.getBoundingClientRect();
        const y = r.top - box.top - top;
        if (!r.width || y > h || y + r.height < 0) continue;
        const lever = el.classList.contains('thumb');
        if (lever) {
          const clip = el.closest('.env-scroll').getBoundingClientRect();
          if (r.left < clip.left - 1 || r.right > clip.right + 1) continue;
        }
        visible.add(el);
        const id = [r.width, r.height, lever].join('/');
        if (!shapes.has(id)) shapes.set(id, capGeometry(r.width, r.height, lever));
        used.add(id);
        const fresh = !keys.has(el);
        if (fresh) {
          const key = createKey(shapes.get(id), lever ? grip : cap);
          keys.set(el, key);
          scene.add(key.mesh);
        }
        const key = keys.get(el);
        key.mesh.geometry = shapes.get(id);
        key.mesh.position.set(r.left - box.left + r.width / 2, -y - r.height / 2, 0);
        if (
          key.paint(
            dark,
            lever || el.matches(':hover,:focus-within,.menu-anchor'),
            el.matches(':active'),
            fresh || reduce.matches ? 1 : 0.38,
          )
        )
          invalidate();
      }
      for (const [el, key] of keys)
        if (!visible.has(el)) {
          scene.remove(key.mesh);
          key.mesh.material.dispose();
          keys.delete(el);
        }
      for (const [id, g] of shapes)
        if (!used.has(id)) {
          g.dispose();
          shapes.delete(id);
        }
      renderer.render(scene, camera);
      board.dataset.gl = 'ready';
      if (board.querySelector('.thumb')?.getAnimations().length) invalidate();
    } catch (error) {
      console.warn('3D 桌面已关闭', error);
      dispose();
    }
  }
  const observer = new ResizeObserver(invalidate);
  observer.observe(board);
  const changes = new MutationObserver(invalidate);
  changes.observe(board, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['hidden', 'style', 'class'],
  });
  changes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  // Canvas intrinsic size and position must not feed back into layout observation.
  for (const event of [
    'scroll',
    'resize',
    'visibilitychange',
    'pointerdown',
    'pointerup',
    'pointerover',
    'pointerout',
    'focusin',
    'focusout',
    'transitionend',
    'animationend',
  ]) {
    window.addEventListener(event, invalidate, {
      capture: true,
      passive: true,
      signal: listeners.signal,
    });
  }
  function dispose() {
    dead = true;
    listeners.abort();
    observer.disconnect();
    changes.disconnect();
    cancelAnimationFrame(frame);
    keys.forEach((k) => k.mesh.material.dispose());
    shapes.forEach((g) => g.dispose());
    grip.dispose();
    cap.dispose();
    renderer.dispose();
    canvas.remove();
    delete board.dataset.gl;
  }
  canvas.addEventListener('webglcontextlost', dispose, { once: true });
  window.addEventListener(
    'pagehide',
    (e) => {
      if (!e.persisted) dispose();
    },
    { signal: listeners.signal },
  );
  invalidate();
  return dispose;
}
