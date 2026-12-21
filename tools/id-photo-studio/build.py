#!/usr/bin/env python3
"""Build the BookStark ID Photo & Print Layout Studio (100% Offline) tool package."""
import argparse
import re
import json
from pathlib import Path
import shutil
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]

SHARED = {
    "static/webfonts/fa-regular-400.woff2": "fa-regular-400.woff2",
    "static/webfonts/fa-solid-900.woff2": "fa-solid-900.woff2",
    "static/webfonts/font-awesome-license.txt": "LICENSE-font-awesome.txt",
}

MEDIAPIPE_FILES = [
    "vision_bundle.mjs",
    "vision_wasm_internal.js",
    "vision_wasm_internal.wasm",
    "selfie_segmenter.tflite",
    "blaze_face_short_range.tflite",
]


def build(output: Path) -> Path:
    output.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((HERE / "web/tool.json").read_text(encoding="utf-8"))
    archive = output / f"bookstark-id-photo-studio-{manifest['version']}.zip"

    with tempfile.TemporaryDirectory(prefix="id-photo-build-", dir=output) as stage:
        dist = Path(stage) / "package"
        shutil.copytree(HERE / "web", dist)

        for src, name in SHARED.items():
            shutil.copy2(ROOT / src, dist / name)

        css = (ROOT / "static/css/font-awesome.min.css").read_text(encoding="utf-8")
        css = re.sub(r',url\(\.\./webfonts/[^)]+\.ttf\) format\("truetype"\)', "", css)
        (dist / "font-awesome.css").write_text(
            css.replace("../webfonts/", "./"), encoding="utf-8"
        )

        # Reuse the pinned ONNX Runtime distribution. Weights are opt-in and
        # remain outside the archive and application source tree.
        ort_src = HERE.parent / "ai-upscaler/vendor/ort"
        (dist / "ort").mkdir()
        for fn in ("ort.webgpu.min.mjs", "ort-wasm-simd-threaded.jsep.mjs",
                   "ort-wasm-simd-threaded.jsep.wasm"):
            shutil.copy2(ort_src / fn, dist / "ort" / fn)
        shutil.copy2(HERE / "vendor/LICENSE-onnxruntime.txt", dist)

        mp_dst = dist / "mediapipe"
        mp_dst.mkdir(parents=True, exist_ok=True)
        mp_src = HERE / "vendor/mediapipe"
        for fn in MEDIAPIPE_FILES:
            shutil.copy2(mp_src / fn, mp_dst / fn)

        with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
            for item in sorted(dist.rglob("*")):
                if item.is_file():
                    zf.write(item, item.relative_to(dist).as_posix())

        previous = output / "package"
        if previous.exists():
            shutil.rmtree(previous)
        shutil.move(str(dist), previous)

    return archive


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--output",
        type=Path,
        default=ROOT.parent / "artifacts/id-photo-studio",
    )
    print(build(parser.parse_args().output.resolve()))
