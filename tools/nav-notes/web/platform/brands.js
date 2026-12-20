import { resolveIconMeta } from './icons.js';

// Bundled marks stay sharp offline. Explicit icon choices take precedence.
const marks = new Map([
  ['gitlab.com', 'gitlab'],
  ['cloudflare.com', 'cloudflare'],
  ['atlassian.com', 'jira'],
  ['codepen.io', 'codepen'],
  ['stackoverflow.com', 'stack-overflow'],
  ['grafana.com', 'grafana'],
  ['netlify.com', 'netlify'],
  ['sentry.io', 'sentry'],
  ['postman.com', 'postman'],
  ['redis.io', 'redis'],

  ['github.com', 'github'],
  ['figma.com', 'figma'],
  ['docker.com', 'docker'],
  ['hub.docker.com', 'docker'],
  ['dash.cloudflare.com', 'cloudflare'],
  ['notion.so', 'notion'],
  ['linear.app', 'linear'],
  ['youtube.com', 'youtube'],
  ['slack.com', 'slack'],
  ['vercel.com', 'vercel'],
]);

export const brandNames = [
  'docker',
  'github',
  'youtube',
  'chrome',
  'slack',
  'notion',
  'figma',
  'linear',
  'vercel',
  ...[
    'gitlab',
    'cloudflare',
    'jira',
    'codepen',
    'stack-overflow',
    'grafana',
    'netlify',
    'sentry',
    'postman',
    'redis',
  ],
];
// Small vector marks avoid relying on glyphs missing from the bundled brand font.
const symbols = {
  redis:
    [10, 5, 0]
      .map(
        (y) =>
          `<g transform="translate(0 ${y})"><path fill="#9f080f" d="M1 9v4l15 7 15-7V9Z"/><path fill="#e32229" d="M1 9l15-7 15 7-15 7Z"/></g>`,
      )
      .join('') + '<path fill="white" d="M7 9l4-2 4 2-4 2zm7-4h5l-1 2h-3zm3 6 5-3 4 2-5 3z"/>',
  sentry:
    '<path fill="none" stroke="#4e3976" stroke-width="2.7" stroke-linejoin="round" d="M12 9l3-5q1-2 2 0l13 23h-6Q22 15 12 9Zm-3 5Q17 18 18 27h-6Q11 22 6 19Zm-6 9-2 4h6"/>',
  netlify:
    '<path fill="#00ada6" d="M16 0l16 16-16 16L0 16Z"/><path stroke="white" stroke-width="1.1" fill="none" d="M4 12l21 11L14 2l-4 24 15-17-18 9 16 9M3 19l26-6M8 8l12 19"/>',
  grafana:
    '<path fill="#f98104" d="M4 13 1 10l6-2V4l6 1 4-5 3 5 7-1-1 5 6 4-4 3 1 6-5-1c-1 10-16 12-21 2l-3 1 3-8Z"/><path fill="none" stroke="#ffdb57" stroke-width="3" d="M24 19c2-10-14-14-16-3-2 13 15 13 13 4-1-6-8-4-6 1"/>',
  postman:
    '<circle fill="#ff6429" cx="16" cy="16" r="16"/><path fill="white" d="M5 27l6-9 3 3zM12 17Q20 7 24 8l-9 12z"/><circle fill="white" cx="24" cy="8" r="3"/><path stroke="white" d="M6 26 23 9"/>',
};
export function brandMarkup(name) {
  if (!brandNames.includes(name)) return '';
  if (symbols[name])
    return (
      '<svg aria-hidden="true" class="mark mark-' +
      name +
      '" width="1em" viewBox="0 0 32 32">' +
      symbols[name] +
      '</svg>'
    );
  return '<span aria-hidden="true" class="mark mark-' + name + ' fa-brands fa-' + name + '"></span>';
}
export function bundledMark(link, url) {
  if (link.iconMode === 'icon' && link.icon?.startsWith?.('brand-'))
    return brandMarkup(link.icon.slice(6));
  if (link.iconMode === 'icon' || link.faviconUrl || link.icon) return '';
  try {
    const { hostname, pathname } = new URL(url);
    const domain = hostname.replace(/^www\./, '');
    const name =
      domain === 'google.com' && pathname.startsWith('/chrome/') ? 'chrome' : marks.get(domain);
    return brandMarkup(name);
  } catch {
    return '';
  }
}

export function shortcutMark(link) {
  return (
    bundledMark(link, link.defaultUrl) ||
    '<i class="fa-solid fa-' +
      resolveIconMeta(link, link.defaultUrl).faIcon +
      '" aria-hidden="true"></i>'
  );
}
