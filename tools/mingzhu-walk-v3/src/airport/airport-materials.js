import {textureImage} from '../rendering/texture-image.js';
let atlas;
const tiles={metal:0,rubber:1};
const options={
  metal:{color:0xbac2c4,metalness:.40,roughness:.53},
  rubber:{color:0xbcc4c8,metalness:.02,roughness:.82},
};

function airportMaterial(v,type,u=1,d=1){
  if(!atlas){
    const source=textureImage();source.src=new URL('./assets/airport-materials.webp',import.meta.url);
    atlas=source.decode().then(()=>source);
  }
  const canvas=document.createElement('canvas'),imperfection=canvas.getContext('2d');
  canvas.width=canvas.height=214;
  imperfection.fillStyle={metal:'#889492',rubber:'#55575a'}[type];
  imperfection.fillRect(0,0,214,214);
  const tex=v.texture(canvas);
  tex.wrapS=tex.wrapT=1002;tex.repeat.set(u,d);
  atlas.then(image=>{
    const x=tiles[type],size=image.width/2;
    imperfection.drawImage(image,x*size+2,2,size-4,size-4,0,0,214,214);
    tex.needsUpdate=true;
  }).catch(()=>{});
  return v.material({...options[type],map:tex});
}

export function airportFloor(v,kind,x,z,w,d,y,square){
  const panel=v.mesh(v.root,v.materials.panel,airportMaterial(v,kind,w/square,d/square),'机场地材 · '+kind);
  panel.position.set(x,y,z);panel.rotation.x=-Math.PI/2;panel.scale.set(w,d,1);return panel;
}
