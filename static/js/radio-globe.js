import {
  AmbientLight, CanvasTexture, DirectionalLight, MathUtils, Mesh,
  MeshLambertMaterial, OrthographicCamera, Raycaster, Scene, SphereGeometry,
  SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from '../vendor/three/0.185.1/three.module.min.js';

function globePosition(longitude, latitude) {
  const lon = MathUtils.degToRad(longitude);
  const lat = MathUtils.degToRad(latitude);
  const horizontal = Math.cos(lat);
  return new Vector3(horizontal * Math.cos(lon), Math.sin(lat), -horizontal * Math.sin(lon));
}

// The equirectangular image and the country rings use the same longitude and latitude.
function tracePolygons(ctx, polygons, width, height) {
  for (const polygon of polygons) {
    for (const ring of polygon) {
      ring.forEach(([lon, lat], index) => {
        const x = (lon + 180) * width / 360;
        const y = (90 - lat) * height / 180;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
    }
  }
}

function containsPoint(ring, lon, lat) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j];
    const [bx, by] = ring[i];
    if ((ay > lat) !== (by > lat) && lon < ax + (bx - ax) * (lat - ay) / (by - ay)) {
      inside = !inside;
    }
  }
  return inside;
}

function countryAt(countries, lon, lat) {
  for (const [code, polygons] of Object.entries(countries)) {
    if (polygons.some(([outer, ...holes]) =>
      containsPoint(outer, lon, lat) && !holes.some(hole => containsPoint(hole, lon, lat)))) {
      return code;
    }
  }
  return '';
}

export async function createRadioGlobe(canvas, marker, imageURL, countriesURL, onCountry) {
  const image = new Image();
  image.src = imageURL;
  const [response] = await Promise.all([fetch(countriesURL), image.decode()]);
  if (!response.ok) throw new Error('Country geometry could not load');
  const {countries, labels} = await response.json();
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const surface = document.createElement('canvas');
  surface.width = width;
  surface.height = height;
  const ctx = surface.getContext('2d');
  ctx.drawImage(image, 0, 0);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (const polygons of Object.values(countries)) tracePolygons(ctx, polygons, width, height);
  ctx.stroke();

  const highlighted = document.createElement('canvas');
  highlighted.width = width;
  highlighted.height = height;
  const paint = highlighted.getContext('2d');
  const texture = new CanvasTexture(highlighted);
  texture.colorSpace = SRGBColorSpace;

  const renderer = new WebGLRenderer({canvas, alpha:true, antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new Scene();
  const camera = new OrthographicCamera(-1.03, 1.03, 1.03, -1.03, 0.1, 10);
  const globe = new Mesh(new SphereGeometry(1, 56, 32), new MeshLambertMaterial({map:texture}));
  const light = new DirectionalLight(0xfff3df, 2.8);
  light.position.set(-3, 4, 4);
  camera.add(light);
  scene.add(globe, camera, new AmbientLight(0xc4dbff, 0.94));

  let longitude = 12;
  let latitude = 27;
  let frame = 0;
  let canvasWidth = 0;
  let selected;
  let markerPosition;
  const screenPosition = new Vector3();
  function drawMarker() {
    marker.hidden = !markerPosition || markerPosition.dot(camera.position) < 0.65;
    if (marker.hidden) return;
    screenPosition.copy(markerPosition).project(camera);
    marker.style.left = `${(screenPosition.x + 1) * 50}%`;
    marker.style.top = `${(1 - screenPosition.y) * 50}%`;
  }

  function draw() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const size = canvas.clientWidth;
      if (!size) return;
      if (canvasWidth !== size) {
        renderer.setSize(size, size, false);
        canvasWidth = size;
      }
      renderer.render(scene, camera);
      drawMarker();
    });
  }

  function moveCamera() {
    camera.position.copy(globePosition(longitude, latitude)).multiplyScalar(3);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    draw();
  }

  function selectCountry(code, coordinates = labels[code]) {
    markerPosition = coordinates ? globePosition(...coordinates) : null;
    draw();
    if (selected === code) return;
    selected = code;
    paint.clearRect(0, 0, width, height);
    paint.drawImage(surface, 0, 0);
    if (countries[code]) {
      paint.beginPath();
      tracePolygons(paint, countries[code], width, height);
      paint.fillStyle = 'rgba(37, 99, 235, 0.35)';
      paint.strokeStyle = '#dbeafe';
      paint.lineWidth = 1.5;
      paint.fill('evenodd');
      paint.stroke();
    }
    texture.needsUpdate = true;
  }

  const ray = new Raycaster();
  function pick(x, y) {
    ray.setFromCamera(new Vector2(x, y), camera);
    const hit = ray.intersectObject(globe)[0];
    if (!hit) return;
    const lon = hit.uv.x * 360 - 180;
    const lat = hit.uv.y * 180 - 90;
    const code = countryAt(countries, lon, lat);
    if (code) onCountry(code, [lon, lat]);
  }

  let drag;
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, lon:longitude, lat:latitude, moved:false};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    const scale = 135 / canvas.clientWidth;
    longitude = drag.lon - dx * scale;
    latitude = MathUtils.clamp(drag.lat + dy * scale, -85, 85);
    moveCamera();
  });
  canvas.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.moved) {
      const box = canvas.getBoundingClientRect();
      pick(2 * (event.clientX - box.left) / box.width - 1, 1 - 2 * (event.clientY - box.top) / box.height);
    }
    drag = null;
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
  canvas.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      pick(0, 0);
      return;
    }
    if (event.key === 'ArrowLeft') longitude -= 8;
    else if (event.key === 'ArrowRight') longitude += 8;
    else if (event.key === 'ArrowUp') latitude = Math.min(85, latitude + 8);
    else if (event.key === 'ArrowDown') latitude = Math.max(-85, latitude - 8);
    else return;
    event.preventDefault();
    moveCamera();
  });

  new ResizeObserver(draw).observe(canvas);
  canvas.addEventListener('webglcontextrestored', draw);
  selectCountry('');
  moveCamera();
  return {selectCountry};
}
