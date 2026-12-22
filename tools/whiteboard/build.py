#!/usr/bin/env python3
"""Build the standalone FlowCanvas article without any network or package install."""

import argparse
import hashlib
from pathlib import Path

TOOL = Path(__file__).resolve().parent
TEMPLATE = TOOL / "web" / "index.template.html"
VENDOR = TOOL / "vendor" / "polygon-clipping.umd.min.js"
VENDOR_MARK = b"<!-- BOOKSTARK_INLINE_POLYGON_CLIPPING -->"
VENDOR_SHA256 = "7f8619e84a86ce8dd400c9b50430e9c8cf8f26027b19eeb479f109f5c1a9d688"


def render():
    template = TEMPLATE.read_bytes()
    vendor = VENDOR.read_bytes()
    if hashlib.sha256(vendor).hexdigest() != VENDOR_SHA256:
        raise SystemExit("The pinned polygon-clipping bytes differ; check the vendor source.")
    if template.count(VENDOR_MARK) != 1:
        raise SystemExit("Expected one polygon-clipping insertion point in the template.")
    return template.replace(VENDOR_MARK, vendor, 1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True, help="Path to the standalone article HTML.")
    args = parser.parse_args()
    if args.output.resolve() in (TEMPLATE.resolve(), VENDOR.resolve()):
        parser.error("Output must not replace a source file.")
    article = render()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_bytes(article)
    print(f"{len(article)} bytes sha256:{hashlib.sha256(article).hexdigest()} {args.output}")


if __name__ == "__main__":
    main()
