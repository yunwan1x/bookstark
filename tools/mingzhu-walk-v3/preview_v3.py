#!/usr/bin/env python3
"""Local incremental preview. Seed once with build_v3.py --no-zip, then reload /."""
import argparse
from functools import lru_cache
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import mimetypes
from pathlib import Path
import re
import subprocess
import tempfile
import threading
from time import perf_counter
from urllib.parse import urlsplit

from PIL import Image

import build_v3 as build
from scripts.sources import FILES, fragments

ROOT, SOURCE, RELEASE = build.ROOT, build.SOURCE, build.RELEASE
CACHE = ROOT / ".preview-v3"
RECEIPT = CACHE / "receipt.json"
SCRIPTS = CACHE / "scripts.json"
SEED = "Run python3 build_v3.py --no-zip and restart the preview."
INTERFACE = fragments("ui/index.html.in") | {"base.css", "interface.css", "view-guide.css"}
GAME = fragments("core/game.js.in")
GAMEPLAY = fragments("gameplay/gameplay.js.in")
TV = {"living-controls.css", "living-controls.js"}
REF = re.compile(r"""['"\x60]((?:\.{1,2}/|assets/)[\w./-]+\.(?:m?js|webp|json|bin|glb|wasm))['"\x60]""")


def require(ok, message):
    if not ok:
        raise ValueError(f"{message}. {SEED}")


@lru_cache(maxsize=4096)
def checksum(path, stamp):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def sha(path):
    s = path.stat()
    return checksum(path, (s.st_dev, s.st_ino, s.st_mtime_ns, s.st_ctime_ns, s.st_size))


def files(root):
    return {p.relative_to(root).as_posix(): sha(p) for p in root.rglob("*")
            if p.is_file() and "__pycache__" not in p.parts}


def fingerprints():
    data = {p.name: sha(p) for p in ROOT.glob("*.py")}
    for folder in ("scripts", "src", "prebuilt", "infill", "base", "../live-tv/web",
                   "../radio/web", "../../static/vendor/three"):
        data.update({folder+"/"+k: v for k, v in files(ROOT/folder).items()})
    for p in (ROOT/"qa-auto").glob("*.json"):
        if p.name in {"building-survey.json", "retail-survey.json", "campus.json", "stations.json", "shop-views.json"}:
            data["qa-auto/"+p.name] = sha(p)
    return data


def refs(path):
    return sorted(set(REF.findall(path.read_text())))


def world_inputs():
    # These Node programs bake JS data into the map and building profiles.
    pending = [ROOT/"infill"/name for name in ("traffic-controls.mjs", "retail-profiles.mjs")]
    seen = {FILES["building-life.js"]}
    while pending:
        path = pending.pop()
        if path not in seen:
            seen.add(path)
            pending.extend((path.parent/ref).resolve() for ref in refs(path)
                           if ref.endswith((".mjs", ".js")) and (path.parent/ref).is_file())
    return sorted(p.name for p in seen if p in FILES.values())


def bun_version():
    return subprocess.check_output(["bun", "--version"], text=True).strip()


def save_cache(inputs, loose, embedded_inputs):
    require(inputs == fingerprints(), "Inputs changed during preparation")
    release = files(RELEASE)
    world = json.loads((RELEASE/"assets/district.json").read_text())
    require("assets/"+world["pathFile"] in release and "scenes.js" in release and len(release) <= 256,
            "Incomplete prepared world or unexpected release files")
    CACHE.mkdir(exist_ok=True)
    # Keep the pre-merge stage out of release/. Write the receipt last.
    with tempfile.TemporaryDirectory(dir=CACHE) as name:
        tmp = Path(name)
        scripts = tmp / SCRIPTS.name
        scripts.write_text(json.dumps({k: v.decode() for k, v in loose.items()}, ensure_ascii=False))
        data = dict(version=build.VERSION, bun=bun_version(), inputs=inputs, release=release,
                    scripts=sha(scripts), embedded=embedded_inputs, frozen=world_inputs(),
                    refs={p.name: refs(p) for p in FILES.values()})
        (tmp / RECEIPT.name).write_text(json.dumps(data, sort_keys=True))
        scripts.replace(SCRIPTS)
        (tmp / RECEIPT.name).replace(RECEIPT)
    print(f"World ready ({build.VERSION}); run python3 preview_v3.py and reload / after edits.")


def texture(data):
    with Image.open(io.BytesIO(data)) as image:
        require(image.format == "WEBP" and not image.is_animated, "Expected static WebP")
        image.load()
        return image.size, image.mode


