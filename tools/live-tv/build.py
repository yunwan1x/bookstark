#!/usr/bin/env python3
import argparse
import json
import os
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WEB_DIR = ROOT / "web"


def main():
    parser = argparse.ArgumentParser(description="Package BookStark Live TV tool")
    parser.add_argument(
        "--output",
        default=str(ROOT.parent.parent.parent / "artifacts" / "live-tv"),
        help="Output directory for the zip archive",
    )
    args = parser.parse_args()

    tool_meta = json.loads((WEB_DIR / "tool.json").read_text(encoding="utf-8"))
    version = tool_meta["version"]
    out_dir = Path(args.output)
    out_dir.mkdir(parents=True, exist_ok=True)
    zip_path = out_dir / f"bookstark-live-tv-{version}.zip"

    files = sorted(p for p in WEB_DIR.rglob("*") if p.is_file() and not p.name.startswith("."))
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for fp in files:
            arcname = fp.relative_to(WEB_DIR).as_posix()
            zf.write(fp, arcname)

    print(zip_path)


if __name__ == "__main__":
    main()
