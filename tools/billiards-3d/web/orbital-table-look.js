// Finish palette only. All play dimensions, markings, pockets and ball colors
// belong to the existing table builder rather than the orbital cabin skin.
export const ORBITAL_TABLE = Object.freeze({
  cushion: 0x1e334b,
  apron: 0x21262e,
  foot: 0x5b646e,
  diamond: 0xd2dbe3,
  pocketRim: 0x89939e,
  pocketCollar: 0x717d88,
  pocketLining: 0x161b20,
  pocketWeave: 0x48515b,
});

export function titaniumRailTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(canvas.width, canvas.height);
  let seed = 0x7469;
  const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24) / 255;
  for (let y = 0; y < canvas.height; y++) {
    // Grain is a few values of achromatic variation, always following local
    // rail U. No knots or curves, fake highlights, or emissive pixels.
    const thread = (noise() - .5) * 10 + (noise() - .5) * 6;
    const nearPolishedEdge = Math.abs(y / (canvas.height - 1) - .5);
    const roll = 13 * Math.max(0, (nearPolishedEdge - .24) / .26);
    for (let x = 0; x < canvas.width; x++) {
      const p = 4 * (y * canvas.width + x);
      const value = 105 + thread + roll + (noise() - .5) * 3;
      image.data[p] = value - 4;
      image.data[p + 1] = value;
      image.data[p + 2] = value + 5;
      image.data[p + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
