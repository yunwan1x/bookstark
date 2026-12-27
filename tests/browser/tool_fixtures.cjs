'use strict';

const root = require('./repo-root.cjs');
const path = require('node:path');
const fs = require('node:fs/promises');

const base = 'http://127.0.0.1:8719';
const fixtureRoot = process.env.BOOKSTARK_TOOLS_FIXTURES || root;

// Fulfil from source. Supply the common fonts copied by the ZIP packagers.
async function fixture(route) {
  const url = new URL(route.request().url());
  if (url.origin !== base || !url.pathname.startsWith('/tools/')) return route.abort();
  const name = decodeURIComponent(url.pathname);
  let file = path.resolve(fixtureRoot, '.' + name);
  if (!file.startsWith(path.join(fixtureRoot, 'tools') + path.sep)) return route.abort();
  if (name.endsWith('/font-awesome.css')) {
    const css = await fs.readFile(path.join(fixtureRoot, 'static/css/font-awesome.min.css'), 'utf8');
    return route.fulfill({contentType: 'text/css', body: css.replaceAll('../webfonts/', './')});
  }
  // Resolve the same local dependencies that the standalone packages embed.
  if (/^\/tools\/handwrite\/web\/(fonts|pdfjs|opentype)\//.test(name)) {
    file = path.join(fixtureRoot, name.replace('/web/', '/vendor/'));
  }
  if (/^\/tools\/p2p-transfer\/web\/(jsQR|qrcode)\.js$/.test(name)) {
    file = path.join(fixtureRoot, 'tools/vault-2fa/vendor', path.basename(name));
  }
  if (name === '/tools/p2p-transfer/web/components.css') file = path.join(fixtureRoot, 'static/css/components.css');
  if (name === '/tools/p2p-transfer/web/dialog.css') {
    const template = await fs.readFile(path.join(fixtureRoot, 'templates/base.html'), 'utf8');
    const css = template.split('{{define "dialog-styles"}}')[1].split('<style>')[1].split('</style>')[0];
    return route.fulfill({contentType: 'text/css', body: css});
  }
  const shared = /^fa-[a-z]+-\d+\.woff2$/.test(path.basename(file));
  const source = shared ? path.join(fixtureRoot, 'static/webfonts', path.basename(file)) : file;
  try {
    await fs.access(source);
  } catch {
    return route.fulfill({status: 404, body: 'Missing test fixture'});
  }
  return route.fulfill({path: source});
}

module.exports = {base, fixture, fixtureRoot};
