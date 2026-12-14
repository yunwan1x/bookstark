// Keep the existing palette, with warm tile on the pink tower as seen in
// 合肥轨道's 欧风街 photo set (https://weibo.com/2/detail/5338270042161404).
const colors={
  'Aged cornice':0xdfc9ad,'Carved limestone':0xf2e1c5,'Courtyard LED':0xf4dfac,
  'Dark granite':0x786f68,'Dark oak':0x664b40,'Dusty rose render':0xcd988a,
  'Evergreen interior':0x445a44,'Evergreen tips':0x73945d,'Lead glass':0x7996a1,
  'Patinated bronze':0x776d57,Paving:0xcfc3b4,'Paving accent':0xa1978e,
  'Planted soil':0x82705b,'Recess shadows':0x68635e,'Roof tile':0x9e5042,'Spire tile':0x983e38,
};

export function finishChapel(part){
  if(!part.isMesh)return;
  // The packed GLB kept its node names, but several meshes now reference the
  // same cornice material. Only separate finishes that were coalesced.
  const name=part.userData.name;
  if(Object.hasOwn(colors,name)&&part.material.name!==name){
    part.material=part.material.clone();
    part.material.name=name;
  }
  part.material.color.setHex(colors[part.material.name]??14340033);
  part.receiveShadow=part.castShadow=true;
}
