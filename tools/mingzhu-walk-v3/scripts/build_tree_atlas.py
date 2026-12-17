#!/usr/bin/env python3
"""Pack the existing foliage and the generated specimen sheet into a WebP atlas."""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt


ROOT = Path(__file__).parents[1]
CELL = 112
PAD = 5
INNER = CELL - 2 * PAD


def sprite(source, opaque=False):
    if opaque:
        image = source.resize((INNER, INNER), Image.Resampling.LANCZOS)
    else:
        alpha = source.getchannel("A")
        bounds = alpha.point(lambda value: 255 if value > 86 else 0).getbbox()
        image = source.crop(bounds).resize((INNER - 4, INNER - 4), Image.Resampling.LANCZOS)
    rgba = np.asarray(image).copy()
    a = rgba[:, :, 3]
    if not opaque:
        # Dilation supplies the RGB used by texture filtering at cutout edges.
        a[a < 30] = 0
        transparent = a < 108
        nearest = distance_transform_edt(transparent, return_distances=False, return_indices=True)
        rgba[transparent, :3] = rgba[nearest[0][transparent], nearest[1][transparent], :3]
        rgba = np.pad(rgba, ((2, 2), (2, 2), (0, 0)), mode="edge")
        rgba[:2, :, 3] = rgba[-2:, :, 3] = rgba[:, :2, 3] = rgba[:, -2:, 3] = 0
    frame = np.pad(rgba, ((PAD, PAD), (PAD, PAD), (0, 0)), mode="edge")
    if not opaque:
        frame[:PAD, :, 3] = frame[-PAD:, :, 3] = frame[:, :PAD, 3] = frame[:, -PAD:, 3] = 0
    return Image.fromarray(frame)


def pack(specimens, output):
    previous = Image.open(ROOT / "src/assets/tree-atlas.webp").convert("RGBA")
    sheet = Image.open(specimens).convert("RGBA")
    atlas = Image.new("RGBA", (6 * CELL, 4 * CELL))
    tiles = {}
    for index in range(13):
        u, v = (index % 4) * 96 + 4, (index // 4) * 96 + 4
        tiles[index] = previous.crop((u, v, u + 88, v + 88))
    w, h = sheet.size
    for index, target in enumerate([13, 14, 15, 16, 17, 18, 4, 19, 20]):
        row, col = divmod(index, 3)
        tiles[target] = sheet.crop((col * w // 3, row * h // 3, (col + 1) * w // 3, (row + 1) * h // 3))
    for index, image in tiles.items():
        atlas.paste(sprite(image, index in (8, 9, 10)), (index % 6 * CELL, index // 6 * CELL))
    # Keep the .37 and .43 cutouts on the same side of the shader thresholds.
    levels = (0, 21, 42, 63, 82, 93, 103, 109, 123, 145, 167, 189, 211, 233, 255)
    def cutout(value):
        tier = (value >= 95) + (value >= 110)
        return min((n for n in levels if (n >= 95) + (n >= 110) == tier), key=lambda n: abs(n - value))
    atlas.putalpha(atlas.getchannel("A").point([cutout(i) for i in range(256)]))
    atlas.save(output, quality=73, method=6, alpha_quality=100)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("specimens", type=Path)
    parser.add_argument("output", type=Path, nargs="?", default=ROOT / "src/assets/tree-canopy.webp")
    args = parser.parse_args()
    pack(args.specimens, args.output)
