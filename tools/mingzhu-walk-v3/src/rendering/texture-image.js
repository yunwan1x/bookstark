// In BookStark's srcdoc frame even the installation's own images cross an
// origin boundary. Opt into anonymous CORS before setting src so the browser
// permits pixel reads and canvas-to-WebGL uploads.
export function textureImage(){
  const image=new Image();
  image.crossOrigin='anonymous';
  return image;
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
