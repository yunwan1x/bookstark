// In BookStark's srcdoc frame even the installation's own images cross an
// origin boundary. Opt into anonymous CORS before setting src so the browser
// permits pixel reads and canvas-to-WebGL uploads.
export function textureImage(){
  const image=new Image();
  image.crossOrigin='anonymous';
  return image;
}

// Only the fixed satellite source is shared. Flight, the regional terrain
// and the map keep their own canvas/texture, colour, and projection state.
let satellite;
export function satelliteImage(){
  if(satellite)return satellite;
  const image=satellite=textureImage();
  function settled(event){
    image.removeEventListener('load',settled);image.removeEventListener('error',settled);
    if(event.type==='error'&&satellite===image)satellite=null;
  }
  image.addEventListener('load',settled);image.addEventListener('error',settled);
  image.src=new URL('./assets/hefei-sentinel.webp',import.meta.url).href;
  return image;
}

// Independent one-shot subscription, including already settled images.
export function watchSatelliteImage(image,ready,failed=()=>{}){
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
