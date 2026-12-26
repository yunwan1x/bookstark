"""Add the shared phone player to the standalone TV articles, without vendoring their HLS bundles.

Pass a directory with the original published 237.html and 239.html, followed by
an output directory. The generated documents are self-contained for offline use.
"""
import argparse
from pathlib import Path

HERE = Path(__file__).resolve().parent
WEB = HERE.parent / 'web'


def replace_once(source, before, after):
    if source.count(before) != 1:
        raise ValueError(f'Unexpected article format near {before!r}')
    return source.replace(before, after)


def prepare(source, world):
    if 'function phoneFullscreen(' in source:
        raise ValueError('Use the unpatched source article')
    css = (WEB / 'phone-fullscreen.css').read_text()
    js = (WEB / 'phone-fullscreen.js').read_text()
    if world:
        if '<div id="player" class="player">' not in source or '<video id="video"' not in source:
            raise ValueError('Missing world TV player')
        css += (HERE / 'world-tv.css').read_text()
        source = replace_once(source, '</body>', '<script>\n' + (HERE / 'world-tv.js').read_text() + '</script></body>')
    else:
        # Keep the article's existing fullscreen grid, settings and double-tap exit.
        source = source.replace('.player-wall:fullscreen', '.player-wall:is(:fullscreen,[data-tv-landscape])')
        source = replace_once(source, 'function isFull(){return ',
            """const wallPhone = phoneFullscreen($('player-wall'), $('screen-fullscreen'), () => {
  syncFullscreen();
  showControls();
});
function isFull(){return $('player-wall').hasAttribute('data-tv-landscape')||""")
        source = replace_once(source, 'async function toggleFullscreen(){if(pipWindow)closeWallPip();',
            'async function toggleFullscreen(){if(pipWindow)closeWallPip();if(wallPhone())return;')
    insert = f'<style>\n{css}</style>\n<script>\n{js}</script>\n'
    return replace_once(source, '</head>', insert + '</head>')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    if args.output.resolve() == args.source.resolve():
        parser.error('Choose a separate output directory')
    args.output.mkdir(parents=True, exist_ok=True)
    for name in ['237.html', '239.html']:
        html = (args.source / name).read_bytes().decode()
        (args.output / name).write_text(prepare(html, name == '239.html'))
