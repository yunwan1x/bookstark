#!/usr/bin/env python3
"""Compile and package the offline BookStark 2D Xiangqi tool."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
ENGINE = HERE / "engine"
WEB = HERE / "web"
PLATFORM = "wasm32-unknown-unknown"


def build(output: Path) -> Path:
    manifest = json.loads((WEB / "tool.json").read_text(encoding="utf-8"))
    output.mkdir(parents=True, exist_ok=True)
    archive = output / f"bookstark-xiangqi-3d-{manifest['version']}.zip"
    subprocess.run(
        ["cargo", "build", "--locked", "--release", "--target", PLATFORM],
        cwd=ENGINE,
        check=True,
    )
    engine = ENGINE / "target" / PLATFORM / "release" / "xiangqi_engine.wasm"
    with tempfile.TemporaryDirectory(prefix="xiangqi-build-", dir=output) as tmp:
        staged = Path(tmp) / archive.name
        with zipfile.ZipFile(staged, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as bundle:
            for file in sorted(WEB.rglob("*")):
                if file.is_file():
                    bundle.write(file, file.relative_to(WEB).as_posix())
            bundle.write(engine, "xiangqi.wasm")
        staged.replace(archive)
    return archive


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=HERE.parents[2] / "artifacts/xiangqi-3d")
    print(build(parser.parse_args().output.resolve()))
