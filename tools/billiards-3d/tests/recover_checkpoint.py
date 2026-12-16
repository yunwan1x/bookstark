"""Verify the 2026-12-16 Git checkpoints and extract distinct source triples.

Run in a repo containing the exact commits. No fetch or checkout. The destination
must not exist. This does not restore dependencies or create a release package.
"""
import argparse
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
MAIN = "1731de2ab1a75090d8a6b032ccd79d5aeecf99d0"
BACKUP = "6ee0ac4a5691cfcad797027d00472433505571ca"
BASE = "45069ed6764d77fe65f013f6856a1d84d540625e"
DOCS = "docs/checkpoints/2026-12-16/"
WEB = "tools/billiards-3d/web/"
FILES = ("app.js", "index.html", "styles.css")
BRIDGE, SIX, MUTE = "source-bridge", "first-native-six", "standalone-mute"


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def require(ok, context):
    if not ok:
        raise ValueError(context)


def verify(data, expected, context):
    actual = hashlib.sha256(data).hexdigest()
    require(actual == expected, f"{context}: expected {expected}, got {actual}")
    data.decode("utf-8", "strict")
    require(b"\r" not in data, f"{context}: expected LF")
    return actual


def checked_patch(name, source, record):
    path = record["file"]
    diff = git("show", BACKUP + ":" + DOCS + path)
    verify(source, record["base_sha256"], f"{path} input")
    verify(diff, record["patch_sha256"], path)
    require(diff.startswith(f"--- a/{name}\n+++ b/{name}\n".encode()), path)
    with tempfile.TemporaryDirectory() as scratch:
        target = Path(scratch) / name
        target.write_bytes(source)
        for options in (["--check"], [], ["--reverse", "--check"], ["--reverse"]):
            subprocess.run(["git", "apply", "--whitespace=nowarn", *options, "-"],
                           input=diff, cwd=scratch, check=True)
            if not options:
                candidate = target.read_bytes()
                verify(candidate, record["candidate_sha256"], f"{path} result")
        require(target.read_bytes() == source, f"{path}: reverse mismatch")
    return candidate


def recover(out):
    if out.exists():
        raise FileExistsError(out)
    require(git("rev-parse", BACKUP + "^").decode().strip() == MAIN, "backup parent")
    git("merge-base", "--is-ancestor", BASE, MAIN)
    manifest = json.loads(git("show", BACKUP + ":" + DOCS + "checksums.json"))
    require(manifest["billiards_reference_commit"] == BASE, "base commit")
    records = {item["file"]: item for item in manifest["billiards"]}
    require(len(records) == len(manifest["billiards"]) == 7, "unexpected patch list")
    snapshots = {}
    for stage, names in ((BRIDGE, FILES), (SIX, FILES), (MUTE, ("app.js",))):
        src = ({name: git("show", BASE + ":" + WEB + name) for name in FILES}
               if stage == BRIDGE else snapshots[BRIDGE])
        result = dict(src)
        for name in names:
            key = f"billiards/{stage}/{name}.patch"
            result[name] = checked_patch(name, src[name], records[key])
        snapshots[stage] = result
    out.mkdir()
    for stage, snapshot in snapshots.items():
        subdir = out / stage
        subdir.mkdir()
        for name, data in snapshot.items():
            with (subdir / name).open("xb") as file:
                file.write(data)
            match = data == git("show", MAIN + ":" + WEB + name)
            print(stage, name, hashlib.sha256(data).hexdigest(), "matches-main:", match)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path, help="New directory for verified files only")
    recover(parser.parse_args().out)
