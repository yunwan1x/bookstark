#!/usr/bin/env python3
"""Build the standalone BookStark résumé studio tool ZIP."""

import argparse
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Output path for the BookStark tool ZIP")
    output = parser.parse_args().output
    output.parent.mkdir(parents=True, exist_ok=True)
    tool = Path(__file__).resolve().parent
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        for name in ("index.html", "templates.js", "workbench.js", "workbench.css", "tool.json"):
            archive.write(tool / name, name)


if __name__ == "__main__":
    main()
