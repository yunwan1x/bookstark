#!/usr/bin/env python3
"""Build the BookStark Remote Desktop (RDP IronRDP WASM + VNC noVNC) tool package."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]

SHARED = {
    "static/webfonts/fa-solid-900.woff2": "fa-solid-900.woff2",
    "static/webfonts/fa-brands-400.woff2": "fa-brands-400.woff2",
    "static/webfonts/fa-regular-400.woff2": "fa-regular-400.woff2",
    "static/webfonts/font-awesome-license.txt": "LICENSE-font-awesome.txt",
}


def build_rdp_wasm(dist: Path) -> None:
    crate_dir = HERE / "rdp-wasm"
    env = dict(os.environ)
    env["RUSTFLAGS"] = '--cfg getrandom_backend="wasm_js"'
    subprocess.run(
        [
            "cargo",
            "build",
            "--release",
            "--target",
            "wasm32-unknown-unknown",
        ],
        cwd=crate_dir,
        env=env,
        check=True,
    )
    wasm_path = (
        crate_dir
        / "target/wasm32-unknown-unknown/release/bookstark_rdp_wasm.wasm"
    )
    subprocess.run(
        [
            "wasm-bindgen",
            "--target",
            "no-modules",
            "--out-name",
            "rdp_wasm",
            "--out-dir",
            str(dist),
            str(wasm_path),
        ],
        cwd=crate_dir,
        check=True,
    )
    # Remove unused TypeScript definitions from the runtime bundle
    for extra in ("rdp_wasm.d.ts", "rdp_wasm_bg.wasm.d.ts"):
        p = dist / extra
        if p.exists():
            p.unlink()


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


def build_ssh_wasm(dist: Path) -> None:
    crate_dir = HERE.parent / "ssh-terminal/rust-wasm"
    env = dict(os.environ)
    env["RUSTFLAGS"] = '--cfg getrandom_backend="wasm_js"'
    subprocess.run(
        [
            "cargo",
            "build",
            "--release",
            "--target",
            "wasm32-unknown-unknown",
        ],
        cwd=crate_dir,
        env=env,
        check=True,
    )
    wasm_path = (
        crate_dir
        / "target/wasm32-unknown-unknown/release/bookstark_ssh_wasm.wasm"
    )
    subprocess.run(
        [
            find_wasm_bindgen_130(),
            "--target",
            "no-modules",
            "--no-typescript",
            "--out-name",
            "ssh_wasm",
            "--out-dir",
            str(dist),
            str(wasm_path),
        ],
        cwd=crate_dir,
        check=True,
    )
    bg_wasm = dist / "ssh_wasm_bg.wasm"
    strip_wasm_custom_sections(bg_wasm, {b"name", b"producers"})
    wasm_opt = shutil.which("wasm-opt")
    if wasm_opt:
        subprocess.run([wasm_opt, "-Oz", "-o", str(bg_wasm), str(bg_wasm)], check=True)


def build(output: Path) -> Path:
    output.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((HERE / "web/tool.json").read_text(encoding="utf-8"))
    archive = output / f"bookstark-remote-desktop-{manifest['version']}.zip"

    with tempfile.TemporaryDirectory(prefix="rdp-build-", dir=output) as stage:
        dist = Path(stage) / "package"
        shutil.copytree(HERE / "web", dist)

        for src, name in SHARED.items():
            shutil.copy2(ROOT / src, dist / name)

        css = "\n".join(
            (ROOT / "static/css" / name).read_text(encoding="utf-8")
            for name in ("font-awesome.min.css", "font-awesome-brands.min.css")
        ).replace("../webfonts/", "./")
        # The package serves WOFF2. Remove fallback URLs the runtime would prefetch.
        css = re.sub(r',url\([^)]*\.ttf\) format\("truetype"\)', "", css)
        for font in re.findall(r"url\(\./([^)]*)\)", css):
            if not (dist / font).is_file():
                raise FileNotFoundError(f"Font Awesome references missing asset: {font}")
        (dist / "font-awesome.css").write_text(css, encoding="utf-8")

        build_rdp_wasm(dist)
        build_ssh_wasm(dist)

        with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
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
        default=ROOT.parent / "artifacts/remote-desktop",
    )
    print(build(parser.parse_args().output.resolve()))
