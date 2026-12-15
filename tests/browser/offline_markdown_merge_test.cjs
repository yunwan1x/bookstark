'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const src = require.resolve('../../static/js/offline-markdown-merge.js');
const {mergeMarkdown} = require(src);

function pair(base, local, remote, expected) {
  assert.deepEqual(mergeMarkdown(base, local, remote), expected);
  assert.deepEqual(mergeMarkdown(base, remote, local), expected);
}
const merged = content => ({ok:true, content});
const overlap = {ok:false, reason:'overlap'};

test('page/worker global and CommonJS have the same contract with no DOM or storage', () => {
  const scope = Object.create(null);
  vm.runInNewContext(readFileSync(src, 'utf8'), scope);
  assert.deepEqual(Object.keys(scope), ['BookStarkMerge']);
  assert.equal(scope.BookStarkMerge.mergeMarkdown('a\nb','A\nb','a\nB').content, 'A\nB');
  assert.equal(scope.BookStarkMerge.mergeMarkdown('a','A','B').ok, false);
});

test('missing base never inferred; unchanged or already converged edits are idempotent', () => {
  pair(undefined, 'not public', 'not public', {ok:false, reason:'missing_text'});
  pair('a', null, 'b', {ok:false, reason:'missing_text'});
  pair('same', 'same', 'same', merged('same'));
  pair('v1', 'v2', 'v2', merged('v2'));
  pair('v1', 'v2', 'v1', merged('v2'));
  pair('', '', 'new', merged('new'));
  pair('', 'first', 'other', overlap);
});

test('Markdown, emoji, combining sequences, blank lines, CRLF and trailing whitespace remain verbatim', () => {
  const first = '# 合肥 🏠  \r\n\r\n', body = '上班\r周末\r\n', last = '\r\n**e\u0301**';
  const nextFirst = '## 堂前 🍐  \r\n\r\n', nextLast = '\r\n**é**\r\n';
  pair(first+body+last, nextFirst+body+last, first+body+nextLast, merged(nextFirst+body+nextLast));
  pair('A\nB\nC', 'a\nB\nC', 'A\nB\nC\n', merged('a\nB\nC\n'));
  pair('A\nB\nC\n', 'a\nB\nC\n', 'A\nB\nC', merged('a\nB\nC'));
});

test('independent insert, deletion, replacements and shared edits', () => {
  const base = 'one\ntwo\nthree\nfour\n';
  pair(base, 'start\n'+base, base+'end', merged('start\n'+base+'end'));
  pair(base, 'one\nthree\nfour\n', base+'five', merged('one\nthree\nfour\nfive'));
  pair(base, 'one\nTWO\nthree\nfour\n', 'one\ntwo\nTHREE\nfour\n', merged('one\nTWO\nTHREE\nfour\n'));
  pair(base, 'A\ntwo\nC\nfour\n', 'A\ntwo\nthree\nD\n', merged('A\ntwo\nC\nD\n'));
  pair(base, 'one\nthree\nfour\n', 'one\nthree\nFOUR\n', merged('one\nthree\nFOUR\n'));
});

test('conflicting edits return only a reason and no snippets', () => {
  const base='a\nb\nc\n';
  pair(base, 'first\nb\nc\n', 'second\nb\nc\n', overlap);
  pair(base, 'a\nc\n', 'a\nB\nc\n', overlap);
  pair(base, 'a\n', 'a\nb\nC\n', overlap);
  pair(base, 'a\ninsert\nb\nc\n', 'a\nother\nb\nc\n', overlap);
  pair(base, 'a\ninsert\nb\nc\n', 'a\nB\nc\n', overlap);
  pair(base, 'a\ninsert\nb\nc\n', 'A\nb\nc\n', overlap);
  pair('one-line secret', 'tampered secret', 'different secret', overlap);
});

test('repeated lines and moved blocks are not silently assigned to arbitrary copies', () => {
  pair('x\nx\n', 'x\n', 'y\nx\n', overlap);
  pair('x\nx\n', 'y\nx\n', 'x\ny\n', overlap);
  pair('A\nB\nC\n', 'B\nA\nC\n', 'A\nb\nC\n', overlap);
  pair('x\nx\n#\nend', 'x\n#\nend', 'x\nx\n#\nEND', merged('x\n#\nEND'));
});

test('diff and result growth limits fail closed without allocating unbounded matrices', () => {
  const budget = {ok:false, reason:'budget'};
  const huge = 'x'.repeat(1024*1024+1);
  pair(huge, 'local', 'server', budget);
  pair('x', 'a\n'.repeat(4097), 'server', budget);
  pair('a\n'.repeat(1024), 'b\n'.repeat(1024), 'a', budget);
  const half = 'x'.repeat(524288);
  pair('a\nb', half+'\nb', 'a\n'+half, budget);
});

test('independent replacements compose in either order at every pair of 24 distinct lines', () => {
  const lines = Array.from({length:24}, (_,i) => 'item '+i+'\n');
  for (let i=0; i<lines.length; i++) {
    for (let j=0; j<lines.length; j++) {
      const local = [...lines], remote = [...lines], both = [...lines];
      local[i] = both[i] = 'local '+i+'\n';
      remote[j] = both[j] = 'remote '+j+'\n';
      pair(lines.join(''), local.join(''), remote.join(''), i === j ? overlap : merged(both.join('')));
    }
  }
});
