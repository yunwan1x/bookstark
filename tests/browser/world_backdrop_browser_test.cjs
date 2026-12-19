// Verify actual WebGL draws, depth occlusion, and cache invalidation without
// relying on screenshot similarity across different graphics drivers.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    await page.route('http://localhost/**', (route) => {
      const file = new URL(route.request().url()).pathname;
      if (file === '/') return route.fulfill({ contentType: 'text/html', body: '<body></body>' });
      return route.fulfill({ path: path.join(__dirname, '../..', file) });
    });
    await page.goto('http://localhost/');
    for (const antialias of [true, false]) {
      const data = await page.evaluate(async (antialias) => {
        const T = await import('/static/vendor/three/0.185.1/three.module.min.js');
        const { createBackdrop } = await import('/static/js/world-backdrop.js');
        const renderer = new T.WebGLRenderer({ antialias });
        renderer.setSize(96, 64);
        const gl = renderer.getContext();
        const scene = new T.Scene();
        const camera = new T.PerspectiveCamera(45, 1.5, 1, 80);
        const wall = new T.Mesh(new T.BoxGeometry(4, 4, 1), new T.MeshBasicMaterial({ color: 0xff0000 }));
        wall.position.z = -6;
        const actor = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: 0x00ff00 }));
        scene.add(wall, actor);
        let draws = 0;
        wall.onBeforeRender = () => draws++;
        const backdrop = createBackdrop(renderer, scene, camera, [actor]);
        function sample(z) {
          actor.position.z = z;
          backdrop.draw();
          const pixel = new Uint8Array(4);
          gl.readPixels(
            gl.drawingBufferWidth / 2,
            gl.drawingBufferHeight / 2,
            1,
            1,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            pixel,
          );
          return Array.from(pixel.slice(0, 3));
        }
        const colors = [sample(-8), sample(-4), sample(-9)];
        const firstDraws = draws;
        wall.material.color.setHex(0x0000ff);
        renderer.setSize(144, 96);
        backdrop.invalidate();
        colors.push(sample(-8), sample(-4));
        const error = gl.getError();
        renderer.dispose();
        return { firstDraws, draws, colors, error };
      }, antialias);
      assert.equal(data.error, 0);
      assert.equal(data.firstDraws, 1);
      assert.equal(data.draws, 2);
      assert.deepEqual(data.colors, [
        [255, 0, 0],
        [0, 255, 0],
        [255, 0, 0],
        [0, 0, 255],
        [0, 255, 0],
      ]);
    }
    console.log('PASS: static draw count, depth occlusion and resize with and without MSAA');
  } finally {
    await browser.close();
  }
})();
