"""Bake the village's fixed labels as indexed, bevelled GLB meshes.

Run with Python 3.11, fonttools, shapely >= 2.1, trimesh >= 4 and the
fonts-noto-cjk and fonts-dejavu-core system packages. No runtime font lookup.
"""
from pathlib import Path
import re

import shapely as geo
import trimesh
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

STATIC = Path(__file__).resolve().parents[1] / "static"
FONT = TTFont("/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", fontNumber=2)
SYMBOLS = TTFont("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")


class Outline(BasePen):
    def __init__(self, glyphs):
        super().__init__(glyphs)
        self.shape = geo.Polygon()

    def _moveTo(self, p):
        self.points = [p]

    def _lineTo(self, p):
        self.points.append(p)

    def _curveToOne(self, a, b, c):
        start = self.points[-1]
        for t in (.2, .4, .6, .8, 1):
            u = 1 - t
            self.points.append(tuple(u**3*x + 3*t*u*u*y + 3*t*t*u*z + t**3*w
                                     for x, y, z, w in zip(start, a, b, c)))

    def _closePath(self):
        # Nested contours cut out the counters in characters such as 书 and O.
        self.shape ^= geo.Polygon(self.points).buffer(0)


def outlines(text):
    x, parts = 0, []
    for char in text:
        font = FONT if ord(char) in FONT.getBestCmap() else SYMBOLS
        glyphs = font.getGlyphSet()
        glyph = glyphs[font.getBestCmap()[ord(char)]]
        scale = 1 / font["head"].unitsPerEm
        pen = Outline(glyphs)
        glyph.draw(pen)
        shape = geo.affinity.scale(pen.shape, scale, scale, origin=(0, 0))
        parts.append(geo.affinity.translate(shape, x, 0))
        x += glyph.width * scale + .036
    return geo.union_all(parts).simplify(.005)


def relief(text):
    shape = outlines(text)
    # Cut a narrow bevel around every stroke, including the inside of holes.
    face = shape.buffer(-.006, join_style="mitre")
    rim = shape - face
    outer = set(map(tuple, geo.get_coordinates(shape)))
    vertices, faces = {}, []

    def vertex(p, z):
        v = (*p, z)
        return vertices.setdefault(v, len(vertices))

    for region in (face, rim):
        for tri in geo.constrained_delaunay_triangles(region).geoms:
            points = geo.orient_polygons(tri).exterior.coords[:3]
            faces.append([vertex(p, .042 if p in outer else .05) for p in points])
    for poly in geo.get_parts(geo.orient_polygons(shape)):
        for loop in [poly.exterior, *poly.interiors]:
            for a, b in zip(loop.coords, loop.coords[1:]):
                i, j = vertex(a, 0), vertex(b, 0)
                k, l = vertex(a, .042), vertex(b, .042)
                faces.extend([[i, j, l], [i, l, k]])
    mesh = trimesh.Trimesh(list(vertices), faces, process=False)
    mesh.apply_translation(-mesh.bounds.mean(axis=0))
    return mesh


def main():
    # Read the same bilingual pairs used by signAt(), plaque() and hall().
    labels = []
    for name in ("world-market.js", "world-plaza.js"):
        js = (STATIC / "js" / name).read_text()
        labels.extend(re.findall(r"'([^'\n]*[\u4e00-\u9fff][^'\n]*)','([^'\n]+)'", js))
    assert len(labels) == 16, labels
    for lang, names in zip(("zh", "en"), zip(*labels)):
        scene = trimesh.Scene()
        for text in names:
            scene.add_geometry(relief(text), geom_name=text, node_name=text)
        path = STATIC / "images" / f"world-plaques-{lang}.glb"
        path.write_bytes(trimesh.exchange.gltf.export_glb(scene, include_normals=False))
        print(path, path.stat().st_size)


if __name__ == "__main__":
    main()
