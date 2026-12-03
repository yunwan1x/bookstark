#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMMIT=fb53ec7deb28cb7fe20f2db0428087e929a2952d # v5.15.1
WORK="$(mktemp -d "${TMPDIR:-/tmp}/bookstark-mind-elixir.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

curl -fsSL "https://codeload.github.com/SSShooter/mind-elixir-core/tar.gz/$COMMIT" |
  tar -xzf - --strip-components=1 -C "$WORK"
(
  cd "$WORK"
  python3 - <<'PY'
from pathlib import Path

path = Path("build.js")
build = path.read_text(encoding="utf-8")
anchor = "      emptyOutDir: i === 0,"
if build.count(anchor) != 1:
    raise SystemExit("Mind Elixir build script has changed")
path.write_text(build.replace(anchor, "      minify: false,\n" + anchor), encoding="utf-8")
PY
  pnpm install --frozen-lockfile --ignore-scripts
  node build.js
)
cp "$WORK/dist/MindElixir.iife.js" "$ROOT/static/js/mind-elixir/mind-elixir.umd.js"
cp "$WORK/dist/MindElixir.css" "$ROOT/static/js/mind-elixir/mind-elixir.css"
