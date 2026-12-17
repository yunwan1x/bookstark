#!/usr/bin/env python3
"""Check BookStark package limits and common runtime module packaging regressions."""
import argparse
import json
from pathlib import Path, PurePosixPath
import posixpath
import re
from zipfile import ZipFile

MIB = 1024 * 1024
# Match relative ES module imports, but not arbitrary asset paths in simulation strings.
MODULE = re.compile(
    r'''\b(?:import\s*(?:\(\s*)?|\bfrom\s*)['"]((?:\./|\.\./)[^'"\r\n]+?\.m?js)['"]'''
)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('package', type=Path)
    cli.add_argument('--baseline', type=Path)
    opt = cli.parse_args()
    size = opt.package.stat().st_size
    assert size <= 64 * MIB, size
    with ZipFile(opt.package) as archive:
        entries = [info for info in archive.infolist() if not info.is_dir()]
        names = {info.filename for info in entries}
        assert len(names) == len(entries) <= 256
        assert all(not PurePosixPath(p).is_absolute() and '..' not in PurePosixPath(p).parts for p in names)
        assert all(info.file_size <= 64 * MIB for info in entries)
        expanded = sum(info.file_size for info in entries)
        assert expanded <= 256 * MIB, expanded
        assert archive.testzip() is None
        tool = json.loads(archive.read('tool.json'))
        assert tool['entry'] in names
        assert opt.package.name.endswith(f"-{tool['version']}.zip"), tool['version']
        missing = {
            posixpath.normpath(posixpath.join(posixpath.dirname(path), name))
            for path in names if path.endswith(('.js', '.mjs'))
            for name in MODULE.findall(archive.read(path).decode('utf-8'))
        } - names
        assert not missing, sorted(missing)
    stats = {'version': tool['version'], 'files': len(names), 'zip_bytes': size, 'expanded_bytes': expanded}
    if opt.baseline:
        stats['delta_zip_bytes'] = size - opt.baseline.stat().st_size
    print(json.dumps(stats, ensure_ascii=False))


if __name__ == '__main__':
    main()
