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

export async function createRadioGlobe(stage, imageURL, countriesURL, {onPick, onMove}) {
  const canvas = stage.querySelector('canvas');
  const marker = stage.querySelector('#publicRadioGlobeMarker');
  const pointsLayer = stage.querySelector('.public-radio-globe-points');
  const zoomIn = stage.querySelector('#publicRadioGlobeZoomIn');
  const zoomOut = stage.querySelector('#publicRadioGlobeZoomOut');
  const image = new Image();
  image.src = imageURL;
  const [response] = await Promise.all([fetch(countriesURL), image.decode()]);
  if (!response.ok) throw new Error('Country geometry could not load');
  const {countries, labels, tiny} = await response.json();
  const tinyPoints = Object.entries(tiny).map(([code, coordinates]) => {
    const dot = document.createElement('span');
    pointsLayer.append(dot);
    return {code, coordinates, dot, position:globePosition(...coordinates)};
  });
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
  function projectVisible(position) {
    if (!position || position.dot(camera.position) < 0.65) return null;
    screenPosition.copy(position).project(camera);
    return screenPosition.x ** 2 + screenPosition.y ** 2 < 0.96 ? screenPosition : null;
  }

  function placeMarker(element, position) {
    element.hidden = !position;
    if (!position) return;
    element.style.left = `${(position.x + 1) * 50}%`;
    element.style.top = `${(1 - position.y) * 50}%`;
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
      placeMarker(marker, projectVisible(markerPosition));
      for (const point of tinyPoints) {
        placeMarker(point.dot, point.code !== selected && projectVisible(point.position));
      }
    });
  }

  function moveCamera() {
    camera.position.copy(globePosition(longitude, latitude)).multiplyScalar(3);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    draw();
  }

  function selectCountry(code, coordinates = tiny[code] ?? labels[code]) {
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

  const zoomLevels = [1, 1.6, 2.5, 4];
  let zoomIndex = 0;
  function changeZoom(delta) {
    const next = MathUtils.clamp(zoomIndex + delta, 0, zoomLevels.length - 1);
    if (next === zoomIndex) return;
    zoomIndex = next;
    camera.zoom = zoomLevels[next];
    camera.updateProjectionMatrix();
    stage.classList.toggle('is-zoomed', next > 0);
    zoomIn.disabled = next === zoomLevels.length - 1;
    zoomOut.disabled = next === 0;
    onMove();
    draw();
  }
  zoomIn.addEventListener('click', () => changeZoom(1));
  zoomOut.addEventListener('click', () => changeZoom(-1));

  const ray = new Raycaster();
  function countryOnSurface(x, y) {
    if (x * x + y * y > 1) return null;
    ray.setFromCamera(new Vector2(x, y), camera);
    const hit = ray.intersectObject(globe)[0];
    if (!hit) return null;
    const lon = hit.uv.x * 360 - 180;
    const lat = hit.uv.y * 180 - 90;
    const code = countryAt(countries, lon, lat);
    return code ? {code, coordinates:[lon, lat]} : null;
  }

  function pick(x, y, pointerType) {
    const width = canvas.clientWidth;
    const radius = pointerType === 'touch' ? 14 : 9;
    const nearby = [];
    for (const point of tinyPoints) {
      const position = projectVisible(point.position);
      if (!position) continue;
      const distance = Math.hypot(position.x - x, position.y - y) * width / 2;
      if (distance <= radius) nearby.push({code:point.code, coordinates:point.coordinates, distance});
    }
    nearby.sort((a, b) => a.distance - b.distance);

    const exact = countryOnSurface(x, y);
    // Show the visible point first and include nearby land. A larger country's
    // coarse boundary can cover the area occupied by a microstate.
    const candidates = new Map();
    for (const point of nearby.slice(0, 3)) {
      if (point.distance <= nearby[0].distance + 3) candidates.set(point.code, point);
    }
    if (exact && !candidates.has(exact.code)) candidates.set(exact.code, exact);
    if (nearby.length) {
      const step = (pointerType === 'touch' ? 12 : 8) / width;
      for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const neighbor = countryOnSurface(x + dx, y + dy);
        if (neighbor && !candidates.has(neighbor.code)) candidates.set(neighbor.code, neighbor);
        if (candidates.size === 6) break;
      }
    }
    onPick([...candidates.values()], pointerType === 'keyboard');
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
    if (!drag.moved) onMove();
    drag.moved = true;
    const scale = 135 / (canvas.clientWidth * camera.zoom);
    longitude = drag.lon - dx * scale;
    latitude = MathUtils.clamp(drag.lat + dy * scale, -85, 85);
    moveCamera();
  });
  canvas.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.moved) {
      const box = canvas.getBoundingClientRect();
      pick(2 * (event.clientX - box.left) / box.width - 1, 1 - 2 * (event.clientY - box.top) / box.height, event.pointerType);
    }
    drag = null;
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
  canvas.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      pick(0, 0, 'keyboard');
      return;
    }
    const step = 8 / camera.zoom;
    if (event.key === 'ArrowLeft') longitude -= step;
    else if (event.key === 'ArrowRight') longitude += step;
    else if (event.key === 'ArrowUp') latitude = Math.min(85, latitude + step);
    else if (event.key === 'ArrowDown') latitude = Math.max(-85, latitude - step);
    else return;
    event.preventDefault();
    onMove();
    moveCamera();
  });

  new ResizeObserver(draw).observe(canvas);
  canvas.addEventListener('webglcontextrestored', draw);
  selectCountry('');
  moveCamera();
  return {selectCountry};
}
