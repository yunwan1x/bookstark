// Run with Node and Playwright. Isolate the actual instance matrices and colours
// so changing highlights and foreground objects can't mask competing stone faces.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    await page.route('http://localhost/**', (route) => {
      const file = new URL(route.request().url()).pathname;
      if (file === '/')
        return route.fulfill({
          contentType: 'text/html',
          body: '<body data-plaques-zh="/static/images/world-plaques-zh.glb">',
        });
      return route.fulfill({ path: path.join(__dirname, '../..', file) });
    });
    await page.goto('http://localhost/');
    const samples = await page.evaluate(async () => {
      const T = await import('/static/vendor/three/0.185.1/three.module.min.js');
      const { buildVillage } = await import('/static/js/world-models.js');
      const { landmarks, gardenWalk, square } = buildVillage(new T.Scene());
      const renderer = new T.WebGLRenderer({ antialias: true });
      renderer.setSize(720, 400);
      const gl = renderer.getContext(),
        camera = new T.PerspectiveCamera(32, 1.8, 1, 120);
      const material = new T.MeshBasicMaterial();
      const pixels = new Uint8Array(32 * 2 * 4);
      const results = {};
      function check(key, group, target, include) {
        const original = group.children.find((child) => child.name === 'blocks');
        const mesh = new T.InstancedMesh(original.geometry, material, original.count);
        const matrix = new T.Matrix4(),
          color = new T.Color();
        mesh.count = 0;
        for (let i = 0; i < original.count; i++) {
          original.getMatrixAt(i, matrix);
          if (!include(new T.Vector3().setFromMatrixPosition(matrix))) continue;
          original.getColorAt(i, color);
          mesh.setMatrixAt(mesh.count, matrix);
          mesh.setColorAt(mesh.count++, color);
        }
        const scene = new T.Scene();
        scene.add(mesh);
        const colors = new Set();
        for (const distance of [5, 7, 9]) {
          for (let i = -15; i <= 15; i++) {
            camera.position.setFromSphericalCoords(distance, 1.03, i * 0.006).add(target);
            camera.lookAt(target);
            renderer.render(scene, camera);
            gl.readPixels(344, 199, 32, 2, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            for (const rgba of new Uint32Array(pixels.buffer)) colors.add(rgba);
          }
        }
        results[key] = [...colors];
        mesh.dispose();
      }
      // A small patch just inside the threshold, away from the edge of the cap.
      for (const key of ['books', 'files', 'tools']) {
        const { group } = landmarks.get(key);
        const { front, count, tread, rise, bottom } = group.userData.steps;
        const top = bottom + count * rise + 0.01;
        check(key, group, new T.Vector3(0.45, top, front - count * tread - 0.115), (p) => p.y <= top);
      }
      check('garden', gardenWalk.group, new T.Vector3(-3.92, 0.982, 0.53), (p) => p.x < -3.5 && p.z > -1.1);
      check(
        'gate',
        square.props,
        new T.Vector3(0.1, 0.385, -4.88),
        (p) => Math.abs(p.x) < 2.45 && p.y < 0.8 && Math.abs(p.z + 4.88) < 2.2,
      );
      renderer.dispose();
      return results;
    });
    for (const [key, colors] of Object.entries(samples)) {
      assert.equal(colors.length, 1, key + ' changed colour when orbiting');
      assert.notEqual(colors[0] & 0xffffff, 0, key + ' missed the landing');
    }
    console.log('PASS: 5 landings, 31 angles and 3 zoom levels');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
