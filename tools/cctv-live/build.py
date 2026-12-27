#!/usr/bin/env python3
"""Bundle the TV article, reusing the existing playback libraries."""
import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SHARED = ROOT.parent / 'live-tv' / 'web'
LIB = SHARED / 'lib'


def read(path):
    return path.read_text(encoding='utf-8').strip()


def build():
    catalog = json.loads(read(LIB / 'default-channels.json'))
    catalog['version'] = '3.8.5'
    hls = read(LIB / 'hls.min.js').split('//# sourceMappingURL=')[0]
    services = [LIB / name for name in ('resolvers.js', 'cctv-resolver.js', 'ysp-ts.js',
                                        'live-transform-loader.js', 'playback-watch.js')]
    app = re.sub(r'/\* include:([a-z]+\.js) \*/', lambda m: read(ROOT / m[1]), read(ROOT / 'app.js'))
    sections = {
        'styles': read(ROOT / 'styles.css') + '\n' + read(SHARED / 'phone-fullscreen.css'),
        'fullscreen': read(SHARED / 'phone-fullscreen.js'),
        'channels': json.dumps(catalog, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c'),
        'hls': '/*! hls.js 1.7.4\n' + read(LIB / 'LICENSE') + '\n\n*/\n' + hls,
        'services': '\n\n'.join(read(file) for file in [*services, ROOT / 'services.js']),
        'app': app,
    }
    for name, value in sections.items():
        if '</script' in value.lower() or '</style' in value.lower():
            raise ValueError(f'Unexpected closing tag in {name}')
    return re.sub(r'{{(\w+)}}', lambda m: sections[m[1]], read(ROOT / 'index.template.html')) + '\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT.parents[1] / 'artifacts/cctv-live/237.html')
    output = parser.parse_args().output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(build(), encoding='utf-8')
    print(output)
