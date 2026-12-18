"""Build and test the files actually shipped in the ZIP."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import os
import subprocess
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from build import build

if __name__ == "__main__":
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        archive = build(root)
        staged = root / "package"
        expected = {p.relative_to(staged).as_posix() for p in staged.rglob("*") if p.is_file()}
        with ZipFile(archive) as z:
            assert sorted(z.namelist()) == sorted(expected)
            assert len(expected) <= 256
            assert all(z.read(name) == (staged / name).read_bytes() for name in expected)
            z.extractall(root / "installed")
        print(f"ZIP OK: {len(expected)} files", flush=True)
        subprocess.run(["node", str(HERE / "nav_notes_e2e.cjs")],
                       env={**os.environ, "NAV_PACKAGE": str(root / "installed")}, check=True)
