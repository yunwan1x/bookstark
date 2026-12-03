#!/usr/bin/env python3
"""Build the standalone preview and optionally the BookStark tool package."""

import argparse
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


SOURCE = Path(__file__).resolve().parent


def build(destination: Path) -> None:
    source = SOURCE
    html = (source / "index.html").read_text(encoding="utf-8")
    css = (source / "flow.css").read_text(encoding="utf-8")
    script = (source / "flow.js").read_text(encoding="utf-8")
    for marker, replacement in (
        ('<link rel="stylesheet" href="./flow.css">', f"<style>\n{css}</style>"),
        ('<script src="./flow.js"></script>', f"<script>\n{script}</script>"),
    ):
        if html.count(marker) != 1:
            raise ValueError(f"Missing or duplicate build marker: {marker}")
        html = html.replace(marker, replacement)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(html, encoding="utf-8")


def package(destination: Path) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(destination, "w", ZIP_DEFLATED) as archive:
        for name in ("index.html", "flow.css", "flow.js", "tool.json"):
            archive.write(SOURCE / name, name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Path to the standalone output HTML")
    parser.add_argument("--package", type=Path, help="Also write a BookStark tool ZIP")
    args = parser.parse_args()
    build(args.output)
    if args.package:
        package(args.package)
