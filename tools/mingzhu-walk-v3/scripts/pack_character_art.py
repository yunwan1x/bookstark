#!/usr/bin/env python3
"""Pack the animated-film character references into the game's shared atlases."""
from pathlib import Path
import argparse
import json

from PIL import Image, ImageChops, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
REFERENCES = ROOT / 'character-references'
ASSETS = ROOT / 'src' / 'assets'

SPRITE_WIDTH, SPRITE_HEIGHT = 60, 120


def cloth_art():
    source = Image.open(REFERENCES / 'cartoon-wardrobe.png').convert('RGB')
    atlas = Image.new('RGB', (256, 128), 'white')
    # Cotton, knit, denim and shell fabric from the generated wardrobe sheet.
    swatches = [(609, 161, 635, 204), (855, 166, 881, 206),
                (121, 318, 148, 369), (1335, 216, 1359, 254)]
    for slot, bounds in enumerate(swatches, 1):
        swatch = source.crop(bounds).convert('L').resize((32, 64), Image.Resampling.LANCZOS)
        detail = ImageChops.subtract(swatch, swatch.filter(ImageFilter.GaussianBlur(2.1)), offset=128)
        detail = detail.point(lambda value: min(255, max(224, round(247 + (value - 128) * 1.7))))
        tile = Image.new('L', (64, 64))
        tile.paste(detail, (0, 0));tile.paste(detail.transpose(Image.Transpose.FLIP_LEFT_RIGHT), (32, 0))
        atlas.paste(tile.convert('RGB'), (slot % 4 * 64, slot // 4 * 64))
    atlas.save(ASSETS / 'character-cloth.webp', quality=85, method=6)


def distant_art(frames):
    layout = json.loads((frames / 'layout.json').read_text())
    columns = layout['columns']
    atlas = Image.new('RGBA', (columns * SPRITE_WIDTH, layout['rows'] * SPRITE_HEIGHT))
    for index in range(layout['count']):
        band, column = divmod(index, columns)
        for rear in (0, 1):
            image = Image.open(frames / f'{index}-{rear}.png').convert('RGBA')
            box = image.getchannel('A').getbbox()
            assert box and box[0] > 1 and box[2] < image.width - 1 and box[1] > 1, f'Clipped or empty resident {index}'
            tile = image.resize((SPRITE_WIDTH, SPRITE_HEIGHT), Image.Resampling.LANCZOS)
            atlas.paste(tile, (column * SPRITE_WIDTH, (2 * band + rear) * SPRITE_HEIGHT))
    atlas.save(ASSETS / 'character-distance.webp', quality=64, method=6, alpha_quality=85)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--sprite-frames', type=Path, help='Front and rear PNGs output by bake-cartoon-sprites.mjs')
    args = parser.parse_args()
    cloth_art()
    if args.sprite_frames:
        distant_art(args.sprite_frames)
