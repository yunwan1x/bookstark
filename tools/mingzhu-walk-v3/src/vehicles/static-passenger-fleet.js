import {staticPassengerMaterials,staticPassengerShapes} from './static-passenger-shapes.js';

// Optional stationary version of the stock sedan and SUV. Geometry/materials
// are shared by Three instance batches, not by individual stalls or sites.
const prepared=new WeakMap();
const materialNames={
  paint:'car_paint',trim:'car_trim',glass:'car_glass',chrome:'car_chrome',
  frontLamp:'car_headlight',rearLamp:'car_taillight',interior:'car_interior',
};
function modelGeometry(T,[vertices,triangles,encoded]){
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  const data=new DataView(bytes.buffer),coords=vertices*3;
  if(bytes.length!==vertices*15+triangles*6)throw new Error('Invalid static passenger geometry');
  const p=new Float32Array(coords),n=new Float32Array(coords),index=new Array(triangles*3);
  for(let i=0;i<coords;i++){
    p[i]=data.getFloat32(i*4,true);
    n[i]=data.getInt8(coords*4+i)/127;
  }
  for(let i=0;i<index.length;i++)index[i]=data.getUint16(coords*5+i*2,true);
  return new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(p,3))
    .setAttribute('normal',new T.Float32BufferAttribute(n,3)).setIndex(index);
}
function stockRepresentation(T,finishMaterial){
  let ready=prepared.get(T);
  if(ready)return ready;
  const materials={};
  for(const [role,[base,metalness,roughness,clearcoat,clearcoatRoughness,emission]] of Object.entries(staticPassengerMaterials)){
    const opacity=base[3],glass=role==='glass';
    const material=new (clearcoat?T.MeshPhysicalMaterial:T.MeshStandardMaterial)({
      color:new T.Color().setRGB(...base.slice(0,3)),metalness,roughness,
      side:T.DoubleSide,opacity,transparent:glass,depthWrite:!glass,
      ...(clearcoat?{clearcoat,clearcoatRoughness}:{}),
      ...(role==='frontLamp'||role==='rearLamp'?{
        emissive:new T.Color().setRGB(...emission),emissiveIntensity:role==='frontLamp'?.28:.16,
      }:{}),
    });
    material.name=materialNames[role];
    materials[role]=finishMaterial(material);
  }
  ready={shapes:new Map(),materials};prepared.set(T,ready);return ready;
}
export function staticPassengerCenter(bays){
  const x=bays.map(c=>c.pose.x),z=bays.map(c=>c.pose.z);
  return [(Math.min(...x)+Math.max(...x))/2,(Math.min(...z)+Math.max(...z))/2];
}
export function createStaticPassengerFleet({
  T,bays,center=staticPassengerCenter(bays),finishMaterial,wheels,wheelMaterial,contactGeometry,contactMaterial,
  castShadow=false,name='停放车辆',
}){
  const {shapes,materials}=stockRepresentation(T,finishMaterial);
  const root=new T.Group(),stamp=new T.Object3D(),offset=new T.Vector3(),color=new T.Color();
  root.name=name;root.position.set(center[0],0,center[1]);
  // Form body, original hub offsets and contact plane in one local grade frame.
  function matrix(p,x,y,z,sx,sy=sx,sz=sx){
    stamp.rotation.set(-(p.pitch??0),p.heading,p.bank??0,'YXZ');
    offset.set(x,y,z).applyQuaternion(stamp.quaternion);
    stamp.position.set(p.x-center[0]+offset.x,p.y+offset.y,p.z-center[1]+offset.z);
    stamp.scale.set(sx,sy,sz);stamp.updateMatrix();return stamp.matrix;
  }
  function add(part,model,g,m,rows,place,each=1){
    const mesh=new T.InstancedMesh(g,m,rows.length*each);
    mesh.name='停放乘用车 · '+part;
    mesh.userData.passengerPart=part;mesh.userData.passengerModel=model;
    mesh.castShadow=castShadow&&part!=='glass'&&part!=='contact';
    mesh.receiveShadow=castShadow&&part!=='contact';
    for(const [i,row] of rows.entries()){
      for(let j=0;j<each;j++)mesh.setMatrixAt(i*each+j,place(row,j));
      if(part==='paint')mesh.setColorAt(i,color.set(row.color));
    }
    mesh.computeBoundingSphere();root.add(mesh);
  }
  for(const [model,shape] of Object.entries(staticPassengerShapes)){
    const rows=bays.filter(c=>c.model===model);
    if(!rows.length)continue;
    if(!shapes.has(model))shapes.set(model,Object.fromEntries(Object.entries(shape.groups).map(([k,v])=>[k,modelGeometry(T,v)])));
    for(const [part,geometry] of Object.entries(shapes.get(model)))
      add(part,model,geometry,materials[part],rows,c=>matrix(c.pose,0,0,0,shape.scale));
  }
  // The existing street tyre/rim shells are already lightweight. Use the
  // original GLB hub centers, left/right orientation and rolling radii.
  for(const [side,shape] of wheels.entries())add('tyre',null,shape,wheelMaterial,bays,(c,i)=>{
    const spec=staticPassengerShapes[c.model],scale=spec.scale,[x,y,z]=spec.wheels[2*i+side];
    return matrix(c.pose,x*scale,y*scale,z*scale,y*scale/.32);
  },2);
  add('contact',null,contactGeometry,contactMaterial,bays,c=>matrix(c.pose,0,.014,0,1.74/2.02,1,4.08/4.256));
  return root;
}
