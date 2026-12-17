"""Fast checks for the source tree; no release or browser required."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from scripts import sources


class SourceLayoutTests(unittest.TestCase):
    def test_nested_modules_have_resolvable_imports(self):
        for name in sources.FILES:
            if name.endswith(".js"):
                with self.subTest(name=name):
                    text = sources.read_source(name)
                    for match in sources.IMPORT.finditer(text):
                        self.assertEqual(match["path"], "./" + Path(match["path"]).name)

    def test_entry_fragments_are_resolved_once(self):
        for path in sources.SOURCE.rglob("*.in"):
            name = path.relative_to(sources.SOURCE)
            with self.subTest(template=name):
                includes = sources.INCLUDE.findall(path.read_text())
                self.assertTrue(includes)
                self.assertEqual(len(includes), len(set(includes)))
                self.assertNotIn("@include", sources.expand_entry(name))

    def test_duplicate_names_fail_before_bundling(self):
        with TemporaryDirectory() as folder, patch.object(sources, "SOURCE", Path(folder)):
            for domain in ("world", "ui"):
                path = Path(folder, domain)
                path.mkdir()
                (path / "map.js").touch()
            with self.assertRaisesRegex(ValueError, "Duplicate release name"):
                sources.index_sources()
