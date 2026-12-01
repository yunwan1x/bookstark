#!/usr/bin/env python3
"""Build a standalone HTML and a BookStark tool-market ZIP."""
import argparse
import base64
import json
from pathlib import Path
import zipfile

HERE = Path(__file__).resolve().parent
WEB = HERE / "web"


def bundle() -> str:
    html = (WEB / "index.html").read_text(encoding="utf-8")
    style = (WEB / "app.css").read_text(encoding="utf-8")
    for name in ("scenes.webp", "asmr.webp"):
        image = base64.b64encode((WEB / "media" / name).read_bytes()).decode("ascii")
        style = style.replace("./media/" + name, "data:image/webp;base64," + image)
    html = html.replace('<link rel="stylesheet" href="./app.css">', "<style>\n" + style + "</style>")
    scripts = []
    for source in ("sounds.js", "audio.js", "app.js"):
        html = html.replace(f'  <script src="./{source}" defer></script>\n', "")
        scripts.append("<script>\n" + (WEB / source).read_text(encoding="utf-8") + "</script>")
    media = []
    for prefix, pattern in (("audio", "*.mp3"), ("motion", "*.mp4")):
        for file in sorted((WEB / "media").glob(pattern)):
            encoded = base64.b64encode(file.read_bytes()).decode("ascii")
            media.append(f'<script type="application/octet-stream" id="{prefix}-{file.stem}">{encoded}</script>')
    return html.replace("</body>", "\n".join(media + scripts) + "\n</body>")


def build(output: Path) -> None:
    output.mkdir(parents=True, exist_ok=True)
    manifest = (WEB / "tool.json").read_text(encoding="utf-8")
    content = bundle()
    if len(content.encode("utf-8")) > 20 * 1024 * 1024:
        raise ValueError("BookStark tool entry exceeds 20 MiB")
    (output / "miansheng.html").write_text(content, encoding="utf-8")
    version = json.loads(manifest)["version"]
    archive = output / f"bookstark-miansheng-{version}.zip"
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as package:
        package.writestr("index.html", content)
        package.writestr("tool.json", manifest)
    print(archive)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=HERE.parents[2] / "artifacts/sleep-music")
    build(parser.parse_args().output)
