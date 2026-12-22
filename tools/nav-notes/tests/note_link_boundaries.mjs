import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const web = process.env.NAV_NOTES_WEB || fileURLToPath(new URL('../web/', import.meta.url));
const {renderNoteBody} = await import(pathToFileURL(path.join(web, 'features/notes/commands.js')));
const htmlDecode = (s) => s.replaceAll('&amp;', '&').replaceAll('&gt;', '>').replaceAll('&lt;', '<').replaceAll('&quot;', '"').replaceAll('&#39;', "'");
const urls = (s) => Array.from(renderNoteBody(s).matchAll(/class="memo-ext-link"[^>]* href="([^"]+)">/g), (m) => htmlDecode(m[1]));
const url = 'https://example.invalid/shop/guide';

test('Chinese prose including the following sentence remains outside the saved link', () => {
  for (const separator of ['。', '，', '；', '！', '？', '、', '：', '）', '”']) {
    const body = '参考 ' + url + separator + '明早检查。';
    assert.deepEqual(urls(body), [url]);
    assert.match(renderNoteBody(body), /<\/a>[^<]*明早检查。/);
  }
});

test('English sentence punctuation and wrapper brackets are not part of a bare link', () => {
  for (const after of ['.', ', then check it.', '; review it.', ': review it.', '!', '?', '.)']) {
    assert.deepEqual(urls('See (' + url + after), [url]);
  }
  assert.deepEqual(urls("See '" + url + "'."), [url]);
});

test('Explicit links keep complete balanced Markdown destinations and their labels', () => {
  const nested = 'https://example.invalid/items/Paris_(Texas_(US))?v=(a,b)';
  const body = '[演示链接](' + nested + ')，然后看下一段';
  assert.deepEqual(urls(body), [nested]);
  assert.match(renderNoteBody(body), />演示链接<\/a>，然后看下一段/);
  assert.deepEqual(urls('See ' + nested + ') next'), [nested]);
  assert.deepEqual(urls('[普通目标](' + url + ')'), [url]);
});

test('Legitimate Unicode paths, IPv6, escaped paths, query values and fragments remain intact', () => {
  const target = 'https://[::1]:8443/冬天/版本.v1?list=a,b;c&x=%28foo%29&next=a:b#sect-1';
  assert.deepEqual(urls('参考 ' + target + '。后面'), [new URL(target).href]);
  assert.deepEqual(urls('See ' + target), [new URL(target).href]);
  assert.deepEqual(urls('[明确标点](<' + url + '，保留?x=?;>)'), [new URL(url + '，保留?x=?;').href]);
  assert.deepEqual(urls('[转义目标](' + url + '\\))'), [url + ')']);
  assert.deepEqual(urls('See ' + url + '?last=hello%2E'), [url + '?last=hello%2E']);
});

test('A single ordinary URL is clickable; passing a URL inside a command remains a code row', () => {
  assert.deepEqual(urls(url + '。请查收'), [url]);
  assert.deepEqual(urls('curl ' + url), []);
  assert.match(renderNoteBody('host:/path/file'), /code-chip-row/);
  assert.deepEqual(urls('`' + url + '`'), []);
});

test('Formatting, multiple links and ordinary invalid destinations retain original semantics', () => {
  assert.deepEqual(urls('`code ' + url + '`｜**粗体** 参考 ' + url + '；备用 https://example.invalid/other'),
    [url, 'https://example.invalid/other']);
  assert.match(renderNoteBody('**粗体** 与 ~~划线~~'), /<strong>粗体<\/strong> 与 <s>划线<\/s>/);
  assert.deepEqual(urls('不处理 ftp://example.invalid/file 或空地址 https://。正文'), []);
});
