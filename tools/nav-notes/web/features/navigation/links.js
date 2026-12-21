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
export function networkUrls(link, [external, internal, ...extra]) {
  const pub = safeUrl(link.envUrls?.[external.id]);
  const lan = safeUrl(link.envUrls?.[internal.id]);
  const custom = extra.map(env => safeUrl(link.envUrls?.[env.id]));
  const defaultUrl = safeUrl(link.defaultUrl);
  const fallback = custom.includes(defaultUrl) ? '' : defaultUrl;
  return [
    pub || (fallback !== lan ? fallback : ''),
    lan || (pub && fallback !== pub ? fallback : ''),
    ...custom,
  ];
}

export function resolveLink(link, networks, activeEnv) {
  const urls = networkUrls(link, networks);
  const endpoints = networks.map((env, i) => ({ ...env, url: urls[i], current: env.id === activeEnv }))
    .filter((ep) => ep.url);
  const current = endpoints.find((ep) => ep.current) || endpoints[0];
  const unique = new Map(endpoints.map(ep => [ep.url, ep]));
  if (current) {
    current.current = true;
    unique.set(current.url, current);
  }
  return {
    url: current?.url || '#',
    envName: current?.name || '未设置',
    endpoints: [...unique.values()],
  };
}
