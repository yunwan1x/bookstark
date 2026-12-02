#!/usr/bin/env python3
"""Build the BookStark Cloud Drive (Serverless Multi-Cloud Aggregator) tool package."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
RUST_DIR = HERE / "rust-wasm"

SHARED = {
    "static/webfonts/fa-solid-900.woff2": "fa-solid-900.woff2",
    "static/webfonts/font-awesome-license.txt": "LICENSE-font-awesome.txt",
}


def strip_wasm_custom_sections(wasm_path: Path, drop_names) -> None:
    data = wasm_path.read_bytes()
    out = bytearray(data[:8])
    i = 8
    n = len(data)
    while i < n:
        sec_start = i
        sid = data[i]
        i += 1
        sz, shift = 0, 0
        while True:
            b = data[i]
            i += 1
            sz |= (b & 0x7F) << shift
            if not (b & 0x80):
                break
            shift += 7
        payload_start = i
        sec_end = payload_start + sz
        drop = False
        if sid == 0:
            j = payload_start
            nlen, shift = 0, 0
            while True:
                b = data[j]
                j += 1
                nlen |= (b & 0x7F) << shift
                if not (b & 0x80):
                    break
                shift += 7
            name = data[j : j + nlen]
            if name in drop_names:
                drop = True
        if not drop:
            out.extend(data[sec_start:sec_end])
        i = sec_end
    wasm_path.write_bytes(out)


def find_wasm_bindgen_130() -> str:
    for cand in [
        Path("/root/.local/wb130/bin/wasm-bindgen"),
        Path(shutil.which("wasm-bindgen") or ""),
    ]:
        if cand.is_file():
            out = subprocess.check_output([str(cand), "--version"], text=True).strip()
            if "0.2.130" in out:
                return str(cand)
    return shutil.which("wasm-bindgen") or "wasm-bindgen"


def build(output: Path) -> Path:
    output.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((HERE / "web/tool.json").read_text(encoding="utf-8"))
    archive = output / f"bookstark-cloud-drive-{manifest['version']}.zip"

    rust_env = dict(os.environ, RUSTFLAGS='--cfg getrandom_backend="wasm_js"')
    subprocess.run(
        ["cargo", "build", "--target", "wasm32-unknown-unknown", "--release"],
        cwd=RUST_DIR,
        env=rust_env,
        check=True,
    )
    wasm_raw = RUST_DIR / "target/wasm32-unknown-unknown/release/bookstark_cloud_drive_wasm.wasm"

    with tempfile.TemporaryDirectory(prefix="cloud-drive-build-", dir=output) as stage:
        dist = Path(stage) / "package"
        shutil.copytree(HERE / "web", dist)

        for src, name in SHARED.items():
            shutil.copy2(ROOT / src, dist / name)

        css = (ROOT / "static/css/font-awesome.min.css").read_text(encoding="utf-8")
        (dist / "font-awesome.css").write_text(
            css.replace("../webfonts/", "./"), encoding="utf-8"
        )

        subprocess.run(
            [
                find_wasm_bindgen_130(),
                "--target", "no-modules",
                "--no-typescript",
                "--out-dir", str(dist),
                "--out-name", "cloud_wasm",
                str(wasm_raw),
            ],
            check=True,
        )

        bg_wasm = dist / "cloud_wasm_bg.wasm"
        strip_wasm_custom_sections(bg_wasm, {b"name", b"producers"})
        wasm_opt = shutil.which("wasm-opt")
        if wasm_opt:
            subprocess.run([wasm_opt, "-Oz", "-o", str(bg_wasm), str(bg_wasm)], check=True)

        with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
            for item in sorted(dist.iterdir()):
                if item.is_file():
                    zf.write(item, item.name)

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
        default=ROOT.parent / "artifacts/cloud-drive",
    )
    print(build(parser.parse_args().output.resolve()))
