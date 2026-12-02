#!/usr/bin/env python3
"""Regenerate launcher PNGs and the favicon ICO from static/favicon.svg.

Requires CairoSVG and Pillow. Run after updating the source artwork.
"""
from hashlib import md5
from io import BytesIO
import json
from pathlib import Path
from shutil import copyfile
from xml.etree import ElementTree as ET

from cairosvg import svg2png
from PIL import Image

STATIC = Path(__file__).resolve().parents[1] / "static"
SVG = "http://www.w3.org/2000/svg"
ET.register_namespace("", SVG)
SHORTCUT_ICONS = tuple(f"shortcut-{kind}-192.png" for kind in ("search", "books", "notes", "bookmarks"))

# Outlined DISTILL lettering keeps output independent of installed fonts.
DISTILL = (
    "M111 415 V375 H123 C152 375 152 415 123 415 Z "
    "M166 375 V415 "
    "M221 380 C211 371 191 373 191 384 C191 399 222 392 222 405 "
    "C222 417 202 419 190 411 "
    "M244 375 H280 M262 375 V415 "
    "M305 375 V415 "
    "M334 375 V415 H363 "
    "M388 375 V415 H414"
)


def element_by_id(tree, element_id):
    return tree.find(f".//*[@id='{element_id}']")


def circle(element, radius):
    element.tag = f"{{{SVG}}}circle"
    for attribute in ("x", "y", "width", "height", "rx"):
        element.attrib.pop(attribute, None)
    element.attrib.update(cx="256", cy="256", r=str(radius))


def render(size, *, launcher=False, shape="square"):
    image = ET.parse(STATIC / "favicon.svg").getroot()
    book = element_by_id(image, "book")
    graphics = [book]
    if launcher:
        book.set("transform", "translate(0,-20)")
        lettering = ET.SubElement(image, f"{{{SVG}}}path", {
            "d": DISTILL,
            "transform": "translate(-6,0)",
            "fill": "none",
            "stroke": "#eaf5ff",
            "stroke-width": "9",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
        })
        graphics.append(lettering)
    clip = element_by_id(image, "tile")[0]
    rim = element_by_id(image, "rim")
    if shape == "round":
        circle(clip, 256)
        circle(rim, 254)
        element_by_id(image, "rim-light").attrib.update(x2="448", y2="448")
    elif shape == "maskable":
        clip.set("rx", "0")
        rim.set("display", "none")
        # Keep both the mark and the word inside the circular safe area.
        for graphic in graphics:
            graphic.set("transform", "translate(256,256) scale(.90) translate(-256,-256) " + graphic.get("transform", ""))
    return svg2png(bytestring=ET.tostring(image), output_width=size, output_height=size)


def save(name, size, **options):
    (STATIC / name).write_bytes(render(size, launcher=True, **options))
    print(f"  {name} ({size}x{size})")


def asset_url(name):
    digest = md5((STATIC / name).read_bytes()).hexdigest()[:8]
    return f"/static/{name}?v={digest}"


def update_manifest():
    manifest_path = STATIC / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    icons = []
    for purpose, suffix in (("any", ""), ("maskable", "-maskable")):
        for size in (192, 512):
            name = f"icon{suffix}-{size}.png"
            icons.append({
                "src": asset_url(name),
                "sizes": f"{size}x{size}",
                "type": "image/png",
                "purpose": purpose,
            })
    manifest["icons"] = icons
    for shortcut in manifest["shortcuts"]:
        for icon in shortcut["icons"]:
            name = Path(icon["src"].split("?", 1)[0]).name
            if name in SHORTCUT_ICONS:
                icon["src"] = asset_url(name)
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    for size in (192, 512):
        save(f"icon-{size}.png", size)
        save(f"icon-maskable-{size}.png", size, shape="maskable")
    save("apple-touch-icon.png", 180)
    save("icon-round-512.png", 512, shape="round")
    for name in SHORTCUT_ICONS:
        copyfile(STATIC / "icon-192.png", STATIC / name)
    ico = Image.open(BytesIO(render(48)))
    ico.save(STATIC / "favicon.ico", sizes=[(size, size) for size in (16, 32, 48)])
    update_manifest()


if __name__ == "__main__":
    main()
