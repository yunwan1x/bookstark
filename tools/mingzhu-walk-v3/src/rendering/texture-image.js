// In BookStark's srcdoc frame even the installation's own images cross an
// origin boundary. Opt into anonymous CORS before setting src so the browser
// permits pixel reads and canvas-to-WebGL uploads.
export function textureImage(){
  const image=new Image();
  image.crossOrigin='anonymous';
  return image;
}

// Only explicitly registered static files share an Image. Each owner still
// creates and paints its own texture; the default factory remains uncached.
function fixedSource(path){
  let current;
  return ()=>{
    if(current)return current;
    const image=current=textureImage();
    function settled(event){
      image.removeEventListener('load',settled);image.removeEventListener('error',settled);
      if(event.type==='error'&&current===image)current=null;
    }
    image.addEventListener('load',settled);image.addEventListener('error',settled);
    image.src=new URL(path,import.meta.url).href;
    return image;
  };
}
export const satelliteImage=fixedSource('./assets/hefei-sentinel.webp');
export const campaignImage=fixedSource('./assets/street-campaigns.webp');

// Only immutable floor/cladding images used at multiple fixed repeat scales.
// No caller receives a shared mutable Canvas or an arbitrary dynamic source.
const citySurfaceImages=new Map([
  ['concrete_wall_004',fixedSource('./assets/concrete_wall_004.webp')],
  ['marble_01',fixedSource('./assets/marble_01.webp')],
  ['floor_tiles_06',fixedSource('./assets/floor_tiles_06.webp')]
]);
export function citySurfaceImage(name){return citySurfaceImages.get(name)?.();}

// Independent one-shot subscription, including already settled images.
export {watchTextureImage as watchSatelliteImage};
export function watchTextureImage(image,ready,failed=()=>{}){
  let pending=true;
  function stop(){
    if(!pending)return;
    pending=false;image.removeEventListener('load',loaded);image.removeEventListener('error',broken);
  }
  function loaded(){if(pending){stop();ready();}}
  function broken(){if(pending){stop();failed();}}
  if(image.complete){if(image.naturalWidth)loaded();else broken();}
  else{image.addEventListener('load',loaded);image.addEventListener('error',broken);}
  return stop;
}

// WebGL2 texture storage has immutable dimensions. If a placeholder was
// uploaded while the atlas was in flight, allocate fresh GPU storage on use.
export function paintTexture(texture,image){
  const canvas=texture.image;
  if(canvas.width!==image.naturalWidth||canvas.height!==image.naturalHeight){
    texture.dispose();
    canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
  }
  canvas.getContext('2d').drawImage(image,0,0);
  texture.needsUpdate=true;
}
