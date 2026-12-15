import * as THREE from './three.module.min.js';
import { GLTFLoader } from './loaders/GLTFLoader.js';

const up = new THREE.Vector3(0, 1, 0);
const across = new THREE.Vector3(1, 0, 0);
const forward = new THREE.Vector3(0, 0, 1);
const size = 1.67;

export function makeOpponent(onLoaded) {
  const group = new THREE.Group();
  group.name = 'ruolan';
  const bones = {};
  const rest = [];
  const eyelids = [];
  let lastBlink = 0;
  let ready = false;
  const stick = new THREE.Group();
  stick.name = "carried-cue";
  const gripMaterial = new THREE.MeshStandardMaterial({ color: 0x211917, roughness: 0.5 });
  const maple = new THREE.MeshStandardMaterial({ color: 0xbb8b55, roughness: 0.39 });
  const butt = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.014, 0.48, 8), gripMaterial);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.010, 0.98, 8), maple);
  butt.position.y = -0.29;
  shaft.position.y = 0.44;
  stick.add(butt, shaft);
  group.add(stick);
  stick.visible = false;

  const loader = new GLTFLoader();
  loader.register(parser => {
    // BookStark allows local blob images through img-src. Using TextureLoader
    // keeps the embedded complexion map from going through connect-src.
    parser.textureLoader = new THREE.TextureLoader(loader.manager);
    return { name: 'BookStarkEmbeddedTextures' };
  });
  loader.load(new URL('./assets/ruolan.glb', import.meta.url).href, ({scene}) => {
    group.add(scene);
    scene.traverse(node => {
      if (node.isBone) {
        bones[node.name.replace(/[._]?([LR])$/, '.$1')] = node;
        rest.push([node, node.position.clone(), node.quaternion.clone()]);
      }
      if (node.isMesh) {
        const blink = node.morphTargetDictionary?.Blink;
        if (blink !== undefined) eyelids.push([node, blink]);
        // The scalp casts the hair shadow. Subpixel strands would otherwise
        // produce speckled self-shadows at the table's shadow-map resolution.
        node.castShadow = !node.userData.fineHair;
        node.receiveShadow = !node.userData.fineHair && blink === undefined;
        // The posed limbs can extend beyond the original skin bounding box.
        node.frustumCulled = false;
        node.material.envMapIntensity = 0.44;
      }
    });
    ready = true;
    onLoaded();
  }, undefined, error => console.warn('Ruolan model failed to load', error));

  const worldPosition = bone => bone.getWorldPosition(new THREE.Vector3());
  const localToWorld = (x, y, z) => group.localToWorld(new THREE.Vector3(x, y, z));
  const direction = axis => axis.clone().applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion()));

  function rotateWorld(bone, delta) {
    const world = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(delta);
    const inverseParent = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    bone.quaternion.copy(world.premultiply(inverseParent));
    bone.updateWorldMatrix(false, true);
  }

  function aimBone(bone, child, destination) {
    const point = worldPosition(bone);
    const old = worldPosition(child).sub(point).normalize();
    const next = destination.clone().sub(point).normalize();
    if (old.lengthSq() && next.lengthSq()) rotateWorld(bone, new THREE.Quaternion().setFromUnitVectors(old, next));
  }

  function solve(first, middle, end, target, pole) {
    const start = worldPosition(first);
    const joint = worldPosition(middle);
    const lengthA = start.distanceTo(joint);
    const lengthB = joint.distanceTo(worldPosition(end));
    const ray = target.clone().sub(start);
    const length = THREE.MathUtils.clamp(ray.length(), Math.abs(lengthA - lengthB) + 0.002, lengthA + lengthB - 0.002);
    ray.normalize();
    const adjacent = (lengthA * lengthA - lengthB * lengthB + length * length) / (2 * length);
    const bend = pole.clone().addScaledVector(ray, -pole.dot(ray)).normalize();
    const knee = start.clone().addScaledVector(ray, adjacent)
      .addScaledVector(bend, Math.sqrt(Math.max(0, lengthA * lengthA - adjacent * adjacent)));
    aimBone(first, middle, knee);
    aimBone(middle, end, start.addScaledVector(ray, length));
  }

  function pose({ height = size, yaw, leftStep, rightStep, lean = 0, bridge, grip, cueDirection }) {
    if (!ready) return null;
    group.rotation.y = yaw;
    group.scale.setScalar(height / size);
    for (const [bone, point, rotation] of rest) {
      bone.position.copy(point);
      bone.quaternion.copy(rotation);
    }
    group.updateMatrixWorld(true);

    const pelvis = bones.root;
    const pelvisPosition = worldPosition(pelvis);
    pelvisPosition.y -= (0.023 + 0.105 * lean) * group.scale.y;
    pelvis.position.copy(pelvis.parent.worldToLocal(pelvisPosition));
    pelvis.updateWorldMatrix(false, true);

    const sideAxis = direction(across);
    const forwardAxis = direction(forward);
    for (const [name, amount] of [['spine05', .58], ['spine03', .31], ['spine01', .28], ['neck01', -.38], ['head', -.10]]) {
      rotateWorld(bones[name], new THREE.Quaternion().setFromAxisAngle(sideAxis, amount * lean));
    }

    const feet = [];
    for (const [side, sign, step] of [['L', 1, leftStep], ['R', -1, rightStep]]) {
      const stride = step?.x ?? 0;
      const lift = step?.lift ?? 0;
      const foot = bones['foot.' + side];
      const footOrientation = foot.getWorldQuaternion(new THREE.Quaternion());
      const ankle = localToWorld(sign * (0.12 + lean * 0.025), 0.069 + lift,
        stride + (sign > 0 ? 0.12 + lean * 0.17 : 0.035 - lean * 0.20));
      solve(bones['upperleg01.' + side], bones['lowerleg01.' + side], foot, ankle, forwardAxis);
      foot.quaternion.copy(footOrientation.premultiply(foot.parent.getWorldQuaternion(new THREE.Quaternion()).invert()));
      foot.updateWorldMatrix(false, true);
      feet.push({point: localToWorld(sign * (0.12 + lean * 0.025), 0, group.worldToLocal(ankle.clone()).z + 0.066), lift});
    }

    for (const [side, sign, target, step] of [['L', 1, bridge, rightStep], ['R', -1, grip, leftStep]]) {
      const wrist = bones['wrist.' + side];
      const restHand = localToWorld(sign * 0.23, side === 'R' ? 0.94 : 0.82,
        (side === 'R' ? 0.22 : 0.065) + (step?.x ?? 0) * 0.28);
      const destination = target ? restHand.lerp(target, lean) : restHand;
      solve(bones['upperarm01.' + side], bones['lowerarm01.' + side], wrist, destination,
        sideAxis.clone().multiplyScalar(sign).addScaledVector(forwardAxis, -0.44).addScaledVector(up, 0.1));
      const palm = bones['finger3-1.' + side];
      const fingers = side === 'R' ?
        forwardAxis.clone().multiplyScalar(0.38).addScaledVector(up, -0.68) :
        forwardAxis.clone().multiplyScalar(0.18 + 0.90 * lean).addScaledVector(up, -0.93 * (1 - lean));
      if (cueDirection && side === 'L') fingers.lerp(cueDirection, 0.75 * lean);
      const palmDirection = worldPosition(wrist).add(fingers.normalize());
      aimBone(wrist, palm, palmDirection);

      // Each phalanx is a separate bone, so the rear hand wraps around the cue.
      for (let digit = 2; digit <= 5; digit++) {
        const amount = side === 'R' ? 0.78 : 0.18 + 0.16 * (1 - lean);
        for (let segment = 1; segment < 3; segment++) {
          const finger = bones[`finger${digit}-${segment}.${side}`];
          const next = bones[`finger${digit}-${segment + 1}.${side}`];
          const joint = worldPosition(finger);
          const tip = worldPosition(next).sub(joint).normalize();
          const curl = side === 'R' ? forwardAxis : up.clone().negate();
          aimBone(finger, next, joint.add(tip.lerp(curl, amount * (segment === 1 ? 0.52 : 0.39))));
        }
      }
    }

    stick.visible = lean < 0.54;
    if (stick.visible) {
      stick.position.copy(group.worldToLocal(worldPosition(bones['wrist.R'])));
      stick.position.y -= 0.025;
      stick.quaternion.setFromUnitVectors(up, new THREE.Vector3(-0.12, 1, 0.10).normalize());
    }
    return feet;
  }

  function animateBlink(now) {
    if (!eyelids.length || !group.visible) return false;
    const time = (now + 780) % 4300;
    const blink = (time < 70 ? time / 70 : Math.max(0, 1 - (time - 70) / 105));
    const eased = blink * blink * (3 - 2 * blink);
    if (eased === lastBlink) return false;
    lastBlink = eased;
    for (const [mesh, index] of eyelids) mesh.morphTargetInfluences[index] = eased;
    return true;
  }

  return { group, pose, animateBlink, get ready() { return ready; }, bones };
}
