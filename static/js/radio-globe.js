import {
  CanvasTexture, MathUtils, Mesh, MeshBasicMaterial, OrthographicCamera,
  Raycaster, Scene, SphereGeometry,
  SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from '../vendor/three/0.185.1/three.module.min.js';

function globePosition(longitude, latitude) {
  const lon = MathUtils.degToRad(longitude);
  const lat = MathUtils.degToRad(latitude);
  const horizontal = Math.cos(lat);
  return new Vector3(horizontal * Math.cos(lon), Math.sin(lat), -horizontal * Math.sin(lon));
}

// Draw country rings in the equirectangular coordinates of the sphere texture.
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

export async function createRadioGlobe(stage, countriesURL, {onPick, onMove, regionName}) {
  const canvas = stage.querySelector('canvas');
  const marker = stage.querySelector('#publicRadioGlobeMarker');
  const pointsLayer = stage.querySelector('.public-radio-globe-points');
  const zoomIn = stage.querySelector('#publicRadioGlobeZoomIn');
  const zoomOut = stage.querySelector('#publicRadioGlobeZoomOut');
  const response = await fetch(countriesURL);
  if (!response.ok) throw new Error('Country geometry could not load');
  const {countries, labels, tiny} = await response.json();
  const tinyPoints = Object.entries(tiny).map(([code, coordinates]) => {
    const dot = document.createElement('span');
    pointsLayer.append(dot);
    return {code, coordinates, dot, position:globePosition(...coordinates)};
  });
  const width = 2048;
  const height = width / 2;
  const paths = new Map();
  const borders = new Path2D();
  for (const [code, polygons] of Object.entries(countries)) {
    const path = new Path2D();
    tracePolygons(path, polygons, width, height);
    paths.set(code, path);
    borders.addPath(path);
  }

  const surface = document.createElement('canvas');
  surface.width = width;
  surface.height = height;
  const paint = surface.getContext('2d');
  const texture = new CanvasTexture(surface);
  texture.colorSpace = SRGBColorSpace;
  const probe = document.createElement('span');
  probe.hidden = true;
  stage.append(probe);
  function themeColor(property) {
    probe.style.color = `var(--${property})`;
    return getComputedStyle(probe).color;
  }

  const renderer = new WebGLRenderer({canvas, alpha:true, antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new Scene();
  const camera = new OrthographicCamera(-1.03, 1.03, 1.03, -1.03, 0.1, 10);
  const globe = new Mesh(new SphereGeometry(1, 64, 40), new MeshBasicMaterial({map:texture}));
  scene.add(globe);

  const level = stage.querySelector('#publicRadioGlobeLevel');
  const labelLayer = stage.querySelector('.public-radio-globe-labels');
  const mapLabels = ['CA','US','MX','BR','AR','GB','FR','DE','ES','IT','PL','DZ','EG','ZA','TR','SA','IN','CN','JP','ID','AU','RU']
    .filter(code => labels[code])
    .map(code => {
      const element = document.createElement('span');
      element.textContent = regionName(code);
      labelLayer.append(element);
      return {code, element, position:globePosition(...labels[code])};
    });

  let longitude = 12;
  let latitude = 27;
  let frame = 0;
  let canvasWidth = 0;
  let canvasHeight = 0;
  let selected;
  let markerPosition;
  const screenPosition = new Vector3();
  function projectVisible(position) {
    if (!position || position.dot(camera.position) < 0.65) return null;
    screenPosition.copy(position).project(camera);
    return Math.abs(screenPosition.x) < 0.97 && Math.abs(screenPosition.y) < 0.97 ? screenPosition : null;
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
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      if (canvasWidth !== width || canvasHeight !== height) {
        renderer.setSize(width, height, false);
        camera.left = -camera.top * width / height;
        camera.right = -camera.left;
        camera.updateProjectionMatrix();
        canvasWidth = width;
        canvasHeight = height;
      }
      renderer.render(scene, camera);
      placeMarker(marker, projectVisible(markerPosition));
      for (const point of tinyPoints) {
        placeMarker(point.dot, point.code !== selected && projectVisible(point.position));
      }
      const occupied = [];
      for (const {code, element, position} of mapLabels) {
        const screen = code === selected ? null : projectVisible(position);
        const x = screen ? screen.x * width / 2 : 0;
        const y = screen ? screen.y * height / 2 : 0;
        const labelWidth = Math.max(23, element.textContent.length * 10);
        const overlaps = occupied.some(label => Math.abs(x-label.x) < (label.width+labelWidth)/2+6 && Math.abs(y-label.y) < 17);
        if (screen && !overlaps && Math.abs(x) + labelWidth / 2 + 6 < width / 2) {
          placeMarker(element, screen);
          occupied.push({x, y, width:labelWidth});
        } else {
          placeMarker(element, null);
        }
      }
    });
  }

  function moveCamera() {
    camera.position.copy(globePosition(longitude, latitude)).multiplyScalar(3);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    draw();
  }

  function paintMap() {
    paint.fillStyle = themeColor('radio-map-water');
    paint.fillRect(0, 0, width, height);
    paint.fillStyle = themeColor('radio-map-land');
    paint.fill(borders, 'evenodd');
    paint.strokeStyle = themeColor('radio-map-border');
    paint.lineWidth = 3.5 / camera.zoom;
    paint.stroke(borders);
    if (paths.has(selected)) {
      const outline = paths.get(selected);
      paint.fillStyle = themeColor('color-primary');
      paint.fill(outline, 'evenodd');
      paint.stroke(outline);
    }
    texture.needsUpdate = true;
    draw();
  }

  function selectCountry(code, coordinates = tiny[code] ?? labels[code]) {
    markerPosition = coordinates ? globePosition(...coordinates) : null;
    if (selected === code) {
      draw();
      return;
    }
    selected = code;
    paintMap();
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
    level.textContent = camera.zoom + '×';
    onMove();
    paintMap();
  }
  zoomIn.addEventListener('click', () => changeZoom(1));
  zoomOut.addEventListener('click', () => changeZoom(-1));
  let wheelDelta = 0;
  let previousWheelTime = 0;
  canvas.addEventListener('wheel', event => {
    if (event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    if (event.timeStamp - previousWheelTime > 180) wheelDelta = 0;
    previousWheelTime = event.timeStamp;
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1);
    if (Math.sign(wheelDelta) !== Math.sign(delta)) wheelDelta = 0;
    wheelDelta += delta;
    if (Math.abs(wheelDelta) >= 24) {
      changeZoom(wheelDelta < 0 ? 1 : -1);
      wheelDelta = 0;
    }
  }, {passive:false});

  const ray = new Raycaster();
  function countryOnSurface(x, y) {
    if (Math.abs(x) > 1 || Math.abs(y) > 1) return null;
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
    const height = canvas.clientHeight;
    const radius = pointerType === 'touch' ? 14 : 9;
    const nearby = [];
    for (const point of tinyPoints) {
      const position = projectVisible(point.position);
      if (!position) continue;
      const distance = Math.hypot((position.x - x) * width, (position.y - y) * height) / 2;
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
      const step = pointerType === 'touch' ? 12 : 8;
      const dxStep = step / width;
      const dyStep = step / height;
      for (const [dx, dy] of [[dxStep, 0], [-dxStep, 0], [0, dyStep], [0, -dyStep]]) {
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
    const scale = 135 / (canvas.clientHeight * camera.zoom);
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
    if (event.key === '+' || event.key === '=' || event.key === '-') {
      event.preventDefault();
      changeZoom(event.key === '-' ? -1 : 1);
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
  new MutationObserver(paintMap).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','data-theme-style']});
  canvas.addEventListener('webglcontextrestored', draw);
  selectCountry('');
  moveCamera();
  return {selectCountry};
}
