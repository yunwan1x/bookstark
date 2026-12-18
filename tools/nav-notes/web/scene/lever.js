import { CanvasTexture, SRGBColorSpace } from '../vendor/three/three.module.min.js';

// Ribbed grip. A shared texture keeps the ridges legible even on a small switch.
export function gripTexture() {
  const surface = document.createElement('canvas');
  surface.width = 256;
  surface.height = 100;
  const ctx = surface.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, 256, 100);
  for (let x = 21; x < 244; x += 21) {
    const bevel = ctx.createLinearGradient(x, 0, x + 13, 0);
    bevel.addColorStop(0, '#ffdbbf');
    bevel.addColorStop(0.27, '#ba834a');
    bevel.addColorStop(0.62, '#ffc97a');
    bevel.addColorStop(1, 'white');
    ctx.fillStyle = bevel;
    ctx.beginPath();
    ctx.roundRect(x, 6, 13, 88, 6);
    ctx.fill();
  }
  const texture = new CanvasTexture(surface);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
