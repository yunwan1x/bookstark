"""Measure the female character's profile from the right panel of the reference."""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import median_filter

reference, output = map(Path, sys.argv[1:])
image = np.asarray(Image.open(reference).convert("RGB"), dtype=np.int16)
height, width = image.shape[:2]
normalized_rows = np.arange(202, 740, 4)
rows = np.rint(normalized_rows * height / 887).astype(int)
line = []
for row in rows:
    red, green, blue = image[row].T
    skin = (red - blue > 24) & (red - green > 9)
    indices = np.flatnonzero(skin & (np.arange(width) > width * .81))
    if not indices.size:
        raise ValueError(f"The right panel has no detected skin at row {row}.")
    line.append(indices[-1] * 1774 / width)

# Correspondences between the source image and the model's eye, brow, nose,
# lips and chin. Register depth to the eye plane instead of the hair outline.
height_stations = PchipInterpolator([202, 345, 412, 520, 619, 738],
                                    [1.647, 1.585, 1.561, 1.516, 1.491, 1.451])
depth = .144 + (median_filter(line, size=3) - 1607) * .00039
profiles = [[round(float(z), 6), round(float(d), 6)]
            for z, d in zip(height_stations(normalized_rows), depth)]
output.write_text(json.dumps({"profile": sorted(profiles)}, indent=2) + "\n")
