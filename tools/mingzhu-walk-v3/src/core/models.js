import {defaultCarBody} from '../roads/road-clearance.js';
import {passengerRoof} from '../commerce/commercial.js';
import {loadPrints,markPaint,campaign,roadProfile,fitGear,fleetPrint,roofs} from '../vehicles/fleet-art.js';
import { MeshoptDecoder } from './meshopt.js';
import { cityFinish } from '../rendering/city-surfaces.js';
import { vehicleSurface } from '../vehicles/vehicle-surfaces.js';

const vehicleFinishes={car_trim:'trim',car_tire:'trim',car_interior:'upholstery',car_paint:'paint'};
export function finishVehicleMaterial(material){
  const finish=vehicleFinishes[material.name];
  if(finish)cityFinish(material,finish);
  return vehicleSurface(material);
}

const lower=new WeakMap(),coupeLower=new WeakMap(),upper=new WeakMap(),instances=new WeakMap();
function chassis(T,source,coupe){
  const cache=coupe?coupeLower:lower;
  if(cache.has(source))return cache.get(source);
  const a=source.getAttribute('_canopy'),ix=source.index,indices=[],map=new Map();
  for(let j=0;j<ix.count;j++){
    const k=ix.getX(j);
    const tag=a.getX(k);
    if(tag===1||tag===2&&coupe)continue;
    if(!map.has(k))map.set(k,map.size);
    indices.push(map.get(k));
  }
  if(!indices.length){const empty=new T.BufferGeometry();cache.set(source,empty);return empty}
  if(indices.length===ix.count){cache.set(source,source);return source}
  // A compact vertex list keeps Box3's precise bounds free of the original roof.
  const geometry=new T.BufferGeometry();
  for(const [name,attr] of Object.entries(source.attributes)){
    if(name==='_canopy')continue;
    const values=[];
    for(const k of map.keys()){
      values.push(attr.getX(k),attr.getY(k));
      if(attr.itemSize>2)values.push(attr.getZ(k));
      if(attr.itemSize>3)values.push(attr.getW(k));
    }
    geometry.setAttribute(name,new T.Float32BufferAttribute(values,attr.itemSize));
  }
  geometry.setIndex(indices);cache.set(source,geometry);return geometry;
}
export function fitBody(T,body,profile,paint){
  const shape=roofs[profile.form];
  let state=instances.get(body);
  if(!state){
    if(!shape)return;
    const parts=[];
    body.traverse(m=>{
      if(m.geometry?.attributes._canopy)parts.push([m,m.geometry]);
    });
    if(!parts.length)return; // A previous model asset still has its complete roof.
    state={parts};instances.set(body,state);
  }
  if(state.plate===profile.plate&&state.form===profile.form)return;
  state.plate=profile.plate;state.form=profile.form;
  for(const [m,original] of state.parts){
    m.geometry=shape?chassis(T,original,profile.form==='coupe'):original;
    m.visible=!!m.geometry.attributes.position;
  }
  const prior=upper.get(body);
  if(!shape){if(prior)body.remove(prior);return}
  const next=passengerRoof(T,profile,shape),roof=prior??next;
  if(prior){prior.geometry=next.geometry;prior.name=next.name;if(!prior.parent)body.add(prior)}
  else{body.add(roof);upper.set(body,roof)}
  fleetPrint(T,roof,profile.model,profile.plate,{profile,paint:paint.color});
}
export function releaseBody(body){upper.get(body)?.material.dispose()}

export function createModelLoader(Loader) {
  const loader = new Loader().setMeshoptDecoder(MeshoptDecoder);
  const cache = new Map();
  return (name) => {
    if (!cache.has(name)) {
      const model = fetch(new URL('./assets/' + name + '.glb', import.meta.url))
        .then(response => {
          if (!response.ok) throw new Error('模型加载失败 · ' + name);
          return response.arrayBuffer();
        })
        .then(buffer => loader.parseAsync(buffer, ''))
        .then(({scene})=>{
          if(name.startsWith('car-'))scene.traverse(mesh=>{
            if(!mesh.isMesh)return;
            if(mesh.name==='body_shell'){
              mesh.material=mesh.material.clone();
              mesh.material.defines={...mesh.material.defines,MZ_ROAD_DUST:1};
              // Meshopt normalises each vehicle body independently.
              mesh.material.userData.restSpace=[mesh.scale.x,mesh.position.y,mesh.position.z];
            }
            finishVehicleMaterial(mesh.material);
          });
          return scene;
        })
        .catch(error => {
          cache.delete(name);
          throw error;
        });
      cache.set(name, model);
    }
    return cache.get(name);
  };
}

const WHEEL_NAMES = ['fl', 'fr', 'rl', 'rr'];
// Front and rear brackets in metres from the measured mesh surfaces.
export const carPlateMounts = {
  sedan:[.505,2.284,.60,-2.235],
  suv:[.53,2.318,.646,-2.277],
  sport:[.425,2.325,.553,-2.256],
};

