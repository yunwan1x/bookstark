import {roof,shelterGLSL} from './bridge-weather.js';
export function createRain(THREE, scene) {
  const count = 1150;
  const seeds = new Float32Array(count * 3);
  const motion = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    seeds[i * 3] = Math.random();
    seeds[i * 3 + 1] = Math.random();
    seeds[i * 3 + 2] = Math.random();
    motion[i * 2] = .7 + Math.random() * .65;
    motion[i * 2 + 1] = .35 + Math.random() * .50;
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0,
  ], 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  geometry.setAttribute('rainSeed', new THREE.InstancedBufferAttribute(seeds, 3));
  geometry.setAttribute('rainMotion', new THREE.InstancedBufferAttribute(motion, 2));
  const time = { value: 0 };
  const nearPlayer = { value: new THREE.Vector3() };
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    uniforms: { clock: time, nearPlayer,roofLine:roof.line,roofSize:roof.size,gateLevel:roof.gate },
    vertexShader: `
      ${shelterGLSL}
      uniform float clock;
      uniform vec3 nearPlayer;
      attribute vec3 rainSeed;
      attribute vec2 rainMotion;
      varying vec2 streak;
      varying float density;
      void main() {
        vec2 grid = nearPlayer.xz;
        vec2 base = (fract(rainSeed.xz - grid / 38. + .5) - .5) * 38. + grid;
        float h = mod(rainSeed.y * 19. - clock * 14.6 * rainMotion.x,19.) - .7;
        vec3 point = vec3(base.x + h*.105, nearPlayer.y + h, base.y + h*.048);
        vec4 cameraPoint = viewMatrix * vec4(point,1.);
        float length = rainMotion.y*.49;
        cameraPoint.xy += vec2(position.x*.009+position.y*.12*length,position.y*length);
        density = smoothstep(.72,2.,-cameraPoint.z) * (1.-smoothstep(13.,28.,-cameraPoint.z))
          * smoothstep(-.67,.95,h) * (1.-smoothstep(11.,17.,h));
        density *= 1. - sheltered(point);
        streak = position.xy;
        gl_Position = projectionMatrix * cameraPoint;
      }`,
    fragmentShader: `
      varying vec2 streak;
      varying float density;
      void main() {
        float fade = (1.-abs(streak.x)) * pow(1.-abs(streak.y),.73);
        gl_FragColor = vec4(.72,.82,.91,fade * density * .48);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  mesh.visible = false;
  scene.add(mesh);
  return (state, active) => {
    mesh.visible = active && !state.inside && !state.overview;
    if (!mesh.visible) return;
    geometry.instanceCount = state.smooth ? 710 : count;
    time.value = state.time;
    nearPlayer.value.set(state.px, state.py, state.pz);
  };
}
