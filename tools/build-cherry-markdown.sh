#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION=0.11.14
WORK="$(mktemp -d "${TMPDIR:-/tmp}/bookstark-cherry.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

npm pack --ignore-scripts --silent --pack-destination "$WORK" "cherry-markdown@$VERSION"
tar -xzf "$WORK/cherry-markdown-$VERSION.tgz" -C "$WORK" \
  package/dist/cherry-markdown.js package/dist/cherry-markdown.css package/dist/fonts

python3 - "$WORK/package/dist" "$ROOT/static" <<'PY'
from pathlib import Path
import re
import shutil
import sys

source, static = map(Path, sys.argv[1:])
js = (source / "cherry-markdown.js").read_text(encoding="utf-8")
js = re.sub(r"\n//# sourceMappingURL=[^\n]+\s*\Z", "\n", js)
(static / "js/cherry-markdown.js").write_text(js, encoding="utf-8")

css = (source / "cherry-markdown.css").read_text(encoding="utf-8")
css = re.sub(r'url\("\./fonts/ch-icon\.eot\?#iefix"\) format\("eot"\),\s*', "", css)
css = re.sub(r',\s*url\("\./fonts/ch-icon\.svg#ch-icon"\) format\("svg"\)', "", css)
(static / "css/cherry-markdown.css").write_text(css, encoding="utf-8")
for extension in ("woff2", "woff", "ttf"):
    font = f"ch-icon.{extension}"
    shutil.copyfile(source / "fonts" / font, static / "css/fonts" / font)
PY
