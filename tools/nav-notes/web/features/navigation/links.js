export function safeUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  try {
    const u = new URL(val);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.href;
  } catch (_) {}
  return '';
}

export function displayHost(raw) {
  try {
    const u = new URL(raw);
    return u.host + (u.pathname && u.pathname !== '/' ? u.pathname : '');
  } catch (_) {
    return raw || '';
  }
}

// A legacy default can serve either network. Do not show it as a third choice.
export function networkUrls(link, [external, internal]) {
  const pub = safeUrl(link.envUrls?.[external.id]);
  const lan = safeUrl(link.envUrls?.[internal.id]);
  const fallback = safeUrl(link.defaultUrl);
  return [
    pub || (fallback !== lan ? fallback : ''),
    lan || (pub && fallback !== pub ? fallback : ''),
  ];
}

export function resolveLink(link, networks, activeEnv) {
  const urls = networkUrls(link, networks);
  const endpoints = networks.map((env, i) => ({ ...env, url: urls[i], current: env.id === activeEnv }))
    .filter((ep) => ep.url);
  const current = endpoints.find((ep) => ep.current) || endpoints[0];
  if (current) current.current = true;
  return {
    url: current?.url || '#',
    envName: current?.name || '未设置',
    endpoints: urls[0] && urls[0] === urls[1] ? [current] : endpoints,
  };
}
