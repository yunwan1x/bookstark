#!/usr/bin/env python3
"""Build the BookStark Handwrite Studio (100% Offline) tool package."""
import argparse
import json
from pathlib import Path
import shutil
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]

MAX_ZIP_BYTES = 64 * 1024 * 1024
MAX_UNPACKED_BYTES = 256 * 1024 * 1024
MAX_FILES = 256


def build(output: Path) -> Path:
    output.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((HERE / "web/tool.json").read_text(encoding="utf-8"))
    archive = output / f"bookstark-handwrite-{manifest['version']}.zip"

    with tempfile.TemporaryDirectory(prefix="handwrite-build-", dir=output) as stage:
        dist = Path(stage) / "package"
        shutil.copytree(HERE / "web", dist)

        # Bundle 13 SIL OFL fonts + license texts
        shutil.copytree(HERE / "vendor/fonts", dist / "fonts")
        shutil.copy2(HERE / "vendor/LICENSE-handwrite.txt", dist / "LICENSE-handwrite.txt")

        # Bundle offline pdf.js text extraction runtime + Apache-2.0 license
        shutil.copytree(HERE / "vendor/pdfjs", dist / "pdfjs")

        # Bundle opentype.js pure-JS TTF compiler + MIT license
        shutil.copytree(HERE / "vendor/opentype", dist / "opentype")

        files = sorted(item for item in dist.rglob("*") if item.is_file())
        unpacked_bytes = sum(f.stat().st_size for f in files)
        if len(files) > MAX_FILES:
            raise RuntimeError(f"Package exceeds {MAX_FILES} files: {len(files)}")
        if unpacked_bytes > MAX_UNPACKED_BYTES:
            raise RuntimeError(f"Unpacked size exceeds limit: {unpacked_bytes}")

        with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
            for item in files:
                zf.write(item, item.relative_to(dist).as_posix())

        zip_bytes = archive.stat().st_size
        if zip_bytes > MAX_ZIP_BYTES:
            raise RuntimeError(f"ZIP exceeds {MAX_ZIP_BYTES} bytes: {zip_bytes}")

        previous = output / "package"
        if previous.exists():
            shutil.rmtree(previous)
        shutil.move(str(dist), previous)

    print(
        f"Built {archive} | files={len(files)} | "
        f"unpacked={unpacked_bytes / (1024 * 1024):.2f} MiB | "
        f"zip={zip_bytes / (1024 * 1024):.2f} MiB"
    )
    return archive


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--output",
        type=Path,
        default=ROOT.parent / "artifacts/handwrite",
    )
    build(parser.parse_args().output.resolve())
