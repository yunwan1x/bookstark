#!/usr/bin/env python3
"""Build the BookStark AI Super-Resolution Studio (100% Offline ONNX + WebGPU/WASM) tool package."""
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

ORT_FILES = [
    "ort.webgpu.min.mjs",
    "ort-wasm-simd-threaded.jsep.mjs",
    "ort-wasm-simd-threaded.jsep.wasm",
]

MODEL_FILES = [
    "realesr-general-x4v3.onnx",
    "realesr-animevideov3.onnx",
    "swin2sr-lightweight-x2.onnx",
]


def build(output: Path) -> Path:
    output.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((HERE / "web/tool.json").read_text(encoding="utf-8"))
    archive = output / f"bookstark-ai-upscaler-{manifest['version']}.zip"

    with tempfile.TemporaryDirectory(prefix="ai-upscaler-build-", dir=output) as stage:
        dist = Path(stage) / "package"
        shutil.copytree(HERE / "web", dist)

        for src, name in SHARED.items():
            shutil.copy2(ROOT / src, dist / name)

        css = (ROOT / "static/css/font-awesome.min.css").read_text(encoding="utf-8")
        css = re.sub(r',url\(\.\./webfonts/[^)]+\.ttf\) format\("truetype"\)', "", css)
        (dist / "font-awesome.css").write_text(
            css.replace("../webfonts/", "./"), encoding="utf-8"
        )

        ort_dst = dist / "ort"
        ort_dst.mkdir(parents=True, exist_ok=True)
        for fn in ORT_FILES:
            shutil.copy2(HERE / "vendor/ort" / fn, ort_dst / fn)

        models_dst = dist / "models"
        models_dst.mkdir(parents=True, exist_ok=True)
        for fn in MODEL_FILES:
            shutil.copy2(HERE / "vendor/models" / fn, models_dst / fn)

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
        default=ROOT.parent / "artifacts/ai-upscaler",
    )
    print(build(parser.parse_args().output.resolve()))
