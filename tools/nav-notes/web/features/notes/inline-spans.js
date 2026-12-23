export const linkScheme = /^https?:\/\//i;
const stopURL = /[\s<>"]/;
const sentenceBreak = /[。！？、；：，…“”‘’「」『』《》〈〉【】〔〕（）]/;
const trailingProse = /[.,;:!?'\u2026]+$/;
const pairs = { '(': ')', '[': ']', '{': '}' };

function bareLink(line, start) {
  const stack = [];
  let at = start;
  for (; at < line.length; at++) {
    const ch = line[at];
    if (stopURL.test(ch) || sentenceBreak.test(ch)) break;
    if (pairs[ch]) stack.push(pairs[ch]);
    else if (ch === ')' || ch === ']' || ch === '}') {
      if (stack.at(-1) !== ch) break;
      stack.pop();
    }
  }
  // Interior dots, commas, colons and other query punctuation are significant.
  // At a bare token's prose boundary a literal trailing mark is ambiguous;
  // keep it via an explicit Markdown destination or percent-encoding.
  const address = line.slice(start, at).replace(trailingProse, '');
  return { address, end: start + address.length };
}

function namedLink(line, start) {
  if (line[start] === '<') {
    const close = line.indexOf('>', start + 1);
    if (close < 0 || line[close + 1] !== ')') return null;
    const address = line.slice(start + 1, close);
    return linkScheme.test(address) && !stopURL.test(address) ? { address, end: close + 2 } : null;
  }
  let depth = 0, address = '';
  for (let at = start; at < line.length; at++) {
    const ch = line[at];
    if (stopURL.test(ch)) return null;
    if (ch === '\\' && /[()]/.test(line[at + 1] || '')) {
      address += line[++at];
      continue;
    }
    if (ch === ')' && depth === 0) return { address, end: at + 1 };
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    address += ch;
  }
  return null;
}

// Saved cards, the editor and the tag index must not disagree about where
// Markdown stops. Spans cover a single physical line in source coordinates.
export function* inlineSpans(line) {
  const tokens = /`([^`]+)`|\[([^\[\]]+)\]\(<?https?:\/\/|https?:\/\/|(\*\*\*|\*\*|~~|==|\*)([^\s].*?)\3/gi;
  let offset = 0;
  for (let m; (m = tokens.exec(line));) {
    const [lead, code, label, marker, inner] = m, start = m.index;
    const link = code || marker ? null : label
      ? namedLink(line, start + label.length + 3) : bareLink(line, start);
    if ((!code && !marker && !link) || (link && link.end < start + lead.length)) {
      tokens.lastIndex = label ? start + label.length + 3 : start + lead.length;
      continue;
    }
    if (offset < start) yield {kind:'text', start:offset, end:start};
    const end = link ? link.end : tokens.lastIndex;
    if (code) yield {kind:'code',start,end,inner:code};
    else if (marker) yield {kind:'mark',start,end,marker,inner};
    else yield {kind:'link',start,end,label,address:link.address};
    tokens.lastIndex = offset = end;
  }
  if (offset < line.length) yield {kind:'text',start:offset,end:line.length};
}
