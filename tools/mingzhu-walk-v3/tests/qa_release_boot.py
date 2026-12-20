#!/usr/bin/env python3
"""Load the original built preview through Chromium, with no probes or overrides."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread
from time import monotonic
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


class Local(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.wasm': 'application/wasm'}

    def do_GET(self):
        if urlsplit(self.path).path == '/favicon.ico':
            self.send_response(204)
            self.end_headers()
        else:
            super().do_GET()

    def log_message(self, *_):
        pass


def smoke(release, chromium_path=None, screenshot=None):
    root = Path(release).resolve(strict=True)
    assert (root / 'game.js').is_file(), 'Build a release preview first'
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Local, directory=str(root))) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        base = f'http://127.0.0.1:{server.server_port}'
        errors, failed_http = [], []
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(
                    executable_path=chromium_path,
                    args=['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'])
                page = browser.new_page(viewport={'width': 960, 'height': 600})
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
                page.on('response', lambda r: failed_http.append((r.status, r.url))
                        if r.url.startswith(base + '/') and r.status >= 400 else None)
                start = monotonic()
                try:
                    response = page.goto(base + '/', wait_until='commit')
                    assert response and response.ok, 'Cannot load the built preview'
                    page.wait_for_function("""() => document.querySelector('#loading-screen.done')
                      || document.querySelector('#load-retry:not([hidden])')""", timeout=210_000)
                    assert page.locator('#load-retry').is_hidden(), (
                        page.locator('#load-msg').inner_text(), errors, failed_http)
                    page.wait_for_function("""() => {
                      const c=document.querySelector('#world canvas');
                      return c?.width > 1 && c.height > 1;
                    }""")
                    state = page.locator('#status').inner_text()
                    assert '可探索' in state, state
                    assert not errors and not failed_http, (errors, failed_http)
                    print(json.dumps({'boot': 'ok', 'status': state, 'seconds': round(monotonic()-start, 2),
                                      'chromium': browser.version, 'errors': errors, 'http': failed_http},
                                     ensure_ascii=False))
                finally:
                    if screenshot:
                        page.screenshot(path=screenshot, timeout=45_000)
                    browser.close()
        finally:
            server.shutdown()
            thread.join()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('release', nargs='?', default='release')
    parser.add_argument('--chromium', help='Optional installed Chromium executable')
    parser.add_argument('--screenshot', help='Optional local PNG to retain')
    args = parser.parse_args()
    smoke(args.release, args.chromium, args.screenshot)
