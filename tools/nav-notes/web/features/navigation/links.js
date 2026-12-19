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

export function resolveLink(link, envs, activeEnv) {
  const envUrls = link.envUrls || {};
  const specific = safeUrl(envUrls[activeEnv]);
  const envObj = envs.find((e) => e.id === activeEnv);
  if (specific) {
    return {
      url: specific,
      matched: true,
      envName: envObj ? envObj.name : activeEnv,
      envColor: envObj ? envObj.color : 'blue',
    };
  }
  const fallback = safeUrl(link.defaultUrl) || Object.values(envUrls).map(safeUrl).find(Boolean) || '#';
  const source = envs.find((env) => safeUrl(envUrls[env.id]) === fallback);
  const envName = !safeUrl(link.defaultUrl) && source ? source.name : '默认';
  return { url: fallback, matched: false, envName, envColor: 'slate' };
}

export function listLinkEndpoints(link, envs, activeEnv) {
  const items = [];
  const seen = new Set();
  const envUrls = link.envUrls || {};
  for (const env of envs) {
    const u = safeUrl(envUrls[env.id]);
    if (u) {
      items.push({
        id: env.id,
        name: env.name,
        color: env.color,
        url: u,
        current: env.id === activeEnv,
      });
      seen.add(u);
    }
  }
  const def = safeUrl(link.defaultUrl);
  if (def && !seen.has(def)) {
    items.push({
      id: '__default',
      name: '默认 / 通用',
      color: 'slate',
      url: def,
      current: !items.some((x) => x.current),
    });
  }
  return items;
}
