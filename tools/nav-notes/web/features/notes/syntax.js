export function looksLikeCommandOrPath(line) {
  const t = line.trim();
  if (!t || t.length > 400) return false;
  if (/^(\/[\w.@+-]|~\/|\\\\[A-Za-z0-9_.-]+\\|[A-Za-z]:\\)/.test(t)) return true;
  if (
    /^(ssh|scp|rsync|docker|docker-compose|curl|wget|git|ollama|kubectl|systemctl|nginx|caddy|python3?|pip3?|npm|pnpm|go|make|tar|chmod|chown|find|grep|tmux|screen|vllm)\s+/i.test(
      t,
    )
  )
    return true;
  if (/^([*\d/, -]+\s+){4}[*\d/,-]+\s+\S+/.test(t)) return true; // cron line
  if (/^[a-zA-Z0-9_.-]+:\/[\w./@-]+/.test(t)) return true; // host:/path
  return false;
}

// A tag is stored in the text. View keys stay distinct from literal #ALL, #PINNED, etc.
const views = new Set(['ALL', 'PINNED', 'ARCHIVED', ':untagged']);
export const filterKey = (name) => views.has(name) ? '#' + name : name;
export const filterName = (key) => views.has(key) ? '' : key.replace(/^#/, '');

export function validTag(name) {
  return /^[\u4e00-\u9fa5A-Za-z0-9_./-]{1,24}$/.test(name) && !name.endsWith('.');
}

export function tagPrefix(content) {
  return content.match(/^(?:#[\u4e00-\u9fa5A-Za-z0-9_./-]{0,23}[\u4e00-\u9fa5A-Za-z0-9_/-](?:[ \t]+|(?=\r?\n|$)))+/)?.[0] || '';
}

// Use the same boundaries for filtering, highlighting and editing. Skip literal code,
// commands and URLs so bulk changes cannot rewrite an example or a fragment identifier.
export function* tagTokens(content) {
  const text = content.replace(/```[\s\S]*?```|`[^`\n]+`|https?:\/\/[^\s<>"]+/g,
    (part) => part.replace(/[^\r\n]/g, '\0'));
  const prefix = tagPrefix(text);
  let offset = 0;
  for (const line of text.split('\n')) {
    const body = offset ? line : line.slice(prefix.length);
    const limit = looksLikeCommandOrPath(body) ? line.length - body.length : line.length;
    const re = /(?:^|[\s,，;；(（\[【])#([\u4e00-\u9fa5A-Za-z0-9_./-]+)/g;
    for (const match of line.slice(0, limit).matchAll(re)) {
      const name = match[1].replace(/\.+$/, '');
      if (!validTag(name)) continue;
      const start = offset + match.index + match[0].indexOf('#');
      yield { name, start, end: start + 1 + name.length };
    }
    offset += line.length + 1;
  }
}

export function parseTags(content) {
  return [...new Set(Array.from(tagTokens(content || ''), (token) => token.name))];
}

// Leading tags are metadata. If an inline tag is deselected its word stays in the
// sentence. Never turn a note containing only a tag into an empty record.
export function changeTag(content, from, to, keepNonempty = true) {
  const tokens = [...tagTokens(content)];
  const head = tagPrefix(content).length;
  let hasTarget = tokens.some(({ name }) => name === to);
  let result = '';
  let offset = 0;
  for (const { name, start, end } of tokens) {
    if (name !== from) continue;
    result += content.slice(offset, start);
    offset = end;
    if (start < head && (!to || hasTarget)) {
      offset += content.slice(end).match(/^[ \t]*/)[0].length;
    } else {
      result += to ? '#' + to : name;
      hasTarget = true;
    }
  }
  result += content.slice(offset);
  if (keepNonempty && !result.trim()) return from;
  return head && offset >= head ? result.replace(/^\r?\n/, '') : result;
}

export function applyTags(content, selection) {
  const original = parseTags(content);
  for (const name of original) {
    if (!selection.has(name)) content = changeTag(content, name, '', false);
  }
  const added = [...selection].filter((name) => !original.includes(name));
  return added.length ? added.map((name) => '#' + name).join(' ') + ' ' + content : content;
}
