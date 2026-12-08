#!/usr/bin/env python3
"""Build the pure-Rust 6-protocol cloud-drive browser package."""
import argparse
import gzip
import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

try:
    import zstandard as zstd
except ImportError:
    zstd = None

HERE = Path(__file__).resolve().parent
ENGINE_RS = HERE / "engine-rs"
CARGO = os.environ.get("BOOKSTARK_CARGO", "cargo")
WASM_BINDGEN = os.environ.get("BOOKSTARK_WASM_BINDGEN", "wasm-bindgen")


def build(output: Path) -> Path:
    output.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((HERE / "web/tool.json").read_text())
    archive = output / f"bookstark-cloud-drive-rclone-{manifest['version']}.zip"

    subprocess.run(
        [CARGO, "build", "--target", "wasm32-unknown-unknown", "--release"],
        cwd=ENGINE_RS,
        check=True,
    )
    wasm_path = ENGINE_RS / "target/wasm32-unknown-unknown/release/cloud_drive_engine.wasm"

    with TemporaryDirectory(prefix="cloud-drive-rs-") as scratch:
        builddir = Path(scratch)
        bundle = builddir / "bundle"
        shutil.copytree(HERE / "web", bundle)

        bindgen_out = builddir / "bindgen"
        bindgen_out.mkdir()
        subprocess.run(
            [
                WASM_BINDGEN,
                "--target", "no-modules",
                "--no-typescript",
                "--out-dir", str(bindgen_out),
                "--out-name", "engine",
                str(wasm_path),
            ],
            check=True,
        )

        shutil.copyfile(bindgen_out / "engine.js", bundle / "engine.js")
        wasm_raw = (bindgen_out / "engine_bg.wasm").read_bytes()

        if zstd is not None and (bundle / "fzstd.js").exists():
            compressor = zstd.ZstdCompressor(level=19, write_content_size=True)
            (bundle / "engine.wasm.zst").write_bytes(compressor.compress(wasm_raw))
        else:
            with (bundle / "engine.wasm.gz").open("wb") as compressed:
                with gzip.GzipFile(filename="", mode="wb", fileobj=compressed, mtime=0) as stream:
                    stream.write(wasm_raw)

        roots = Path(os.environ.get("BOOKSTARK_RCLONE_CA_BUNDLE", "/etc/ssl/certs/ca-certificates.crt"))
        shutil.copyfile(roots, bundle / "roots.pem")

        with ZipFile(archive, "w", ZIP_DEFLATED) as zipfile:
            for item in sorted(bundle.iterdir()):
                method = ZIP_STORED if item.suffix in (".zst", ".gz") else ZIP_DEFLATED
                zipfile.write(item, item.name, compress_type=method)

    return archive


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    print(build(parser.parse_args().output.resolve()))