class Preview:
    def __init__(self):
        require(RECEIPT.is_file() and SCRIPTS.is_file(), "No prepared world")
        self.seed = json.loads(RECEIPT.read_text())
        self.receipt = sha(RECEIPT)
        require(self.seed["version"] == build.VERSION and self.seed["bun"] == bun_version(),
                "Build version or Bun changed")
        self.release = self.seed["release"]
        self.inputs = self.seed["inputs"]
        self.validate()
        self.loose = {k: v.encode() for k, v in json.loads(SCRIPTS.read_text()).items()}
        self.original_loose = self.loose
        self.overlay = {}
        self.problem = None
        self.lock = threading.Lock()

    def validate(self):
        require(sha(RECEIPT) == self.receipt and sha(SCRIPTS) == self.seed["scripts"]
                and files(RELEASE) == self.release, "Prepared world changed")

    def compile(self, dirty, work):
        from scripts.pack_tv import pack_tv
        updates = {}
        modules = set()
        for path in dirty:
            name = path[4:] if path.startswith("src/assets/") else Path(path).name
            require(path.startswith("src/") and name not in self.seed["frozen"], "World input changed: "+path)
            if name.startswith("assets/"):
                require(name.endswith(".webp") and self.release.get(name) == self.seed["inputs"][path],
                        "Not a directly copied texture: "+name)
                updates[name] = (ROOT/path).read_bytes()
                require(texture(updates[name]) == texture((RELEASE/name).read_bytes()), "Texture layout changed")
                continue
            require(FILES.get(name) == ROOT/path and name in self.seed["refs"] and refs(ROOT/path) == self.seed["refs"][name],
                    "Source references changed: "+name)
            if name in GAME | INTERFACE | TV | GAMEPLAY | {"audio.js"}:
                continue
            owners = {k for k, deps in self.seed["embedded"].items() if name in deps}
            if name in self.loose:
                owners.add(name)
            require(name.endswith(".js") and owners, "Unregistered preview input: "+name)
            modules.update(owners)

        names = {Path(p).name for p in dirty}
        if names & INTERFACE:
            build.build_interface()
        if names & TV:
            pack_tv(work)
        if names & GAME:
            (work/"assets").mkdir()
            build.build_game()
        if "audio.js" in names:
            build.build_audio()
        if names & GAMEPLAY:
            build.build_gameplay()
        if modules:
            build.compile_scripts(only=modules)
        outputs = {p.relative_to(work).as_posix(): p.read_bytes() for p in work.rglob("*") if p.is_file()}
        scripts = {k: v for k, v in outputs.items() if k.endswith(".js")}
        require(modules <= scripts.keys() <= self.loose.keys(), "Script registry mismatch")
        loose = {**self.loose, **scripts}
        # A merged script is never an HTTP endpoint. Rerun the real selection
        # and minifier when edited, including all previously applied changes.
        if "game.js" in scripts or scripts.keys() - self.release.keys() or any(
                REF.findall(v.decode()) != REF.findall(self.loose[k].decode()) for k, v in scripts.items()):
            for k, v in loose.items():
                (work/k).write_bytes(v)
            build.bundle_scenes()
            merged = {p.name: p for p in work.glob("*.js")}
            require(merged.keys() == {k for k in self.release if k.endswith(".js")}, "Bundle graph changed")
            outputs = {k: v for k, v in outputs.items() if k not in scripts}
            outputs.update({k: merged[k].read_bytes() for k in (scripts.keys() & merged.keys()) | {"scenes.js","game.js"}})
        updates.update(outputs)
        require(updates.keys() <= self.release.keys(), "New asset or script in preview")
        return loose, updates

    def refresh(self):
        start = perf_counter()
        self.validate()
        inputs = fingerprints()
        require(inputs.keys() == self.inputs.keys(), "Build inputs added or removed")
        dirty = {k for k in inputs if inputs[k] != self.inputs[k]}
        # A single-entry Bun rebuild may choose different minifier symbols.
        # On a full undo, serve the original bytes and drop any preview chunks.
        if dirty and inputs == self.seed["inputs"]:
            self.loose = self.original_loose
            self.inputs = inputs
            self.overlay.clear()
            return []
        if dirty:
            with tempfile.TemporaryDirectory() as temp:
                try:
                    build.RELEASE = Path(temp)
                    loose, updates = self.compile(dirty, build.RELEASE)
                finally:
                    build.RELEASE = RELEASE
            require(inputs == fingerprints(), "Inputs changed during refresh")
            self.validate()
            for k, v in updates.items():
                if hashlib.sha256(v).hexdigest() == self.release[k]:
                    self.overlay.pop(k, None)
                else:
                    self.overlay[k] = v
            self.loose, self.inputs = loose, inputs
            print(f"{(perf_counter()-start)*1000:.0f} ms: {sorted(dirty)} -> {sorted(updates)}", flush=True)
        return sorted(self.overlay)


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        preview = self.server.preview
        name = urlsplit(self.path).path.lstrip("/") or "index.html"
        if name not in preview.release:
            return self.send_error(404)
        with preview.lock:
            try:
                if name == "index.html":
                    preview.refresh()
                    preview.problem = None
                elif preview.problem:
                    raise ValueError(preview.problem)
                body = preview.overlay.get(name)
                if body is None:
                    require(sha(RELEASE/name) == preview.release[name], "Release file changed")
                    body = (RELEASE/name).read_bytes()
                code, mime = 200, mimetypes.guess_type(name)[0] or "application/octet-stream"
            except (OSError, ValueError, subprocess.SubprocessError) as error:
                preview.problem = str(error)
                code, mime, body = 409, "text/plain; charset=utf-8", preview.problem.encode()
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8008)
    parser.add_argument("--check", action="store_true", help="Validate and compile changes once, without serving")
    args = parser.parse_args()
    try:
        preview = Preview()
        print("Active overrides:", preview.refresh())
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        parser.error(str(error))
    if not args.check:
        with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as http:
            http.preview = preview
            print(f"Preview {build.VERSION}: http://127.0.0.1:{http.server_port}/", flush=True)
            try:
                http.serve_forever()
            except KeyboardInterrupt:
                pass


if __name__ == "__main__":
    main()
