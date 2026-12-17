#!/usr/bin/env python3
"""Rasterize LXGW Seal glyph silhouettes into the aluminium screen texture."""

from pathlib import Path
import argparse
import math

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont


GLYPHS = '安合水天月日風雨露木春夏秋冬國中大地東西南北清明'
COLUMNS, ROWS, CELL = 6, 4, 64


def screen(font_path, output):
    width, height = COLUMNS * CELL, ROWS * CELL
    holes = Image.new('L', (width, height))
    font = ImageFont.truetype(str(font_path), 48)
    for index, char in enumerate(GLYPHS):
        tile = Image.new('L', (CELL, CELL))
        x0, y0, x1, y1 = font.getbbox(char)
        ImageDraw.Draw(tile).text(((CELL-x1+x0)/2-x0, (CELL-y1+y0)/2-y0), char, font=font, fill=255)
        tile = tile.filter(ImageFilter.MaxFilter(3))
        row, column = divmod(index, COLUMNS)
        holes.paste(tile, (column*CELL, row*CELL))

    bevel = ImageChops.subtract(holes.filter(ImageFilter.MaxFilter(5)), holes)
    edges = bevel.load()
    metal = Image.new('RGBA', (width, height))
    pixels = []
    for y in range(height):
        for x in range(width):
            shade = 208 + 6*math.sin(y*.63) + 4*math.cos((x//CELL)*1.9+y*.064)
            shade -= 23*(x % CELL == 0 or y % CELL == 0) + edges[x, y]*.113
            tone = round(shade)
            pixels.append((tone, tone+4, tone+5, 255))
    metal.putdata(pixels)
    metal.putalpha(ImageChops.invert(holes))
    metal.save(output, quality=81, method=6, alpha_quality=98)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('font', type=Path, help='LXGWSeal-Regular.ttf from the OFL-licensed LxgwSeal project')
    parser.add_argument('--output', type=Path, default=Path(__file__).parents[1]/'src/assets/tv-seal-screen.webp')
    args = parser.parse_args()
    screen(args.font, args.output)
