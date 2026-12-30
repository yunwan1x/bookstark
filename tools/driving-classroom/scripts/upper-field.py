"""Bake reflection normals for the B17 from the actual upper skin.

Raster coordinates are model Z, model X. The primary blue channel stores height so
a ray hitting the bumper under a bonnet or the cabin under glass won't inherit
the upper panel's normal. The mesh and the light directions remain untouched.
"""
from pathlib import Path
import json
import os

import numpy as np
import scipy.ndimage as nd
import trimesh
from PIL import Image
import panel_field

root = Path(__file__).resolve().parents[3] / 'artifacts' / 'driving-classroom'
source = root / 'production/master/vehicles.glb'
scene = trimesh.load(source, force='scene')
out = root / 'reviews' / os.getenv('ROUND', '46/field')
out.mkdir(exist_ok=True, parents=True)
pixel = .004
width, height = 1152, 456
origin = [-3.608, -.912]


def surface(name):
    return panel_field.surface(scene,name,pixel,width,height,origin)


enamel = surface('Body_Enamel')
glass = surface('Body_Glazing')
valid = np.maximum(enamel, glass) > .65
windows = valid & (glass > enamel)
metal = valid & ~windows
z = (np.arange(width)+.5)*pixel+origin[0]
x = (np.arange(height)+.5)*pixel+origin[1]
field = np.zeros((height, width, 3), dtype=np.float64)
for mask, data, radius, bevel in [(metal, enamel, .043, True), (windows, glass, .076, False)]:
    computed = panel_field.normals(data, mask, radius, bevel, pixel)
    field[mask] = computed[mask]
    print('panel' if bevel else 'glass', int(mask.sum()), 'square metres', round(mask.sum()*pixel*pixel, 3))
# Padding prevents black outlines in the downsampled mips.
nearest = nd.distance_transform_edt(~valid, return_distances=False, return_indices=True)
field = field[tuple(nearest)]
assert np.isfinite(field).all()
assert metal.sum() > 195000 and windows.sum() > 65000
summary = {}
for label, z0, z1, half in [('bonnet', -3.36, -2.70, .48),
                             ('glass', -2.24, -1.60, .44),
                             ('roof', -1.32, -.51, .43),
                             ('boot', .62, .77, .40)]:
    region = (np.abs(x[:, None]) < half) & (z > z0) & (z < z1) & valid
    samples = field[region]
    assert len(samples)
    summary[label] = dict(count=len(samples), mean=np.mean(samples, axis=0).round(5).tolist(),
                          low=np.min(samples, axis=0).round(5).tolist(), high=np.max(samples, axis=0).round(5).tolist())
    print(label, summary[label])
field[:, :, :2] = .5 + .5*field[:, :, :2]
field[:, :, 2] = (field[:, :, 2]-.58)/.96
# A one-code change to a UNORM8 normal moves the reflected sky by almost
# one degree. Store signed substeps on a second page of the same PNG.
# Both samples are linear. In particular, interpolation across a code
# carry gives the same result as interpolation of the original field.
scaled = 255*np.clip(field, 0, 1)
coarse = np.rint(scaled)
residue = np.rint((scaled-coarse)*32)
fine = 128 + 7*residue
assert fine.min() >= 0 and fine.max() <= 255
restored = (coarse + (fine-128)/224)/255
def rms(delta):
    return float(np.sqrt(np.mean((delta[valid]*2)**2)))
before = rms((coarse/255-field)[:, :, :2])
after = rms((restored-field)[:, :, :2])
assert after < before/25
print('Normal component RMS', before, '->', after)
rgb = np.concatenate([coarse, fine], axis=0).astype('uint8')
dest = out/'upper.png'
Image.fromarray(rgb[::-1]).save(dest, compress_level=8)
summary.update(width=width, height=2*height, texel_m=pixel, bytes=dest.stat().st_size,
               normal_error={'coarse': before, 'both': after})
(out/'report.json').write_text(json.dumps(summary, indent=2))
print('Upper field', dest.stat().st_size, 'bytes')
