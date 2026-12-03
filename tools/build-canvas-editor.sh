#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMMIT=1f9f3e62b2d0e39cd5babbab120cf507da3683cf
WORK="$(mktemp -d "${TMPDIR:-/tmp}/bookstark-canvas-editor.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

curl -fsSL "https://codeload.github.com/Hufe921/canvas-editor/tar.gz/$COMMIT" |
  tar -xzf - --strip-components=1 -C "$WORK"
(
  cd "$WORK"
  pnpm install --frozen-lockfile --ignore-scripts
  pnpm exec vite build --mode lib --minify false --sourcemap false
)
cp "$WORK/dist/canvas-editor.umd.cjs" "$ROOT/static/js/canvas-editor/canvas-editor.umd.js"
