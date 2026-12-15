"""Fit a neutral character head to a new, front-facing design reference."""

import json
import sys
from pathlib import Path

import mediapipe as mp
import numpy as np
from PIL import Image, ImageDraw
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates


FACE_OUTLINE = [
    10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365,
    379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93,
    234, 127, 162, 21, 54, 103, 67, 109,
]
EYE_CORNERS = [(33, 133, 159, 145), (362, 263, 386, 374)]


def detect(detector, path):
    result = detector.detect(mp.Image.create_from_file(str(path)))
    if len(result.face_landmarks) != 1:
        raise ValueError(f"Expected one face in {path}, found {len(result.face_landmarks)}")
    return np.array([(p.x, p.y, p.z) for p in result.face_landmarks[0]])


def smooth(low, high, value):
    ratio = np.clip((value - low) / (high - low), 0, 1)
    return ratio * ratio * (3 - 2 * ratio)


def face_edges(points, size):
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).polygon([tuple(points[i, :2] * size) for i in FACE_OUTLINE], fill=255)
    return distance_transform_edt(np.asarray(mask) > 0) / size


def fit(original, target, width, height):
    metric = target * [1, height / width, 1]
    ratio = (original[152, 1] - original[10, 1]) / (metric[152, 1] - metric[10, 1])
    reference_center = metric[[468, 473]].mean(axis=0)
    model_center = original[[468, 473]].mean(axis=0)
    wanted = model_center + ratio * (metric - reference_center)
    # The photos do not calibrate depth. Keep the established nose depth and
    # make a restrained depth correction elsewhere on the sculpt.
    wanted[:, 2] -= wanted[4, 2] - original[4, 2]
    delta = wanted[:468] - original[:468]
    delta[:, 2] *= .36
    return delta, ratio


def build(model_path, old_path, design_path, out):
    options = mp.tasks.vision.FaceLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(model_path)))
    with mp.tasks.vision.FaceLandmarker.create_from_options(options) as detector:
        original = detect(detector, old_path)
        target = detect(detector, design_path)
    pixels = np.asarray(Image.open(design_path).convert("RGB"), dtype=np.float32) / 255
    height, width = pixels.shape[:2]
    delta, ratio = fit(original, target, width, height)

    size = 192
    coordinate = np.linspace(0, 1, size)
    x, y = np.meshgrid(coordinate, coordinate)
    sample = np.column_stack([x.ravel(), y.ravel()])
    identity = RBFInterpolator(original[:468, :2], delta, neighbors=36,
                               smoothing=.00008, kernel="thin_plate_spline")
    field = identity(sample).reshape(size, size, 3)
    # A soft edge keeps the skull, ears, hair attachments and neck stable.
    radial = np.sqrt(((x - .50) / .251) ** 2 + ((y - .55) / .305) ** 2)
    weight = (1 - smooth(.73, 1.11, radial)) * smooth(.246, .323, y)
    field *= weight[:, :, None]
    field = np.clip(field, [-.045, -.052, -.028], [.045, .052, .028])
    np.savez_compressed(out / "face-fit-field.npz", offsets=field.astype(np.float32))

    size = 768
    coordinate = np.linspace(0, 1, size)
    x, y = np.meshgrid(coordinate, coordinate)
    sample = np.column_stack([x.ravel(), y.ravel()])
    albedo = RBFInterpolator(original[:468, :2], target[:468, :2], neighbors=36,
                            smoothing=.000009, kernel="thin_plate_spline")
    photo = (albedo(sample) * [width - 1, height - 1]).T[::-1]
    paint = np.stack([map_coordinates(pixels[:, :, c], photo, order=1, mode="nearest")
                      for c in range(3)], axis=-1).reshape(size, size, 3)
    soft_fill = gaussian_filter(pixels @ np.array([.2126, .7152, .0722]), height * .038)
    shadow = map_coordinates(soft_fill, photo, order=1, mode="nearest").reshape(size, size)
    paint += (.680 - shadow)[:, :, None] * [.94, .88, .78]

    mask = smooth(.005, .085, face_edges(original, size)) * smooth(.260, .378, y)
    for inner, outer, top, bottom in EYE_CORNERS:
        corners = original[[inner, outer], :2]
        center = corners.mean(axis=0)
        half_w = abs(corners[0, 0] - corners[1, 0]) * .5
        half_h = abs(original[bottom, 1] - original[top, 1]) * .51
        hole = np.sqrt(((x - center[0]) / half_w) ** 2 +
                       ((y - center[1] + .001) / half_h) ** 2)
        mask *= smooth(.64, 1.02, hole)
    # Only the original head's normal-color skin occupies the atlas border.
    skin = np.array([.82, .63, .53])
    colors = skin + (np.clip(paint, 0, 1) - skin) * mask[:, :, None]
    Image.fromarray((colors * 255 + .5).astype(np.uint8)).save(out / "face-albedo.png")
    report = {
        "landmarks_per_image": len(original),
        "geometry_adjustment": "bounded x/y displacement and soft inferred depth",
        "alignment_scale": round(ratio, 4),
        "landmark_displacement_median_mm": round(335 * np.median(np.linalg.norm(delta, axis=1)), 2),
        "baseline_orthographic_width_m": .335,
    }
    (out / "face-fit.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report))


if __name__ == "__main__":
    build(*map(Path, sys.argv[1:]))
