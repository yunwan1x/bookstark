// Shared by the page and service worker. This is a textual three-way merge,
// not a Markdown renderer. Never guess a base, log text, or write a partial result.
(function (host) {
  'use strict';

  const MAX_CHARS = 1024 * 1024, MAX_LINES = 4096, MAX_CELLS = 1024 * 1024;

  function tokenize(text) {
    const lines = [];
    let start = 0;
    for (let i = 0; i < text.length; i++) {
      if (text[i] !== '\n' && text[i] !== '\r') continue;
      if (text[i] === '\r' && text[i + 1] === '\n') i++;
      lines.push(text.slice(start, i + 1));
      if (lines.length > MAX_LINES) return null;
      start = i + 1;
    }
    if (start < text.length) lines.push(text.slice(start));
    return lines.length <= MAX_LINES ? lines : null;
  }

  // Only anchor on line pairs shared by ALL longest common subsequences.
  // When repeated lines permit multiple alignments, treat the whole uncertain
  // span as an edit, rather than guessing which copy was changed.
  function edits(a, b, lines) {
    const cols = b.length + 1;
    const prefix = new Uint16Array((a.length + 1) * cols);
    for (let i = 0; i < a.length; i++) {
      for (let j = 0; j < b.length; j++) {
        const k = i * cols + j;
        prefix[k + cols + 1] = a[i] === b[j] ? prefix[k] + 1 :
          Math.max(prefix[k + cols], prefix[k + 1]);
      }
    }
    const length = prefix[prefix.length - 1];
    const anchors = new Int32Array(length).fill(-1);
    const suffix = new Uint16Array(cols);
    for (let i = a.length - 1; i >= 0; i--) {
      let diagonal = 0;
      for (let j = b.length - 1; j >= 0; j--) {
        const below = suffix[j];
        if (a[i] === b[j]) {
          const k = i * cols + j, rank = prefix[k];
          if (rank + 1 + diagonal === length) {
            anchors[rank] = anchors[rank] === -1 ? k : -2;
          }
          suffix[j] = diagonal + 1;
        } else suffix[j] = Math.max(below, suffix[j + 1]);
        diagonal = below;
      }
    }
    const changes = [];
    let from = 0, first = 0;
    function emit(i, j) {
      if (i !== from || j !== first) changes.push({from, to:i, text:lines.slice(first, j).join('')});
      from = i + 1;
      first = j + 1;
    }
    for (const k of anchors) if (k >= 0) emit(Math.floor(k / cols), k % cols);
    emit(a.length, b.length);
    return changes;
  }

  // Caller must supply the exact common server version and retry against the
  // current server version conditionally. On !ok save a private conflict copy.
  function mergeMarkdown(base, local, remote) {
    if (![base, local, remote].every(text => typeof text === 'string')) return {ok:false, reason:'missing_text'};
    if (local === remote || remote === base) return {ok:true, content:local};
    if (local === base) return {ok:true, content:remote};
    const budget = {ok:false, reason:'budget'};
    if ([base, local, remote].some(text => text.length > MAX_CHARS)) return budget;
    const original = tokenize(base), mine = tokenize(local), theirs = tokenize(remote);
    if (!original || !mine || !theirs ||
        (original.length + 1) * (Math.max(mine.length, theirs.length) + 1) > MAX_CELLS) return budget;

    // Compare integer IDs in the quadratic step, even for very long lines.
    const ids = new Map();
    function id(line) {
      if (!ids.has(line)) ids.set(line, ids.size);
      return ids.get(line);
    }
    const old = original.map(id);
    const all = edits(old, mine.map(id), mine).concat(edits(old, theirs.map(id), theirs));
    all.sort((a, b) => a.from - b.from || a.to - b.to);
    const result = [];
    let previous, cursor = 0;
    for (const change of all) {
      if (previous && previous.from === change.from && previous.to === change.to &&
          previous.text === change.text) continue;
      // An insertion exactly at another edit's edge has ambiguous ordering.
      if (change.from < cursor || (previous && change.from === cursor &&
          (previous.from === cursor || change.from === change.to))) {
        return {ok:false, reason:'overlap'};
      }
      result.push(original.slice(cursor, change.from).join(''), change.text);
      cursor = change.to;
      previous = change;
    }
    result.push(original.slice(cursor).join(''));
    const content = result.join('');
    return content.length <= MAX_CHARS ? {ok:true, content} : budget;
  }

  const api = Object.freeze({mergeMarkdown});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else host.BookStarkMerge = api;
})(globalThis);
