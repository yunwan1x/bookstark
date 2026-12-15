"""Register the frontal reference to the model's orthographic face projection."""

from pathlib import Path
import sys

import numpy as np
from PIL import Image
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import gaussian_filter, map_coordinates

reference, output = map(Path, sys.argv[1:3])
clean_lighting = "--clean-lighting" in sys.argv[3:]
image = np.asarray(Image.open(reference).convert("RGB"), dtype=np.float32) / 255
# Model points are measured in a 640×640 render, with a 0.335 m orthographic
# field centered at 1.545 m above the feet. The photo is 1254×1254.
points = np.array([
    [(320, 162), (626, 304)], [(230, 210), (411, 387)], [(410, 210), (842, 386)],
    [(320, 226), (628, 451)], [(180, 326), (329, 655)], [(462, 327), (926, 652)],
    [(200, 374), (355, 788)], [(442, 374), (900, 789)],
    [(218, 246), (386, 506)], [(253, 241), (467, 490)], [(289, 249), (571, 511)],
    [(350, 248), (689, 514)], [(390, 241), (790, 494)], [(425, 250), (880, 510)],
    [(235, 292), (428, 582)], [(258, 284), (502, 551)], [(280, 295), (560, 595)],
    [(258, 299), (501, 605)], [(258, 292), (503, 575)],
    [(356, 295), (709, 596)], [(378, 284), (762, 550)], [(400, 292), (838, 579)],
    [(378, 299), (766, 607)], [(378, 292), (764, 575)],
    [(320, 317), (631, 639)], [(320, 362), (634, 746)],
    [(297, 376), (570, 775)], [(306, 378), (600, 775)], [(320, 382), (635, 790)],
    [(334, 378), (670, 775)], [(345, 376), (698, 773)],
    [(279, 426), (536, 876)], [(320, 410), (634, 851)], [(320, 426), (632, 893)],
    [(363, 425), (740, 876)], [(320, 443), (631, 932)],
    [(320, 466), (632, 996)], [(320, 498), (633, 1065)],
    [(220, 441), (422, 945)], [(420, 441), (846, 937)],
    [(250, 490), (500, 1044)], [(392, 490), (769, 1045)],
    [(320, 553), (628, 1158)], [(220, 575), (456, 1167)], [(425, 575), (811, 1169)],
], dtype=float)
model, photo = points[:, 0] / 640, points[:, 1]
photo *= (image.shape[1] / 1254, image.shape[0] / 1254)
warp = RBFInterpolator(model, photo, kernel="thin_plate_spline", smoothing=.000035)
axis = np.linspace(0, 1, 768)
x, y = np.meshgrid(axis, axis)
coords = warp(np.column_stack([x.ravel(), y.ravel()])).T
paint = np.stack([map_coordinates(image[:, :, channel], coords[::-1], order=1, mode="nearest")
                  for channel in range(3)], axis=1).reshape(x.shape + (3,))


def smooth(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


# Feather along the cheeks, collar, and hairline. At the iris the real eyeball
# and its eyelids provide the occlusion. Leave the skin tint in those openings.
face_radius = np.sqrt(((x - .50) / .239) ** 2 + ((y - .521) / .307) ** 2)
coverage = (1 - smooth(.84, 1.02, face_radius)) * (1 - smooth(.171, .224, np.abs(x - .5)))
for center in (.403, .5906):
    eye_radius = np.sqrt(((x - center) / .031) ** 2 + ((y - .4562) / .0154) ** 2)
    coverage *= smooth(.53, 1.13, eye_radius)
base = np.array([.82, .63, .53])
coverage *= smooth(.10, .18, paint.max(axis=2) - paint.min(axis=2))
# The reference has broad neutral fill. Remove a small global color cast
# while retaining the skin, brow, eyelid and lip detail.
if clean_lighting:
    sample_x = coords[0].reshape(x.shape) / image.shape[1]
    sample_y = coords[1].reshape(y.shape) / image.shape[0]
    # Isolate the source skin from the hair and background around its outline.
    face_width = np.interp(sample_y, [.15,.23,.32,.43,.55,.66,.76,.865,.95],
                          [.03,.09,.16,.227,.234,.22,.173,.078,.033])
    photo_face = 1 - smooth(face_width - .069, face_width, np.abs(sample_x - .5))
    coverage *= photo_face
    luminance = image @ np.array([.2126,.7152,.0722])
    fill = gaussian_filter(luminance, image.shape[0] * .034)
    global_tone = map_coordinates(fill, coords[::-1], order=1, mode="nearest").reshape(x.shape)
    paint += (.71 - global_tone)[:, :, None] * (.46,.39,.33)
paint = np.clip(paint * (1.073, 1.064, 1.061) + (.015, .014, .012), 0, 1)
for center in (.395, .605):
    brow = np.exp(-((x - center) / .053) ** 4 - ((y - .382) / .017) ** 4)
    paint *= 1 - .09 * brow[:, :, None]
paint = base + (paint - base) * coverage[:, :, None]
Image.fromarray(np.uint8(np.clip(paint * 255 + .5, 0, 255))).save(output)
