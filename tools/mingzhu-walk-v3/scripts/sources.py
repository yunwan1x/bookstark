"""Keep the public, flat ESM filenames independent of source directories."""
from pathlib import Path
import re

SOURCE = Path(__file__).resolve().parents[1] / "src"


def index_sources():
    result = {}
    for path in sorted(SOURCE.rglob("*")):
        if path.suffix not in {".js", ".html", ".css", ".glsl"}:
            continue
        if path.name in result:
            raise ValueError(f"Duplicate release name: {path} and {result[path.name]}")
        result[path.name] = path
    return result


FILES = index_sources()
GENERATED = {"./living-tv.js", "./venue-data.js", "./radio-sources.js", "./stream-hls.js", "./meshopt.js"}
# Only rewrite local module specifiers. Asset URLs refer to the release root.
IMPORT = re.compile(r"""(?P<prefix>\b(?:from\s*|import\s*(?:\(\s*)?)['"`])(?P<path>\.{1,2}/[\w./-]+\.js)(?=['"`])""")


def read_source(name):
    path = FILES[name]

    def flatten(match):
        if match["path"] in GENERATED:
            return match[0]
        target = (path.parent / match["path"]).resolve()
        if FILES.get(target.name) != target:
            raise ValueError(f"Unresolved import in {path}: {match['path']}")
        return match["prefix"] + "./" + target.name

    text = path.read_text()
    return IMPORT.sub(flatten, text) if path.suffix == ".js" else text


def stage_modules(folder):
    """Bun consumes the same filenames as the non-bundled release."""
    for name in FILES:
        if name.endswith(".js"):
            (folder / name).write_text(read_source(name))


INCLUDE = re.compile(r"/\* @include ([\w.-]+) \*/")


def fragments(template):
    return set(INCLUDE.findall((SOURCE / template).read_text()))


def expand_entry(template):
    """Inline fragments sharing the legacy engine scope, in explicit source order."""
    text = (SOURCE / template).read_text()
    return INCLUDE.sub(lambda match: read_source(match[1]), text)