export function createCarModels({ THREE, loadModel, car, beforeSwap, afterSwap }) {
  const fallback = car.children.slice();
  const baseRoll = car.userData.roll;
  const baseSteer = car.userData.steer;
  const baseLights = car.userData.roadLamps;
  let mounted;
  let generation=0;
  let owned=[];

  function display(model, preset, request) {
    if (generation !== request) return;
    const instance = model.clone(true);
    const wheels = WHEEL_NAMES.map(key => ({
      swivel: instance.getObjectByName('wheel_' + key),
      spin: instance.getObjectByName('wheel_' + key + '_spin'),
    }));
    if (wheels.some(({ swivel, spin }) => !swivel || !spin)) return;
    const lights = new Map();
    instance.name = '座驾 · ' + preset.short;
    instance.traverse(child => {
      if (!child.isMesh) return;
      child.castShadow = child.material.name !== 'car_glass';
      child.receiveShadow = true;
      const name = child.material.name;
      if (name === 'car_headlight' || name === 'car_taillight') {
        child.material = finishVehicleMaterial(child.material.clone());
        owned.push(child.material);
        lights.set(name, child.material);
      }
      if (name === 'car_glass') child.material.envMapIntensity = 1.45;
      if (name === 'car_paint') {
        if(preset.street||child.material.defines?.MZ_ROAD_DUST){
          const material=child.material.clone();
          material.defines={...child.material.defines};
          child.material=finishVehicleMaterial(material);
          if(preset.street||preset.form)child.material.color.set(preset.color);
          if(child.material.defines.MZ_ROAD_DUST){
            markPaint(child.material,preset.plate,preset.id,car.userData.profile);
            child.material.bodyWear=car.userData.wearUniform;
          }
          owned.push(child.material);
        }
        child.material.envMapIntensity = 1.4;
      }
    });
    for (const child of fallback) child.visible = false;
    car.scale.set(...(preset.streetScale??[1,1,1]));
    // Read the local, unrotated mesh once. A parked car may already have
    // world yaw or pitch when its model finishes loading.
    fitBody(THREE,instance,car.userData.profile,instance.getObjectByName('body_shell').material);
    afterSwap(preset,instance);
    car.add(instance);
    mounted = instance;

    car.userData.roll = distance => {
      for (const { swivel, spin } of wheels) spin.rotation.x += distance / (swivel.position.y*car.scale.y);
    };
    car.userData.steer = (angle, dt) => {
      for (let i = 0; i < 2; i++) {
        const pivot = wheels[i].swivel;
        pivot.rotation.y += (angle - pivot.rotation.y) * (1 - Math.exp(-12 * dt));
      }
    };
    car.userData.roadLamps = (_time, night, braking) => {
      const head = lights.get('car_headlight');
      const tail = lights.get('car_taillight');
      if (head) head.emissiveIntensity = night ? 3.8 : 1.35;
      if (tail) tail.emissiveIntensity = braking ? 4.3 : night ? 1.6 : 0.48;
    };
  }

  return (preset) => {
    const request=++generation;
    if (mounted) {
      for(const material of owned)material.dispose();
      owned=[];
      releaseBody(mounted);car.remove(mounted);
      mounted = undefined;
    }
    for (const child of fallback) child.visible = true;
    car.userData.roll = baseRoll;
    car.userData.steer = baseSteer;
    car.userData.roadLamps = baseLights;
    beforeSwap(preset);
    return loadModel('car-' + preset.id).then(model => display(model, preset, request)).catch(console.warn);
  };
}

export function createVehicleDetails(THREE, car, loadModel, makePlateTexture, onBody) {
  function setBody(halfWidth,halfLength,height){
    const body={halfWidth,halfLength,height};
    car.userData.collisionBody=body;
    onBody?.(body);
  }
  loadPrints(THREE);
  const details = new THREE.Group();
  details.name = '车牌';
  const plateGeometry = new THREE.PlaneGeometry(0.44, 0.124);
  const plates = [0, Math.PI].map(yaw => {
    const plate = new THREE.Mesh(plateGeometry, cityFinish(new THREE.MeshStandardMaterial({
      roughness: 0.62, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -1,
    }),'sign'));
    plate.rotation.y = yaw;
    details.add(plate);
    return plate;
  });
  const select = createCarModels({
    THREE,
    loadModel,
    car,
    beforeSwap(preset) {
      car.userData.campaign=campaign(preset.plate);
      car.userData.profile=preset.profile??roadProfile(preset.plate,preset.id,{personal:!preset.street,form:preset.form,electric:preset.plateBg!=='#1d4ea8'&&preset.plateBg!=='#235795'});
      car.userData.wearUniform??={value:0};
      fitGear(THREE,car,car.userData.profile);
      car.scale.set(...preset.scale);
      setBody(defaultCarBody.halfWidth*car.scale.x,defaultCarBody.halfLength*car.scale.z,defaultCarBody.height*car.scale.y);
      plates[0].position.set(0, 0.48, 2.16);
      plates[1].position.set(0, 0.56, -2.17);
      const map = makePlateTexture(THREE, preset.plate, preset.plateBg, preset.plateFg);
      plates[0].material.map?.dispose();
      for (const plate of plates) {
        plate.material.map = map;
        plate.material.needsUpdate = true;
      }
    },
    afterSwap(preset,instance) {
      const [frontY,frontZ,rearY,rearZ]=carPlateMounts[preset.id]??preset.plateMount;
      const {min,max}=new THREE.Box3().setFromObject(instance,true);
      // Include mirrors, licence plates and a small allowance for body roll.
      setBody(Math.max(max.x,-min.x)*car.scale.x+.035,
        Math.max(max.z,-min.z,frontZ,-rearZ)*car.scale.z+.05,max.y*car.scale.y+.16);
      plates[0].position.set(0,frontY,frontZ);
      plates[1].position.set(0,rearY,rearZ);
    },
  });
  car.add(details);

  return {select};
}
